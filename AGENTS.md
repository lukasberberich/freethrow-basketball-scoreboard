# AGENTS.md

Guidance for AI coding agents working in this repository.

## What this is

A local basketball scoreboard used at home games. A laptop at the scorer's table runs a small Node server. The browser
opens three different frontends:

| Route         | File                                                                                 | Purpose                                                                                   |
| ------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| `/controller` | [app/client/src/controller/Controller.jsx](app/client/src/controller/Controller.jsx) | Operator UI: score, fouls, timeouts, clocks, sponsors, sounds, settings                   |
| `/view`       | [app/client/src/view/View.jsx](app/client/src/view/View.jsx)                         | Full-screen display for fans on the gym TV (read-only)                                    |
| `/stream`     | [app/client/src/stream/Stream.jsx](app/client/src/stream/Stream.jsx)                 | Compact score bar (`height: 10vw`) for overlays in a live stream (read-only), no sponsors |
| `/doc`        | [app/client/src/manual/Manual.jsx](app/client/src/manual/Manual.jsx)                 | The manual (docs/Anleitung.md) as HTML, see "Manual page"                                 |
| `/`           | [app/client/src/App.jsx](app/client/src/App.jsx)                                     | Landing page with links to the four above                                                 |

The user-facing manual is in German ([docs/Anleitung.md](docs/Anleitung.md)). [README.md](README.md) is the (German)
project page for GitHub: short description, installation, technical overview. Keep features in the manual and
setup/build details in the README. All UI text is German. Keep new UI strings German and in the same style (mostly upper
case for dialogs and alerts).

## Folder structure

Everything the program itself needs lives in [app/](app/); everything around it (docs, packaging, CI, editor config)
stays outside.

| Path                       | Contents                                                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| [app/](app/)               | The program: one npm package (`package.json`, `vite.config.js`, `playwright.config.js`, `jsconfig.json`) for server and client |
| [app/e2e/](app/e2e/)       | Browser tests (Playwright, `*.spec.js`), see "Browser tests"                                                                   |
| [app/server/](app/server/) | Node server (`main.js`, `paths.js`, `security.js`, `uploads.js`)                                                               |
| [app/shared/](app/shared/) | Code used by server and client: `actions.js` (WebSocket action names), `websocket.js`, `soundboard.js`, `filenames.js`         |
| [app/client/](app/client/) | Vite root: `index.html`, `src/`, `public/` (bundled assets: buzzers, fonts, icons, favicon)                                    |
| `app/dist/`                | Built client (git-ignored, emptied by every `vite build`)                                                                      |
| `data/`                    | Runtime data, git-ignored: `db/`, `uploads/`, `config.json`                                                                    |
| [docs/](docs/)             | `Anleitung.md` (manual), `img/` (screenshots, logo)                                                                            |
| [scripts/](scripts/)       | `package.js` (portable build), `build-manual-page.mjs` (GitHub Pages), `generate-buzzer.mjs`, `release-notes.sh`               |
| `build/`, `release/`       | Packaging output (git-ignored)                                                                                                 |

The root `package.json` only holds tooling (esbuild, the `node` binary for packaging) and scripts that delegate to
`app/`.

## Tech stack

- **Server**: [app/server/main.js](app/server/main.js), plain Node (ESM, like all of `app/`), with `ws` and
  `mime-types`, plus the built-in `node:sqlite`. There is no framework. The project targets **Node 26** (devcontainer
  image, `node` npm dependency, CI); the minimum for `node:sqlite` without a flag is Node 22.13.
- **Client**: [app/client/](app/client/), SolidJS + `@solidjs/router` + `@solidjs/meta`, built with Vite. It uses plain
  JS/JSX, not TypeScript. `reconnecting-websocket` handles the socket.
- **Styling**: global CSS in [app/client/src/main.css](app/client/src/main.css). Layout is a 12×12 CSS grid (`.main`)
  with utility classes: `rs-N` = row span, `cs-N` = column span, `fs-N` = font size, plus `center`, `stretch`, and so
  on. Reuse these classes instead of adding one-off styles. Exception: a page that uses none of the shared classes (only
  the palette) keeps its styles in its own file next to the component, e.g.
  [manual/manual.css](app/client/src/manual/manual.css) for `/doc`.
- **Colors**: palette as CSS variables in `:root` of [main.css](app/client/src/main.css): `--positive`, `--negative`,
  `--action` (each with `-hover` / `-active`), `--on-color` (text on them), `--neutral` (+ `-hover` / `-active`),
  `--surface`, `--highlight` (`--on-highlight` = text on it), `--display-background` (display/stream without background
  image, `m.NO_BACKGROUND_COLOR`). Use these instead of literal colors (`.btn-add` / `.btn-sub` / `.btn-primary` are
  built on them). Inside the controller's `#main` and in every `dialog`, `--surface` and `--neutral*` are overridden
  with tones mixed from the controller's text color, and `--highlight` is the text color itself (`--on-highlight` its
  background color; Bootstrap's button focus shadow is built from `--highlight`). Dialogs take the controller's colors:
  the Controller sets `--line-color`, `--dialog-background` and `color-scheme` (`m.getColorScheme`) on `#main`, on the
  `.controller-dialogs` wrapper and on the menu `#menu` (panel in the dialog style), and the `dialog` rules in main.css
  read them (background, text, borders, inputs, neutral `.btn` as tiles, titles). So no literal grays or `white` in
  dialog styles; use `var(--dialog-border)`, `var(--surface)`, `.hint` (opacity). Destructive confirm dialogs use
  `DANGER_DIALOG_STYLE` from `ConfirmDialog.jsx`. View and Stream still use some literal colors (bonus red, possession
  arrow).
