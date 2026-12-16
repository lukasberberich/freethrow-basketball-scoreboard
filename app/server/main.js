import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isSea } from 'node:sea';
import { DatabaseSync } from 'node:sqlite';
import mime from 'mime-types';
import { WebSocketServer, WebSocket } from 'ws';
import { ACTIONS, READ_ACTIONS, GAMETIME_DB_KEY } from '../shared/actions.js';
import { resolvePaths } from './paths.js';
import { getOpenCommand, getStartOptions, START_PAGES } from './startup.js';
import { WEBSOCKET_PATH } from '../shared/websocket.js';
import { isAllowedOrigin } from './security.js';
import { safeFileName } from '../shared/filenames.js';
import { isHexColor } from '../shared/colors.js';
import {
  decodeUpload,
  fileVersion,
  isNotModified,
  isUploadAction,
  listUploads,
  readUploadVersions,
  UPLOAD_DELETE_FOLDERS,
  UPLOAD_LIST_FOLDERS,
  uploadCacheHeaders,
  uploadResult,
} from './uploads.js';
import { emptySoundboard, normalizeSoundboard, soundboardAfterDelete } from '../shared/soundboard.js';

// --dev, --host, --open, --port, --data-dir (startup.js). Packaged = Node SEA, see scripts/package.js: always --host --open.
const isPackaged = isSea();
const { isDevMode, host: broadcastInNetwork, openBrowser, port, dataDir: dataDirOption } = readStartOptions();

// Folders and files, independent of the working directory (see paths.js).
const { staticDir, uploadDir, dbDir, configPath } = resolvePaths({
  isPackaged,
  isDevMode,
  execPath: process.execPath,
  // not used when packaged (scripts/package.js bundles to CommonJS and defines import.meta.dirname as '')
  serverDir: import.meta.dirname,
  dataDirOption,
});

