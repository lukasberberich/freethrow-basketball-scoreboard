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
import { isAllowedOrigin } from './security.js';
import { safeFileName } from '../shared/filenames.js';
import {
  decodeUpload,
  fileVersion,
  isNotModified,
  isUploadAction,
  readUploadVersions,
  uploadCacheHeaders,
  uploadResult,
} from './uploads.js';
import { emptySoundboard, isSoundFile, normalizeSoundboard, soundboardAfterDelete } from '../shared/soundboard.js';

// --dev, --host, --open (startup.js). Packaged = Node SEA, see scripts/package.js: always --host --open.
const isPackaged = isSea();
const { isDevMode, host: broadcastInNetwork, openBrowser } = getStartOptions(process.argv, isPackaged);

// Folders and files, independent of the working directory (see paths.js).
const { staticDir, uploadDir, dbDir, configPath } = resolvePaths({
  isPackaged,
  isDevMode,
  execPath: process.execPath,
  // not used when packaged (scripts/package.js bundles to CommonJS and defines import.meta.dirname as '')
  serverDir: import.meta.dirname,
});

// Persistent settings across days (unlike the daily DB), e.g. { "defaultBackground": "halle.jpg" }.
// Lives next to db/ and uploads/; created on the first real change. Missing keys use DEFAULT_CONFIG.
const DEFAULT_CONFIG = {
  defaultBackground: null,
  displayTextColor: '#000000', // text on /view and /stream
  displayMirrored: false, // false: /view oriented like the controller; true: the other way round
  controllerSwapped: false, // false: home left in the controller; true: away left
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
      if (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) {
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

const dbPath = path.join(dbDir, new Date().toISOString().substring(0, 10) + '.db');
const db = createNewGame();

function createNewGame() {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const isNewDB = !fs.existsSync(dbPath);
  const database = new DatabaseSync(dbPath);
  if (!isNewDB) {
    if (isDevMode) {
      console.log('DATENBANK WURDE GELADEN');
    }
    addMissingRows(database);
    return database;
  }

  database.exec(`CREATE TABLE data (key TEXT PRIMARY KEY, value TEXT, action TEXT, time TEXT)`);
  if (isDevMode) {
    console.log('TABLE CREATED');
  }

  var time = new Date().toISOString();
  database.exec('BEGIN');
  insertIntoDB(database, ACTIONS.AWAY.NAME, 'GAST', ACTIONS.AWAY.NAME, time);
  insertIntoDB(database, ACTIONS.AWAY.LOGO, undefined, ACTIONS.AWAY.LOGO, time);
  // null = default away color (client: m.DEFAULT_AWAY_COLOR)
  insertIntoDB(database, ACTIONS.AWAY.COLOR, undefined, ACTIONS.AWAY.COLOR, time);
  insertIntoDB(database, ACTIONS.HOME.POINTS, 0, ACTIONS.HOME.POINTS, time);
  insertIntoDB(database, ACTIONS.AWAY.POINTS, 0, ACTIONS.AWAY.POINTS, time);
  insertIntoDB(database, ACTIONS.HOME.FOULS, 0, ACTIONS.HOME.FOULS, time);
  insertIntoDB(database, ACTIONS.AWAY.FOULS, 0, ACTIONS.AWAY.FOULS, time);
  insertIntoDB(database, ACTIONS.HOME.TOL, 2, ACTIONS.HOME.TOL, time);
  insertIntoDB(database, ACTIONS.AWAY.TOL, 2, ACTIONS.AWAY.TOL, time);
  insertIntoDB(database, ACTIONS.TIME.PERIOD, 0, ACTIONS.TIME.PERIOD, time);
  insertIntoDB(database, GAMETIME_DB_KEY, 15 * 600, ACTIONS.TIME.GAMECLOCK.SET, time);
  insertIntoDB(database, ACTIONS.POSESSION_ARROW, undefined, ACTIONS.POSESSION_ARROW, time);
  // the day starts with the configured default background (config.json), if any
  insertIntoDB(database, ACTIONS.DISPLAY.BACKGROUND, config.defaultBackground, ACTIONS.DISPLAY.BACKGROUND, time);
  insertIntoDB(database, ACTIONS.DISPLAY.SPONSOR_OF_THE_DAY, undefined, ACTIONS.DISPLAY.SPONSOR_OF_THE_DAY, time);
  insertIntoDB(database, ACTIONS.TIME.IS_PAUSE, true, ACTIONS.TIME.IS_PAUSE, time);
  // null = default settings (the defaults live in client/src/gametime.js)
  insertIntoDB(database, ACTIONS.SETTINGS.GAMETIME, null, ACTIONS.SETTINGS.GAMETIME, time);
  database.exec('COMMIT');

  return database;
}

/**
 * Rows added in later versions: inserted with their default into a DB created before (same day), so reads and the
 * UPDATE in updateValueInDB find them. INSERT OR IGNORE leaves existing rows alone.
 */
function addMissingRows(database) {
  const time = new Date().toISOString();
  database
    .prepare(`INSERT OR IGNORE INTO data (key, value, action, time) VALUES(?, ?, ?, ?)`)
    .run(ACTIONS.AWAY.COLOR, null, ACTIONS.AWAY.COLOR, time);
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

function insertIntoDB(database, key, value, action, time) {
  try {
    database
      .prepare(`INSERT INTO data (key, value, action, time) VALUES(?, ?, ?, ?)`)
      .run(key, toDBValue(value), action, time);
    if (isDevMode) {
      console.log(`Inserted a row for: key: ${key}, value: ${value}, action: ${action}, time: ${time}`);
    }
  } catch (error) {
    console.error(error.message);
  }
}

const hostname = broadcastInNetwork ? '0.0.0.0' : '127.0.0.1';
const port = 3000;

// Backgrounds are only uploaded ones (none is bundled); the default is chosen in the controller (config.json).
const backgroundDir = path.join(uploadDir, 'backgrounds');
// Upload folders: served and listed only from uploadDir, nothing of them is bundled in staticDir (without a logo the
// clients show a basketball SVG). Every other path is served only from staticDir.
const UPLOAD_FOLDERS = ['logos', 'sponsors', 'backgrounds', 'sounds'];
const soundDir = path.join(uploadDir, 'sounds');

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

// Only the scoreboard's own pages may connect, not any website open in a browser on this machine (security.js).
// 3000 = this server, 4200 = Vite dev server.
const wss = new WebSocketServer({
  host: broadcastInNetwork ? '0.0.0.0' : '127.0.0.1',
  port: 8080,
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

  if (object.action === ACTIONS.UPLOAD.SOUND_DELETE) {
    // no path traversal out of the sounds folder (shared/filenames.js)
    const filename = safeFileName(object.filename);
    if (filename) {
      removeFromFS(path.join(soundDir, filename));
      broadcastVersion('sounds', filename, null, object.time);
      // buttons with this sound get none; the sending controller does the same locally
      const soundboard = soundboardAfterDelete(config.soundboard, filename);
      if (JSON.stringify(soundboard) !== JSON.stringify(normalizeSoundboard(config.soundboard))) {
        saveConfig({ soundboard });
        sendToWebsockets(ws, { action: ACTIONS.CONFIG.SOUNDBOARD, value: soundboard, time: object.time });
      }
    }
    return;
  }

  if (object.action === ACTIONS.UPLOAD.BACKGROUND_DELETE) {
    // no path traversal out of the backgrounds folder (shared/filenames.js)
    const filename = safeFileName(object.filename);
    if (filename) {
      removeFromFS(path.join(backgroundDir, filename));
      broadcastVersion('backgrounds', filename, null, object.time);
      if (filename === config.defaultBackground) {
        saveConfig({ defaultBackground: null });
        sendToWebsockets(ws, { action: ACTIONS.CONFIG.DEFAULT_BACKGROUND, value: null, time: object.time });
      }
    }
    return;
  }

  if (object.action === ACTIONS.UPLOAD.LOGO_DELETE) {
    // no path traversal out of the logos folder (shared/filenames.js)
    const filename = safeFileName(object.filename);
    if (filename) {
      removeFromFS(path.join(uploadDir, 'logos', filename));
      broadcastVersion('logos', filename, null, object.time);
      // a team using the logo gets none (basketball SVG); the sending controller does the same locally
      if (filename === config.homeLogo) {
        saveConfig({ homeLogo: null });
        sendToWebsockets(ws, { action: ACTIONS.CONFIG.HOME_LOGO, value: '', time: object.time });
      }
      const awayLogo = db.prepare(`SELECT value FROM data WHERE key=?`).get(ACTIONS.AWAY.LOGO)?.value;
      if (filename === awayLogo) {
        updateValueInDB(ACTIONS.AWAY.LOGO, '', ACTIONS.AWAY.LOGO, object.time);
        sendToWebsockets(ws, { action: ACTIONS.AWAY.LOGO, value: '', time: object.time });
      }
    }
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
    const reply = { action, value: entry.normalize(config[entry.key]), time: object.time };
    if (isDevMode) {
      console.log('OUT: ', reply);
    }
    ws.send(JSON.stringify(reply));
    return;
  }

  if (object.action === ACTIONS.UPLOAD.SPONSOR.DELETE) {
    // no path traversal out of the sponsors folder (shared/filenames.js)
    const filename = safeFileName(object.filename);
    if (filename) {
      removeFromFS(path.join(uploadDir, 'sponsors', filename));
      broadcastVersion('sponsors', filename, null, object.time);
      sendToWebsockets(ws, { ...object, value: filename, filename });
    }
    return;
  }

  if (object.action === READ_ACTIONS.UPLOAD.VERSIONS) {
    const reply = {
      action: ACTIONS.UPLOAD.VERSIONS,
      value: readUploadVersions(uploadDir, UPLOAD_FOLDERS),
      time: object.time,
    };
    if (isDevMode) {
      console.log('OUT: ', reply);
    }
    ws.send(JSON.stringify(reply));
    return;
  }

  if (
    object.action === READ_ACTIONS.UPLOAD.AVAILABLE_LOGOS ||
    object.action === READ_ACTIONS.UPLOAD.AVAILABLE_SPONSORS ||
    object.action === READ_ACTIONS.UPLOAD.AVAILABLE_BACKGROUNDS ||
    object.action === READ_ACTIONS.UPLOAD.AVAILABLE_SOUNDS
  ) {
    let files = readFilesFromFS(getFolder(object.action));
    if (object.action === READ_ACTIONS.UPLOAD.AVAILABLE_SOUNDS) {
      files = files.filter(isSoundFile);
    }
    if (isDevMode) {
      console.log('OUT: ', { action: object.action, value: files, time: object.time });
    }
    ws.send(
      JSON.stringify({
        action: object.action,
        value: files,
        time: object.time,
      }),
    );
    return;
  }

  if (object.action === ACTIONS.UPLOAD.SPONSOR.PLAY || object.action === ACTIONS.UPLOAD.SPONSOR.STOP) {
    sendToWebsockets(ws, {
      action: object.action,
      time: object.time,
    });
    return;
  }

  if (object.action.startsWith('READ.')) {
    // Antwort nur an anfragenden Websocket
    readValue(object.action)
      .then((rows) => {
        var value = rows?.value;
        var time = rows?.time;
        var action = rows?.action;
        if (isDevMode) {
          console.log('OUT: ', { action, value, time });
        }
        ws.send(
          JSON.stringify({
            action,
            value,
            time,
          }),
        );
      })
      .catch((error) => console.error('Fehler beim Lesen von ' + object.action + ':', error.message));
    return;
  }

  writeValue(object);
  sendToWebsockets(ws, object);
}

/**
 *
 * @param {string} key
 * @returns {any}
 */
async function readValue(action) {
  var key = action.slice(5);
  if (action.includes('GAMECLOCK')) {
    key = GAMETIME_DB_KEY;
  }

  switch (action) {
    case READ_ACTIONS.AWAY.NAME:
      return readValueFromDB(ACTIONS.AWAY.NAME, (v) => new String(v));
    case READ_ACTIONS.AWAY.LOGO:
      return readValueFromDB(ACTIONS.AWAY.LOGO, (v) => new String(v));
    case READ_ACTIONS.AWAY.COLOR:
      return readValueFromDB(ACTIONS.AWAY.COLOR, (v) => new String(v));
    case READ_ACTIONS.HOME.POINTS:
    case READ_ACTIONS.HOME.FOULS:
    case READ_ACTIONS.HOME.TOL:
    case READ_ACTIONS.AWAY.POINTS:
    case READ_ACTIONS.AWAY.FOULS:
    case READ_ACTIONS.AWAY.TOL:
    case READ_ACTIONS.TIME.PERIOD:
    case READ_ACTIONS.TIME.GAMECLOCK:
      return readValueFromDB(key, (v) => new Number(v));
    case READ_ACTIONS.POSESSION_ARROW:
    case READ_ACTIONS.DISPLAY.BACKGROUND:
    case READ_ACTIONS.DISPLAY.SPONSOR_OF_THE_DAY:
    case READ_ACTIONS.SETTINGS.GAMETIME:
      return readValueFromDB(key, (v) => new String(v));
    case READ_ACTIONS.TIME.IS_PAUSE:
      return readValueFromDB(key, (v) => v === '1' || v === 'true');
    default:
      throw new Error(`${action} not known for read.`);
  }
}

async function readValueFromDB(key, formatter) {
  const rows = db.prepare(`SELECT * FROM data WHERE key=?`).get(key);
  if (!rows) {
    throw new Error(`No row for key ${key}`);
  }
  return {
    key: rows.key,
    value: rows.value ? formatter(rows.value) : null,
    action: rows.action,
    time: rows.time,
  };
}

function writeValue(object) {
  var { action, time, value } = object;
  switch (action) {
    case ACTIONS.AWAY.NAME:
    case ACTIONS.AWAY.LOGO:
    case ACTIONS.AWAY.COLOR:
    case ACTIONS.HOME.POINTS:
    case ACTIONS.HOME.FOULS:
    case ACTIONS.HOME.TOL:
    case ACTIONS.AWAY.POINTS:
    case ACTIONS.AWAY.FOULS:
    case ACTIONS.AWAY.TOL:
    case ACTIONS.TIME.PERIOD:
    case ACTIONS.POSESSION_ARROW:
    case ACTIONS.DISPLAY.BACKGROUND:
    case ACTIONS.DISPLAY.SPONSOR_OF_THE_DAY:
    case ACTIONS.TIME.IS_PAUSE:
    case ACTIONS.SETTINGS.GAMETIME:
      updateValueInDB(action, value, action, time);
      break;
    case ACTIONS.TIME.GAMECLOCK.SET:
    case ACTIONS.TIME.GAMECLOCK.START:
    case ACTIONS.TIME.GAMECLOCK.PAUSE:
      updateValueInDB(GAMETIME_DB_KEY, value, action, time);
      break;
    case ACTIONS.TIME.TIMEOUT.SET:
    case ACTIONS.TIME.TIMEOUT.START:
    case ACTIONS.TIME.TIMEOUT.PAUSE:
      break;
    default:
      throw new Error(JSON.stringify(object) + ' does not include known action.');
  }
}

function updateValueInDB(key, value, action, time) {
  // String(value) keeps the previous storage format (e.g. true -> 'true', null -> 'null'), which readValue() relies on.
  const params = [String(value), action, time, key];
  try {
    db.prepare(`UPDATE data SET value=?, action=?, time=? WHERE key=?`).run(...params);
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
  const reply = (error) => {
    if (error) {
      console.error('Fehler beim Hochladen von ' + object.filename + ':', error.message ?? error);
    }
    const result = uploadResult(object, error);
    if (isDevMode) {
      console.log('OUT: ', result);
    }
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(result));
    }
  };

  let upload;
  try {
    upload = decodeUpload(object);
  } catch (error) {
    reply(error);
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
        reply();
        if (object.action === ACTIONS.UPLOAD.SPONSOR.ADD) {
          sendToWebsockets(ws, { action: object.action, time: object.time, filename: upload.filename });
        }
      },
      (error) => reply(error),
    )
    .catch((error) => console.error('Fehler nach dem Hochladen von ' + object.filename + ':', error));
}

/**
 * Tells all clients (also the sender) the new version of an uploaded file (null = deleted): its URL changes, so open
 * pages load the new file (client uploads.js, uploadSrc).
 */
function broadcastVersion(folder, filename, version, time) {
  const object = { action: ACTIONS.UPLOAD.VERSIONS, value: { [`${folder}/${filename}`]: version }, time };
  if (isDevMode) {
    console.log('OUT: ', object);
  }
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify(object));
    }
  });
}