- **Formatting**: Prettier ([.prettierrc](.prettierrc)): single quotes, `printWidth: 120`, `proseWrap: always`.
- **Code style**: always use braces for `if`, with the body on its own line, also for guard clauses. Never write a
  single-line `if (x) return;`. Prettier does not enforce this.
- **Tests**: Vitest (v3, matches Vite 5) in [app/](app/), environment `node` (set in
  [app/vite.config.js](app/vite.config.js), which also sets `test.dir` to all of `app/`; no jsdom, no component tests).
  Test files sit next to the code as `*.test.js` ([gametime.test.js](app/client/src/gametime.test.js),
  [main.test.js](app/client/src/main.test.js)). Run `npm test` (root or `app/`) or `npm run test:watch` in `app/`. Only
  pure functions are tested, the clock and period logic is tested through
  [clocklogic.test.js](app/client/src/clocklogic.test.js) (incl. whole simulated games); the Controller glue itself and
  the components are not (in Vitest; see the browser tests below). No linter. The tests are part of the build:
  `npm run build` in `app/` is `vitest run && vite build`, so a failing test stops the build and `npm run package`.
  [.github/workflows/test.yml](.github/workflows/test.yml) runs them on every push and pull request; the release
  workflow runs them as its own step before packaging.
- **Add tests with every change, where possible**: new or changed behavior (bug fixes included) gets new or updated
  tests in the matching `*.test.js`. If the logic sits in a component, move it into a pure function in a plain `.js`
  module (as with `clocklogic.js` / `gametime.js`) and test that instead of leaving it untested. Run `npm test` before
  finishing. Where tests are not practical (markup, styling, audio, WebSocket/server code), say so and describe how the
  change was checked instead, or add a browser test (below) when the behavior shows in the browser.
