/**
 * Builds a portable scoreboard folder per platform as a Node "Single Executable Application" (SEA):
 *
 *   release/scoreboard-<platform>/
 *     freethrow-scoreboard(.exe)  server (main.js + ws + mime-types, bundled with esbuild) inside a Node binary;
 *                                 started without arguments it listens in the network and opens controller + view in
 *                                 the browser (app/server/startup.js). Windows: with the favicon as icon and our
 *                                 version info. macOS: ad-hoc signed (only possible on a Mac, see signMacBinary).
 *     public/                     the built client (app/dist)
 *     LICENSE                     GPL-3.0 text (must accompany every distributed copy)
 *     THIRD_PARTY_LICENSES.txt    licenses of Node.js and the npm packages inside the executable and public/
 *
 * db/ and uploads/ are created next to the executable on first start.
 *
 * Usage: node scripts/package.js [win] [linux] [mac]
 *   default: win and linux, on a Mac also mac (= Apple Silicon and Intel)
 * Run `npm run build --prefix app` first (`npm run package` does both).
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const buildDir = path.join(root, 'build');
const cacheDir = path.join(buildDir, 'node-cache');
const releaseDir = path.join(root, 'release');
const appDir = path.join(root, 'app');
const clientDist = path.join(appDir, 'dist');
// icon of freethrow-scoreboard.exe in the Explorer (16 to 256 px)
const windowsIcon = path.join(appDir, 'client', 'public', 'favicon.ico');

// `node --build-sea` only works with a base binary of exactly the Node version that runs it, so the target binaries
// use this version too. Requires Node >= 25.5 (`npm run package` uses the `node` npm dependency).
const nodeVersion = process.version;

const TARGETS = {
  win: { dir: 'scoreboard-win-x64', exe: 'freethrow-scoreboard.exe' },
  linux: { dir: 'scoreboard-linux-x64', exe: 'freethrow-scoreboard' },
  // Apple Silicon (M1 and later) and Intel Macs
  'mac-arm64': { dir: 'scoreboard-mac-arm64', exe: 'freethrow-scoreboard', mac: true, nodeDist: 'darwin-arm64' },
  'mac-x64': { dir: 'scoreboard-mac-x64', exe: 'freethrow-scoreboard', mac: true, nodeDist: 'darwin-x64' },
};
// command line arguments -> targets
const TARGET_GROUPS = { win: ['win'], linux: ['linux'], mac: ['mac-arm64', 'mac-x64'] };
const isMacHost = process.platform === 'darwin';

async function main() {
  const requested = process.argv.slice(2).flatMap((a) => TARGET_GROUPS[a] ?? []);
  const targets = requested.length
    ? [...new Set(requested)]
    : Object.keys(TARGETS).filter((name) => isMacHost || !TARGETS[name].mac);
  if (!requested.length && !isMacHost) {
    console.log('Hinweis: Die Mac-Versionen werden nur auf einem Mac gebaut (signiert), siehe `npm run package:mac`.');
  }

  if (!fs.existsSync(path.join(clientDist, 'index.html'))) {
    throw new Error('app/dist fehlt. Zuerst `npm run build --prefix app` ausführen.');
  }
  fs.mkdirSync(cacheDir, { recursive: true });

  // 1. Bundle the server into a single CommonJS file.
  const bundle = path.join(buildDir, 'server.js');
  require('esbuild').buildSync({
    entryPoints: [path.join(root, 'app', 'server', 'main.js')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node26',
    outfile: bundle,
    // optional native speedups of ws, not installed
    external: ['bufferutil', 'utf-8-validate'],
    // the server is ESM, the bundle CommonJS (SEA main); main.js only needs import.meta.dirname when not packaged
    define: { 'import.meta.dirname': '""' },
    logLevel: 'warning',
  });

  // 2. Notices of the third-party code shipped in every target (same Node version and packages for all).
  const thirdPartyLicenses = path.join(buildDir, 'THIRD_PARTY_LICENSES.txt');
  fs.writeFileSync(thirdPartyLicenses, await getThirdPartyLicenses());

  // 3. Per target: build the executable from the bundle and a Node binary (Windows: with our icon and version info),
  //    copy client files and the licenses.
  for (const name of targets) {
    const target = TARGETS[name];
    const outDir = path.join(releaseDir, target.dir);
    fs.rmSync(outDir, { recursive: true, force: true });
    fs.mkdirSync(outDir, { recursive: true });

    // https://nodejs.org/api/single-executable-applications.html
    const seaConfig = path.join(buildDir, `sea-config-${name}.json`);
    const nodeBinary = await getNodeBinary(name);
    let executable = nodeBinary;
    if (name === 'win') {
      executable = brandWindowsBinary(nodeBinary);
    } else if (target.mac && isMacHost) {
      executable = unsignedMacBinary(nodeBinary, name);
    }
    fs.writeFileSync(
      seaConfig,
      JSON.stringify({
        main: bundle,
        executable,
        output: path.join(outDir, target.exe),
        disableExperimentalSEAWarning: true,
        // the code cache is platform specific; we build for other platforms too
        useCodeCache: false,
      }),
    );
    execFileSync(process.execPath, ['--build-sea', seaConfig], { stdio: ['ignore', 'ignore', 'inherit'] });
    if (target.mac) {
      signMacBinary(path.join(outDir, target.exe));
    }

    fs.cpSync(clientDist, path.join(outDir, 'public'), { recursive: true });
    fs.copyFileSync(path.join(root, 'LICENSE'), path.join(outDir, 'LICENSE'));
    fs.copyFileSync(thirdPartyLicenses, path.join(outDir, 'THIRD_PARTY_LICENSES.txt'));
    console.log(`✓ ${path.relative(root, outDir)} (Node ${nodeVersion})`);
  }
}

/** Returns the path of a Node binary of `nodeVersion` for the target (downloaded once into build/node-cache). */
async function getNodeBinary(name) {
  if (name === 'linux' && process.platform === 'linux' && process.arch === 'x64') {
    return process.execPath;
  }
  if (name === 'win') {
    const file = path.join(cacheDir, `node-${nodeVersion}-win-x64.exe`);
    if (!fs.existsSync(file)) {
      await download(`https://nodejs.org/dist/${nodeVersion}/win-x64/node.exe`, file);
    }
    return file;
  }
  // Linux binary built on another host, Mac binaries: extract bin/node from the official tarball.
  const archiveName = `node-${nodeVersion}-${TARGETS[name].nodeDist ?? 'linux-x64'}`;
  // not named like the archive's top folder, which tar extracts next to it
  const file = path.join(cacheDir, `${archiveName}-node`);
  if (!fs.existsSync(file)) {
    const archive = path.join(cacheDir, archiveName + '.tar.xz');
    await download(`https://nodejs.org/dist/${nodeVersion}/${archiveName}.tar.xz`, archive);
    execFileSync('tar', ['-xJf', archive, '-C', cacheDir, `${archiveName}/bin/node`]);
    fs.renameSync(path.join(cacheDir, archiveName, 'bin', 'node'), file);
    fs.rmSync(path.join(cacheDir, archiveName), { recursive: true, force: true });
  }
  return file;
}

