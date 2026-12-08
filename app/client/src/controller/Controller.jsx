import { createEffect, createSignal, For, Index, on, Show } from 'solid-js';
import * as m from '../main';
import * as g from '../gametime';
import * as c from '../clocklogic';
import { NumberInputDialog, openNumberInputDialog } from '../components/NumberInputDialog';
import { GameClockDialog, openGameClockTimeDialog } from '../components/GameClockDialog';
import { AlertDialog, openAlertDialog } from '../components/AlertDialog';
import { DisplaySettingsDialog, openDisplaySettingsDialog } from '../components/DisplaySettingsDialog';
import { ControllerSettingsDialog, openControllerSettingsDialog } from '../components/ControllerSettingsDialog';
import { TeamSettingsDialog, openTeamSettingsDialog } from '../components/TeamSettingsDialog';
import { openPeriodSelectDialog, PeriodSelectDialog } from '../components/PeriodSelectDialog';
import { ConfirmDialog, DANGER_DIALOG_STYLE, openConfirmDialog } from '../components/ConfirmDialog';
import { GameSettingsDialog, openGameSettingsDialog } from '../components/GameSettingsDialog';
import { openSoundboardSettingsDialog, SoundboardSettingsDialog } from '../components/SoundboardSettingsDialog';
import { MetaProvider, Title } from '@solidjs/meta';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { NonFocusableButton } from '../components/NonFocusableButton';
import { TeamLogo } from '../components/TeamLogo';
import { fileSrc, updateUploadVersions } from '../uploadVersions';
import { dropFiles, preventFileDropNavigation } from '../dropFiles';
import ReconnectingWebSocket from 'reconnecting-websocket';
import { getUploadImageTarget, scaleImage, UPLOAD_IMAGE_ACCEPT, UPLOAD_IMAGE_SIZE } from '../images';
import {
  addUploadedFiles,
  createUploadTracker,
  getOverwriteQuestion,
  getOverwrites,
  MAX_SOUND_FILE_SIZE,
  readFileAsDataUrl,
} from '../uploads';