function readStartOptions() {
  try {
    return getStartOptions(process.argv, isPackaged, process.cwd());
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}

// Persistent settings across days (unlike the daily DB), e.g. { "defaultBackground": "halle.jpg" }.
// Lives next to db/ and uploads/; created on the first real change. Missing keys use DEFAULT_CONFIG.
const DEFAULT_CONFIG = {
  defaultBackground: null,
  displayTextColor: '#000000', // text on /view and /stream
  displayMirrored: false, // false: /view oriented like the controller; true: the other way round
  controllerSwapped: false, // false: home left in the controller; true: away left
  controllerPreview: true, // live picture of /view in the controller's lower area
  controllerBackgroundColor: '#2f3338',
  controllerTextColor: '#ffffff',
  // home team: every change becomes the new default (the away team is per game, daily DB)
  homeName: 'HEIM',
  homeLogo: null, // null = no logo (clients show the basketball SVG, m.BASKETBALL_LOGO_URL)
  homeColor: '#ffffff', // team color frame in the controller
  // 6 controller buttons { name, sound }; sound = file name in uploads/sounds/ or null (shared/soundboard.js)
  soundboard: emptySoundboard(),
};
let config = loadConfig();

/**
 * CONFIG.* action -> key in config.json, plus `normalize` for incoming values. READ.CONFIG.<X> answers with CONFIG.<X>.
 * To add a config value: add the action (in shared/actions.js), DEFAULT_CONFIG and an entry here.
 */
const CONFIG_ENTRIES = {
  // '' / null = no default; basename: only a file name inside backgrounds/
  [ACTIONS.CONFIG.DEFAULT_BACKGROUND]: {
    key: 'defaultBackground',
    normalize: (v) => (v ? path.basename(String(v)) : null),
  },
  [ACTIONS.CONFIG.DISPLAY_TEXT_COLOR]: colorEntry('displayTextColor'),
  [ACTIONS.CONFIG.CONTROLLER_BACKGROUND_COLOR]: colorEntry('controllerBackgroundColor'),
  [ACTIONS.CONFIG.CONTROLLER_TEXT_COLOR]: colorEntry('controllerTextColor'),
  [ACTIONS.CONFIG.DISPLAY_MIRRORED]: booleanEntry('displayMirrored'),
  [ACTIONS.CONFIG.CONTROLLER_SWAPPED]: booleanEntry('controllerSwapped'),
  [ACTIONS.CONFIG.CONTROLLER_PREVIEW]: booleanEntry('controllerPreview'),
  [ACTIONS.CONFIG.HOME_NAME]: {
    key: 'homeName',
    normalize: (v) =>
      String(v ?? '')
        .trim()
        .slice(0, 40) || DEFAULT_CONFIG.homeName,
  },
  // '' / null = no logo; basename: only a file name inside logos/
  [ACTIONS.CONFIG.HOME_LOGO]: {
    key: 'homeLogo',
    normalize: (v) => (v ? path.basename(String(v)) : null),
  },
  [ACTIONS.CONFIG.HOME_COLOR]: colorEntry('homeColor'),
  [ACTIONS.CONFIG.SOUNDBOARD]: { key: 'soundboard', normalize: normalizeSoundboard },
};

/** Config entry for a boolean: true / 'true' -> true, anything else false. */
function booleanEntry(key) {
  return { key, normalize: (v) => v === true || v === 'true' };
}

/** Config entry for a '#rrggbb' color; anything else falls back to the default. */
function colorEntry(key) {
  return {
    key,
    normalize: (v) => {
      if (isHexColor(v)) {
        return v.toLowerCase();
      }
      return DEFAULT_CONFIG[key];
    },
  };
}

function loadConfig() {
  try {
    if (!fs.existsSync(configPath)) {
      return { ...DEFAULT_CONFIG };
    }
    return { ...DEFAULT_CONFIG, ...JSON.parse(fs.readFileSync(configPath, 'utf8')) };
  } catch (error) {
    console.error('Fehler beim Lesen von ' + configPath + ':', error.message);
    return { ...DEFAULT_CONFIG };
  }
}

function saveConfig(changes) {
  // JSON.stringify: also compares arrays/objects (soundboard) by value
  if (Object.entries(changes).every(([key, value]) => JSON.stringify(config[key]) === JSON.stringify(value))) {
    // unchanged (e.g. a client sending back what it just read): don't touch the file
    return;
  }
  config = { ...config, ...changes };
  try {
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n');
  } catch (error) {
    console.error('Fehler beim Schreiben von ' + configPath + ':', error.message);
  }
}

/**
 * The rows of the daily DB: key -> value of a new game, and how READ.* converts the stored text. For everything except
 * the gameclock, key === action. To add a row: the action (shared/actions.js) and an entry here; rows missing in a DB
 * created earlier the same day are added on start (INSERT OR IGNORE).
 */
const DB_ROWS = {
  [ACTIONS.AWAY.NAME]: { initial: 'GAST', parse: String },
  [ACTIONS.AWAY.LOGO]: { initial: null, parse: String },
  // null = default away color (client: m.DEFAULT_AWAY_COLOR)
  [ACTIONS.AWAY.COLOR]: { initial: null, parse: String },
  [ACTIONS.HOME.POINTS]: { initial: 0, parse: Number },
  [ACTIONS.AWAY.POINTS]: { initial: 0, parse: Number },
  [ACTIONS.HOME.FOULS]: { initial: 0, parse: Number },
  [ACTIONS.AWAY.FOULS]: { initial: 0, parse: Number },
  [ACTIONS.HOME.TOL]: { initial: 2, parse: Number },
  [ACTIONS.AWAY.TOL]: { initial: 2, parse: Number },
  [ACTIONS.TIME.PERIOD]: { initial: 0, parse: Number },
  // its row's action holds the last TIME.GAMECLOCK.SET|START|PAUSE
  [GAMETIME_DB_KEY]: { initial: 15 * 600, parse: Number, action: ACTIONS.TIME.GAMECLOCK.SET },
  [ACTIONS.POSESSION_ARROW]: { initial: null, parse: String },
  // the day starts with the configured default background (config.json), if any
  [ACTIONS.DISPLAY.BACKGROUND]: { initial: () => config.defaultBackground, parse: String },
  [ACTIONS.DISPLAY.SPONSOR_OF_THE_DAY]: { initial: null, parse: String },
  [ACTIONS.TIME.IS_PAUSE]: { initial: true, parse: (v) => v === '1' || v === 'true' },
  // null = default settings (the defaults live in client/src/gametime.js)
  [ACTIONS.SETTINGS.GAMETIME]: { initial: null, parse: String },
};

/** Actions that are only relayed to the other clients, never stored. */
const RELAY_ONLY_ACTIONS = new Set([
  ACTIONS.TIME.TIMEOUT.SET,
  ACTIONS.TIME.TIMEOUT.START,
  ACTIONS.TIME.TIMEOUT.PAUSE,
  ACTIONS.UPLOAD.SPONSOR.PLAY,
  ACTIONS.UPLOAD.SPONSOR.STOP,
]);

const dbPath = path.join(dbDir, new Date().toISOString().substring(0, 10) + '.db');
const db = openDB();
const selectRow = db.prepare(`SELECT * FROM data WHERE key=?`);
const updateRow = db.prepare(`UPDATE data SET value=?, action=?, time=? WHERE key=?`);

/** Opens the day's DB: a new one gets every row with its default, an earlier one the rows it misses. */
function openDB() {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const isNewDB = !fs.existsSync(dbPath);
  const database = new DatabaseSync(dbPath);
  if (isDevMode) {
    console.log(isNewDB ? 'NEUE DATENBANK' : 'DATENBANK WURDE GELADEN');
  }
  database.exec(`CREATE TABLE IF NOT EXISTS data (key TEXT PRIMARY KEY, value TEXT, action TEXT, time TEXT)`);
  const insertRow = database.prepare(`INSERT OR IGNORE INTO data (key, value, action, time) VALUES(?, ?, ?, ?)`);
  const time = new Date().toISOString();
  database.exec('BEGIN');
  for (const [key, { initial, action = key }] of Object.entries(DB_ROWS)) {
    const value = toDBValue(typeof initial === 'function' ? initial() : initial);
    if (insertRow.run(key, value, action, time).changes > 0 && isDevMode) {
      console.log(`Inserted a row for: key: ${key}, value: ${value}, action: ${action}, time: ${time}`);
    }
  }
  database.exec('COMMIT');
  return database;
}

/** node:sqlite only binds strings, numbers, null and buffers: undefined -> NULL, booleans -> 'true'/'false'. */
function toDBValue(value) {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value === 'boolean') {
    return String(value);
  }
  return value;
}