/**
 * Returns the text of THIRD_PARTY_LICENSES.txt: Node.js (inside the executable), every production dependency of app/
 * (bundled into the server or the client; may list a few that the bundles leave out, e.g. types) and Vite (its
 * modulepreload helper is part of the client bundle). The fonts keep their own license files in public/fonts/.
 */
async function getThirdPartyLicenses() {
  const nodeLicense = path.join(cacheDir, `node-${nodeVersion}-LICENSE`);
  if (!fs.existsSync(nodeLicense)) {
    await download(`https://raw.githubusercontent.com/nodejs/node/${nodeVersion}/LICENSE`, nodeLicense);
  }
  const entries = [
    { title: `Node.js ${nodeVersion}`, url: 'https://nodejs.org', text: fs.readFileSync(nodeLicense, 'utf8') },
  ];
  for (const dir of [...getProductionPackageDirs(), path.join(appDir, 'node_modules', 'vite')]) {
    entries.push(getPackageLicense(dir));
  }

  const line = '='.repeat(80);
  return [
    'Third-party software in this program',
    '',
    'The scoreboard itself is licensed under the GNU GPL v3.0 or later (see LICENSE). The executable and public/',
    'contain the following third-party software, each under its own license. The fonts in public/fonts/ come',
    'with their license files in their folders.',
    '',
    ...entries.flatMap((e) => [line, e.title, e.url, line, '', e.text.trim(), '', '']),
  ].join('\n');
}