function removeFromFS(filepath) {
  fs.rm(filepath, () => {
    if (isDevMode) {
      console.log(filepath + ' deleted!');
    }
  });
}

/**
 * Lists the uploaded files of a folder (logos, sponsors, backgrounds, sounds) in uploadDir, without hidden files.
 */
function readFilesFromFS(folder) {
  const folderPath = path.join(uploadDir, folder);
  if (!fs.existsSync(folderPath)) {
    return [];
  }
  return fs.readdirSync(folderPath).filter((file) => !file.startsWith('.'));
}

function sendToWebsockets(ws, object) {
  if (isDevMode) {
    console.log('OUT: ', object);
  }
  wss.clients.forEach((client) => {
    if (client !== ws && client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify(object));
    }
  });
}

function getFolder(action) {
  switch (action) {
    case ACTIONS.UPLOAD.LOGO:
    case READ_ACTIONS.UPLOAD.AVAILABLE_LOGOS:
      return 'logos';
    case ACTIONS.UPLOAD.SPONSOR.ADD:
    case ACTIONS.UPLOAD.SPONSOR.DELETE:
    case READ_ACTIONS.UPLOAD.AVAILABLE_SPONSORS:
      return 'sponsors';
    case ACTIONS.UPLOAD.BACKGROUND:
    case READ_ACTIONS.UPLOAD.AVAILABLE_BACKGROUNDS:
      return 'backgrounds';
    case READ_ACTIONS.UPLOAD.AVAILABLE_SOUNDS:
      return 'sounds';
    default:
      throw new Error(action + ' does not include known action for folder selection.');
  }
}
