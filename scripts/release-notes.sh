#!/usr/bin/env bash
# Prints the release notes (Markdown) for a version tag to stdout:
# the annotated tag's message, then the commits since the previous v* tag.
# Usage: scripts/release-notes.sh v1.2.0   (needs the full history and tags, e.g. checkout with fetch-depth: 0)
set -euo pipefail

tag="${1:?usage: release-notes.sh <tag>}"
previous=$(git describe --tags --abbrev=0 --match 'v*' "$tag^" 2>/dev/null || true)

# Message of an annotated tag, without a signature. A lightweight tag has none (its %(contents) would be the commit's).
if [ "$(git cat-file -t "$tag")" = tag ]; then
  message=$(git tag -l --format='%(contents)' "$tag" | sed '/^-----BEGIN .*SIGNATURE-----$/,$d')
  if [ -n "${message//[[:space:]]/}" ]; then
    printf '%s\n\n' "$message"
  fi
fi

echo '## Änderungen im Detail'
echo
if [ -n "$previous" ]; then
  range="$previous..$tag"
else
  range="$tag"
fi
git log --no-merges --reverse --format='- %s' "$range"

if [ -n "$previous" ] && [ -n "${GITHUB_REPOSITORY:-}" ]; then
  echo
  echo "**Vollständiger Vergleich**: ${GITHUB_SERVER_URL:-https://github.com}/$GITHUB_REPOSITORY/compare/$previous...$tag"
fi
