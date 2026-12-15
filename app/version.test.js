import { describe, expect, it } from 'vitest';
import { getReleaseVersion, tagToVersion } from './version.js';

describe('tagToVersion', () => {
  it('drops the leading v', () => {
    expect(tagToVersion('v1.2.0')).toBe('1.2.0');
    expect(tagToVersion('1.2.0')).toBe('1.2.0');
    expect(tagToVersion('v2.0.0-beta.1')).toBe('2.0.0-beta.1');
  });
});

describe('getReleaseVersion', () => {
  it('uses the pushed tag in GitHub Actions', () => {
    expect(getReleaseVersion({ GITHUB_REF_TYPE: 'tag', GITHUB_REF_NAME: 'v1.2.0' }, '1.1.0')).toBe('1.2.0');
  });

  it('uses package.json for branches and local builds', () => {
    expect(getReleaseVersion({ GITHUB_REF_TYPE: 'branch', GITHUB_REF_NAME: 'main' }, '1.1.0')).toBe('1.1.0');
    expect(getReleaseVersion({}, '1.1.0')).toBe('1.1.0');
  });
});
