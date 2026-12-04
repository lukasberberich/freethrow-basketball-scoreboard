/**
 * Generates the scoreboard buzzer as an MP3 by additive synthesis (no recording, so no third-party license).
 *
 * The sound is rebuilt from measurements of a hall buzzer: an electro-mechanical horn whose spectrum consists only of
 * harmonics of 60 Hz (strongest at 600, 720, 840 and 1080 Hz, plus quieter ones up to ~16 kHz). Every partial has its
 * own amplitude and phase, separately for the left and right channel. There is no noise: the "scratchy" character
 * comes from the dense harmonics, including the weaker ones between the 120 Hz multiples (e.g. 660 / 780 Hz).
 *
 * Usage:
 *   node scripts/generate-buzzer.mjs [--duration <s>] [--tail <s>] [--out <file.mp3|file.wav>]
 *
 *   --duration  length of the buzzer itself in seconds incl. fades (default 2.5)
 *   --tail      hall reverb appended after the buzzer, in seconds (default 0.6, 0 = none)
 *   --out       output file (default app/client/public/audio/buzzer_neu.mp3); .wav writes an uncompressed WAV
 *
 * The buzzers in app/client/public/audio/ were generated with (each gets the default 0.6 s reverb tail):
 *   node scripts/generate-buzzer.mjs --duration 0.5 --out app/client/public/audio/buzzer_short.mp3
 *   node scripts/generate-buzzer.mjs --duration 1.1 --out app/client/public/audio/buzzer_mid.mp3
 *   node scripts/generate-buzzer.mjs --duration 2.3 --out app/client/public/audio/buzzer_long.mp3
 * (buzzer.mp3, which the controller loads but never plays, is still from an earlier version without reverb.)
 */
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { Mp3Encoder } from '@breezystack/lamejs';

const SAMPLE_RATE = 44100;
const BITRATE_KBPS = 256;
const FUNDAMENTAL_HZ = 59.997;
const FADE_IN_S = 0.25;
const FADE_OUT_S = 0.1;
// RMS of the steady part (about -9.6 dBFS), as loud as the hall buzzer it was measured from
const TARGET_RMS = 0.33;

// Hall reverb after the buzzer stops: convolution with a synthetic room impulse response (decaying, low-pass filtered
// noise with a fixed seed per channel), so the tail is diffuse like a real hall instead of the partials just fading.
// Only the last REVERB_INPUT_S of the buzzer feeds the reverb, so the steady tone keeps its measured timbre.
// Level and decay follow the original's tail (starts ~11 dB below the buzzer, holds briefly), but decay faster than the
// original (80 dB/s instead of ~55 dB/s with a slow last stage), because its tail sounded too long.
const REVERB_LEVEL_DB = -11;
const REVERB_DECAY_DB_PER_S = 80;
// [end of the stage in seconds, factor on the decay rate]: early reflections decay slower
const REVERB_STAGES = [
  [0.12, 0.4],
  [Infinity, 1],
];
const REVERB_IR_S = 1.5;
const REVERB_INPUT_S = 0.5;
// the impulse response loses its highs over time (highs decay faster than lows, as measured)
const REVERB_LOWPASS_START_HZ = 16000;
const REVERB_LOWPASS_HALVING_S = 0.2;
const REVERB_LOWPASS_MIN_HZ = 1500;
const REVERB_SEEDS = [7, 8];
const END_FADE_S = 0.05;

/** Envelope of the impulse response in dB, `t` seconds after the impulse. */
function reverbEnvelopeDb(t) {
  let level = 0;
  let stageStart = 0;
  for (const [stageEnd, factor] of REVERB_STAGES) {
    level -= REVERB_DECAY_DB_PER_S * factor * Math.max(0, Math.min(t, stageEnd) - stageStart);
    stageStart = stageEnd;
  }
  return level;
}

