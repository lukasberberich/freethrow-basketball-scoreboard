// Build tooling (runs in Node): the scoreboard's version, shown in the manual and in the Windows executable's details.
// Used by app/vite.config.js, scripts/package.js and scripts/build-manual-page.mjs.

/**
 * Version from a tag name: `v1.2.0` → `1.2.0`.
 * @param {string} tag
 * @returns {string}
 */
export function tagToVersion(tag) {
  return tag.replace(/^v/, '');
}

/**
 * Version of a build: the pushed tag in GitHub Actions (v1.2.0 → 1.2.0), otherwise the root package.json's.
 * @param {Record<string, string | undefined>} env usually `process.env`
 * @param {string} packageVersion
 * @returns {string}
 */
export function getReleaseVersion(env, packageVersion) {
  if (env.GITHUB_REF_TYPE === 'tag' && env.GITHUB_REF_NAME) {
    return tagToVersion(env.GITHUB_REF_NAME);
  }
  return packageVersion;
}