const hostname = broadcastInNetwork ? '0.0.0.0' : '127.0.0.1';

// Upload folders: served and listed only from uploadDir, nothing of them is bundled in staticDir (without a logo the
// clients show a basketball SVG). Every other path is served only from staticDir.
const UPLOAD_FOLDERS = ['logos', 'sponsors', 'backgrounds', 'sounds'];

const server = http.createServer((req, res) => {
  var q = new URL(req.url, 'http://localhost');
  var ext = path.extname(q.pathname);
  var file = path.join(staticDir, ext == '' ? '/index.html' : q.pathname);
  if (ext != '' && UPLOAD_FOLDERS.some((folder) => q.pathname.startsWith('/' + folder + '/'))) {
    serveUpload(req, res, path.join(uploadDir, q.pathname), q.search);
    return;
  }
  fs.readFile(file, function (err, data) {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/html' });
      return res.end('404 Not Found');
    }
    res.writeHead(200, { 'Content-Type': mime.lookup(file) });
    res.write(data);
    return res.end();
  });
});

/**
 * Serves an uploaded file with cache headers (uploads.js): versioned URLs (?v=) are cached for good, others are
 * revalidated with If-Modified-Since.
 */
function serveUpload(req, res, file, search) {
  fs.stat(file, (statError, stats) => {
    if (statError || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/html' });
      return res.end('404 Not Found');
    }
    const headers = uploadCacheHeaders(search, stats.mtimeMs);
    if (isNotModified(stats.mtimeMs, req.headers['if-modified-since'])) {
      res.writeHead(304, headers);
      return res.end();
    }
    fs.readFile(file, (readError, data) => {
      if (readError) {
        res.writeHead(404, { 'Content-Type': 'text/html' });
        return res.end('404 Not Found');
      }
      res.writeHead(200, { ...headers, 'Content-Type': mime.lookup(file) });
      res.end(data);
    });
  });
}

server.listen(port, hostname, () => {
  console.log(`
    Scoreboard ist unter http://${hostname}:${port}/controller bzw http://${hostname}:${port}/view zu finden.
    ZUM BEENDEN DES SCOREBOARDS DIESES FENSTER SCHLIESSEN!`);
  if (dataDirOption) {
    console.log(`    Daten (db/, uploads/, config.json) liegen in ${dataDirOption}`);
  }
  if (openBrowser) {
    START_PAGES.forEach((page) => openInBrowser(`http://localhost:${port}${page}`));
  }
});

/** Opens a URL in the default browser (the server keeps running; errors are only logged). */
function openInBrowser(url) {
  const { command, args } = getOpenCommand(process.platform, url);
  try {
    const child = spawn(command, args, { detached: true, stdio: 'ignore' });
    child.on('error', (error) => console.error(`Browser konnte nicht geöffnet werden (${url}):`, error.message));
    child.unref();
  } catch (error) {
    console.error(`Browser konnte nicht geöffnet werden (${url}):`, error.message);
  }
}

