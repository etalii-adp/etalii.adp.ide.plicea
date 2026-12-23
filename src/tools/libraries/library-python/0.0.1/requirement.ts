/* A dependency as a pyproject.toml writes it, one text of the form PEP 508 gives
   (https://packaging.python.org/en/latest/specifications/dependency-specifiers): a package by its name, the extras of it
   that are asked for, the versions that fit or the address it comes from, and the marker that says where it is needed. */

/** A dependency, taken apart. */
export interface Requirement {
  readonly name: string;
  readonly extras: readonly string[];
  /* the versions that fit, as >=2.31,<3; empty where any does */
  readonly versions: string;
  /* the address it comes from (name @ https://...); empty where an index has it */
  readonly address: string;
  /* where it is needed, as python_version < "3.12"; empty where everywhere */
  readonly marker: string;
}

/* a name of a package, of an extra and of a group: letters and digits, with single words joined by . _ and - */
const NAME = /^[A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?$/;
const LEADS = /^[A-Za-z0-9][A-Za-z0-9._-]*/;
/* one clause of versions, as >=2.31, ~=1.4, ==3.* or ===1.0+local */
const CLAUSE = /^(?:===\s*\S+|(?:~=|==|!=|<=|>=|<|>)\s*v?\d[\w.!+-]*(?:\.\*)?)$/;

/** Whether a text is a name of a package, an extra or a group. */
export const isPythonName = (name: string): boolean => NAME.test(name);
/** A name as the tools of Python compare it: Pydantic_Settings and pydantic-settings are one package (PEP 503). */
export const sameName = (name: string): string =>
  name
    .trim()
    .toLowerCase()
    .replace(/[._-]+/g, '-');
/** Whether a text is a list of versions that fit, as >=2.31,<3. */
export const areVersions = (versions: string): boolean =>
  versions
    .split(',')
    .map(one => one.trim())
    .filter((one, at, all) => one || at < all.length - 1)
    .every(one => CLAUSE.test(one));

/** Takes a dependency apart; nothing where it is none. */
export function readRequirement(text: string): Requirement | undefined {
  const whole = text.trim();
  const name = LEADS.exec(whole)?.[0] ?? '';
  if (!isPythonName(name)) {
    return undefined;
  }
  let rest = whole.slice(name.length).trim();
  let extras: string[] = [];
  if (rest.startsWith('[')) {
    const close = rest.indexOf(']');
    extras = rest
      .slice(1, Math.max(close, 1))
      .split(',')
      .map(one => one.trim())
      .filter(Boolean);
    if (close < 0 || !extras.every(isPythonName)) {
      return undefined;
    }
    rest = rest.slice(close + 1).trim();
  }
  if (rest.startsWith('@')) {
    /* an address may hold a ; so the marker after one starts with a space */
    const [address = '', ...marker] = rest
      .slice(1)
      .trim()
      .split(/(?<!\s)\s+;\s*/);
    return address ? { name, extras, versions: '', address, marker: marker.join(' ; ') } : undefined;
  }
  const semicolon = rest.indexOf(';');
  const marker = semicolon < 0 ? '' : rest.slice(semicolon + 1).trim();
  const plain = (semicolon < 0 ? rest : rest.slice(0, semicolon)).trim();
  const versions = plain.startsWith('(') && plain.endsWith(')') ? plain.slice(1, -1).trim() : plain;
  if ((versions && !areVersions(versions)) || (semicolon >= 0 && !marker)) {
    return undefined;
  }
  return { name, extras, versions, address: '', marker };
}

/** A dependency as one text again. */
export const requirementText = (one: Requirement): string =>
  one.name +
  (one.extras.length ? `[${one.extras.join(',')}]` : '') +
  (one.address ? ` @ ${one.address}` : one.versions) +
  (one.marker ? ` ; ${one.marker}` : '');
