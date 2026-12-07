import { ACTIONS } from '../../shared/actions.js';
import { safeFileName } from '../../shared/filenames.js';

// Converting images before they are uploaded: format, name and size they are stored with (pure functions, tested in
// images.test.js) and the conversion in the browser (scaleImage: canvas, DOMParser, createImageBitmap).

/** Maximum width/height in px of uploaded images, per upload action. */
export const UPLOAD_IMAGE_SIZE = {
  [ACTIONS.UPLOAD.LOGO]: 256,
  [ACTIONS.UPLOAD.SPONSOR.ADD]: 1000,
  [ACTIONS.UPLOAD.BACKGROUND]: 1920,
};

export const UPLOAD_IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif', 'svg'];
export const UPLOAD_IMAGE_ACCEPT = UPLOAD_IMAGE_EXTENSIONS.map((e) => '.' + e).join(', ');
const STORED_IMAGE_TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };

/**
 * Name and format an uploaded image is stored as: png / jpg / jpeg / webp keep theirs, gif / bmp / avif / svg become
 * PNG (keeps transparency; an animated GIF keeps its first frame). SVG is rendered (`vector`), never stored as it is: a
 * script in an SVG served by the scoreboard could connect to its WebSocket.
 *
 * @param {string} name original file name
 * @returns {{ filename: string, type: string, vector: boolean } | null} null for unsupported formats or unusable names
 */
export function getUploadImageTarget(name) {
  const filename = safeFileName(name);
  const extension = filename.includes('.') ? filename.split('.').pop().toLowerCase() : '';
  if (!filename || !UPLOAD_IMAGE_EXTENSIONS.includes(extension)) {
    return null;
  }
  if (STORED_IMAGE_TYPES[extension]) {
    return { filename, type: STORED_IMAGE_TYPES[extension], vector: false };
  }
  return { filename: filename.slice(0, -extension.length) + 'png', type: 'image/png', vector: extension === 'svg' };
}

/**
 * Size that fits into maxSize x maxSize with the aspect ratio kept. Pixel images are never enlarged; vector images
 * (SVG) are always drawn at maxSize, so they are sharp.
 *
 * @returns {{ width: number, height: number }} at least 1 x 1
 */
export function getScaledSize(width, height, maxSize, vector = false) {
  const ratio = maxSize / Math.max(width, height);
  const scale = vector ? ratio : Math.min(1, ratio);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/**
 * Intrinsic size of an SVG from its `width` / `height` / `viewBox` attributes: absolute width and height win (units
 * other than px count as px, only the aspect ratio matters), else the viewBox (with one of width / height: the other
 * from the viewBox's aspect ratio), else the browser default 300 x 150.
 *
 * @param {string | null} width
 * @param {string | null} height
 * @param {string | null} viewBox
 * @returns {{ width: number, height: number }}
 */
export function getSvgSize(width, height, viewBox) {
  const length = (value) => {
    const number = parseFloat(value);
    return value && !String(value).trim().endsWith('%') && number > 0 ? number : null;
  };
  const w = length(width);
  const h = length(height);
  if (w && h) {
    return { width: w, height: h };
  }

  const box = String(viewBox ?? '')
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const boxRatio = box.length === 4 && box[2] > 0 && box[3] > 0 ? box[2] / box[3] : null;
  if (boxRatio) {
    if (w) {
      return { width: w, height: w / boxRatio };
    }
    if (h) {
      return { width: h * boxRatio, height: h };
    }
    return { width: box[2], height: box[3] };
  }

  return { width: w ?? 300, height: h ?? 150 };
}

/**
 * Renders an SVG file at the given size (sets width / height on the root element, so it is drawn sharp instead of
 * scaled up). Loaded as an <img>, so scripts in it never run.
 */
async function loadSvgImage(file, maxSize) {
  const svg = new DOMParser().parseFromString(await file.text(), 'image/svg+xml').documentElement;
  if (svg.nodeName !== 'svg') {
    throw new Error('Invalid SVG: ' + file.name);
  }
  const size = getSvgSize(svg.getAttribute('width'), svg.getAttribute('height'), svg.getAttribute('viewBox'));
  const { width, height } = getScaledSize(size.width, size.height, maxSize, true);
  if (!svg.hasAttribute('viewBox')) {
    svg.setAttribute('viewBox', `0 0 ${size.width} ${size.height}`);
  }
  svg.setAttribute('width', width);
  svg.setAttribute('height', height);
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }));
  try {
    const image = new Image(width, height);
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Scales an image so that it fits into maxSize x maxSize (see getScaledSize) and converts it to the format it is stored
 * as (see getUploadImageTarget).
 *
 * @param {File} file
 * @param {number} maxSize
 * @returns {Promise<{ dataUrl: string, filename: string }>} filename: the name to store it under
 * @throws {Error} unsupported format or the browser cannot decode the file (e.g. HEIC in Chrome)
 */
export async function scaleImage(file, maxSize) {
  const target = getUploadImageTarget(file.name);
  if (!target) {
    throw new Error('Unsupported image type: ' + file.name);
  }

  const image = target.vector ? await loadSvgImage(file, maxSize) : await createImageBitmap(file);
  const { width, height } = getScaledSize(image.width, image.height, maxSize, target.vector);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, width, height);
  image.close?.();
  return { dataUrl: canvas.toDataURL(target.type, 0.9), filename: target.filename };
}