- **Browser tests**: Playwright Test in [app/e2e/](app/e2e/) (`*.spec.js`, excluded from Vitest), config
  [app/playwright.config.js](app/playwright.config.js), Chromium only. Run `npm run test:e2e` in `app/` (not part of
  `npm test` / `npm run build`; CI runs them as the `e2e` job of test.yml, with the HTML report and traces as artifact
  on failure). `global-setup.js` builds the client into `app/dist` once per run (`E2E_SKIP_BUILD=1` skips that when only
  tests changed). Import `test` / `expect` from [e2e/fixtures.js](app/e2e/fixtures.js), not from `@playwright/test`:
  - every test gets its **own server** (`scoreboard` fixture: `app/server/main.js --port <free> --data-dir <temp>`), so
    each test starts with a new game, no uploads and default config, and tests run in parallel; `baseURL` points to it
    (`page.goto('/controller')`). Several pages of one test (`context.newPage()`) share that server, e.g. controller and
    view. The server's output is attached to a failed test.
  - a JavaScript error on any page fails the test (`weberror`).
  - `playedSounds(page)` lists the file names the page started with `play()` (buzzers only play on the controller);
    Chromium runs with `--autoplay-policy=no-user-gesture-required`.
  - Helpers in [e2e/helpers.js](app/e2e/helpers.js): `open(page, route)` / `reload(page)` wait until the page's
    WebSocket has answered every `READ.*` of `init()` (a late answer would otherwise overwrite what the test just did,
    e.g. the selected period), so use them instead of `page.goto` / `page.reload` on controller, view and stream. They
    wait for every open socket of the page, also the one of the controller's live preview (iframe with `/view`).
    `selectPeriod` (clicks the period's tile), `setGameClock` (fills the fields, `clockField(page, 'Minuten')`),
    `clickMenu` (the ⋮ menu opens on hover), `expectAlert`; `syncDisplay(controller, view)` adds a foul and waits for it
    on the view, so everything sent before has arrived (needed before asserting that something did _not_ change there).
  - Clocks: `pauseClock(page, time)` before `open` installs Playwright's fake clock and pauses it, so `Date`, timeouts
    and the clock intervals only move with `page.clock.runFor(ms)` (deterministic, e.g. the 3 s before a pause). It
    stays across reloads. Give every page of a test the same time, since the displays compute the running clock from the
    message time (`getNewTimerToStart`). Tests that depend on the local time set `test.use({ timezoneId })`.
  - Selectors: the existing ids (`#home`, `#away`, `#period`, `#game-clock`, ...), classes and German button texts; add
    a `data-testid` only where neither works. `NonFocusableButton` does not pass on an `id` (the start/stop button is
    `#game-clock .time-button`). Under a minute the game clock shows `SS.t` (`00.0`), not `MM:SS.t`.
  - [e2e/bugfixes.spec.js](app/e2e/bugfixes.spec.js) covers the bugs of 3b016d5 that only show in the browser. Each test
    was checked to fail with its fix reverted; do the same for a new regression test (revert, `vite build`,
    `E2E_SKIP_BUILD=1 npx playwright test -g <name>`).

## Running

```bash
# install
npm install && npm install --prefix app

# production-like: build the client, then serve app/dist and the WebSocket (/ws) on :3000
npm run build --prefix app
node app/server/main.js            # binds 127.0.0.1 (same as `npm start`)
node app/server/main.js --host     # binds 0.0.0.0 (needed so other devices, e.g. a streaming PC, can open /view or /stream)
node app/server/main.js --open     # opens /controller and /view in the default browser after start

# development
node app/server/main.js --dev      # verbose IN/OUT logging; serves app/client/public instead of app/dist (uploads still go to data/uploads)
npm run dev --prefix app           # Vite dev server on :4200 (serves the app, proxies /logos, /sponsors, /backgrounds, /sounds and the WebSocket /ws to :3000, so the Node server must run too)
# in dev mode open http://localhost:4200/controller — :3000 answers 404 because app/client/public has no index.html
```

Flags can be combined (`node app/server/main.js --dev --host`); they are parsed by `getStartOptions()` in
[app/server/startup.js](app/server/startup.js) (tested in `startup.test.js`). `--port <n>` (or `--port=<n>`, default
`DEFAULT_PORT` = 3000) sets the one port of HTTP and WebSocket, e.g. a free one for tests while a server already runs;
the Vite proxy always targets 3000. `--data-dir <folder>` (or `--data-dir=<folder>`, relative to the working directory)
puts `db/`, `uploads/` and `config.json` into that folder instead of the default `dataDir` (also when packaged), e.g. a
fresh temp folder for tests, so they never touch the real `data/`. The packaged executable always behaves like
`--host --open` (`--no-open` turns the browser off), so there is no start script. Paths are resolved relative to
`main.js`, not the working directory: `staticDir` (`app/dist`, with `--dev` `app/client/public`) and `dataDir` (=
`data/` at the repo root, holds `db/`, `uploads/` and `config.json`). The gym laptop runs the portable release (double
click on the executable); running from the repo is only for development. The devcontainer forwards ports 3000 and 4200.

[.vscode/launch.json](.vscode/launch.json) has `Launch Node` (`app/server/main.js --dev`), `Launch Front` (Vite dev
server in `app/`) and the compound `Launch Node + Front`, which starts both.

### Packaging

`npm run package` (or `package:win` / `package:linux`) builds the client and runs
[scripts/package.js](scripts/package.js). The script:

- bundles `app/server/main.js` (ESM) with esbuild into one CommonJS file (the SEA main; `import.meta.dirname` is defined
  as `""`, it is only used outside the package),
- turns it into a Node Single Executable Application with `node --build-sea` (Node >= 25.5; the config's `executable` is
  the target's Node binary). That binary must be the _same_ version as the Node running the script (the Windows
  `node.exe` is downloaded into `build/node-cache/`). npm scripts use the `node` npm dependency
  (`node_modules/.bin/node`), so its version is the one that gets shipped.
- for Windows, first copies `node.exe` with our icon (`app/client/public/favicon.ico`) and version info
  (`brandWindowsBinary()`, devDependencies `resedit` + `pe-library`, pure JS, so it works on Linux CI; the version is
  the pushed tag, else the root `package.json` version) and uses that copy as the SEA base binary,
- writes `release/scoreboard-<platform>/` with the executable, `public/` (copy of `app/dist`), `LICENSE` and
  `THIRD_PARTY_LICENSES.txt`. `THIRD_PARTY_LICENSES.txt` is generated on every run (`getThirdPartyLicenses()`): Node's
  `LICENSE` (downloaded from GitHub into `build/node-cache/`), the license file of every production dependency of `app/`
  (transitively, from `node_modules`) and Vite's own license (its modulepreload helper is in the client bundle). A
  package without a license file gets the MIT template, any other license stops the build. New production dependencies
  are picked up automatically; code bundled from elsewhere must be added by hand.

[.github/workflows/release.yml](.github/workflows/release.yml) runs `npm run package` on `ubuntu-latest`. A pushed `v*`
tag creates a GitHub Release with `scoreboard-win-x64.zip` and `scoreboard-linux-x64.tar.gz`; a manual run
(`workflow_dispatch`) only uploads them as a workflow artifact (30 days). The release notes come from
[scripts/release-notes.sh](scripts/release-notes.sh): the annotated tag's message (signature stripped), then
`## Changes in Detail` with the commit subjects since the previous `v*` tag (checkout uses `fetch-depth: 0`, and the tag
is fetched again so it stays annotated). Tag with `git tag -a vX.Y.Z --cleanup=verbatim -F notes.md`: without `verbatim`
Git strips lines starting with `#` (Markdown headings).

All server paths come from `resolvePaths()` in [app/server/paths.js](app/server/paths.js) (tested in `paths.test.js`).
When packaged (`require('node:sea').isSea()`), `dataDir` is the executable's folder (so `db/`, `uploads/` and
`config.json` sit next to the exe, as the manual describes) and `staticDir` is `public/`. Because of this, the server
must have **no native dependencies** (that is why images are scaled in the browser and `node:sqlite` is used). `build/`
and `release/` are git-ignored.

## Architecture

### Communication: WebSocket on the HTTP port, path `/ws`

The WebSocket server is attached to the HTTP server (`new WebSocketServer({ server, path: WEBSOCKET_PATH })`), so there
is only one port. Every client opens `ws://<host>:<port>/ws`, i.e. host and port of its own page (`getWebSocketUrlFor()`
in [app/shared/websocket.js](app/shared/websocket.js), tested in `websocket.test.js`; `wss:` on https pages). The Vite
dev server proxies `/ws` to the Node server on 3000 ([app/vite.config.js](app/vite.config.js), `ws: true`,
**`changeOrigin: false`**, see below). Other upgrade paths are refused with 400. Messages are JSON shaped like
`{ action, value, time, filename? }`.