function createImpulseResponse(seed) {
  const random = createRandom(seed);
  const ir = new Float64Array(Math.round(REVERB_IR_S * SAMPLE_RATE));
  let lowpassed = 0;
  for (let i = 0; i < ir.length; i++) {
    const t = i / SAMPLE_RATE;
    const cutoff = Math.max(REVERB_LOWPASS_MIN_HZ, REVERB_LOWPASS_START_HZ * 2 ** (-t / REVERB_LOWPASS_HALVING_S));
    const coefficient = 1 - Math.exp((-2 * Math.PI * cutoff) / SAMPLE_RATE);
    lowpassed += coefficient * (2 * random() - 1 - lowpassed);
    ir[i] = lowpassed * 10 ** (reverbEnvelopeDb(t) / 20) * Math.min(1, t / 0.005);
  }
  return ir;
}

/** In-place radix-2 FFT (inverse = true: inverse transform incl. 1/n scaling). */
function fft(re, im, inverse) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) {
      j ^= bit;
    }
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const angle = ((inverse ? 2 : -2) * Math.PI) / len;
    const wr = Math.cos(angle);
    const wi = Math.sin(angle);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k;
        const b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci;
        const ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
        const nextCr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nextCr;
      }
    }
  }
  if (inverse) {
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
  }
}

/** Convolution of `x` with `ir` via FFT, cut to the length of `x`. */
function convolve(x, ir) {
  const n = 1 << Math.ceil(Math.log2(x.length + ir.length));
  const xr = new Float64Array(n);
  const xi = new Float64Array(n);
  const hr = new Float64Array(n);
  const hi = new Float64Array(n);
  xr.set(x);
  hr.set(ir);
  fft(xr, xi, false);
  fft(hr, hi, false);
  for (let i = 0; i < n; i++) {
    const r = xr[i] * hr[i] - xi[i] * hi[i];
    xi[i] = xr[i] * hi[i] + xi[i] * hr[i];
    xr[i] = r;
  }
  fft(xr, xi, true);
  return xr.subarray(0, x.length);
}