/** Directories of app/'s production dependencies, transitively, in npm's node_modules layout (nested before hoisted). */
function getProductionPackageDirs() {
  const found = new Map();
  const visit = (fromDir) => {
    const pkg = JSON.parse(fs.readFileSync(path.join(fromDir, 'package.json'), 'utf8'));
    for (const name of Object.keys(pkg.dependencies ?? {})) {
      const dir = [path.join(fromDir, 'node_modules', name), path.join(appDir, 'node_modules', name)].find((d) =>
        fs.existsSync(path.join(d, 'package.json')),
      );
      if (!dir) {
        throw new Error(`${name} (Abhängigkeit von ${pkg.name}) nicht gefunden. Zuerst \`npm install --prefix app\`.`);
      }
      if (!found.has(dir)) {
        found.set(dir, name);
        visit(dir);
      }
    }
  };
  visit(appDir);
  return [...found.keys()].sort((a, b) => found.get(a).localeCompare(found.get(b)));
}

/** Title, URL and license text of the npm package in `dir`. Packages without a license file get the MIT template. */
function getPackageLicense(dir) {
  const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
  const repo = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url;
  let url = (pkg.homepage || repo || `https://www.npmjs.com/package/${pkg.name}`).replace(/^git\+/, '');
  if (/^[\w.-]+\/[\w.-]+$/.test(url)) {
    url = `https://github.com/${url}`; // npm shorthand "user/repo"
  }
  const title = `${pkg.name} ${pkg.version} (${pkg.license})`;

  const file = fs.readdirSync(dir).find((f) => /^(licen[cs]e|copying)(\.(md|txt))?$/i.test(f));
  if (file) {
    let text = fs.readFileSync(path.join(dir, file), 'utf8');
    // Vite's file also lists the dependencies bundled into Vite itself; only Vite's own code ends up in the client.
    if (pkg.name === 'vite') {
      text = text.split('# Licenses of bundled dependencies')[0];
    }
    return { title, url, text };
  }
  if (pkg.license !== 'MIT') {
    throw new Error(`${pkg.name}: keine Lizenzdatei und keine MIT-Lizenz, Lizenztext bitte von Hand ergänzen.`);
  }
  const author = typeof pkg.author === 'string' ? pkg.author : pkg.author?.name;
  return { title, url, text: MIT_TEMPLATE.replace('<copyright holders>', author || `the ${pkg.name} authors`) };
}