- **Who may connect**: `verifyClient` with `isAllowedOrigin()` ([app/server/security.js](app/server/security.js), tested
  in `security.test.js`). Browsers send the page's `Origin`; it must have the same host name **and port** as the
  WebSocket's `Host` header (a missing port is the protocol's default, so `--port 80` works), the port must be the
  server's (`--port`) or 4200 (Vite dev server), and the host name must be `localhost`, an IP address or the machine's
  name (`os.hostname()`, also `.local`). Otherwise any website open on the laptop could control the scoreboard. No
  `Origin` (non-browser clients) is allowed. A proxy in front of the server must keep the `Host` header (Vite:
  `changeOrigin: false`), otherwise the connection is refused. A new port or dev setup must be added there.
- **File names from messages** (uploads and deletes) always go through `safeFileName()`
  ([app/shared/filenames.js](app/shared/filenames.js)), never straight into `path.join`: base name only (no path
  traversal out of the upload folders), umlauts → `ae`/`oe`/`ue`/`ss`, everything except `A-Z a-z 0-9 . _ -` → `_`. The
  controller uses it too before uploading, so both agree on the name, and the name is URL-safe as it is (the static file
  server does not URL-decode paths).

- **Write actions** (`ACTIONS.*`, e.g. `HOME.POINTS`): the server persists the value through `writeValue()`, then
  **broadcasts it to all other clients, not back to the sender** (`sendToWebsockets`).
- **Read actions** (`READ.*`, e.g. `READ.HOME.POINTS`): the server answers **only the requesting socket**. The reply
  uses the _stored_ action name (e.g. `HOME.POINTS`, or the last gameclock action), so clients handle replies with the
  same `switch` as live updates.