// The WebSocket shares the HTTP server's port, under WEBSOCKET_PATH (shared/websocket.js).
// Only the scoreboard's own pages may connect, not any website open in a browser on this machine (security.js):
// port = this server, 4200 = Vite dev server (proxies WEBSOCKET_PATH here, keeping the Host header).
const wss = new WebSocketServer({
  server,
  path: WEBSOCKET_PATH,
  verifyClient: ({ origin, req }) => {
    const allowed = isAllowedOrigin(origin, req.headers.host, { ports: [port, 4200], machineName: os.hostname() });
    if (!allowed) {
      console.warn('WebSocket-Verbindung abgelehnt, Origin:', origin);
    }
    return allowed;
  },
});

wss.on('connection', function connection(ws) {
  ws.on('error', (error) => console.error('WebSocket-Fehler:', error.message));
  ws.on('message', function incoming(message) {
    // A single bad message must never take the scoreboard down during a game.
    try {
      handleMessage(ws, message);
    } catch (error) {
      console.error('Fehler beim Verarbeiten der Nachricht:', String(message).slice(0, 200), error);
    }
  });
});

function handleMessage(ws, message) {
  const object = JSON.parse(message);
  if (isDevMode) {
    console.log('IN: ', object);
  }

  if (isUploadAction(object.action)) {
    handleUpload(ws, object);
    return;
  }

  if (UPLOAD_DELETE_FOLDERS[object.action]) {
    deleteUpload(ws, object);
    return;
  }

  // CONFIG.*: persisted in config.json, broadcast like other write actions
  if (object.action.startsWith('CONFIG.')) {
    const entry = CONFIG_ENTRIES[object.action];
    if (!entry) {
      throw new Error(`${object.action} is no known config action.`);
    }
    const value = entry.normalize(object.value);
    saveConfig({ [entry.key]: value });
    sendToWebsockets(ws, { action: object.action, value, time: object.time });
    return;
  }

  // READ.CONFIG.*: answer only the requesting socket, with the write action name (like READ.*)
  if (object.action.startsWith('READ.CONFIG.')) {
    const action = object.action.substring('READ.'.length);
    const entry = CONFIG_ENTRIES[action];
    if (!entry) {
      throw new Error(`${object.action} not known for read.`);
    }
    // normalized: config.json may have been edited by hand
    reply(ws, { action, value: entry.normalize(config[entry.key]), time: object.time });
    return;
  }

  if (object.action === READ_ACTIONS.UPLOAD.VERSIONS) {
    reply(ws, {
      action: ACTIONS.UPLOAD.VERSIONS,
      value: readUploadVersions(uploadDir, UPLOAD_FOLDERS),
      time: object.time,
    });
    return;
  }

  if (UPLOAD_LIST_FOLDERS[object.action]) {
    reply(ws, {
      action: object.action,
      value: listUploads(uploadDir, UPLOAD_LIST_FOLDERS[object.action]),
      time: object.time,
    });
    return;
  }

  if (RELAY_ONLY_ACTIONS.has(object.action)) {
    sendToWebsockets(ws, object);
    return;
  }

  if (object.action.startsWith('READ.')) {
    // answer only the requesting socket
    reply(ws, readValue(object.action));
    return;
  }

  writeValue(object);
  sendToWebsockets(ws, object);
}

/**
 * Deletes an uploaded file (UPLOAD_DELETE_FOLDERS), tells all clients and clears what used it. The sending controller
 * clears the same locally.
 */
function deleteUpload(ws, object) {
  const folder = UPLOAD_DELETE_FOLDERS[object.action];
  // no path traversal out of the upload folder (shared/filenames.js)
  const filename = safeFileName(object.filename);
  if (!filename) {
    return;
  }
  const { time } = object;
  removeFromFS(path.join(uploadDir, folder, filename));
  broadcastVersion(folder, filename, null, time);

  switch (object.action) {
    case ACTIONS.UPLOAD.SOUND_DELETE: {
      // buttons with this sound keep their name and get no sound
      const soundboard = soundboardAfterDelete(config.soundboard, filename);
      if (JSON.stringify(soundboard) !== JSON.stringify(normalizeSoundboard(config.soundboard))) {
        saveConfig({ soundboard });
        sendToWebsockets(ws, { action: ACTIONS.CONFIG.SOUNDBOARD, value: soundboard, time });
      }
      break;
    }
    case ACTIONS.UPLOAD.BACKGROUND_DELETE:
      if (filename === config.defaultBackground) {
        saveConfig({ defaultBackground: null });
        sendToWebsockets(ws, { action: ACTIONS.CONFIG.DEFAULT_BACKGROUND, value: null, time });
      }
      break;
    case ACTIONS.UPLOAD.LOGO_DELETE:
      // a team using the logo gets none (basketball SVG)
      if (filename === config.homeLogo) {
        saveConfig({ homeLogo: null });
        sendToWebsockets(ws, { action: ACTIONS.CONFIG.HOME_LOGO, value: '', time });
      }
      if (filename === selectRow.get(ACTIONS.AWAY.LOGO)?.value) {
        updateValueInDB(ACTIONS.AWAY.LOGO, '', ACTIONS.AWAY.LOGO, time);
        sendToWebsockets(ws, { action: ACTIONS.AWAY.LOGO, value: '', time });
      }
      break;
    case ACTIONS.UPLOAD.SPONSOR.DELETE:
      sendToWebsockets(ws, { ...object, value: filename, filename });
      break;
  }
}

