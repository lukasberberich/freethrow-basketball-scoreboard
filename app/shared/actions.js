/**
 * WebSocket action names, shared by the server (server/main.js) and the client (client/src/main.js re-exports them).
 * Write actions (ACTIONS) are persisted and broadcast; READ_ACTIONS are answered only to the requesting socket, with the
 * stored write action name. See AGENTS.md ("Communication").
 */
export const ACTIONS = {
  UPLOAD: {
    LOGO: 'UPLOAD.LOGO',
    LOGO_DELETE: 'UPLOAD.LOGO.DELETE',
    SPONSOR: {
      ADD: 'UPLOAD.SPONSOR.ADD',
      DELETE: 'UPLOAD.SPONSOR.DELETE',
      PLAY: 'UPLOAD.SPONSOR.PLAY',
      STOP: 'UPLOAD.SPONSOR.STOP',
    },
    BACKGROUND: 'UPLOAD.BACKGROUND',
    BACKGROUND_DELETE: 'UPLOAD.BACKGROUND.DELETE',
    // soundboard sounds (uploads/sounds/), see shared/soundboard.js
    SOUND: 'UPLOAD.SOUND',
    SOUND_DELETE: 'UPLOAD.SOUND.DELETE',
    // server -> uploading client only: { upload: action, filename, ok } once the file is stored (server/uploads.js)
    RESULT: 'UPLOAD.RESULT',
    // server -> all clients: { '<folder>/<file>': version } (file mtime in ms, null = deleted), see client uploads.js
    VERSIONS: 'UPLOAD.VERSIONS',
  },
  // home name, logo and color: persistent defaults in config.json (CONFIG.HOME_*)
  HOME: {
    POINTS: 'HOME.POINTS',
    FOULS: 'HOME.FOULS',
    TOL: 'HOME.TOL',
  },
  AWAY: {
    NAME: 'AWAY.NAME',
    POINTS: 'AWAY.POINTS',
    FOULS: 'AWAY.FOULS',
    LOGO: 'AWAY.LOGO',
    TOL: 'AWAY.TOL',
    // away name, logo and color: per game (daily DB)
    COLOR: 'AWAY.COLOR',
  },
  TIME: {
    GAMECLOCK: {
      SET: 'TIME.GAMECLOCK.SET',
      START: 'TIME.GAMECLOCK.START',
      PAUSE: 'TIME.GAMECLOCK.PAUSE',
    },
    TIMEOUT: {
      SET: 'TIME.TIMEOUT.SET',
      START: 'TIME.TIMEOUT.START',
      PAUSE: 'TIME.TIMEOUT.PAUSE',
    },
    PERIOD: 'TIME.PERIOD',
    IS_PAUSE: 'TIME.IS_PAUSE',
  },
  // direction 'left' | 'right' | '' from the controller's view; a direction on the court, not a team (independent of
  // CONFIG.CONTROLLER_SWAPPED)
  POSESSION_ARROW: 'POSESSION_ARROW',
  DISPLAY: {
    BACKGROUND: 'DISPLAY.BACKGROUND',
    SPONSOR_OF_THE_DAY: 'DISPLAY.SPONSOR_OF_THE_DAY',
  },
  SETTINGS: {
    GAMETIME: 'SETTINGS.GAMETIME',
  },
  // stored in config.json (not in the daily DB), see CONFIG_ENTRIES in server/main.js
  CONFIG: {
    DEFAULT_BACKGROUND: 'CONFIG.DEFAULT_BACKGROUND',
    DISPLAY_TEXT_COLOR: 'CONFIG.DISPLAY_TEXT_COLOR',
    CONTROLLER_BACKGROUND_COLOR: 'CONFIG.CONTROLLER_BACKGROUND_COLOR',
    CONTROLLER_TEXT_COLOR: 'CONFIG.CONTROLLER_TEXT_COLOR',
    // /view mirrored compared to the controller (teams swapped, possession arrows turned)
    DISPLAY_MIRRORED: 'CONFIG.DISPLAY_MIRRORED',
    // controller shows the away team left (the display follows, see BaseView.leftTeam)
    CONTROLLER_SWAPPED: 'CONFIG.CONTROLLER_SWAPPED',
    // controller shows a small live picture of /view (iframe) in its lower area
    CONTROLLER_PREVIEW: 'CONFIG.CONTROLLER_PREVIEW',
    HOME_NAME: 'CONFIG.HOME_NAME',
    HOME_LOGO: 'CONFIG.HOME_LOGO',
    HOME_COLOR: 'CONFIG.HOME_COLOR',
    // 6 buttons { name, sound } (shared/soundboard.js)
    SOUNDBOARD: 'CONFIG.SOUNDBOARD',
  },
};