const MIT_TEMPLATE = `MIT License

Copyright (c) <copyright holders>

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

function download(url, file) {
  console.log('Download ' + url);
  return new Promise((resolve, reject) => {
    https
      .get(url, (res) => {
        if (res.statusCode !== 200) {
          return reject(new Error(`${url}: HTTP ${res.statusCode}`));
        }
        const tmp = file + '.part';
        const out = fs.createWriteStream(tmp);
        res.pipe(out);
        out.on('finish', () => out.close(() => (fs.renameSync(tmp, file), resolve())));
        out.on('error', reject);
      })
      .on('error', reject);
  });
}

/**
 * Copies the Windows node.exe with our icon (favicon.ico) and version info (Explorer: Properties -> Details, Task
 * Manager) instead of Node's, and returns the copy's path for `--build-sea`. Node's signature is lost, as it is by
 * `--build-sea` anyway.
 */
function brandWindowsBinary(nodeBinary) {
  const ResEdit = require('resedit');
  const PELibrary = require('pe-library');
  const exe = PELibrary.NtExecutable.from(fs.readFileSync(nodeBinary), { ignoreCert: true });
  const res = PELibrary.NtExecutableResource.from(exe);

  const icons = ResEdit.Data.IconFile.from(fs.readFileSync(windowsIcon)).icons.map((icon) => icon.data);
  for (const group of ResEdit.Resource.IconGroupEntry.fromEntries(res.entries)) {
    ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, group.id, group.lang, icons);
  }

  const { version, author } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const productVersion = getReleaseVersion(version);
  const [major = 0, minor = 0, patch = 0] = productVersion.split(/[.-]/).map((part) => parseInt(part, 10) || 0);
  for (const info of ResEdit.Resource.VersionInfo.fromEntries(res.entries)) {
    for (const language of info.getAllLanguagesForStringValues()) {
      info.setFileVersion(major, minor, patch, 0, language.lang);
      info.setProductVersion(major, minor, patch, 0, language.lang);
      info.setStringValues(language, {
        CompanyName: author,
        ProductName: 'FreeThrow Scoreboard',
        FileDescription: 'FreeThrow Scoreboard',
        FileVersion: productVersion,
        ProductVersion: productVersion,
        OriginalFilename: 'freethrow-scoreboard.exe',
        InternalName: 'freethrow-scoreboard',
        LegalCopyright: `${author}, GPL-3.0-or-later. Enthält Node.js ${nodeVersion} (MIT)`,
      });
    }
    info.outputToResourceEntries(res.entries);
  }

  res.outputResource(exe);
  const file = path.join(buildDir, 'scoreboard-base-win-x64.exe');
  fs.writeFileSync(file, Buffer.from(exe.generate()));
  return file;
}

/**
 * Copies Node's macOS binary without Apple's signature (it would be broken by `--build-sea` anyway) and returns the
 * copy's path for `--build-sea`.
 */
function unsignedMacBinary(nodeBinary, name) {
  const file = path.join(buildDir, `scoreboard-base-${name}`);
  fs.copyFileSync(nodeBinary, file);
  fs.chmodSync(file, 0o755);
  execFileSync('codesign', ['--remove-signature', file]);
  return file;
}

/**
 * Signs the Mac executable ad hoc (no Apple Developer ID): without any signature, macOS on Apple Silicon does not start
 * it at all. Gatekeeper still warns on the first start of a downloaded copy (see the manual). `codesign` only exists on
 * macOS; built elsewhere, the executable stays unsigned and must be signed on a Mac before it is shipped.
 */
function signMacBinary(file) {
  if (!isMacHost) {
    console.warn(
      `WARNUNG: ${path.relative(root, file)} ist nicht signiert (startet so z.B. auf Apple-Silicon-Macs nicht). ` +
        'Auf einem Mac bauen oder dort `codesign --sign - --force <Datei>` ausführen.',
    );
    return;
  }
  execFileSync('codesign', ['--sign', '-', '--force', file]);
  execFileSync('codesign', ['--verify', '--strict', file]);
}

/** Version of the release: the pushed tag (v1.2.0 -> 1.2.0) in GitHub Actions, otherwise package.json's. */
function getReleaseVersion(packageVersion) {
  if (process.env.GITHUB_REF_TYPE === 'tag' && process.env.GITHUB_REF_NAME) {
    return process.env.GITHUB_REF_NAME.replace(/^v/, '');
  }
  return packageVersion;
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
