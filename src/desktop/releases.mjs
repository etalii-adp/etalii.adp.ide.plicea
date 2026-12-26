/* Which release of Plicea is newer than the app, from the releases of its repository on GitHub. A preview of the app
   (a version with a suffix, as 0.1.3-preview.2) is told of previews as well as of releases; a release of the app only
   of releases (Peter, 2026-12-07). It knows nothing of Electron, so a unit test reads it. */

/* a version as its numbers and the parts of its suffix: 0.1.3-preview.2 is [0, 1, 3] and ['preview', 2] */
export function parse(version) {
  const found = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+.*)?$/.exec(String(version).trim());
  if (!found) {
    return undefined;
  }
  const suffix = found[4] ? found[4].split('.').map(part => (/^\d+$/.test(part) ? Number(part) : part)) : [];
  return { numbers: [Number(found[1]), Number(found[2]), Number(found[3])], suffix };
}

/* as semantic versioning orders them: by the numbers, then a version without a suffix after one with, then the parts
   of the suffix, a number before a word */
export function compare(a, b) {
  const one = parse(a);
  const other = parse(b);
  if (!one || !other) {
    return 0;
  }
  for (let i = 0; i < 3; i++) {
    if (one.numbers[i] !== other.numbers[i]) {
      return one.numbers[i] - other.numbers[i];
    }
  }
  if (!one.suffix.length || !other.suffix.length) {
    return other.suffix.length - one.suffix.length;
  }
  for (let i = 0; i < Math.max(one.suffix.length, other.suffix.length); i++) {
    const x = one.suffix[i];
    const y = other.suffix[i];
    if (i >= one.suffix.length) {
      return -1;
    }
    if (i >= other.suffix.length) {
      return 1;
    }
    if (x === y) {
      continue;
    }
    if (typeof x === 'number' && typeof y === 'number') {
      return x - y;
    }
    if (typeof x === 'number') {
      return -1;
    }
    if (typeof y === 'number') {
      return 1;
    }
    return x < y ? -1 : 1;
  }
  return 0;
}

/* whether a version is a preview: one with a suffix */
export const isPreview = version => (parse(version)?.suffix.length ?? 0) > 0;

/* the newest release that is newer than current and that the app is told of, as { version, url, preview }, or
   undefined; releases are as GitHub's API lists them (tag_name, prerelease, draft, html_url) */
export function newest(releases, current) {
  const previews = isPreview(current);
  let best;
  for (const release of releases ?? []) {
    if (!release || release.draft) {
      continue;
    }
    const version = String(release.tag_name ?? '').replace(/^v/, '');
    if (!parse(version)) {
      continue;
    }
    const preview = !!release.prerelease || isPreview(version);
    if (preview && !previews) {
      continue;
    }
    if (compare(version, current) <= 0) {
      continue;
    }
    if (!best || compare(version, best.version) > 0) {
      best = { version, url: release.html_url, preview };
    }
  }
  return best;
}