/** Small deterministic PRNG (mulberry32), so every run gives the same file. */
function createRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Partials as [harmonic number, relative amplitude, phase in degrees], measured on the 60 Hz grid, partials quieter
// than -55 dB below the strongest one left out.
const PARTIALS_LEFT = [
  [1, 0.0238, -54], [2, 0.0143, -49], [3, 0.0213, -79], [4, 0.0752, 20], [5, 0.0136, -83],
  [6, 0.0424, -79], [7, 0.0075, 98], [8, 0.3335, -129], [9, 0.0730, 106], [10, 0.3829, 166],
  [11, 0.0356, 179], [12, 0.1867, -152], [13, 0.1579, -15], [14, 1.0000, 112], [15, 0.0182, 0],
  [16, 0.2667, 33], [17, 0.0149, 53], [18, 0.9116, -4], [19, 0.0144, 52], [20, 0.0894, 127],
  [21, 0.0547, 162], [22, 0.0604, -8], [23, 0.0035, 133], [24, 0.0419, -23], [25, 0.0055, 48],
  [26, 0.0100, -113], [27, 0.0135, 164], [28, 0.0723, 39], [29, 0.0075, -37], [30, 0.0322, 66],
  [31, 0.0175, 117], [32, 0.1942, -42], [33, 0.0194, 0], [34, 0.0804, -28], [35, 0.0093, 143],
  [36, 0.0386, -114], [37, 0.0078, 151], [38, 0.0838, 108], [39, 0.0070, -24], [40, 0.0602, -79],
  [43, 0.0022, -164], [44, 0.0561, -14], [45, 0.0102, 57], [46, 0.0298, 23], [47, 0.0060, 73],
  [48, 0.0554, 55], [49, 0.0052, 121], [50, 0.0273, -118], [51, 0.0041, -65], [52, 0.0743, -166],
  [53, 0.0098, 52], [54, 0.0752, 137], [55, 0.0047, 108], [56, 0.0058, 152], [57, 0.0022, -25],
  [58, 0.0255, -178], [59, 0.0049, 138], [60, 0.0563, -25], [61, 0.0066, -170], [62, 0.0342, 0],
  [63, 0.0032, -53], [64, 0.0697, 158], [66, 0.0417, 44], [67, 0.0040, 138], [68, 0.0294, 9],
  [71, 0.0025, 160], [72, 0.0128, 62], [74, 0.0119, -142], [75, 0.0029, 127], [76, 0.0074, 3],
  [78, 0.0087, 177], [80, 0.0100, 140], [82, 0.0083, 124], [83, 0.0055, -82], [84, 0.0170, 53],
  [86, 0.0246, 5], [88, 0.0066, -117], [90, 0.0561, 6], [91, 0.0120, 2], [92, 0.0278, 171],
  [93, 0.0071, 103], [94, 0.0255, 172], [95, 0.0065, -23], [96, 0.0412, -30], [97, 0.0019, -11],
  [98, 0.0199, 11], [99, 0.0030, -13], [100, 0.0324, -111], [101, 0.0069, -25], [102, 0.0093, -47],
  [103, 0.0073, -100], [104, 0.0319, -70], [105, 0.0027, 48], [106, 0.0337, 122], [108, 0.0367, 8],
  [109, 0.0048, -87], [110, 0.0158, 0], [111, 0.0032, -13], [112, 0.0060, -69], [114, 0.0089, 17],
  [116, 0.0218, 86], [117, 0.0023, -60], [118, 0.0157, -111], [119, 0.0029, -13], [120, 0.0071, 49],
  [122, 0.0168, 34], [123, 0.0052, 72], [124, 0.0247, 95], [125, 0.0036, -136], [126, 0.0098, -171],
  [127, 0.0018, -71], [128, 0.0081, 34], [129, 0.0041, -160], [130, 0.0121, 73], [131, 0.0033, -142],
  [132, 0.0354, 140], [133, 0.0019, 19], [134, 0.0134, 113], [136, 0.0179, 64], [138, 0.0075, -129],
  [140, 0.0053, 76], [142, 0.0157, 115], [143, 0.0035, 155], [144, 0.0032, -164], [145, 0.0024, 70],
  [146, 0.0108, -123], [147, 0.0035, 137], [148, 0.0193, -134], [149, 0.0042, 149], [150, 0.0218, -9],
  [152, 0.0149, -129], [154, 0.0036, 63], [156, 0.0034, -77], [157, 0.0024, -110], [160, 0.0057, 28],
  [162, 0.0092, -164], [164, 0.0053, 102], [166, 0.0166, -98], [167, 0.0025, 142], [168, 0.0052, 51],
  [170, 0.0028, -96], [172, 0.0039, 130], [174, 0.0053, -41], [176, 0.0035, -164], [178, 0.0052, -60],
  [180, 0.0053, 4], [182, 0.0050, 100], [183, 0.0022, -92], [184, 0.0023, 105], [186, 0.0036, 3],
  [188, 0.0045, 32], [192, 0.0040, -21], [194, 0.0024, -16], [196, 0.0067, -34], [198, 0.0021, -123],
  [200, 0.0054, 129], [202, 0.0030, 66], [258, 0.0022, 140],
];
const PARTIALS_RIGHT = [
  [1, 0.0157, -58], [2, 0.0120, -103], [3, 0.0098, -115], [4, 0.0478, -38], [5, 0.0203, -96],
  [6, 0.0595, -93], [7, 0.0038, -127], [8, 0.2768, -163], [9, 0.0071, -32], [10, 1.0000, 166],
  [11, 0.1076, 123], [12, 0.7285, -126], [13, 0.0643, -153], [14, 0.6603, -65], [15, 0.0304, -78],
  [16, 0.1402, 74], [17, 0.0044, 174], [18, 0.3736, -74], [19, 0.0433, -53], [20, 0.1520, 169],
  [21, 0.0389, 160], [22, 0.0372, -151], [23, 0.0104, 1], [24, 0.0319, -92], [25, 0.0048, -126],
  [26, 0.0140, 85], [27, 0.0158, 166], [28, 0.0697, -104], [29, 0.0064, -93], [30, 0.0135, -95],
  [31, 0.0229, -97], [32, 0.0609, -37], [33, 0.0056, 63], [34, 0.0357, -12], [35, 0.0035, 117],
  [36, 0.0988, 13], [37, 0.0097, -145], [38, 0.0689, 65], [39, 0.0042, -168], [40, 0.0413, -133],
  [41, 0.0072, -25], [42, 0.0233, -34], [43, 0.0027, -178], [44, 0.0300, -101], [45, 0.0037, -149],
  [46, 0.0339, -87], [47, 0.0048, -108], [48, 0.0447, -20], [49, 0.0048, -134], [50, 0.0822, -47],
  [51, 0.0087, 120], [52, 0.0481, 79], [54, 0.0691, -71], [55, 0.0068, -81], [56, 0.0230, -67],
  [57, 0.0030, 101], [58, 0.0124, -100], [59, 0.0076, 14], [60, 0.0571, -114], [61, 0.0076, 33],
  [62, 0.0122, -86], [63, 0.0030, -138], [64, 0.0392, 148], [66, 0.0134, -14], [67, 0.0040, 147],
  [68, 0.0117, 142], [69, 0.0025, 150], [70, 0.0053, 29], [71, 0.0018, 151], [72, 0.0149, -144],
  [74, 0.0219, 44], [75, 0.0029, -49], [76, 0.0083, -137], [77, 0.0019, 2], [78, 0.0106, 135],
  [80, 0.0130, -62], [82, 0.0174, 31], [83, 0.0032, 104], [84, 0.0346, 112], [85, 0.0027, 38],
  [86, 0.0178, 133], [88, 0.0204, 103], [90, 0.0536, -25], [91, 0.0026, -70], [92, 0.0234, -14],
  [93, 0.0080, -62], [94, 0.0249, -148], [95, 0.0028, 40], [96, 0.0314, 4], [97, 0.0025, -36],
  [98, 0.0335, 61], [99, 0.0031, -165], [100, 0.0155, 167], [102, 0.0057, -2], [104, 0.0185, -40],
  [105, 0.0023, 45], [106, 0.0218, 120], [107, 0.0020, -77], [108, 0.0267, 3], [109, 0.0018, -98],
  [110, 0.0160, 20], [111, 0.0021, -7], [112, 0.0033, -43], [114, 0.0055, 23], [115, 0.0021, 60],
  [116, 0.0144, 90], [117, 0.0025, -52], [118, 0.0155, -127], [119, 0.0033, -7], [120, 0.0057, 26],
  [122, 0.0155, 40], [123, 0.0060, 83], [124, 0.0303, 106], [125, 0.0053, -133], [126, 0.0169, 126],
  [128, 0.0026, 72], [130, 0.0069, 18], [132, 0.0040, -148], [134, 0.0076, 35], [136, 0.0026, 21],
  [138, 0.0035, -103], [140, 0.0047, 107], [142, 0.0161, 102], [143, 0.0031, 164], [144, 0.0046, -126],
  [145, 0.0021, 53], [146, 0.0132, -110], [147, 0.0031, 142], [148, 0.0190, -135], [149, 0.0051, 150],
  [150, 0.0277, -9], [152, 0.0192, -128], [154, 0.0045, 61], [156, 0.0046, -76], [157, 0.0033, -105],
  [160, 0.0070, 26], [162, 0.0093, -155], [164, 0.0057, 70], [166, 0.0108, -94], [168, 0.0054, 37],
  [172, 0.0033, 146], [178, 0.0019, 156], [182, 0.0030, -72], [184, 0.0025, 2], [186, 0.0023, 12],
  [188, 0.0052, 27], [192, 0.0048, -18], [194, 0.0025, 14], [196, 0.0067, -35], [198, 0.0021, -124],
  [200, 0.0048, 131], [202, 0.0028, 64],
];