- On `onopen`, each client calls `init()`, which sends one `READ.*` for every piece of state it needs.
- **Uploads** (`UPLOAD.LOGO`, `UPLOAD.SPONSOR.ADD`, `UPLOAD.BACKGROUND`) send a base64 data URL. The controller scales
  the image in the browser first (`scaleImage` with `UPLOAD_IMAGE_SIZE` in
  [app/client/src/images.js](app/client/src/images.js): logo 256px, sponsor 1000px, background 1920px, aspect ratio
  kept, never enlarged; png/jpg/webp keep their format, gif/bmp/avif/svg become PNG; SVG is always rasterized, never
  stored as is, since a script in it would run on the scoreboard's origin). The server only decodes it and writes it to
  `<uploadDir>/{logos|sponsors|backgrounds}/` under its `safeFileName()` (`decodeUpload()` in
  [app/server/uploads.js](app/server/uploads.js), tested in `uploads.test.js`; also for `UPLOAD.SOUND`). Images are
  refused unless file name and data URL are png / jpg / jpeg / webp (`isStoredImageFile()` in
  [app/shared/filenames.js](app/shared/filenames.js)), so no client can store e.g. an `.html` or `.svg` file that would
  be served from the scoreboard's origin. Once the file is written, or the upload failed, the server answers **only the
  uploading socket** with `UPLOAD.RESULT` = `{ upload, filename, ok }` (`filename` as the client sent it);
  `UPLOAD.SPONSOR.ADD` is broadcast to the others only after the write. The controller uploads several selected files
  one after the other and waits for each answer (`createUploadTracker()` in
  [app/client/src/uploads.js](app/client/src/uploads.js): no answer within `UPLOAD_TIMEOUT` = 30 s counts as failed);
  the loading animation runs until then, failures are shown in one alert. Drag & drop uses the same path:
  `dropFiles(getInput, isDisabled)` ([dropFiles.js](app/client/src/dropFiles.js)) puts dropped files into the upload's
  file input and fires its `change` (styling: `.drop-target` in main.css, optional `data-drop-label` = text in the
  middle; a drop zone must not scroll itself, its overlay would scroll away); the Controller calls
  `preventFileDropNavigation()` so a file dropped elsewhere does not make the browser leave the page. `uploadDir` is
  `data/uploads/` (git-ignored; packaged: `uploads/` next to the exe), also with `--dev`: the Vite dev server proxies
  `/logos/`, `/sponsors/`, `/backgrounds/` and `/sounds/` to the Node server ([app/vite.config.js](app/vite.config.js)).
  The upload folders (`UPLOAD_FOLDERS` in main.js) are served and listed (`READ.UPLOAD.AVAILABLE_*`) **only from
  `uploadDir`**; nothing of them is bundled in `app/client/public`. Every other path is served only from `staticDir`.
- **Logos**: none is bundled. No logo = `null` (`''` on the wire, like backgrounds) for `CONFIG.HOME_LOGO` and
  `AWAY.LOGO`; clients read values through `m.normalizeLogo` (also maps old `'null'`). All three screens render logos
  with [TeamLogo.jsx](app/client/src/components/TeamLogo.jsx) (logo + `image-shadow` copy), which shows the inline
  basketball SVG `m.BASKETBALL_LOGO_URL` (`m.getLogoSrc`) when there is no logo or the file fails to load. The team
  settings dialog has a "KEIN LOGO" tile and an × per uploaded logo: `UPLOAD.LOGO.DELETE` (`UPLOAD.LOGO_DELETE`) deletes
  `<uploadDir>/logos/<safeFileName>` right away; a team using it gets none (`m.logoAfterDelete` in the controller and
  the dialog; the server clears `config.homeLogo` / the `AWAY.LOGO` row and broadcasts `CONFIG.HOME_LOGO` /
  `AWAY.LOGO`).
- **Soundboard**: 6 buttons, the controller shows only those with a sound (`visibleSoundboardSlots`),
  `CONFIG.SOUNDBOARD` (config.json) = array of `{ name, sound }` (`sound` = file name in `<uploadDir>/sounds/` or
  `null`). Rules and helpers (`normalizeSoundboard`, `soundboardAfterDelete`, `getSoundLabel`, `isSoundFile`,
  `SOUND_EXTENSIONS`) live in [app/shared/soundboard.js](app/shared/soundboard.js), used by the server (normalize on
  write and read) and re-exported by `main.js`. `UPLOAD.SOUND` sends the file **unchanged** as a data URL
  (`readFileAsDataUrl`, max `MAX_SOUND_FILE_SIZE` = 20 MB, both in `uploads.js`); the server only accepts
  `SOUND_EXTENSIONS` and stores it under its `safeFileName()`. `UPLOAD.SOUND.DELETE` (`UPLOAD.SOUND_DELETE`) deletes the
  file right away; buttons with that sound keep their name, lose the sound, and the server broadcasts
  `CONFIG.SOUNDBOARD`. Edited in [SoundboardSettingsDialog.jsx](app/client/src/components/SoundboardSettingsDialog.jsx)
  (menu `SOUNDBOARD-EINSTELLUNGEN`: name and sound per button; below, the uploaded sounds with preview, delete and
  upload). No sound is bundled.
- **Backgrounds**: none is bundled. `UPLOAD.BACKGROUND.DELETE` deletes `<uploadDir>/backgrounds/<safeFileName>`; not
  broadcast. No background = `''` on the wire (`null` is stored as SQL NULL and read back as `null`); `m.getMainStyle`
  then shows plain dark gray.
- **`config.json`** (in `dataDir`, git-ignored, created on first change; `loadConfig`/`saveConfig` in
  [app/server/main.js](app/server/main.js)) holds settings that outlive the daily DB. **All config changes use the
  `ACTIONS.CONFIG` category** (`CONFIG.*` / `READ.CONFIG.*`), never `SETTINGS.*` (that is game state in the DB). The
  server handles them generically via `CONFIG_ENTRIES` (action → config key + `normalize`), before
  `writeValue`/`readValue`: writes are saved and broadcast, reads answer with the `CONFIG.*` name. To add one: action in
  [app/shared/actions.js](app/shared/actions.js), `DEFAULT_CONFIG`, `CONFIG_ENTRIES`, and the controller's
  `init()`/`onmessage`/effect.
  - `CONFIG.DEFAULT_BACKGROUND`: file name or `null` (`''` on the wire = none). `DB_ROWS` seeds `DISPLAY.BACKGROUND`
    from it; `reset()` in the controller uses it; deleting the default background clears it. Set in the dialog with the
    `STANDARD` checkbox.
  - `CONFIG.DISPLAY_MIRRORED`: boolean (`true` / `'true'` → true, anything else false), see View.
  - `CONFIG.DISPLAY_TEXT_COLOR` (text on `/view` and `/stream`, read by `BaseView`),
    `CONFIG.CONTROLLER_BACKGROUND_COLOR`, `CONFIG.CONTROLLER_TEXT_COLOR`: `'#rrggbb'` (`colorEntry`; invalid values fall
    back to `DEFAULT_CONFIG`). The controller's effects send them back after reading; `saveConfig` ignores unchanged
    values, so the file is only written on real changes.
- **Team settings** (name, logo, color of both teams) are edited in one dialog,
  [TeamSettingsDialog.jsx](app/client/src/components/TeamSettingsDialog.jsx) (only via the menu `TEAM-EINSTELLUNGEN`;
  team names and logos in the controller are not clickable). **Home** = `CONFIG.HOME_NAME` / `CONFIG.HOME_LOGO` /
  `CONFIG.HOME_COLOR` (config.json: every change is the new default; there is no `HOME.NAME` / `HOME.LOGO` in the DB
  anymore, `BaseView` reads `CONFIG.HOME_LOGO`). **Away** = `AWAY.NAME` / `AWAY.LOGO` / `AWAY.COLOR` (daily DB;
  `reset()` restores `m.DEFAULT_AWAY_*`). The colors are only a frame around `#home` / `#away` in the controller.
- **Swapping the teams in the controller**: checkbox `TEAMS IM CONTROLLER TAUSCHEN` in the controller settings =
  `CONFIG.CONTROLLER_SWAPPED` (config.json, controller signal `controllerSwapped`). Both halves are one component,
  `TeamPanel(side, team)` in the Controller: `side` ('left' | 'right') fixes the mirrored arrangement, `team` (accessor
  into `TEAMS`, see `leftTeam` / `rightTeam`) the signals; the panel id follows the team (`#home` / `#away`).
- `DB_ROWS` in [app/server/main.js](app/server/main.js) lists every DB key with its default (`initial`) and its read
  conversion (`parse`); `openDB()` inserts all of them with `INSERT OR IGNORE`, so rows added in later versions also
  land in a DB created earlier the same day. `writeValue()` / `readValue()` look the key up there. Actions that are only
  relayed (timeout clock, sponsor play/stop) are in `RELAY_ONLY_ACTIONS`.
- `UPLOAD.SPONSOR.PLAY/STOP` are only relayed. `TIME.TIMEOUT.*` is relayed but **not persisted**.

**The action constants** (`ACTIONS`, `READ_ACTIONS`, `GAMETIME_DB_KEY`) live once in
[app/shared/actions.js](app/shared/actions.js), imported by the server and re-exported by
[app/client/src/main.js](app/client/src/main.js) (so the client keeps using `m.ACTIONS` etc.).
[actions.test.js](app/shared/actions.test.js) checks the naming rules (an action is named after its path, every `READ.*`
answers with an existing write action). When you add or rename an action, change it there and also update:

1. `DB_ROWS` (default value and read conversion) in [app/server/main.js](app/server/main.js), or `CONFIG_ENTRIES` /
   `RELAY_ONLY_ACTIONS`.
2. The `init()` and `onmessage` handlers in Controller and/or
   [app/client/src/components/BaseView.jsx](app/client/src/components/BaseView.jsx).

### Persistence: SQLite

- The DB file is `data/db/<YYYY-MM-DD>.db` (git-ignored; packaged: `db/` next to the exe), opened with the synchronous
  `DatabaseSync` from `node:sqlite`. It only binds strings, numbers, `null` and buffers (see `toDBValue`). A **new DB is
  created every day** with defaults. Restarting on the same day resumes the game state.
- There is one table, `data(key PRIMARY KEY, value TEXT, action TEXT, time TEXT)`, with one row per state key. For
  everything except the gameclock, `key === action`. The gameclock is stored under `TIME.GAMECLOCK` (`GAMETIME_DB_KEY`),
  and `action` holds the last `TIME.GAMECLOCK.SET|START|PAUSE`. On read, a `START` value plus its `time` lets clients
  work out the remaining time.
- Always use parameterized queries (`?` placeholders), as `openDB()` and `updateValueInDB` do (statements prepared once:
  `selectRow`, `updateRow`). Values go through `toDBValue`: booleans are saved as `'true'`/`'false'` (the `parse` of
  `TIME.IS_PAUSE` depends on that), `null`/`undefined` as SQL NULL.

### Controller: the source of truth for game logic

[Controller.jsx](app/client/src/controller/Controller.jsx) is a large component (~1300 lines) built on Solid signals.

- Each state signal has a `createEffect(on(signal, ..., { defer: true }))` in `createEffects()` that sends the new value
  to the server. To change state, **call the setter**. The effect handles syncing, so don't add manual `sendValue` calls
  next to setters.
- The **clocks run in the controller** with `setInterval(..., 100)` ticks (`gameClockTick()` / `timeoutClockTick()`).
  The **rules are pure functions in [app/client/src/clocklogic.js](app/client/src/clocklogic.js)** (`gameClockTick`,
  `timeoutClockTick`, `getNextPeriodState`, `canStartOvertime`): they get the game state and `gameSettings` and return
  the new values, the buzzer and what happens at 0 (`CLOCK_END`). The Controller only carries that out (signals, audio,
  intervals, 3 s delay, dialogs). Change rules in `clocklogic.js` and its tests, not in the Controller. No basketball
  rules are hard-coded; they come from the `gameSettings` signal (see "Game time settings" below):
  - end of a period: long buzzer, then (after 3s) the period's `pauseAfter` starts. After the last regular period or an
    OT the game stops, and if the score is tied a confirm dialog offers `startOvertime()`.
  - end of a pause (or of PREGAME): `startNextPeriod()` sets the clock to the next period's `duration` and applies
    `setTol` / `resetFouls`.
  - `warnBuzzerAt`: short buzzer this long (tenths of a second) before a pause ends; `null` = none. `tolCap`: caps TOL
    while the period is running.
  - short buzzer at 10 s of a timeout; mid buzzer at the end of a timeout.
  - The timeout clock has no tile of its own: the running timeout's team (`timeoutTeam` signal) shows the time in its
    `TIMEOUT` button; both buttons are disabled during a timeout, a team's also at TOL 0.
  - `#early-end` (`VORZEITIG BEENDEN`): `c.getEarlyEnd` decides what it ends: a running timeout (right away, TOL not
    given back), else the pause (also in the 3 s before it, signal `pauseStarting`) or PREGAME (after a confirm:
    `startNextPeriod()` with the clock stopped, no buzzer).
- Received `TIME.GAMECLOCK.*` (READ reply on load, or a second open controller) only make the **local** clock follow
  (`START` starts the local interval, `SET`/`PAUSE` stop it) and must **never be sent back** (no `action` on the
  signal). Re-sending made two open controllers bounce `START` endlessly, so the clock could not be paused.
- `startOvertime()` (confirm dialog or menu) starts the pause before the next OT. `reset()` restores all defaults except
  the game time settings.
- Audio (buzzers, soundboard) only plays on the controller. Buzzers come from `app/client/public/audio/`, soundboard
  sounds from `/sounds/` (uploads, see "Soundboard"; a second click on a playing button stops it). The buzzer is
  synthesized by [scripts/generate-buzzer.mjs](scripts/generate-buzzer.mjs)
  (`npm run generate:buzzer -- --duration <s> --out <file>`; partial table measured from a hall buzzer, no recording, so
  no third-party license).
- Spacebar toggles the gameclock (except while focus is in an `<input>`).
- The controller does **not** show the uploaded background or `CONFIG.DISPLAY_TEXT_COLOR` (those are for `/view` and
  `/stream`, edited in [DisplaySettingsDialog.jsx](app/client/src/components/DisplaySettingsDialog.jsx), menu
  `ANZEIGE-EINSTELLUNGEN`). Its own colors are `CONFIG.CONTROLLER_BACKGROUND_COLOR` / `CONFIG.CONTROLLER_TEXT_COLOR`
  (config.json), edited in [ControllerSettingsDialog.jsx](app/client/src/components/ControllerSettingsDialog.jsx) (menu
  `CONTROLLER-EINSTELLUNGEN`, also holds `CONFIG.CONTROLLER_SWAPPED` and `CONFIG.CONTROLLER_PREVIEW`). Borders use
  `var(--line-color)`. Nothing is kept in `localStorage`.
- Lower area of the controller: `#sponsors` (one start/stop button for the sponsors, green while playing, disabled in
  PREGAME because the View shows the sponsor of the day or all sponsors there on its own and ignores `sponsorsPlaying`;
  going back to PREGAME stops them; and the sponsor of the day), `#preview` (live picture of `/view` in an iframe, 16:9,
  `pointer-events: none`, a click on the link around it opens `/view` in a new tab; only with
  `CONFIG.CONTROLLER_PREVIEW`, which the signal treats as off until it was read; switched off, its place stays empty)
  and `#soundboard`. Sponsors are uploaded, searched, deleted (with confirm) and chosen as sponsor of the day only in
  [SponsorSettingsDialog.jsx](app/client/src/components/SponsorSettingsDialog.jsx) (menu `SPONSOREN-EINSTELLUNGEN`):
  uploads and deletes happen right away, the sponsor of the day only with "Übernehmen".
- Dialogs are separate components in [app/client/src/components/](app/client/src/components/) (`*Dialog.jsx`). All of
  them sit in the `.controller-dialogs` wrapper, outside `#main` (whose grid and button styles would apply).
- The game clock dialog ([GameClockDialog.jsx](app/client/src/components/GameClockDialog.jsx)) has one field each for
  minutes, seconds and tenths (typing, ▲ / ▼, arrow keys, mouse wheel, Enter = OK); the rules are pure functions in
  [clockinput.js](app/client/src/clockinput.js) (tested in `clockinput.test.js`). The period dialog shows tiles from
  `getPeriodTiles()` in `gametime.js` (up to `MAX_OVERTIMES` = 5 overtimes).

### View and Stream: passive displays

Both wrap their markup in [BaseView](app/client/src/components/BaseView.jsx), a render-prop component
(`{({ state, setState, getPosessionArrowStyle }) => ...}`). It owns the WebSocket, the `createStore` state and its own
local clock intervals. To change behavior shared by both displays, edit `BaseView`. To change layout, edit the
individual view.

- When a client receives `TIME.GAMECLOCK.START`, it calls `getNewTimerToStart(value, time)` to subtract the time already
  elapsed since the controller sent the message, then counts down locally. It uses the client clock, so the machines'
  system clocks must roughly agree.
- `period === 0` (PREGAME) renders a separate pregame layout (countdown plus sponsors / sponsor of the day).
- `sponsors.sponsorsPlaying` switches the View to a compact layout with the rotating sponsor carousel
  ([SponsorImage.jsx](app/client/src/components/SponsorImage.jsx)).
- **Team sides on the View**: `m.getLeftTeam(controllerSwapped, displayMirrored)` (tested in main.test.js), exposed by
  BaseView as `leftTeam()` / `rightTeam()`. The View follows the controller (also when it is swapped);
  `display.mirrored` (`CONFIG.DISPLAY_MIRRORED`, checkbox `ANZEIGE SPIEGELN` in the display settings dialog) turns it
  the other way round, e.g. TV behind the operator. The Stream does not swap teams. View.jsx keeps its left and right
  markup blocks and only swaps the data; the block ids follow the team, because BaseView's points animation queries
  `#home` / `#away`. `getPosessionArrowStyle('left' | 'right')` colors the arrow for `POSESSION_ARROW` (a direction); it
  depends only on `display.mirrored` (arrows turned), not on `controllerSwapped`.

### Game time settings

[app/client/src/gametime.js](app/client/src/gametime.js) defines the game structure (`GameSettings`: `periodLabel`,
`pregameClock`, `periods[]`, `overtime`), the presets (`Erwachsene 4x10` = default, `U12 8x5`) and pure helpers
(`getPeriodConfig`, `getPeriodDisplay`, `getPeriodOptions`, `parseSettings`, ...). Put rule logic there, not in the
components.

- Edited in [GameSettingsDialog.jsx](app/client/src/components/GameSettingsDialog.jsx) (menu `SPIELZEIT-EINSTELLUNGEN`).
  Saving asks for confirmation, then applies the settings and calls `resetGame()` (game state only; `reset()` also
  resets logos and the background; config values such as text colors stay).
- Synced as a JSON string via `SETTINGS.GAMETIME` and stored in the day's DB. The server stores `null` by default, and
  clients map `null` to the default preset with `parseSettings()`, so the defaults exist only in `gametime.js`.
- View and Stream get the settings through `BaseView` (`state.gameSettings`) for the period labels.

### Domain conventions

- **All times are in tenths of a second** (integers). Use the helpers `m.minutes(n)` / `m.seconds(n)` and format with
  `m.getTimeToDisplay()`.
- **Period** (never "quarter": a game is not necessarily 4 quarters): `0` = PREGAME, `1…n` = regular periods, `> n` =
  OT, where `n = gameSettings.periods.length`. Use `getPeriodDisplay(settings, period)` from `gametime.js`.
  `TIME.IS_PAUSE` says whether the clock is currently a break timer or game time.
- **TOL** = timeouts left. Fouls `>= 5` = team is in the bonus (shown red).
- `POSESSION_ARROW` is a **direction** on the court, `'left' | 'right' | ''` from the controller's perspective, not a
  team: swapping the teams in the controller does not change it. ("Posession" is spelled this way throughout the code;
  keep it consistent.)
- Uploaded files are always plain file names (signals, lists, DB, messages). Build their URLs only with `fileSrc()`
  ([uploadVersions.js](app/client/src/uploadVersions.js)) or, in pure functions, `uploadSrc(folder, name, versions)`: it
  appends the file's version (`?v=<mtime>`). The server sends all versions on `READ.UPLOAD.VERSIONS` and broadcasts
  `UPLOAD.VERSIONS` to **all** clients (also the sender) after every upload or delete, so open pages reload a replaced
  file. Versioned URLs are cached for good (`immutable`), unversioned ones revalidated (`no-cache` + 304).
- No default logo or background is bundled: without a logo the basketball SVG is shown (see "Logos"), without a
  background plain dark gray (see `config.json`).

### Manual page (`/doc`)

[docs/Anleitung.md](docs/Anleitung.md) stays the only source; it is rendered to HTML **at build time** by the Vite
plugin `markdownHtml()` in [app/markdown.js](app/markdown.js) (tested in `markdown.test.js`):
`import html from '.../Anleitung.md?html'` gives a plain HTML string, `Manual.jsx` shows it with `innerHTML` (styles:
`.manual` in [manual.css](app/client/src/manual/manual.css), next to the component). `marked` and
`marked-gfm-heading-id` are devDependencies only, nothing of them is bundled.

- Heading ids follow GitHub (`github-slugger`), so the manual's table of contents works on GitHub and on `/doc`. The
  test checks that every `#anchor` of the manual has its heading, so a renamed heading needs its links updated.
- Relative image paths become Vite asset imports (hashed in `app/dist/assets`, so they are in the release). Relative
  links to other repository files (e.g. `../README.md`) point to the file on GitHub (`REPO_FILE_URL`).
- `docs/` is outside the Vite root: the dev server allows it via `server.fs.allow` in
  [app/vite.config.js](app/vite.config.js).
- The controller menu opens `/doc` in a new tab (`target="_blank"`): leaving the controller would stop its clocks.
- **Version**: `insertVersion()` puts "Version X.Y.Z" below the manual's title (`.manual-version`). The version comes
  from `getReleaseVersion()` in [app/version.js](app/version.js) (tested in `version.test.js`): the pushed tag in GitHub
  Actions, otherwise the root `package.json`'s. [scripts/package.js](scripts/package.js) uses the same function for the
  Windows version info, so `/doc` and the executable always agree.
- **GitHub Pages**: the manual of the **latest version tag** is published at
  `https://lukasberberich.github.io/freethrow-basketball-scoreboard/doc/` (like the app's `/doc`, `MANUAL_PAGE_DIR`);
  the site root only forwards there (`buildRedirectPage()`).
  [scripts/build-manual-page.mjs](scripts/build-manual-page.mjs) (`npm run build:pages [-- --version <tag>]`, needs
  `app/` installed) writes `build/pages/index.html` (the redirect) and `build/pages/doc/`: `index.html` (same markup as
  `Manual.jsx`; CSS = `:root` palette of main.css + Roboto + manual.css, inline), the images under their paths relative
  to `docs/` (none may lie outside `docs/`), the Roboto font with its license and the favicon. Everything the page loads
  sits in `doc/`, so its URLs are plain relative paths (no `<base>`, which would break the `#anchor` links). The pure
  parts are in [app/manualPage.js](app/manualPage.js) (tested in `manualPage.test.js`).
  [.github/workflows/pages.yml](.github/workflows/pages.yml) runs on every pushed `v*` tag and manually
  (`workflow_dispatch`): it finds the highest `v*` tag (version sort, not the newest), replaces `docs/` with the tag's,
  runs the tests (so the manual checks run on the tag's manual), builds with `--version <tag>` and deploys. Tooling and
  styles come from the checked-out ref, so a manual run on `main` republishes the tag's manual with current styling.
  Changes to `docs/` on `main` go online only with the next tag. Repo settings: Pages source "GitHub Actions", and the
  `github-pages` environment must allow `v*` tags to deploy. When the manual's styling needs more of main.css, extend
  `buildPageCss()`.

## Known gotchas

- All clients connect to `ws://${window.location.host}/ws`, i.e. the host and port the page was loaded from. Opening a
  page from another device requires starting the server with `--host`. Buzzers and sounds play on the device running the
  Controller.
- Never write runtime data into `app/dist` or `app/client/public`: `vite build` empties the first and bundles the
  second. Runtime data belongs in `data/` (`resolvePaths()`).
- The static file server sends any path without an extension to `index.html` (SPA routing). It does not sanitize paths.
- `handleMessage` runs inside a `try`/`catch` that logs errors and keeps the server running. The catch does not cover
  async work, so add a `.catch()` to every new promise (DB reads, `fs` callbacks). Unknown actions throw in `writeValue`
  before anything is broadcast.
- When you change the shared UI, check all three screens. The Controller does **not** use `BaseView`, so the same markup
  can exist in two places.
