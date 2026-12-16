import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolvePaths } from './paths.js';

const repo = path.join(path.sep, 'repo');
const serverDir = path.join(repo, 'app', 'server');

describe('resolvePaths', () => {
  it('serves the build from app/dist and keeps data in data/', () => {
    const paths = resolvePaths({ isPackaged: false, isDevMode: false, execPath: '/usr/bin/node', serverDir });
    expect(paths).toEqual({
      staticDir: path.join(repo, 'app', 'dist'),
      dataDir: path.join(repo, 'data'),
      uploadDir: path.join(repo, 'data', 'uploads'),
      dbDir: path.join(repo, 'data', 'db'),
      configPath: path.join(repo, 'data', 'config.json'),
    });
  });

  it('serves app/client/public in dev mode, but uploads still go to data/uploads', () => {
    const paths = resolvePaths({ isPackaged: false, isDevMode: true, execPath: '/usr/bin/node', serverDir });
    expect(paths.staticDir).toBe(path.join(repo, 'app', 'client', 'public'));
    expect(paths.uploadDir).toBe(path.join(repo, 'data', 'uploads'));
  });

  it('keeps everything next to the executable when packaged (dev mode does not matter)', () => {
    const exeDir = path.join(path.sep, 'scoreboard');
    for (const isDevMode of [false, true]) {
      const paths = resolvePaths({
        isPackaged: true,
        isDevMode,
        execPath: path.join(exeDir, 'freethrow-scoreboard'),
        serverDir,
      });
      expect(paths).toEqual({
        staticDir: path.join(exeDir, 'public'),
        dataDir: exeDir,
        uploadDir: path.join(exeDir, 'uploads'),
        dbDir: path.join(exeDir, 'db'),
        configPath: path.join(exeDir, 'config.json'),
      });
    }
  });

  it('keeps db/, uploads/ and config.json in the --data-dir folder, repo and packaged', () => {
    const dataDirOption = path.join(path.sep, 'tmp', 'scoreboard-test');
    const exeDir = path.join(path.sep, 'scoreboard');
    const repoPaths = resolvePaths({
      isPackaged: false,
      isDevMode: false,
      execPath: '/usr/bin/node',
      serverDir,
      dataDirOption,
    });
    expect(repoPaths).toEqual({
      staticDir: path.join(repo, 'app', 'dist'),
      dataDir: dataDirOption,
      uploadDir: path.join(dataDirOption, 'uploads'),
      dbDir: path.join(dataDirOption, 'db'),
      configPath: path.join(dataDirOption, 'config.json'),
    });
    const packagedPaths = resolvePaths({
      isPackaged: true,
      isDevMode: false,
      execPath: path.join(exeDir, 'freethrow-scoreboard'),
      serverDir,
      dataDirOption,
    });
    expect(packagedPaths.staticDir).toBe(path.join(exeDir, 'public'));
    expect(packagedPaths.dataDir).toBe(dataDirOption);
  });
});