/** One channel of the dry buzzer: all partials with fixed phases and the fade envelope, silent after `durationS`. */
function renderDry(partials, durationS, sampleCount) {
  const samples = new Float64Array(sampleCount);
  for (const [h, amp, phaseDeg] of partials) {
    const omega = (2 * Math.PI * FUNDAMENTAL_HZ * h) / SAMPLE_RATE;
    const phase = (phaseDeg * Math.PI) / 180;
    for (let i = 0; i < sampleCount; i++) {
      const t = i / SAMPLE_RATE;
      const envelope = Math.max(0, Math.min(1, t / FADE_IN_S, (durationS - t) / FADE_OUT_S));
      if (envelope > 0) {
        samples[i] += amp * envelope * Math.cos(omega * i - phase);
      }
    }
  }
  return samples;
}

/** Reverb of the end of the buzzer: only the last REVERB_INPUT_S (faded in smoothly) feed the impulse response. */
function renderWet(dry, durationS, seed) {
  const input = new Float64Array(dry.length);
  const rampStart = durationS - REVERB_INPUT_S;
  const rampLength = REVERB_INPUT_S - FADE_OUT_S;
  for (let i = 0; i < dry.length; i++) {
    const w = Math.min(1, Math.max(0, (i / SAMPLE_RATE - rampStart) / rampLength));
    input[i] = dry[i] * w * w * (3 - 2 * w);
  }
  return convolve(input, createImpulseResponse(seed));
}