// DB key of the gameclock; its row's `action` holds the last TIME.GAMECLOCK.SET|START|PAUSE
export const GAMETIME_DB_KEY = 'TIME.GAMECLOCK';

export const READ_ACTIONS = {
  HOME: {
    POINTS: 'READ.HOME.POINTS',
    FOULS: 'READ.HOME.FOULS',
    TOL: 'READ.HOME.TOL',
  },
  AWAY: {
    NAME: 'READ.AWAY.NAME',
    POINTS: 'READ.AWAY.POINTS',
    FOULS: 'READ.AWAY.FOULS',
    LOGO: 'READ.AWAY.LOGO',
    TOL: 'READ.AWAY.TOL',
    COLOR: 'READ.AWAY.COLOR',
  },
  TIME: {
    GAMECLOCK: 'READ.TIME.GAMECLOCK',
    PERIOD: 'READ.TIME.PERIOD',
    IS_PAUSE: 'READ.TIME.IS_PAUSE',
  },
  UPLOAD: {
    AVAILABLE_LOGOS: 'READ.UPLOAD.AVAILABLE_LOGOS',
    AVAILABLE_SPONSORS: 'READ.UPLOAD.AVAILABLE_SPONSORS',
    AVAILABLE_BACKGROUNDS: 'READ.UPLOAD.AVAILABLE_BACKGROUNDS',
    AVAILABLE_SOUNDS: 'READ.UPLOAD.AVAILABLE_SOUNDS',
    VERSIONS: 'READ.UPLOAD.VERSIONS',
  },
  POSESSION_ARROW: 'READ.POSESSION_ARROW',
  DISPLAY: {
    BACKGROUND: 'READ.DISPLAY.BACKGROUND',
    SPONSOR_OF_THE_DAY: 'READ.DISPLAY.SPONSOR_OF_THE_DAY',
  },
  SETTINGS: {
    GAMETIME: 'READ.SETTINGS.GAMETIME',
  },
  CONFIG: {
    DEFAULT_BACKGROUND: 'READ.CONFIG.DEFAULT_BACKGROUND',
    DISPLAY_TEXT_COLOR: 'READ.CONFIG.DISPLAY_TEXT_COLOR',
    CONTROLLER_BACKGROUND_COLOR: 'READ.CONFIG.CONTROLLER_BACKGROUND_COLOR',
    CONTROLLER_TEXT_COLOR: 'READ.CONFIG.CONTROLLER_TEXT_COLOR',
    DISPLAY_MIRRORED: 'READ.CONFIG.DISPLAY_MIRRORED',
    CONTROLLER_SWAPPED: 'READ.CONFIG.CONTROLLER_SWAPPED',
    CONTROLLER_PREVIEW: 'READ.CONFIG.CONTROLLER_PREVIEW',
    HOME_NAME: 'READ.CONFIG.HOME_NAME',
    HOME_LOGO: 'READ.CONFIG.HOME_LOGO',
    HOME_COLOR: 'READ.CONFIG.HOME_COLOR',
    SOUNDBOARD: 'READ.CONFIG.SOUNDBOARD',
  },
};
