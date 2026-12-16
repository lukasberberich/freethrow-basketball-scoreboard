import { createEffect, createSignal, For, on, Show } from 'solid-js';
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
import { openSponsorSettingsDialog, SponsorSettingsDialog } from '../components/SponsorSettingsDialog';
import { MetaProvider, Title } from '@solidjs/meta';
import { NonFocusableButton } from '../components/NonFocusableButton';
import { TeamLogo } from '../components/TeamLogo';
import { fileSrc, updateUploadVersions } from '../uploadVersions';
import { preventFileDropNavigation } from '../dropFiles';
import ReconnectingWebSocket from 'reconnecting-websocket';
import { getUploadImageTarget, scaleImage, UPLOAD_IMAGE_SIZE } from '../images';
import {
  addUploadedFiles,
  createUploadTracker,
  getOverwriteQuestion,
  getOverwrites,
  MAX_SOUND_FILE_SIZE,
  mergeUploadList,
  readFileAsDataUrl,
} from '../uploads';

export function Controller() {
  var websocket = new ReconnectingWebSocket(m.getWebSocketUrl());
  // waits for the server's answer to each upload (UPLOAD.RESULT)
  const uploadTracker = createUploadTracker();

  let main;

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
  // the 3 s between the end of a period and the start of its pause (gameClockTick, CLOCK_END.START_PAUSE)
  let pauseStartTimeout = null;
  // signal next to it for the "end early" button (pause can be ended already in these 3 s)
  let [pauseStarting, setPauseStarting] = createSignal(false);
  function cancelPauseStart() {
    clearTimeout(pauseStartTimeout);
    pauseStartTimeout = null;
    setPauseStarting(false);
  }
  /**
   * The clock runs, or the pause after a period is about to start: clock, period and game must not be changed by hand
   * now (the pending pause start would overwrite them).
   */
  function isGameClockBusy() {
    return !!gameClockIntervall || pauseStartTimeout !== null;
  }
  let [period, setPeriod] = createSignal(0);
  let [posessionArrow, setPosessionArrow] = createSignal(null);
  // CONFIG.DISPLAY_MIRRORED (config.json): display oriented the other way round than the controller
  let [displayMirrored, setDisplayMirrored] = createSignal(false);
  // CONFIG.CONTROLLER_SWAPPED (config.json): away team on the left of the controller (the display follows)
  let [controllerSwapped, setControllerSwapped] = createSignal(false);
  // CONFIG.CONTROLLER_PREVIEW (config.json): live picture of /view in the lower area. Off until read (default on), so a
  // disabled preview does not load /view for a moment.
  let [controllerPreview, setControllerPreview] = createSignal(false);
  let [timeoutClockTime, setTimeoutClockTime] = createSignal({
    timer: 0,
    action: m.ACTIONS.TIME.TIMEOUT.SET,
  });
  let timeoutClockIntervall = null;
  // 'home' | 'away' while that team's timeout runs (its TIMEOUT button shows the time), otherwise null
  let [timeoutTeam, setTimeoutTeam] = createSignal(null);
  let [isCurrentlyPause, setIsCurrentlyPause] = createSignal(true);
  let [gameSettings, setGameSettings] = createSignal(g.DEFAULT_SETTINGS, {
    equals: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  });

  let [sponsorsList, setSponsorsList] = createSignal([]);
  let [sponsorOfTheDay, setSponsorOfTheDay] = createSignal(null);
  let [sponsorsPlaying, setSponsorsPlaying] = createSignal(false);
  let [availableLogos, setAvailableLogos] = createSignal([]);
  let [availableBackgrounds, setAvailableBackgrounds] = createSignal([]);
  let [background, setBackground] = createSignal('');
  let [defaultBackground, setDefaultBackground] = createSignal(null);
  // text color of /view and /stream (config.json)
  let [textColor, setTextColor] = createSignal(m.DEFAULT_DISPLAY_TEXT_COLOR);
  // Controller-only colors (the uploaded background and text color are for /view and /stream), config.json.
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

  const buzzers = {
    short: new Audio('/audio/buzzer_short.mp3'),
    mid: new Audio('/audio/buzzer_mid.mp3'),
    long: new Audio('/audio/buzzer_long.mp3'),
  };
  // soundboard: one Audio per button, recreated when its sound changes (see soundboardAudio)
  const soundboardAudios = [];

  createEffects();
  // once, not in init(): that runs again on every reconnect
  keypressListener();
  preventFileDropNavigation();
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
    m.readValue(websocket, m.READ_ACTIONS.CONFIG.CONTROLLER_PREVIEW);
    m.readValue(websocket, m.READ_ACTIONS.CONFIG.DEFAULT_BACKGROUND);
    m.readValue(websocket, m.READ_ACTIONS.CONFIG.DISPLAY_TEXT_COLOR);
    m.readValue(websocket, m.READ_ACTIONS.CONFIG.CONTROLLER_BACKGROUND_COLOR);
    m.readValue(websocket, m.READ_ACTIONS.CONFIG.CONTROLLER_TEXT_COLOR);
    m.readValue(websocket, m.READ_ACTIONS.DISPLAY.SPONSOR_OF_THE_DAY);

    m.readValue(websocket, m.READ_ACTIONS.POSESSION_ARROW);

    m.readValue(websocket, m.READ_ACTIONS.CONFIG.SOUNDBOARD);
    m.readValue(websocket, m.READ_ACTIONS.UPLOAD.AVAILABLE_SOUNDS);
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
        cancelPauseStart();
        if (gameClockIntervall) {
          setGameClockIntervall(clearInterval(gameClockIntervall));
        }
        setGameClockTime({ timer: value });
        break;
      case m.ACTIONS.TIME.GAMECLOCK.START:
        cancelPauseStart();
        var newTimer = m.getNewTimerToStart(value, time);
        setGameClockTime({ timer: newTimer });
        if (!gameClockIntervall && newTimer > 0) {
          setGameClockIntervall(setInterval(gameClockTick, 100));
        }
        break;
      case m.ACTIONS.TIME.IS_PAUSE:
        setIsCurrentlyPause(value);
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
        setAwayColor(m.isHexColor(value) ? value : m.DEFAULT_AWAY_COLOR);
        break;
      case m.READ_ACTIONS.UPLOAD.AVAILABLE_LOGOS:
        setAvailableLogos(value);
        break;
      case m.READ_ACTIONS.UPLOAD.AVAILABLE_SPONSORS:
        setSponsorsList(mergeUploadList(sponsorsList(), value));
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
      case m.ACTIONS.CONFIG.CONTROLLER_PREVIEW:
        setControllerPreview(value === true);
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

    // clocks: only changes made here carry an action; received ones (action: null) are not sent back
    for (const clockTime of [gameClockTime, timeoutClockTime]) {
      createEffect(
        on(
          clockTime,
          (v) => {
            if (v.action) {
              sendValue(v.action, v.timer);
            }
          },
          { defer: true },
        ),
      );
    }

    // every other state signal: sent on change, optionally converted for the wire
    const synced = [
      [period, m.ACTIONS.TIME.PERIOD],
      [gameSettings, m.ACTIONS.SETTINGS.GAMETIME, JSON.stringify],
      [isCurrentlyPause, m.ACTIONS.TIME.IS_PAUSE],
      [homeName, m.ACTIONS.CONFIG.HOME_NAME],
      [awayName, m.ACTIONS.AWAY.NAME],
      [homePoints, m.ACTIONS.HOME.POINTS],
      [awayPoints, m.ACTIONS.AWAY.POINTS],
      [homeFouls, m.ACTIONS.HOME.FOULS],
      [awayFouls, m.ACTIONS.AWAY.FOULS],
      [homeTOL, m.ACTIONS.HOME.TOL],
      [awayTOL, m.ACTIONS.AWAY.TOL],
      // no logo / no default background = '' on the wire
      [homeLogo, m.ACTIONS.CONFIG.HOME_LOGO, (v) => v || ''],
      [awayLogo, m.ACTIONS.AWAY.LOGO, (v) => v || ''],
      [background, m.ACTIONS.DISPLAY.BACKGROUND],
      [defaultBackground, m.ACTIONS.CONFIG.DEFAULT_BACKGROUND, (v) => v ?? ''],
      [textColor, m.ACTIONS.CONFIG.DISPLAY_TEXT_COLOR],
      [displayMirrored, m.ACTIONS.CONFIG.DISPLAY_MIRRORED],
      [controllerSwapped, m.ACTIONS.CONFIG.CONTROLLER_SWAPPED],
      [controllerPreview, m.ACTIONS.CONFIG.CONTROLLER_PREVIEW],
      [controllerBackgroundColor, m.ACTIONS.CONFIG.CONTROLLER_BACKGROUND_COLOR],
      [controllerTextColor, m.ACTIONS.CONFIG.CONTROLLER_TEXT_COLOR],
      [homeColor, m.ACTIONS.CONFIG.HOME_COLOR],
      [awayColor, m.ACTIONS.AWAY.COLOR],
      [sponsorOfTheDay, m.ACTIONS.DISPLAY.SPONSOR_OF_THE_DAY],
      [posessionArrow, m.ACTIONS.POSESSION_ARROW],
      [soundboard, m.ACTIONS.CONFIG.SOUNDBOARD],
    ];
    for (const [signal, action, toWire = (v) => v] of synced) {
      createEffect(on(signal, (v) => sendValue(action, toWire(v)), { defer: true }));
    }

    // back to PREGAME (period dialog, RESET GAME): the display ignores the sponsor button there, so stop it; otherwise
    // the carousel would show up again once the game starts
    createEffect(
      on(
        period,
        (p) => {
          if (p === 0 && sponsorsPlaying()) {
            stopSponsors();
          }
        },
        { defer: true },
      ),
    );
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

  /** Uploads sponsors (from the sponsor settings dialog). */
  function uploadSponsors(input, setLoading) {
    uploadImages(
      input,
      m.ACTIONS.UPLOAD.SPONSOR.ADD,
      sponsorsList(),
      (filename) => setSponsorsList(addUploadedFiles(sponsorsList(), [filename])),
      setLoading,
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
    const next = m.backgroundAfterDelete(
      { background: background(), defaultBackground: defaultBackground() },
      filename,
    );
    setDefaultBackground(next.defaultBackground);
    setBackground(next.background);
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

  /** Stops the timeout clock at 0 (end early, reset); the timeout taken is not given back. */
  function stopTimeoutClock() {
    timeoutClockIntervall = clearInterval(timeoutClockIntervall);
    setTimeoutTeam(null);
    setTimeoutClockTime({ timer: 0, action: m.ACTIONS.TIME.TIMEOUT.SET });
  }

  /** @param {typeof TEAMS.home} team */
  function startTimeout(team) {
    if (gameClockIntervall) {
      openAlertDialog('GAMECLOCK LÄUFT NOCH', 'Timeouts können nur bei stehender Gameclock gestartet werden.');
      return;
    }
    // the buttons are disabled then; just in case
    if (timeoutClockIntervall || team.tol() === 0) {
      return;
    }
    team.setTol(team.tol() - 1);
    // only warn when a team takes its last timeout, not when TOL is set to 0 (settings, new period, manual input)
    if (team.tol() === 0) {
      openAlertDialog(
        'LETZTES TIMEOUT ' + team.timeoutName.toUpperCase(),
        `Dies ist das letzte Timeout der ${team.timeoutName}-Mannschaft in diesem Spielabschnitt!`,
      );
    }

    setTimeoutTeam(team.key);
    setTimeoutClockTime({ timer: m.seconds(60), action: m.ACTIONS.TIME.TIMEOUT.START });
    timeoutClockIntervall = setInterval(timeoutClockTick, 100);
  }

  /** What the "end early" button ends now (c.getEarlyEnd): a timeout, the pause, PREGAME or nothing (null). */
  function earlyEnd() {
    return c.getEarlyEnd({
      timeoutRunning: timeoutTeam() !== null,
      period: period(),
      isPause: isCurrentlyPause(),
      pauseStarting: pauseStarting(),
    });
  }

  /**
   * Ends a running timeout (right away), or the pause / PREGAME (after a confirm): the next period is set up as if the
   * clock had run out, but without buzzer and with the clock stopped.
   */
  function endEarly() {
    switch (earlyEnd()) {
      case c.EARLY_END.TIMEOUT:
        stopTimeoutClock();
        break;
      case c.EARLY_END.PAUSE:
      case c.EARLY_END.PREGAME:
        openConfirmDialog(
          (earlyEnd() === c.EARLY_END.PAUSE ? 'PAUSE' : 'PREGAME') +
            ' BEENDEN UND ' +
            g.getPeriodDisplay(gameSettings(), c.getNextPeriodState(getGameState(), gameSettings()).period) +
            ' EINSTELLEN?',
          () => {
            // the state may have changed while the dialog was open (pause ran out, timeout started)
            if (earlyEnd() !== c.EARLY_END.PAUSE && earlyEnd() !== c.EARLY_END.PREGAME) {
              return;
            }
            cancelPauseStart();
            setGameClockIntervall(clearInterval(gameClockIntervall));
            startNextPeriod();
          },
          '',
        );
        break;
    }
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
    // PREGAME: the display shows the sponsor of the day or all sponsors on its own (the button is disabled)
    if (period() === 0) {
      return;
    }
    if (gameClockIntervall && !isCurrentlyPause()) {
      openAlertDialog('ACHTUNG', 'Sponsoren können nur während Pausen oder bei stehender Uhr abgespielt werden!');
      return;
    }
    if (sponsorsList().length === 0) {
      openAlertDialog('KEINE SPONSOREN', 'Bitte erst über das Menü (SPONSOREN-EINSTELLUNGEN) Sponsoren hochladen.');
      return;
    }
    setSponsorsPlaying(true);
    m.sendValue(websocket, { action: m.ACTIONS.UPLOAD.SPONSOR.PLAY });
  }

  function stopSponsors() {
    setSponsorsPlaying(false);
    m.sendValue(websocket, { action: m.ACTIONS.UPLOAD.SPONSOR.STOP });
  }

  /** The one sponsor button: starts the sponsors on the displays, or stops them while they are playing. */
  function toggleSponsors() {
    if (sponsorsPlaying()) {
      stopSponsors();
    } else {
      playSponsors();
    }
  }

  function openSponsorSettings() {
    openSponsorSettingsDialog(sponsorOfTheDay(), sponsorsList, uploadSponsors, deleteSponsor, setSponsorOfTheDay);
  }

  function openSoundboardSettings() {
    openSoundboardSettingsDialog(soundboard(), availableSounds, uploadSound, deleteSound, setSoundboard);
  }

  function openPeriodDialog() {
    if (isGameClockBusy()) {
      openAlertDialog('GAMECLOCK LÄUFT', 'Perioden können nur bei stehender Gameclock angepasst werden');
      return;
    }
    openPeriodSelectDialog(
      setPeriod,
      setIsCurrentlyPause,
      { period: period(), isCurrentlyPause: isCurrentlyPause() },
      gameSettings(),
    );
  }

  function openSettingsDialog() {
    if (isGameClockBusy()) {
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
    if (isGameClockBusy()) {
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
    buzzers[buzzer]?.play();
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
        setPauseStarting(true);
        pauseStartTimeout = setTimeout(() => {
          pauseStartTimeout = null;
          setPauseStarting(false);
          setGameClockTime({ timer: result.pauseTimer, action: m.ACTIONS.TIME.GAMECLOCK.START });
          setGameClockIntervall(setInterval(gameClockTick, 100));
          setIsCurrentlyPause(true);
        }, 3000);
        break;
      case c.CLOCK_END.NEXT_PERIOD:
        startNextPeriod();
        break;
      case c.CLOCK_END.ASK_OVERTIME:
        storeGameClockEnd();
        openConfirmDialog('UNENTSCHIEDEN – VERLÄNGERUNG STARTEN?', startOvertime, '');
        break;
      default:
        // GAME_OVER: the clock stays stopped
        storeGameClockEnd();
        break;
    }
  }

  /**
   * At the end of the game the clock stays at 0: store that, otherwise the DB keeps the last START and every reload
   * reads a running clock back. (Not after a period: the pause's START or the next period's SET follows anyway, and a
   * SET received in the 3 s before the pause would cancel a second controller's pause start.)
   */
  function storeGameClockEnd() {
    setGameClockTime({ timer: 0, action: m.ACTIONS.TIME.GAMECLOCK.SET });
  }

  /** Runs every 100 ms while the timeout clock runs (rules: c.timeoutClockTick). */
  function timeoutClockTick() {
    var result = c.timeoutClockTick(timeoutClockTime().timer);
    playBuzzer(result.buzzer);

    if (result.end) {
      timeoutClockIntervall = clearInterval(timeoutClockIntervall);
      setTimeoutTeam(null);
      setTimeoutClockTime({ timer: 0 });
      return;
    }

    setTimeoutClockTime({ timer: result.timer, action: null });
  }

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

    stopTimeoutClock();
    cancelPauseStart();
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
    // while this team's timeout runs, its button shows the remaining time; disabled during any timeout and at TOL 0
    const timeoutRunning = () => timeoutTeam() === t().key;
    const tol = (
      <div class="TOL-container r-1 cs-3">
        <NonFocusableButton
          class={'btn btn-primary timeout-button rs-12 cs-6' + (timeoutRunning() ? ' running' : '')}
          disabled={timeoutTeam() !== null || t().tol() === 0}
          title={
            timeoutRunning() ? 'TIMEOUT LÄUFT (BEENDEN IN DER MITTE)' : t().tol() === 0 ? 'KEINE TIMEOUTS MEHR' : ''
          }
          onClick={() => startTimeout(t())}
          label={
            <Show when={timeoutRunning()} fallback={<span class="fs-1-5">TIMEOUT</span>}>
              <span class="digital-clock-font fs-3">
                {m.getTimeToDisplay(timeoutClockTime().timer, {
                  displayMinutes: false,
                  displayTenthSeconds: false,
                  displayNull: true,
                })}
              </span>
            </Show>
          }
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
      if (!m.isGameClockShortcut(event.key, event.target, !!document.querySelector('dialog[open]'))) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      startStopGameClock();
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
              onClick={() => startStopGameClock()}
              label={gameClockRunning() ? '\u23F8' : '\u23F5'}
            />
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
          {/* ends a running timeout, otherwise the pause or PREGAME; the timeout clock itself is in the TIMEOUT button */}
          <div id="early-end" class="rs-3 cs-12">
            <span class="center tile-label">VORZEITIG BEENDEN</span>
            <NonFocusableButton
              class="fs-1-5"
              disabled={earlyEnd() === null}
              title={earlyEnd() === null ? 'NUR WÄHREND TIMEOUTS, PAUSEN UND IM PREGAME' : ''}
              onClick={() => endEarly()}
              label={'\u23ED ' + (earlyEnd() ?? 'PAUSE')}
            />
          </div>
          <div id="buzzer" class="rs-3 cs-12">
            <span class="center r-1 cs-3 tile-label">BUZZER</span>
            <NonFocusableButton
              class="r-2 cs-1 fs-1"
              onClick={() => playBuzzer('short')}
              label="KURZ"
            ></NonFocusableButton>
            <NonFocusableButton
              class="r-2 cs-1 fs-1"
              onClick={() => playBuzzer('mid')}
              label="MITTEL"
            ></NonFocusableButton>
            <NonFocusableButton
              class="r-2 cs-1 fs-1"
              onClick={() => playBuzzer('long')}
              label="LANG"
            ></NonFocusableButton>
          </div>
        </div>

        <TeamPanel side="right" team={rightTeam} />
        {/* sponsor management (upload, delete, sponsor of the day): menu SPONSOREN-EINSTELLUNGEN */}
        <div id="sponsors" class="rs-4 cs-3">
          <span class="center tile-label">SPONSOREN</span>
          <NonFocusableButton
            class={'sponsors-toggle fs-2' + (sponsorsPlaying() ? ' playing' : '')}
            disabled={period() === 0}
            title={
              period() === 0
                ? 'IM PREGAME ZEIGT DIE ANZEIGE DEN SPONSOR OF THE DAY ODER ALLE SPONSOREN VON SELBST'
                : sponsorsPlaying()
                  ? 'SPONSOREN STOPPEN'
                  : 'SPONSOREN ABSPIELEN'
            }
            onClick={() => toggleSponsors()}
            label={sponsorsPlaying() ? '\u23F9' : '\u23F5'}
          />
          <span class="center tile-label">SPONSOR OF THE DAY</span>
          <div class="sponsor-of-the-day">
            <Show when={sponsorOfTheDay()} fallback={<span class="hint">KEINER</span>}>
              <img src={fileSrc('sponsors', sponsorOfTheDay())} title={sponsorOfTheDay()} alt={sponsorOfTheDay()} />
            </Show>
          </div>
        </div>
        {/* live picture of the display (CONFIG.CONTROLLER_PREVIEW); a click opens it in a new tab. Switched off, its
            place stays empty. */}
        <Show when={controllerPreview()} fallback={<div class="rs-4 cs-5" />}>
          <div id="preview" class="rs-4 cs-5">
            <a href="/view" target="_blank" rel="noopener" title="ANZEIGE IN NEUEM TAB ÖFFNEN">
              <iframe src="/view" title="Live-Vorschau der Anzeige" tabindex="-1" />
            </a>
          </div>
        </Show>
        {/* only the buttons with a sound (SOUNDBOARD-EINSTELLUNGEN, config.json); a second click stops the sound */}
        <div id="soundboard" class="rs-4 cs-4">
          <For
            each={m.visibleSoundboardSlots(soundboard())}
            fallback={
              <div class="soundboard-empty">
                <span class="hint">KEINE SOUNDS BELEGT</span>
                <NonFocusableButton onClick={() => openSoundboardSettings()} label="SOUNDBOARD-EINSTELLUNGEN" />
              </div>
            }
          >
            {(i) => (
              <NonFocusableButton
                class={'fs-1-5' + (playingSounds().includes(i) ? ' playing' : '')}
                title={soundboard()[i].sound}
                onClick={() => toggleSound(i)}
                label={m.getSoundLabel(soundboard()[i])}
              />
            )}
          </For>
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
                {
                  background: controllerBackgroundColor(),
                  text: controllerTextColor(),
                  swapped: controllerSwapped(),
                  preview: controllerPreview(),
                },
                (settings) => {
                  setControllerBackgroundColor(settings.background);
                  setControllerTextColor(settings.text);
                  setControllerSwapped(settings.swapped);
                  setControllerPreview(settings.preview);
                },
              )
            }
          >
            CONTROLLER-EINSTELLUNGEN
          </a>
          <a href="#" onClick={() => openSponsorSettings()}>
            SPONSOREN-EINSTELLUNGEN
          </a>
          <a href="#" onClick={() => openSoundboardSettings()}>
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
              if (isGameClockBusy()) {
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
        <GameClockDialog />
        <DisplaySettingsDialog />
        <ControllerSettingsDialog />
        <TeamSettingsDialog />
        <PeriodSelectDialog />
        <GameSettingsDialog />
        <SoundboardSettingsDialog />
        <SponsorSettingsDialog />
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
#early-end,
#buzzer,
#sponsors,
#preview,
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

/* the sponsor button is disabled in PREGAME (the display shows the sponsors on its own), the end-early button when
   there is nothing to end */
#sponsors button:disabled,
#sponsors button:disabled:hover,
#early-end button:disabled,
#early-end button:disabled:hover {
  opacity: 0.4;
  background: var(--neutral);
  cursor: default;
}

/* TIMEOUT button: grayed out at TOL 0 and during another team's timeout; while its own timeout runs, it shows the
   time in green and pulses */
.timeout-button:disabled {
  opacity: 0.4;
}

.timeout-button.running:disabled {
  opacity: 1;
  background: var(--positive);
  border-color: var(--positive);
  color: var(--on-color);
  animation: timeout-pulse 2s ease-in-out infinite;
}

@keyframes timeout-pulse {
  50% {
    filter: brightness(1.15);
  }
}

/* green while playing (click again to stop): soundboard buttons, the sponsor button */
#soundboard button.playing,
#soundboard button.playing:hover,
#sponsors button.playing,
#sponsors button.playing:hover {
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

/* label, start/stop button, label, sponsor of the day */
#sponsors {
  display: grid;
  grid-template-columns: 1fr;
  grid-template-rows: auto 2fr auto 3fr;
  min-height: 0;
}

#sponsors .sponsor-of-the-day {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 0;
  overflow: hidden;
}

#sponsors .sponsor-of-the-day img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}

#preview {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 0;
  min-width: 0;
  container-type: size;
}

/* as large as possible in 16:9 (the shape of the TV), the view inside scales with the iframe (vw/vh) */
#preview a {
  display: block;
  width: min(100cqw, calc(100cqh * 16 / 9));
  aspect-ratio: 16 / 9;
  border-radius: 4px;
  overflow: hidden;
}

#preview iframe {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
  /* clicks go to the link around it (opens /view), the iframe never takes the focus (spacebar) */
  pointer-events: none;
}

/* only the buttons with a sound, filled from the top: fixed rows, so few buttons stay small */
#soundboard {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  grid-template-rows: repeat(2, 1fr);
  min-height: 0;
}

#soundboard .soundboard-empty {
  grid-column: 1 / -1;
  grid-row: 1 / -1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

#soundboard .soundboard-empty button {
  padding: 8px 16px;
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

#period {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  grid-template-rows: 1fr 3fr;
}

#early-end {
  display: grid;
  grid-template-columns: 1fr;
  grid-template-rows: 1fr 2fr;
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