/** Steady-state RMS of a sum of sinusoids: sqrt(sum(amp^2) / 2), independent of the duration. */
function steadyRms(partials) {
  return Math.sqrt(partials.reduce((sum, [, amp]) => sum + amp * amp, 0) / 2);
}

function render(durationS, tailS) {
  const totalS = durationS + tailS;
  const sampleCount = Math.round(totalS * SAMPLE_RATE);
  const channels = [PARTIALS_LEFT, PARTIALS_RIGHT];
  const steady = Math.sqrt((steadyRms(PARTIALS_LEFT) ** 2 + steadyRms(PARTIALS_RIGHT) ** 2) / 2);
  const gain = TARGET_RMS / steady;
  const dry = channels.map((partials) => renderDry(partials, durationS, sampleCount));
  let wet = null;
  let wetGain = 0;
  if (tailS > 0) {
    wet = dry.map((samples, c) => renderWet(samples, durationS, REVERB_SEEDS[c]));
    // scale the reverb so that right after the buzzer stopped it is REVERB_LEVEL_DB below the steady buzzer
    const from = Math.round(durationS * SAMPLE_RATE);
    const to = Math.min(sampleCount, Math.round((durationS + 0.05) * SAMPLE_RATE));
    let sum = 0;
    for (const samples of wet) {
      for (let i = from; i < to; i++) {
        sum += samples[i] * samples[i];
      }
    }
    wetGain = (10 ** (REVERB_LEVEL_DB / 20) * steady) / Math.sqrt(sum / (2 * (to - from)));
  }
  return dry.map((samples, c) => {
    const out = new Int16Array(sampleCount);
    for (let i = 0; i < sampleCount; i++) {
      let v = samples[i];
      if (wet) {
        v += wetGain * wet[c][i];
        v *= Math.min(1, (totalS - i / SAMPLE_RATE) / END_FADE_S);
      }
      out[i] = Math.round(Math.max(-1, Math.min(1, v * gain)) * 32767);
    }
    return out;
  });
}

function toWav([left, right]) {
  const n = left.length;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 4, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(left[i], 44 + i * 4);
    buf.writeInt16LE(right[i], 46 + i * 4);
  }
  return buf;
}

function toMp3([left, right]) {
  const encoder = new Mp3Encoder(2, SAMPLE_RATE, BITRATE_KBPS);
  const chunks = [];
  const frame = 1152;
  for (let i = 0; i < left.length; i += frame) {
    const chunk = encoder.encodeBuffer(left.subarray(i, i + frame), right.subarray(i, i + frame));
    if (chunk.length > 0) {
      chunks.push(Buffer.from(chunk));
    }
  }
  chunks.push(Buffer.from(encoder.flush()));
  return Buffer.concat(chunks);
}

const root = join(import.meta.dirname, '..');
const { values } = parseArgs({
  options: {
    duration: { type: 'string', default: '2.5' },
    tail: { type: 'string', default: '0.6' },
    out: { type: 'string', default: join(root, 'app', 'client', 'public', 'audio', 'buzzer_neu.mp3') },
  },
});
const duration = Number(values.duration);
if (!(duration > 0)) {
  console.error(`Invalid --duration: ${values.duration}`);
  process.exit(1);
}
const tail = Number(values.tail);
if (!(tail >= 0)) {
  console.error(`Invalid --tail: ${values.tail}`);
  process.exit(1);
}
const out = resolve(values.out);
const channels = render(duration, tail);
const data = out.toLowerCase().endsWith('.wav') ? toWav(channels) : toMp3(channels);
writeFileSync(out, data);
console.log(`${out}: ${duration} s + ${tail} s reverb, ${data.length} bytes`);