/** READ.<key> -> the stored row as { action, value, time }; action = the stored write action (gameclock: the last one). */
function readValue(readAction) {
  const key = readAction.slice('READ.'.length);
  const entry = DB_ROWS[key];
  const row = entry && selectRow.get(key);
  if (!row) {
    throw new Error(`${readAction} not known for read.`);
  }
  return { action: row.action, value: row.value ? entry.parse(row.value) : null, time: row.time };
}

function writeValue(object) {
  const { action, time, value } = object;
  // the gameclock row is written only through TIME.GAMECLOCK.SET|START|PAUSE
  const key = Object.values(ACTIONS.TIME.GAMECLOCK).includes(action) ? GAMETIME_DB_KEY : action;
  if (!DB_ROWS[key] || action === GAMETIME_DB_KEY) {
    throw new Error(JSON.stringify(object) + ' does not include known action.');
  }
  updateValueInDB(key, value, action, time);
}

function updateValueInDB(key, value, action, time) {
  const params = [toDBValue(value), action, time, key];
  try {
    updateRow.run(...params);
    if (isDevMode) {
      console.log('UPDATE data', params);
    }
  } catch (error) {
    console.error(error.message);
  }
}

/**
 * Stores an uploaded logo, sponsor, background or sound (checked and decoded in uploads.js) and answers the uploading
 * client with UPLOAD.RESULT once the file is written or the upload failed, so the controller shows its loading animation
 * exactly that long. A new sponsor is announced to the other clients only after it is written, so the displays never
 * load a missing file.
 */
function handleUpload(ws, object) {
  const answer = (error) => {
    if (error) {
      console.error('Fehler beim Hochladen von ' + object.filename + ':', error.message ?? error);
    }
    reply(ws, uploadResult(object, error));
  };

  let upload;
  try {
    upload = decodeUpload(object);
  } catch (error) {
    answer(error);
    return;
  }
  const filepath = path.join(uploadDir, upload.folder, upload.filename);
  fs.promises
    .mkdir(path.dirname(filepath), { recursive: true })
    .then(() => fs.promises.writeFile(filepath, upload.data))
    .then(() => fs.promises.stat(filepath))
    .then(
      (stats) => {
        // first the new version (all clients reload the file), then the answer to the uploading controller
        broadcastVersion(upload.folder, upload.filename, fileVersion(stats), object.time);
        answer();
        if (object.action === ACTIONS.UPLOAD.SPONSOR.ADD) {
          sendToWebsockets(ws, { action: object.action, time: object.time, filename: upload.filename });
        }
      },
      (error) => answer(error),
    )
    .catch((error) => console.error('Fehler nach dem Hochladen von ' + object.filename + ':', error));
}

/**
 * Tells all clients (also the sender) the new version of an uploaded file (null = deleted): its URL changes, so open
 * pages load the new file (client uploads.js, uploadSrc).
 */
function broadcastVersion(folder, filename, version, time) {
  // no sender to skip: all clients get it
  sendToWebsockets(null, { action: ACTIONS.UPLOAD.VERSIONS, value: { [`${folder}/${filename}`]: version }, time });
}

function removeFromFS(filepath) {
  fs.rm(filepath, () => {
    if (isDevMode) {
      console.log(filepath + ' deleted!');
    }
  });
}

/** Sends to all clients except `ws` (the sender of a write action). */
function sendToWebsockets(ws, object) {
  if (isDevMode) {
    console.log('OUT: ', object);
  }
  const message = JSON.stringify(object);
  wss.clients.forEach((client) => {
    if (client !== ws && client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

/** Answers only `ws` (READ.*, upload results). */
function reply(ws, object) {
  if (isDevMode) {
    console.log('OUT: ', object);
  }
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(object));
  }
}