export function Controller() {
  // absichtlich auf localhost, da nur auf ausführendem Laptop Zugriff sein soll
  const webSocketServerUrl = `ws://${window.location.hostname}:8080`;
  var websocket = new ReconnectingWebSocket(webSocketServerUrl);
  // waits for the server's answer to each upload (UPLOAD.RESULT)
  const uploadTracker = createUploadTracker();

  let main, gameClockDisplay, timeoutClockDisplay, startStopTimer, uploadLogoInput, uploadSponsorInput;

  // home name/logo/color: persistent defaults (config.json); away name/logo/color: per game (daily DB)
  let [homeName, setHomeName] = createSignal(m.DEFAULT_HOME_NAME);
  let [homePoints, setHomePoints] = createSignal(0);
  let [homeFouls, setHomeFouls] = createSignal(0);
  let [homeTOL, setHomeTOL] = createSignal(2);
  // logos: file name in logos/, null = none (basketball SVG, see TeamLogo)
  let [homeLogo, setHomeLogo] = createSignal(null);
  let [awayName, setAwayName] = createSignal(m.DEFAULT_AWAY_NAME);
  let [awayPoints, setAwayPoints] = createSignal(0);
  let [awayFouls, setAwayFouls] = createSignal(0);
  let [awayTOL, setAwayTOL] = createSignal(2);
  let [awayLogo, setAwayLogo] = createSignal(null);

  let [gameClockTime, setGameClockTime] = createSignal({
    timer: m.minutes(15),
    action: m.ACTIONS.TIME.GAMECLOCK.SET,
  });
  let gameClockIntervall = null;
  let [gameClockRunning, setGameClockRunning] = createSignal(false);
  /**
   * Every change of the game clock interval must go through here, so the border (green = running, neutral = stopped)
   * and the play/pause symbol always match the clock.
   */
  function setGameClockIntervall(intervall) {
    gameClockIntervall = intervall;
    setGameClockRunning(!!intervall);
  }
  let [period, setPeriod] = createSignal(0);
  let [posessionArrow, setPosessionArrow] = createSignal(null);
  // CONFIG.DISPLAY_MIRRORED (config.json): display oriented the other way round than the controller
  let [displayMirrored, setDisplayMirrored] = createSignal(false);
  // CONFIG.CONTROLLER_SWAPPED (config.json): away team on the left of the controller (the display follows)
  let [controllerSwapped, setControllerSwapped] = createSignal(false);
  let [timeoutClockTime, setTimeoutClockTime] = createSignal({
    timer: 0,
    action: m.ACTIONS.TIME.TIMEOUT.SET,
  });
  let timeoutClockIntervall = null;
  let [isCurrentlyPause, setIsCurrentlyPause] = createSignal(true);
  let [gameSettings, setGameSettings] = createSignal(g.DEFAULT_SETTINGS, {
    equals: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  });

  let [sponsorsList, setSponsorsList] = createSignal([]);
  let [displayedSponsorsPage, setDisplayedSponsorsPage] = createSignal(1);
  let [sponsorsLoading, setSponsorsLoading] = createSignal(false);
  let [sponsorOfTheDay, setSponsorOfTheDay] = createSignal(null);
  let [sponsorsPlaying, setSponsorsPlaying] = createSignal(false);
  let [availableLogos, setAvailableLogos] = createSignal([]);
  let [availableBackgrounds, setAvailableBackgrounds] = createSignal([]);
  let [background, setBackground] = createSignal('');
  let [defaultBackground, setDefaultBackground] = createSignal(null);
  // text color of /view and /stream (config.json)
  let [textColor, setTextColor] = createSignal(m.DEFAULT_DISPLAY_TEXT_COLOR);
  // Controller-only colors (the uploaded background and text color are for /view and /stream); stored per browser.
  let [controllerBackgroundColor, setControllerBackgroundColor] = createSignal(m.DEFAULT_CONTROLLER_COLORS.background);
  let [controllerTextColor, setControllerTextColor] = createSignal(m.DEFAULT_CONTROLLER_COLORS.text);
  // team color accents (stripes): home in config.json, away per game (daily DB)
  let [homeColor, setHomeColor] = createSignal(m.DEFAULT_HOME_COLOR);
  let [awayColor, setAwayColor] = createSignal(m.DEFAULT_AWAY_COLOR);
  // CONFIG.SOUNDBOARD (config.json): 6 buttons { name, sound }, sounds in uploads/sounds/
  let [soundboard, setSoundboard] = createSignal(m.emptySoundboard(), {
    equals: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  });
  let [availableSounds, setAvailableSounds] = createSignal([]);
  // indexes of the soundboard buttons whose sound is playing
  let [playingSounds, setPlayingSounds] = createSignal([]);

  var buzzerShort = new Audio('/audio/buzzer_short.mp3');
  var buzzerMid = new Audio('/audio/buzzer_mid.mp3');
  var buzzerLong = new Audio('/audio/buzzer_long.mp3');
  // soundboard: one Audio per button, recreated when its sound changes (see soundboardAudio)
  const soundboardAudios = [];

  createEffects();
  websocket.onopen = () => init();

  function init() {
    m.readValue(websocket, m.READ_ACTIONS.SETTINGS.GAMETIME);
    m.readValue(websocket, m.READ_ACTIONS.TIME.PERIOD);
    m.readValue(websocket, m.READ_ACTIONS.TIME.GAMECLOCK);
    m.readValue(websocket, m.READ_ACTIONS.TIME.IS_PAUSE);

    m.readValue(websocket, m.READ_ACTIONS.CONFIG.HOME_NAME);
    m.readValue(websocket, m.READ_ACTIONS.AWAY.NAME);

    m.readValue(websocket, m.READ_ACTIONS.HOME.POINTS);
    m.readValue(websocket, m.READ_ACTIONS.AWAY.POINTS);

    m.readValue(websocket, m.READ_ACTIONS.HOME.FOULS);
    m.readValue(websocket, m.READ_ACTIONS.AWAY.FOULS);

    m.readValue(websocket, m.READ_ACTIONS.HOME.TOL);
    m.readValue(websocket, m.READ_ACTIONS.AWAY.TOL);

    m.readValue(websocket, m.READ_ACTIONS.UPLOAD.VERSIONS);
    m.readValue(websocket, m.READ_ACTIONS.UPLOAD.AVAILABLE_LOGOS);
    m.readValue(websocket, m.READ_ACTIONS.CONFIG.HOME_LOGO);
    m.readValue(websocket, m.READ_ACTIONS.AWAY.LOGO);
    m.readValue(websocket, m.READ_ACTIONS.CONFIG.HOME_COLOR);
    m.readValue(websocket, m.READ_ACTIONS.AWAY.COLOR);

    m.readValue(websocket, m.READ_ACTIONS.UPLOAD.AVAILABLE_SPONSORS);
    m.readValue(websocket, m.READ_ACTIONS.UPLOAD.AVAILABLE_BACKGROUNDS);
    m.readValue(websocket, m.READ_ACTIONS.DISPLAY.BACKGROUND);
    m.readValue(websocket, m.READ_ACTIONS.CONFIG.DISPLAY_MIRRORED);
    m.readValue(websocket, m.READ_ACTIONS.CONFIG.CONTROLLER_SWAPPED);
    m.readValue(websocket, m.READ_ACTIONS.CONFIG.DEFAULT_BACKGROUND);
    m.readValue(websocket, m.READ_ACTIONS.CONFIG.DISPLAY_TEXT_COLOR);
    m.readValue(websocket, m.READ_ACTIONS.CONFIG.CONTROLLER_BACKGROUND_COLOR);
    m.readValue(websocket, m.READ_ACTIONS.CONFIG.CONTROLLER_TEXT_COLOR);
    m.readValue(websocket, m.READ_ACTIONS.DISPLAY.SPONSOR_OF_THE_DAY);

    m.readValue(websocket, m.READ_ACTIONS.POSESSION_ARROW);

    m.readValue(websocket, m.READ_ACTIONS.CONFIG.SOUNDBOARD);
    m.readValue(websocket, m.READ_ACTIONS.UPLOAD.AVAILABLE_SOUNDS);

    keypressListener();
    preventFileDropNavigation();
  }

  websocket.onmessage = (event) => {
    var { action, value, time } = JSON.parse(event.data);

    switch (action) {
      case m.ACTIONS.UPLOAD.VERSIONS:
        updateUploadVersions(value);
        break;
      case m.ACTIONS.UPLOAD.RESULT:
        uploadTracker.handleResult(value);
        break;
      case m.ACTIONS.CONFIG.HOME_NAME:
        setHomeName(value || m.DEFAULT_HOME_NAME);
        break;
      case m.ACTIONS.AWAY.NAME:
        setAwayName(value || m.DEFAULT_AWAY_NAME);
        break;
      case m.ACTIONS.HOME.POINTS:
        setHomePoints(Number(value));
        break;
      case m.ACTIONS.AWAY.POINTS:
        setAwayPoints(Number(value));
        break;
      case m.ACTIONS.HOME.FOULS:
        setHomeFouls(Number(value));
        break;
      case m.ACTIONS.AWAY.FOULS:
        setAwayFouls(Number(value));
        break;
      case m.ACTIONS.HOME.TOL:
        setHomeTOL(Number(value));
        break;
      case m.ACTIONS.AWAY.TOL:
        setAwayTOL(Number(value));
        break;
      // Received from the server (READ reply on load, or another controller). Only the local clock follows; nothing is
      // sent back (no action), otherwise two open controllers would bounce START to each other endlessly and a
      // pause would be overridden at once.
      case m.ACTIONS.TIME.GAMECLOCK.SET:
      case m.ACTIONS.TIME.GAMECLOCK.PAUSE:
      case m.GAMETIME_DB_KEY:
        if (gameClockIntervall) {
          setGameClockIntervall(clearInterval(gameClockIntervall));
        }
        setGameClockTime({ timer: value });
        break;
      case m.ACTIONS.TIME.GAMECLOCK.START:
        var newTimer = m.getNewTimerToStart(value, time);
        setGameClockTime({ timer: newTimer });
        if (!gameClockIntervall && newTimer !== 0) {
          setGameClockIntervall(setInterval(gameClockTick, 100));
        }
        break;
      case m.ACTIONS.TIME.IS_PAUSE:
        setIsCurrentlyPause(value);
        break;
      case m.ACTIONS.TIME.TIMEOUT.SET:
      case m.ACTIONS.TIME.TIMEOUT.PAUSE:
      case m.ACTIONS.TIME.TIMEOUT.START:
        break;
      case m.ACTIONS.TIME.PERIOD:
        setPeriod(Number(value));
        break;
      case m.ACTIONS.SETTINGS.GAMETIME:
        setGameSettings(g.parseSettings(value));
        break;
      case m.ACTIONS.CONFIG.HOME_LOGO:
        setHomeLogo(m.normalizeLogo(value));
        break;
      case m.ACTIONS.AWAY.LOGO:
        setAwayLogo(m.normalizeLogo(value));
        break;
      case m.ACTIONS.CONFIG.HOME_COLOR:
        setHomeColor(value);
        break;
      case m.ACTIONS.AWAY.COLOR:
        // null = not set yet today
        setAwayColor(/^#[0-9a-f]{6}$/i.test(value ?? '') ? value : m.DEFAULT_AWAY_COLOR);
        break;
      case m.READ_ACTIONS.UPLOAD.AVAILABLE_LOGOS:
        setAvailableLogos(value);
        break;
      case m.READ_ACTIONS.UPLOAD.AVAILABLE_SPONSORS:
        if (sponsorsList().length < value.length) {
          setSponsorsList([...sponsorsList(), ...value.filter((s) => !sponsorsList().includes(s))]);
        }
        if (sponsorsList().length > value.length) {
          setSponsorsList(sponsorsList().filter((s) => value.includes(s)));
        }
        break;
      case m.ACTIONS.CONFIG.DEFAULT_BACKGROUND:
        setDefaultBackground(value || null);
        break;
      case m.READ_ACTIONS.UPLOAD.AVAILABLE_BACKGROUNDS:
        setAvailableBackgrounds(value);
        break;
      case m.ACTIONS.DISPLAY.BACKGROUND:
        setBackground(value ?? '');
        break;
      case m.ACTIONS.CONFIG.DISPLAY_MIRRORED:
        setDisplayMirrored(value === true);
        break;
      case m.ACTIONS.CONFIG.CONTROLLER_SWAPPED:
        setControllerSwapped(value === true);
        break;
      case m.ACTIONS.CONFIG.DISPLAY_TEXT_COLOR:
        setTextColor(value);
        break;
      case m.ACTIONS.CONFIG.CONTROLLER_BACKGROUND_COLOR:
        setControllerBackgroundColor(value);
        break;
      case m.ACTIONS.CONFIG.CONTROLLER_TEXT_COLOR:
        setControllerTextColor(value);
        break;
      case m.ACTIONS.DISPLAY.SPONSOR_OF_THE_DAY:
        setSponsorOfTheDay(value);
        break;
      case m.ACTIONS.POSESSION_ARROW:
        setPosessionArrow(value);
        break;
      case m.ACTIONS.CONFIG.SOUNDBOARD:
        setSoundboard(m.normalizeSoundboard(value));
        break;
      case m.READ_ACTIONS.UPLOAD.AVAILABLE_SOUNDS:
        setAvailableSounds(value);
        break;
    }
  };

  function createEffects() {
    createEffect(() => {
      var running = gameClockRunning();
      main.classList.toggle('clock-running', running);
      main.classList.toggle('clock-stopped', !running);
    });

    createEffect(
      on(
        gameClockTime,
        (v) => {
          if (v.action) {
            sendTime(v.timer, v.action);
          }
        },
        { defer: true },
      ),
    );

    createEffect(
      on(
        timeoutClockTime,
        (v) => {
          if (v.action) {
            sendTime(v.timer, v.action);
          }
        },
        { defer: true },
      ),
    );

    createEffect(on(period, (v) => sendValue(m.ACTIONS.TIME.PERIOD, v), { defer: true }));
    createEffect(on(gameSettings, (v) => sendValue(m.ACTIONS.SETTINGS.GAMETIME, JSON.stringify(v)), { defer: true }));
    createEffect(on(isCurrentlyPause, (v) => sendValue(m.ACTIONS.TIME.IS_PAUSE, v), { defer: true }));

    createEffect(on(homeName, (v) => sendValue(m.ACTIONS.CONFIG.HOME_NAME, v), { defer: true }));
    createEffect(on(awayName, (v) => sendValue(m.ACTIONS.AWAY.NAME, v), { defer: true }));

    createEffect(on(homePoints, (v) => sendValue(m.ACTIONS.HOME.POINTS, v), { defer: true }));
    createEffect(on(awayPoints, (v) => sendValue(m.ACTIONS.AWAY.POINTS, v), { defer: true }));

    createEffect(on(homeFouls, (v) => sendValue(m.ACTIONS.HOME.FOULS, v), { defer: true }));
    createEffect(on(awayFouls, (v) => sendValue(m.ACTIONS.AWAY.FOULS, v), { defer: true }));

    // no logo = '' on the wire (null would be stored as 'null' in the DB)
    createEffect(on(homeLogo, (v) => sendValue(m.ACTIONS.CONFIG.HOME_LOGO, v || ''), { defer: true }));
    createEffect(on(awayLogo, (v) => sendValue(m.ACTIONS.AWAY.LOGO, v || ''), { defer: true }));
    createEffect(on(background, (v) => sendValue(m.ACTIONS.DISPLAY.BACKGROUND, v), { defer: true }));
    createEffect(on(textColor, (v) => sendValue(m.ACTIONS.CONFIG.DISPLAY_TEXT_COLOR, v), { defer: true }));
    createEffect(on(displayMirrored, (v) => sendValue(m.ACTIONS.CONFIG.DISPLAY_MIRRORED, v), { defer: true }));
    createEffect(on(controllerSwapped, (v) => sendValue(m.ACTIONS.CONFIG.CONTROLLER_SWAPPED, v), { defer: true }));
    createEffect(
      on(defaultBackground, (v) => sendValue(m.ACTIONS.CONFIG.DEFAULT_BACKGROUND, v ?? ''), { defer: true }),
    );
    createEffect(
      on(controllerBackgroundColor, (v) => sendValue(m.ACTIONS.CONFIG.CONTROLLER_BACKGROUND_COLOR, v), { defer: true }),
    );
    createEffect(on(controllerTextColor, (v) => sendValue(m.ACTIONS.CONFIG.CONTROLLER_TEXT_COLOR, v), { defer: true }));
    createEffect(on(homeColor, (v) => sendValue(m.ACTIONS.CONFIG.HOME_COLOR, v), { defer: true }));
    createEffect(on(awayColor, (v) => sendValue(m.ACTIONS.AWAY.COLOR, v), { defer: true }));
    createEffect(
      on(sponsorOfTheDay, (v) => sendValue(m.ACTIONS.DISPLAY.SPONSOR_OF_THE_DAY, v), {
        defer: true,
      }),
    );

    createEffect(on(homeTOL, (v) => sendValue(m.ACTIONS.HOME.TOL, v), { defer: true }));
    createEffect(on(awayTOL, (v) => sendValue(m.ACTIONS.AWAY.TOL, v), { defer: true }));

    createEffect(on(posessionArrow, (v) => sendValue(m.ACTIONS.POSESSION_ARROW, v), { defer: true }));

    createEffect(on(soundboard, (v) => sendValue(m.ACTIONS.CONFIG.SOUNDBOARD, v), { defer: true }));
  }

  /**
   * Sends a file and waits for the server's UPLOAD.RESULT (server/uploads.js).
   *
   * @returns {Promise<boolean>} true once the server stored it; false if it failed or did not answer in time
   */
  function sendUpload(action, filename, dataUrl) {
    const stored = uploadTracker.wait(action, filename);
    m.sendValue(websocket, { action, value: dataUrl, filename });
    return stored;
  }

  /**
   * Asks before files would overwrite existing ones (same stored name, see getOverwrites): ERSETZEN uploads all files,
   * ÜBERSPRINGEN only the new ones (ABBRECHEN if there are none), Escape none. Without overwrites: uploads right away.
   *
   * @param {File[]} files
   * @param {(string | null)[]} filenames stored name per file
   * @param {string[]} list names already uploaded
   * @param {(files: File[]) => void} upload
   */
  function confirmOverwrites(files, filenames, list, upload) {
    const overwrites = getOverwrites(filenames, list);
    if (!overwrites.includes(true)) {
      upload(files);
      return;
    }
    const newFiles = files.filter((f, i) => !overwrites[i]);
    openConfirmDialog(getOverwriteQuestion(filenames.filter((f, i) => overwrites[i])), () => upload(files), '', {
      confirmLabel: 'ERSETZEN',
      cancelLabel: newFiles.length > 0 ? 'ÜBERSPRINGEN' : 'ABBRECHEN',
      onCancel: () => {
        if (newFiles.length > 0) {
          upload(newFiles);
        }
      },
    });
  }

  /**
   * Uploads the selected images; asks first if some would overwrite one in `list` (see confirmOverwrites).
   */
  function uploadImages(input, action, list, onUploaded, setLoading = (v) => {}) {
    const files = [...(input.files ?? [])];
    input.value = '';
    if (files.length === 0) {
      return;
    }
    const filenames = files.map((file) => getUploadImageTarget(file.name)?.filename ?? null);
    confirmOverwrites(files, filenames, list, (selected) => uploadImageFiles(selected, action, onUploaded, setLoading));
  }

  /**
   * Scales and converts images in the browser (see scaleImage) and uploads them one after the other, each after the
   * server stored the previous one; the loading animation runs until the last answer. `onUploaded(filename)` is called
   * for every stored image (stored name, e.g. `logo.svg` → `logo.png`, without cache-busting suffix). Images that could
   * not be read or stored are reported together in one alert at the end.
   */
  async function uploadImageFiles(files, action, onUploaded, setLoading) {
    setLoading(true);
    const failed = [];
    for (const file of files) {
      let stored = null;
      try {
        const { dataUrl, filename } = await scaleImage(file, UPLOAD_IMAGE_SIZE[action]);
        stored = (await sendUpload(action, filename, dataUrl)) ? filename : null;
      } catch (error) {
        console.error(error);
      }
      if (stored) {
        onUploaded(stored);
      } else {
        failed.push(file.name);
      }
    }
    setLoading(false);
    if (failed.length > 0) {
      openAlertDialog(
        failed.length === 1 ? 'BILD KONNTE NICHT HOCHGELADEN WERDEN' : 'BILDER KONNTEN NICHT HOCHGELADEN WERDEN',
        failed.join(', '),
      );
    }
  }

  /**
   * `onUploaded(filename)` gets the stored name of every uploaded logo, e.g. to select it in the dialog (the last one
   * stays selected).
   */
  function uploadLogo(input, setLoading, onUploaded = (f) => {}) {
    uploadImages(
      input,
      m.ACTIONS.UPLOAD.LOGO,
      availableLogos(),
      (filename) => {
        setAvailableLogos(addUploadedFiles(availableLogos(), [filename]));
        onUploaded(filename);
      },
      setLoading,
    );
  }

  /** Deletes an uploaded logo right away; a team using it gets none (basketball SVG). The server does the same. */
  function deleteLogo(filename) {
    m.sendValue(websocket, { action: m.ACTIONS.UPLOAD.LOGO_DELETE, value: filename, filename });
    setAvailableLogos(availableLogos().filter((l) => l !== filename));
    setHomeLogo(m.logoAfterDelete(homeLogo(), filename));
    setAwayLogo(m.logoAfterDelete(awayLogo(), filename));
  }

  function uploadSponsor() {
    uploadImages(
      uploadSponsorInput,
      m.ACTIONS.UPLOAD.SPONSOR.ADD,
      sponsorsList(),
      (filename) => setSponsorsList(addUploadedFiles(sponsorsList(), [filename])),
      setSponsorsLoading,
    );
  }

  /**
   * Uploads backgrounds. `onUploaded(filename)` gets the stored name of every uploaded background (the last one stays
   * selected). A replaced background on the displays reloads there by its new version (UPLOAD.VERSIONS).
   */
  function uploadBackground(input, setLoading, onUploaded = (f) => {}) {
    uploadImages(
      input,
      m.ACTIONS.UPLOAD.BACKGROUND,
      availableBackgrounds(),
      (filename) => {
        setAvailableBackgrounds(addUploadedFiles(availableBackgrounds(), [filename]));
        onUploaded(filename);
      },
      setLoading,
    );
  }

  /**
   * Deletes an uploaded background. If it is the default, there is no default anymore (the server updates its config).
   * If it is on the displays, they fall back to the default background (or none).
   */
  function deleteBackground(filename) {
    m.sendValue(websocket, { action: m.ACTIONS.UPLOAD.BACKGROUND_DELETE, value: filename, filename });
    setAvailableBackgrounds(availableBackgrounds().filter((b) => b !== filename));
    if (defaultBackground() === filename) {
      setDefaultBackground(null);
    }
    if (background() === filename) {
      setBackground(defaultBackground() ?? '');
    }
  }

  /**
   * Uploads a sound unchanged (no conversion) to uploads/sounds/. `onUploaded(filename)` gets the stored name, e.g. to
   * assign it to a button in the dialog.
   */
  function uploadSound(input, setLoading, onUploaded = (f) => {}) {
    const file = input.files && input.files[0];
    input.value = '';
    if (!file) {
      return;
    }
    const filename = m.safeFileName(file.name);
    if (!m.isSoundFile(filename)) {
      openAlertDialog('DATEITYP NICHT UNTERSTÜTZT', 'Erlaubt: ' + m.SOUND_EXTENSIONS.join(', '));
      return;
    }
    if (file.size > MAX_SOUND_FILE_SIZE) {
      openAlertDialog('DATEI ZU GROSS', 'Sounds dürfen höchstens 20 MB groß sein.');
      return;
    }
    confirmOverwrites([file], [filename], availableSounds(), () =>
      uploadSoundFile(file, filename, setLoading, onUploaded),
    );
  }

  function uploadSoundFile(file, filename, setLoading, onUploaded) {
    setLoading(true);
    readFileAsDataUrl(file)
      .then((dataUrl) => sendUpload(m.ACTIONS.UPLOAD.SOUND, filename, dataUrl))
      .then((stored) => {
        setLoading(false);
        if (!stored) {
          openAlertDialog('SOUND KONNTE NICHT HOCHGELADEN WERDEN', file.name);
          return;
        }
        setAvailableSounds([...availableSounds().filter((s) => s !== filename), filename].sort());
        // a file with the same name was replaced: stop the old one; the next click loads the new version
        soundboard().forEach((slot, i) => {
          if (slot.sound === filename) {
            stopSound(i);
          }
        });
        onUploaded(filename);
      })
      .catch((error) => {
        console.error(error);
        setLoading(false);
        openAlertDialog('SOUND KONNTE NICHT HOCHGELADEN WERDEN', file.name);
      });
  }

  /** Deletes an uploaded sound right away; buttons with this sound get none. The server does the same. */
  function deleteSound(filename) {
    m.sendValue(websocket, { action: m.ACTIONS.UPLOAD.SOUND_DELETE, value: filename, filename });
    setAvailableSounds(availableSounds().filter((s) => s !== filename));
    soundboard().forEach((slot, i) => {
      if (slot.sound === filename) {
        stopSound(i);
      }
    });
    setSoundboard(m.soundboardAfterDelete(soundboard(), filename));
  }

  /** The Audio of a soundboard button, created on first use and again when the button's sound changed. */
  function soundboardAudio(index) {
    const sound = soundboard()[index]?.sound;
    if (!sound) {
      return null;
    }
    let audio = soundboardAudios[index];
    const src = fileSrc('sounds', sound);
    // a new sound, or the file was replaced (new version, see uploadSrc): load it again
    if (!audio || audio.dataset.src !== src) {
      if (audio) {
        audio.pause();
      }
      audio = new Audio(src);
      audio.dataset.sound = sound;
      audio.dataset.src = src;
      audio.onended = () => setPlayingSounds(playingSounds().filter((i) => i !== index));
      audio.onpause = audio.onended;
      soundboardAudios[index] = audio;
    }
    return audio;
  }

  /** Soundboard button: plays its sound from the start; while it is playing, a click stops it. */
  function toggleSound(index) {
    const audio = soundboardAudio(index);
    if (!audio) {
      return;
    }
    if (playingSounds().includes(index)) {
      stopSound(index);
      return;
    }
    audio.currentTime = 0;
    setPlayingSounds([...playingSounds(), index]);
    audio.play().catch((error) => {
      console.error(error);
      setPlayingSounds(playingSounds().filter((i) => i !== index));
      openAlertDialog('SOUND KONNTE NICHT ABGESPIELT WERDEN', soundboard()[index].sound);
    });
  }

  function stopSound(index) {
    const audio = soundboardAudios[index];
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    setPlayingSounds(playingSounds().filter((i) => i !== index));
  }

  function startStopGameClock() {
    if (gameClockTime().timer === 0) {
      return;
    }
    if (gameClockIntervall) {
      setGameClockIntervall(clearInterval(gameClockIntervall));
      setGameClockTime({ timer: gameClockTime().timer, action: m.ACTIONS.TIME.GAMECLOCK.PAUSE });
    } else {
      setGameClockTime({ timer: gameClockTime().timer, action: m.ACTIONS.TIME.GAMECLOCK.START });
      setGameClockIntervall(setInterval(gameClockTick, 100));
      if (!isCurrentlyPause() && sponsorsPlaying()) {
        stopSponsors();
      }
    }
  }

  function stopTimeoutClock() {
    timeoutClockIntervall = clearInterval(timeoutClockIntervall);
    setTimeoutClockTime({ timer: 0, action: m.ACTIONS.TIME.TIMEOUT.SET });
  }

  /**
   * @param {string} team 'Heim' or 'Gast' (for the last-timeout warning)
   */
  function startTimeout(team, getTOL, setTOL) {
    if (gameClockIntervall) {
      openAlertDialog('GAMECLOCK LÄUFT NOCH', 'Timeouts können nur bei stehender Gameclock gestartet werden.');
      return;
    }
    if (timeoutClockIntervall) {
      openAlertDialog('TIMEOUT LÄUFT NOCH', 'Timeouts können nicht während eines anderen Timeouts gestartet werden.');
      return;
    }
    if (getTOL() === 0) {
      return;
    }
    setTOL(getTOL() - 1);
    // only warn when a team takes its last timeout, not when TOL is set to 0 (settings, new period, manual input)
    if (getTOL() === 0) {
      openAlertDialog(
        'LETZTES TIMEOUT ' + team.toUpperCase(),
        `Dies ist das letzte Timeout der ${team}-Mannschaft in diesem Spielabschnitt!`,
      );
    }

    if (timeoutClockIntervall !== null) {
      clearInterval(timeoutClockIntervall);
    }
    setTimeoutClockTime({ timer: m.seconds(60), action: m.ACTIONS.TIME.TIMEOUT.START });
    timeoutClockIntervall = setInterval(timeoutClockTick, 100);
  }

  function sendValue(action, value) {
    m.sendValue(websocket, { action, value });
  }

  function deleteSponsor(f) {
    m.sendValue(websocket, {
      action: m.ACTIONS.UPLOAD.SPONSOR.DELETE,
      value: f,
      filename: f,
    });
    if (sponsorOfTheDay() === f) {
      setSponsorOfTheDay(null);
    }
    setSponsorsList(sponsorsList().filter((s) => s !== f));
  }

  function playSponsors() {
    if (gameClockIntervall && !isCurrentlyPause()) {
      openAlertDialog('ACHTUNG', 'Sponsoren können nur während Pausen oder bei stehender Uhr abgespielt werden!');
      return;
    }
    if (sponsorsList().length === 0) {
      openAlertDialog('KEINE SPONSOREN', "Bitte erst über den '+'-Knopf Sponsoren hochladen.");
    }
    setSponsorsPlaying(true);
    m.sendValue(websocket, { action: m.ACTIONS.UPLOAD.SPONSOR.PLAY });
  }

  function stopSponsors() {
    setSponsorsPlaying(false);
    m.sendValue(websocket, { action: m.ACTIONS.UPLOAD.SPONSOR.STOP });
  }

  function openPeriodDialog() {
    if (gameClockIntervall) {
      openAlertDialog('GAMECLOCK LÄUFT', 'Perioden können nur bei stehender Gameclock angepasst werden');
      return;
    }
    openPeriodSelectDialog(
      setPeriod,
      setIsCurrentlyPause,
      JSON.stringify({
        period: period(),
        isCurrentlyPause: isCurrentlyPause(),
      }),
      gameSettings(),
    );
  }

  function openSettingsDialog() {
    if (gameClockIntervall) {
      openAlertDialog(
        'GAMECLOCK LÄUFT',
        'Die Spielzeit-Einstellungen können nur bei stehender Gameclock geändert werden.',
      );
      return;
    }
    openGameSettingsDialog((settings) => {
      openConfirmDialog(
        'SPIELZEIT-EINSTELLUNGEN ÜBERNEHMEN? DAS SPIEL (PUNKTE, FOULS, TIMEOUTS, UHR, PERIODE) WIRD ZURÜCKGESETZT!',
        () => {
          setGameSettings(settings);
          resetGame();
        },
        DANGER_DIALOG_STYLE,
      );
    }, gameSettings());
  }

  function openGameClockDialog() {
    if (gameClockIntervall) {
      openAlertDialog('GAMECLOCK NICHT EINSTELLBAR', 'DIE GAMECLOCK MUSS STEHEN, UM SIE NEU EINSTELLEN ZU KÖNNEN');
      return;
    }

    openGameClockTimeDialog(setGameClockTime, gameClockTime().timer, period() === 0, startStopGameClock);
  }

  /** Current game state for the rules in clocklogic.js. */
  function getGameState() {
    return {
      timer: gameClockTime().timer,
      period: period(),
      isPause: isCurrentlyPause(),
      homeTOL: homeTOL(),
      awayTOL: awayTOL(),
      homeFouls: homeFouls(),
      awayFouls: awayFouls(),
      homePoints: homePoints(),
      awayPoints: awayPoints(),
    };
  }

  /** @param {'short' | 'mid' | 'long' | null} buzzer */
  function playBuzzer(buzzer) {
    switch (buzzer) {
      case 'short':
        buzzerShort.play();
        break;
      case 'mid':
        buzzerMid.play();
        break;
      case 'long':
        buzzerLong.play();
        break;
      default:
        break;
    }
  }

  /**
   * Runs every 100 ms while the game clock runs. The rules (buzzers, TOL cap, what happens at 0) are in
   * c.gameClockTick; this only carries out its result.
   */
  function gameClockTick() {
    var result = c.gameClockTick(getGameState(), gameSettings());
    playBuzzer(result.buzzer);
    setHomeTOL(result.homeTOL);
    setAwayTOL(result.awayTOL);
    // not sent (action null): View and Stream count down on their own
    setGameClockTime({ timer: result.timer, action: null });

    if (result.end === null) {
      return;
    }

    // the clock shows 0 now
    setGameClockIntervall(clearInterval(gameClockIntervall));
    switch (result.end) {
      case c.CLOCK_END.START_PAUSE:
        setTimeout(() => {
          setGameClockTime({ timer: result.pauseTimer, action: m.ACTIONS.TIME.GAMECLOCK.START });
          setGameClockIntervall(setInterval(gameClockTick, 100));
          setIsCurrentlyPause(true);
        }, 3000);
        break;
      case c.CLOCK_END.NEXT_PERIOD:
        startNextPeriod();
        break;
      case c.CLOCK_END.ASK_OVERTIME:
        openConfirmDialog('UNENTSCHIEDEN – VERLÄNGERUNG STARTEN?', startOvertime, '');
        break;
      default:
        // GAME_OVER: the clock stays stopped
        break;
    }
  }

  /** Runs every 100 ms while the timeout clock runs (rules: c.timeoutClockTick). */
  function timeoutClockTick() {
    var result = c.timeoutClockTick(timeoutClockTime().timer);
    playBuzzer(result.buzzer);

    if (result.end) {
      timeoutClockIntervall = clearInterval(timeoutClockIntervall);
      setTimeoutClockTime({ timer: 0 });
      return;
    }

    setTimeoutClockTime({ timer: result.timer, action: null });
  }

  function sendTime(timer, action) {
    m.sendValue(websocket, { action, value: timer });

    return timer;
  }

  /**
   *
   * @param {string} direction empty, left or right
   */
  /** @param {'left' | 'right'} direction a direction on the court (from the controller's view), not a team */
  function setPosessionArrowWithDialog(direction) {
    if (direction === posessionArrow()) {
      openConfirmDialog('Ballbesitzpfeil wirklich entfernen?', () => setPosessionArrow(''), '');
    } else {
      setPosessionArrow(direction);
    }
  }

  /**
   * Moves to the next period (regular or overtime) and applies its settings: duration, TOL and fouls.
   * The game clock stays stopped.
   */
  function startNextPeriod() {
    var next = c.getNextPeriodState(getGameState(), gameSettings());
    setPeriod(next.period);
    setGameClockTime({ timer: next.timer, action: m.ACTIONS.TIME.GAMECLOCK.SET });
    stopSponsors();
    setHomeFouls(next.homeFouls);
    setAwayFouls(next.awayFouls);
    setHomeTOL(next.homeTOL);
    setAwayTOL(next.awayTOL);
    setIsCurrentlyPause(next.isPause);
  }

  /**
   * Starts the pause before the next overtime (the `pauseAfter` of the current period). When the pause is over, the
   * overtime is set up by startNextPeriod().
   */
  function startOvertime() {
    if (!c.canStartOvertime(getGameState(), gameSettings())) {
      openAlertDialog(
        'OVERTIMES KÖNNEN NUR NACH DER LETZTEN PERIODE BEI ABGELAUFENER GAMECLOCK UND UNENTSCHIEDENEM SPIELSTAND GESTARTET WERDEN!',
        '',
      );
      return;
    }
    var pause = g.getPeriodConfig(gameSettings(), period()).pauseAfter;
    if (pause > 0) {
      setIsCurrentlyPause(true);
      setGameClockTime({ timer: pause, action: m.ACTIONS.TIME.GAMECLOCK.SET });
      startStopGameClock();
    } else {
      startNextPeriod();
    }
  }

  /**
   * Resets the game state (score, fouls, TOL, clocks, period, possession arrow) using the current game time settings.
   * Team names, logos, background and text color are kept.
   */
  function resetGame() {
    setHomePoints(0);
    setAwayPoints(0);

    setHomeFouls(0);
    setAwayFouls(0);

    setHomeTOL(gameSettings().periods[0].setTol ?? 2);
    setAwayTOL(gameSettings().periods[0].setTol ?? 2);

    setPosessionArrow('');

    timeoutClockIntervall = clearInterval(timeoutClockIntervall);
    setTimeoutClockTime({ timer: 0, action: m.ACTIONS.TIME.TIMEOUT.SET });
    setGameClockIntervall(clearInterval(gameClockIntervall));
    setGameClockTime({ timer: gameSettings().pregameClock, action: m.ACTIONS.TIME.GAMECLOCK.SET });
    setIsCurrentlyPause(true);
    setPeriod(0);
  }

  /**
   * "RESET GAME" in the menu: resets the game, the away team (name, logo, color) and the background (to the default
   * background). The home team is a persistent default (config.json) and stays.
   */
  function reset() {
    resetGame();

    setAwayName(m.DEFAULT_AWAY_NAME);
    setAwayLogo(null);
    setAwayColor(m.DEFAULT_AWAY_COLOR);

    // the text color is a persistent setting (config.json) and stays
    setBackground(defaultBackground() ?? '');
  }

  /** Team settings (name, logo, color) of both teams; the effects save home to config.json and away to the daily DB. */
  function openTeamSettings() {
    openTeamSettingsDialog(
      {
        home: { name: homeName(), logo: homeLogo(), color: homeColor() },
        away: { name: awayName(), logo: awayLogo(), color: awayColor() },
      },
      availableLogos,
      uploadLogo,
      deleteLogo,
      (teams) => {
        setHomeName(teams.home.name.trim() || m.DEFAULT_HOME_NAME);
        setHomeLogo(m.normalizeLogo(teams.home.logo));
        setHomeColor(teams.home.color);
        setAwayName(teams.away.name.trim() || m.DEFAULT_AWAY_NAME);
        setAwayLogo(m.normalizeLogo(teams.away.logo));
        setAwayColor(teams.away.color);
      },
    );
  }

  /** Signals of both teams for TeamPanel; `label` for dialogs, `timeoutName` for the timeout alerts. */
  const TEAMS = {
    home: {
      key: 'home',
      label: 'HEIM',
      timeoutName: 'Heim',
      name: homeName,
      points: homePoints,
      setPoints: setHomePoints,
      fouls: homeFouls,
      setFouls: setHomeFouls,
      tol: homeTOL,
      setTol: setHomeTOL,
      logo: homeLogo,
    },
    away: {
      key: 'away',
      label: 'GAST',
      timeoutName: 'Gast',
      name: awayName,
      points: awayPoints,
      setPoints: setAwayPoints,
      fouls: awayFouls,
      setFouls: setAwayFouls,
      tol: awayTOL,
      setTol: setAwayTOL,
      logo: awayLogo,
    },
  };
  // CONFIG.CONTROLLER_SWAPPED: away team on the left
  const leftTeam = () => TEAMS[controllerSwapped() ? 'away' : 'home'];
  const rightTeam = () => TEAMS[controllerSwapped() ? 'home' : 'away'];

  /**
   * One team half of the controller. `side` ('left' | 'right') fixes the mirrored arrangement (logo and fouls on the
   * outer side) and the possession arrow next to the clock, which is a direction (POSESSION_ARROW), not a team; `team` (accessor, see TEAMS) the data, so the teams can be swapped
   * (CONFIG.CONTROLLER_SWAPPED). The id follows the team (#home / #away: team color frame).
   */
  function TeamPanel(props) {
    const t = () => props.team();
    const isLeft = props.side === 'left';

    const logo = (
      <div class="points-logo center r-1 cs-4">
        <TeamLogo logo={t().logo()} alt={t().label} />
      </div>
    );
    const points = (
      <span
        class="center display fs-10 pointer r-1 cs-3"
        onClick={() => openNumberInputDialog('PUNKTE ' + t().label, t().setPoints, t().points())}
      >
        {t().points()}
      </span>
    );
    const fouls = (
      <div class="foul-container r-1 cs-3" classList={{ bonus: t().fouls() >= 5 }}>
        <NonFocusableButton
          class="btn btn-add rs-8 cs-6 fs-2"
          onClick={() => t().setFouls(t().fouls() + 1)}
          label="+"
        />
        <span class="display center fs-5 rs-8 cs-6">{t().fouls()}</span>
        <NonFocusableButton
          class="btn btn-sub rs-4 cs-6 fs-1-5"
          onClick={() => (t().fouls() > 0 ? t().setFouls(t().fouls() - 1) : {})}
          label="-"
        />
        <span class="center rs-4 cs-6 tile-label">FOULS</span>
      </div>
    );
    const tol = (
      <div class="TOL-container r-1 cs-3">
        <NonFocusableButton
          class="btn btn-primary timer rs-12 cs-6 fs-1-5"
          onClick={() => (t().tol() > 0 ? startTimeout(t().timeoutName, t().tol, t().setTol) : {})}
          label="TIMEOUT"
        />
        <span
          class="display center fs-5 rs-8 cs-6 pointer"
          onClick={() => openNumberInputDialog('Timeout ' + t().timeoutName + ' setzen', t().setTol, t().tol())}
        >
          {t().tol()}
        </span>
        <span class="center rs-4 cs-6 tile-label">T.O.L</span>
      </div>
    );

    return (
      <div id={t().key} class="rs-8 cs-5">
        <span class="fs-4 fw-bolder center r-1" style="grid-column: 2/12">
          {t().name()}
        </span>
        <span
          class={'fs-3 align-center pointer posession-arrow r-1 ' + (isLeft ? 'justify-end c-12' : 'justify-start c-1')}
          classList={{ active: posessionArrow() === props.side }}
          style={isLeft ? { 'margin-right': '32px' } : { 'margin-left': '32px' }}
          onClick={() => setPosessionArrowWithDialog(props.side)}
        >
          {isLeft ? '\u25C0' : '\u25B6'}
        </span>

        <div class="points-container r-2 cs-12">
          {isLeft ? logo : points}
          {isLeft ? points : logo}
          <NonFocusableButton
            class="btn btn-sub r-2 cs-1 fs-1"
            onClick={() => (t().points() > 0 ? t().setPoints(t().points() - 1) : {})}
            label="-1"
          />
          <NonFocusableButton
            class="btn btn-add r-2 cs-2 fs-1-5"
            onClick={() => t().setPoints(t().points() + 1)}
            label="+1"
          />
          <NonFocusableButton
            class="btn btn-add r-2 cs-2 fs-1-5"
            onClick={() => t().setPoints(t().points() + 2)}
            label="+2"
          />
          <NonFocusableButton
            class="btn btn-add r-2 cs-2 fs-1-5"
            onClick={() => t().setPoints(t().points() + 3)}
            label="+3"
          />
        </div>

        <div class="various-container r-3 cs-12">
          {isLeft ? fouls : tol}
          {isLeft ? tol : fouls}
        </div>
      </div>
    );
  }

  /** Controller colors for #main and the dialogs: `dialog` in main.css reads --line-color / --dialog-background. */
  function dialogColors() {
    return {
      '--line-color': controllerTextColor(),
      '--dialog-background': controllerBackgroundColor(),
      'color-scheme': m.getColorScheme(controllerBackgroundColor()),
    };
  }

  function keypressListener() {
    document.addEventListener('keydown', (event) => {
      if (event.target.tagName === 'INPUT') {
        return;
      }
      var key = event.key;
      switch (key) {
        case ' ':
          event.preventDefault();
          event.stopPropagation();
          startStopGameClock(startStopTimer);
          break;

        default:
          break;
      }
    });
  }

  return (
    <MetaProvider>
      <Title>Scoreboard - Controller</Title>
      <div
        class="main clock-stopped"
        id="main"
        ref={main}
        style={{
          background: controllerBackgroundColor(),
          color: controllerTextColor(),
          ...dialogColors(),
          '--home-color': homeColor(),
          '--away-color': awayColor(),
        }}
      >
        <TeamPanel side="left" team={leftTeam} />

        <div id="time-container" class="rs-8 cs-2">
          <div id="game-clock" class="rs-4 cs-12">
            <div class="center r-1 cs-12">
              <span
                ref={gameClockDisplay}
                class="display center digital-clock-font game-clock-time pointer font-bold"
                onClick={() => openGameClockDialog()}
              >
                {m.getTimeToDisplay(gameClockTime().timer, {
                  displayMinutes: true,
                  displayTenthSeconds: !isCurrentlyPause(),
                  displayNull: true,
                })}
              </span>
            </div>
            {/* neutral; the symbol shows the action (start / pause), the outer border shows the state */}
            <NonFocusableButton
              id="startStopTimer"
              class="time-button fs-3 r-2 cs-12"
              onClick={() => startStopGameClock(startStopTimer)}
              ref={startStopTimer}
              label={gameClockRunning() ? '\u23F8' : '\u23F5'}
            />
            <GameClockDialog />
          </div>
          <div id="period" class="rs-2 cs-12">
            <span class="center r-1 cs-6 tile-label">PERIODE</span>
            <span class="display center fs-3 r-2 cs-6 pointer" onClick={() => openPeriodDialog()}>
              {g.getPeriodDisplay(gameSettings(), period())}
              <Show when={period() > 0 && isCurrentlyPause()}>
                <span> - PAUSE</span>
              </Show>
            </span>
          </div>
          <div id="timeout-clock" class="rs-3 cs-12">
            <span class="center r-1 c-1 tile-label">TIMEOUT CLOCK</span>
            <span ref={timeoutClockDisplay} class="display center fs-3 digital-clock-font r-2 c-1">
              {m.getTimeToDisplay(timeoutClockTime().timer, {
                displayMinutes: false,
                displayTenthSeconds: false,
                displayNull: true,
              })}
            </span>
            <NonFocusableButton class="fs-2 r-3 c-1" onClick={() => stopTimeoutClock()} label="&#x23F9;" />
          </div>
          <div id="buzzer" class="rs-3 cs-12">
            <span class="center r-1 cs-3 tile-label">BUZZER</span>
            <NonFocusableButton
              class="r-2 cs-1 fs-1"
              onClick={() => buzzerShort.play()}
              label="KURZ"
            ></NonFocusableButton>
            <NonFocusableButton
              class="r-2 cs-1 fs-1"
              onClick={() => buzzerMid.play()}
              label="MITTEL"
            ></NonFocusableButton>
            <NonFocusableButton
              class="r-2 cs-1 fs-1"
              onClick={() => buzzerLong.play()}
              label="LANG"
            ></NonFocusableButton>
          </div>
        </div>

        <TeamPanel side="right" team={rightTeam} />
        <div
          id="sponsors"
          class="rs-4 cs-8"
          data-drop-label="SPONSOREN HOCHLADEN"
          {...dropFiles(() => uploadSponsorInput, sponsorsLoading)}
        >
          <NonFocusableButton class="rs-4 c-1 fs-2" onClick={() => playSponsors()} label="&#x23F5;" />

          <NonFocusableButton class="rs-4 c-1 fs-2" onClick={() => stopSponsors()} label="&#x23F9;" />

          <NonFocusableButton
            class="rs-4 c-1 fs-2"
            disabled={sponsorsLoading()}
            onClick={() => uploadSponsorInput.click()}
            title="SPONSOREN HOCHLADEN (oder Bilder auf die Liste ziehen)"
            label="+"
          />
          <input
            type="file"
            class="hide"
            accept={UPLOAD_IMAGE_ACCEPT}
            multiple
            ref={uploadSponsorInput}
            onChange={() => uploadSponsor()}
          />
          <div id="sponsors-list" class="rs-11 c-2">
            <For
              each={sponsorsList().slice(
                5 * (displayedSponsorsPage() - 1),
                Math.min(5 * displayedSponsorsPage(), sponsorsList().length),
              )}
            >
              {(f) => (
                <div class="rs-1 cs-1" value={f}>
                  <img src={fileSrc('sponsors', f)} />
                  <span>{f}</span>
                  <Show
                    when={sponsorOfTheDay() === f}
                    fallback={
                      <NonFocusableButton class="font-bold" onClick={() => setSponsorOfTheDay(f)} label="&#x2606;" />
                    }
                  >
                    <NonFocusableButton class="font-bold" onClick={() => setSponsorOfTheDay(null)} label="&#x2605;" />
                  </Show>
                  <NonFocusableButton class="font-bold" onClick={() => deleteSponsor(f)} label="-" />
                </div>
              )}
            </For>
            <Show when={sponsorsLoading()}>
              <div class="loading-container">
                <LoadingSpinner color={controllerTextColor()} size="50" />
                <span class="align-center">Loading...</span>
              </div>
            </Show>
          </div>
          <Show when={sponsorsList().length > 5}>
            <div id="sponsors-pagination" class="rs-1 c-2">
              <NonFocusableButton
                class="font-bold fs-2 next"
                onClick={() => setDisplayedSponsorsPage(displayedSponsorsPage() > 1 ? displayedSponsorsPage() - 1 : 1)}
                label="<"
              />
              <For
                each={[
                  ...Array(Math.ceil(sponsorsList().length / 5))
                    .keys()
                    .map((k) => k + 1),
                ]}
              >
                {(page) => (
                  <NonFocusableButton
                    class="font-bold fs-2"
                    onClick={() => setDisplayedSponsorsPage(page)}
                    label={page}
                  />
                )}
              </For>
              <NonFocusableButton
                class="font-bold fs-2 prev"
                onClick={() =>
                  setDisplayedSponsorsPage(
                    displayedSponsorsPage() < Math.ceil(sponsorsList().length / 5)
                      ? displayedSponsorsPage() + 1
                      : displayedSponsorsPage(),
                  )
                }
                label=">"
              />
            </div>
          </Show>
        </div>
        {/* buttons configured in SOUNDBOARD-EINSTELLUNGEN (config.json); a second click stops the sound */}
        <div id="soundboard" class="rs-4 cs-4">
          <Index each={soundboard()}>
            {(slot, i) => (
              <NonFocusableButton
                class={'fs-1-5' + (playingSounds().includes(i) ? ' playing' : '')}
                disabled={!slot().sound}
                title={slot().sound ?? ''}
                onClick={() => toggleSound(i)}
                label={m.getSoundLabel(slot())}
              />
            )}
          </Index>
        </div>
      </div>
      {/* outside #main like the dialogs, in the same colors (panel styled like a dialog) */}
      <div id="menu" class="dropdown" style={dialogColors()}>
        <button class="dropbtn fs-1-5" title="MENÜ">
          &#8942;
        </button>
        <div class="dropdown-content">
          <a href="#" onClick={() => openTeamSettings()}>
            TEAM-EINSTELLUNGEN
          </a>
          <a
            href="#"
            onClick={() =>
              openDisplaySettingsDialog(
                {
                  background: background(),
                  textColor: textColor(),
                  defaultBackground: defaultBackground(),
                  mirrored: displayMirrored(),
                  controllerSwapped: controllerSwapped(),
                },
                availableBackgrounds,
                uploadBackground,
                deleteBackground,
                (settings) => {
                  setBackground(settings.background);
                  setTextColor(settings.textColor);
                  setDefaultBackground(settings.defaultBackground);
                  setDisplayMirrored(settings.mirrored);
                },
              )
            }
          >
            ANZEIGE-EINSTELLUNGEN
          </a>
          <a
            href="#"
            onClick={() =>
              openControllerSettingsDialog(
                { background: controllerBackgroundColor(), text: controllerTextColor(), swapped: controllerSwapped() },
                (settings) => {
                  setControllerBackgroundColor(settings.background);
                  setControllerTextColor(settings.text);
                  setControllerSwapped(settings.swapped);
                },
              )
            }
          >
            CONTROLLER-EINSTELLUNGEN
          </a>
          <a
            href="#"
            onClick={() =>
              openSoundboardSettingsDialog(soundboard(), availableSounds, uploadSound, deleteSound, setSoundboard)
            }
          >
            SOUNDBOARD-EINSTELLUNGEN
          </a>
          <a href="#" onClick={() => openSettingsDialog()}>
            SPIELZEIT-EINSTELLUNGEN
          </a>
          <a href="#" onClick={() => startOvertime()}>
            VERLÄNGERUNG ANSETZEN
          </a>
          {/* new tab: leaving the controller would stop its clocks */}
          <a href="/doc" target="_blank" rel="noopener">
            ANLEITUNG
          </a>
          <a
            href="#"
            id="menu-reset"
            onClick={() => {
              if (gameClockIntervall) {
                openAlertDialog('UHR MUSS ERST ANGEHALTEN WERDEN', '');
              } else {
                openConfirmDialog('ANZEIGE WIRKLICH RESETTEN?', reset, DANGER_DIALOG_STYLE);
              }
            }}
          >
            RESET GAME
          </a>
        </div>
      </div>
      {/* outside #main (its grid and button styles would apply), but in the controller's colors (see main.css) */}
      <div class="controller-dialogs" style={dialogColors()}>
        <AlertDialog />
        <NumberInputDialog />
        <DisplaySettingsDialog />
        <ControllerSettingsDialog />
        <TeamSettingsDialog />
        <PeriodSelectDialog />
        <GameSettingsDialog />
        <SoundboardSettingsDialog />
        <ConfirmDialog />
      </div>
      <style>{`/* Panels instead of 1px lines: gaps, rounded corners and surfaces mixed from the controller's text color
   (slightly lighter on dark backgrounds, slightly darker on light ones). */
#main {
  /* palette overrides (see main.css): panels, neutral buttons and the highlight follow the controller's text color */
  --highlight: var(--line-color, black);
  --on-highlight: var(--dialog-background, white);
  --surface: color-mix(in srgb, var(--line-color, black) 7%, transparent);
  --neutral: color-mix(in srgb, var(--line-color, black) 12%, transparent);
  --neutral-hover: color-mix(in srgb, var(--line-color, black) 22%, transparent);
  --neutral-active: color-mix(in srgb, var(--line-color, black) 30%, transparent);
  --radius: 8px;
  --gap: 8px;
  gap: var(--gap);
}

/* clock state: neutral border while stopped (the usual state, so no permanent red), green while running.
   Same width in both states, so nothing moves when the clock is toggled. */
#main.clock-stopped {
  padding: var(--gap);
  border: 8px solid color-mix(in srgb, var(--line-color, black) 20%, transparent);
}

#main.clock-running {
  padding: var(--gap);
  border: 8px solid var(--positive);
}

.points-container,
.foul-container,
.TOL-container,
#game-clock,
#period,
#timeout-clock,
#buzzer,
#sponsors,
#soundboard {
  background: var(--surface);
  border-radius: var(--radius);
  padding: 6px;
  gap: 6px;
}

/* Two text tiers: small spaced labels, large values. Correction buttons (-1, foul -) are deliberately smaller. */
.tile-label {
  font-size: calc(0.5rem + 0.625vw); /* between fs-1 and fs-1-5 */
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  opacity: 0.75;
}

/* as large as possible while still fitting into the (narrow) clock panel */
.game-clock-time {
  font-size: calc(0.3rem + 3.1vw);
}

/* possession arrows: the active one full and red (like on the display), the other one faint */
.posession-arrow {
  opacity: 0.25;
  transition:
    opacity 0.15s ease-in-out,
    color 0.15s ease-in-out;
}

.posession-arrow:hover {
  opacity: 0.5;
}

.posession-arrow.active {
  opacity: 1;
  color: var(--negative);
}

.foul-container.bonus {
  background: var(--negative);
  color: var(--on-color);
}

/* the red "-" button would vanish on the red tile: darker variant */
.foul-container.bonus .btn-sub {
  --bs-btn-bg: color-mix(in srgb, black 35%, var(--negative));
  --bs-btn-hover-bg: color-mix(in srgb, black 25%, var(--negative));
  --bs-btn-active-bg: color-mix(in srgb, black 45%, var(--negative));
}

/* all buttons in the controller: borderless rounded tiles */
#main button {
  border: none;
  border-radius: 6px;
}

/* buttons without a color class (start/stop, buzzer, sponsors, soundboard) */
#main button:not(.btn) {
  background: var(--neutral);
  color: inherit;
  transition: var(--button-transition);
}

#main button:not(.btn):hover {
  background: var(--neutral-hover);
}

#main button:not(.btn):active {
  background: var(--neutral-active);
}

/* soundboard: buttons without a sound disabled and faint, a playing sound green (click again to stop);
   sponsors: the upload button is disabled while an upload runs */
#soundboard button:disabled,
#soundboard button:disabled:hover,
#sponsors button:disabled,
#sponsors button:disabled:hover {
  opacity: 0.4;
  background: var(--neutral);
  cursor: default;
}

#soundboard button.playing,
#soundboard button.playing:hover {
  background: var(--positive);
  color: var(--on-color);
}


#home,
#away {
  display: grid;
  grid-template-columns: repeat(12, 1fr);
  grid-template-rows: 1fr 3fr 2fr;
  row-gap: var(--gap);
}

/* team color: frame around each team half */
#home,
#away {
  padding: 6px;
  border-radius: var(--radius);
}

#home {
  border: 3px solid var(--home-color);
}

#away {
  border: 3px solid var(--away-color);
}

#time-container {
  display: grid;
  grid-template-columns: repeat(12, 1fr);
  grid-template-rows: repeat(12, 1fr);
  gap: var(--gap) 0;
}

#sponsors {
  display: grid;
  grid-template-columns: 1fr 11fr;
  grid-template-rows: repeat(12, 1fr);
  grid-auto-flow: column;
}

#sponsors-list {
  overflow-y: scroll;
}

#soundboard {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  grid-template-rows: repeat(2, 1fr);
}

.points-container {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  grid-template-rows: 3fr 1fr;
}

.points-logo {
  position: relative;
  width: 40%;
  aspect-ratio: 1 / 1;
  object-fit: contain;
}

.points-logo img {
  position: relative;
  max-width: 100%;
  max-height: 100%;
  z-index: 1;
}

.points-logo img.image-shadow {
  position: absolute;
  top: 0;
  left: 0;
  filter: blur(9px) contrast(0%) brightness(10%);
  transform: translate(3%, 3%);
  z-index: 0;
}

.various-container {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  grid-template-rows: 1fr;
  gap: var(--gap);
}

.foul-container,
.TOL-container {
  display: grid;
  grid-template-columns: repeat(12, 1fr);
  grid-template-rows: repeat(12, 1fr);
}

#game-clock {
  display: grid;
  grid-template-columns: repeat(12, 1fr);
  grid-template-rows: 1fr 1fr;
}

#game-clock dialog form {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  grid-template-rows: repeat(3, 1fr);
}

#period {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  grid-template-rows: 1fr 3fr;
}

#timeout-clock {
  display: grid;
  grid-template-columns: 1fr;
  grid-template-rows: 1fr 2.5fr 1.5fr;
}

#buzzer {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  grid-template-rows: 1fr 2fr;
}

/* MENU (top right): neutral tile like the controller's buttons, list as a panel in the dialog style */
#menu {
  position: fixed;
  top: 0;
  right: 0;
  z-index: 10;
  /* palette from the controller's text color, like #main and the dialogs */
  --highlight: var(--line-color, black);
  --on-highlight: var(--dialog-background, white);
  --neutral: color-mix(in srgb, var(--line-color, black) 12%, transparent);
  --neutral-hover: color-mix(in srgb, var(--line-color, black) 22%, transparent);
  --neutral-active: color-mix(in srgb, var(--line-color, black) 30%, transparent);
  color: var(--line-color, black);
}

#menu .dropbtn {
  width: 2.5rem;
  height: 2.5rem;
  margin: 4px;
  border: none;
  border-radius: 6px;
  /* opaque: the button sits on the panel corners of #main */
  background: color-mix(in srgb, var(--line-color, black) 12%, var(--dialog-background, white));
  color: inherit;
}

#menu:hover .dropbtn {
  background: color-mix(in srgb, var(--line-color, black) 22%, var(--dialog-background, white));
}

/* hidden by default, shown on hover; directly below #menu (no gap, so hover is not lost on the way down) */
#menu .dropdown-content {
  display: none;
  position: absolute;
  top: 100%;
  right: 4px;
  min-width: 240px;
  padding: 6px;
  background: var(--dialog-background, white);
  border: 1px solid color-mix(in srgb, var(--line-color, black) 20%, transparent);
  border-radius: 12px;
  box-shadow: 0 12px 40px rgb(0 0 0 / 0.45);
}

#menu:hover .dropdown-content {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

#menu .dropdown-content a {
  color: inherit;
  padding: 10px 14px;
  border-radius: 6px;
  text-decoration: none;
  white-space: nowrap;
  font-size: 0.9rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  transition: background-color 0.15s ease-in-out;
}

#menu .dropdown-content a:hover {
  background: var(--neutral-hover);
}

#menu .dropdown-content a:active {
  background: var(--neutral-active);
}

/* RESET GAME: set apart and red */
#menu #menu-reset {
  margin-top: 5px;
  position: relative;
  color: var(--negative);
}

#menu #menu-reset::before {
  content: '';
  position: absolute;
  top: -4px;
  left: 8px;
  right: 8px;
  border-top: 1px solid color-mix(in srgb, var(--line-color, black) 20%, transparent);
}

#menu #menu-reset:hover {
  background: var(--negative);
  color: var(--on-color);
}

#sponsors-list .loading-container {
  display: grid;
  grid-template-columns: 50px 1fr;
  grid-template-rows: 50px;
  gap: 16px;
  height: 50px;
  padding: 8px;
}

#sponsors-list div {
  display: grid;
  padding: 8px;
  grid-template-columns: 50px 1fr 50px 50px;
  grid-template-rows: 36px;
  column-gap: 16px;
  align-items: center;
}

#sponsors-list div img {
  grid-row: 1;
  grid-column: 1;
  max-height: 100%;
  max-width: 100%;
}

#sponsors-pagination {
  display: flex;
  justify-content: center;
  button {
    flex: 0 0 48px;
  }
  .next, .prev {
    flex: 0 0 48px;
  }
}

input {
  background-color: var(--neutral);
  border: 1px solid rgba(128, 128, 128);
  border-radius: 5px;
}

input:focus-visible,
input:focus {
  outline: 1px solid var(--highlight) !important;
}

button {
  cursor: pointer;
  border-radius: 0;
  border: 1px solid black;
}

dialog form {
  width: 100%;
  height: 100%;
  gap: 12px 8px;
}

.pointer {
  cursor: pointer;
}
`}</style>
    </MetaProvider>
  );
}
