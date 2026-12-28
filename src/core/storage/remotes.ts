/* What a remote of a repository may be called and where it may go (spec 106, FR-016, FR-017), the same wherever git
   is asked: by the program and by git in a browser. Each says why a value is refused, or
   nothing where it is taken. */
import { nth } from '../platform/present';

/* a remote's name: letters, digits and . _ -, not first a dot or a dash, and nothing git reads as a range */
export function remoteNameRefusal(value: string): string {
  return /^[A-Za-z0-9_][A-Za-z0-9._-]{0,99}$/.test(value) && !value.includes('..')
    ? ''
    : `"${value}" is not a remote of this repository.`;
}

/* user:password@ or token@ in front of a host */
const HOLDS_SECRET = /^[a-z][a-z0-9+.-]*:\/\/[^\s/@:]*:[^\s/@]*@|^https?:\/\/[^\s/@:]+@/i;

/* Where a repository is cloned from or pushed to: an address as git takes one in a terminal, or a folder of this
   computer. A transport that runs a command (ext::, fd::) is none, and neither is an address with a password or a
   token in it: git would keep it in the clone, and what is the person's own is with git's credential helper. */
export function addressRefusal(value: string): string {
  if (!value || value.startsWith('-') || /[\0-\x1f\x7f]/.test(value) || /^[A-Za-z0-9+.-]+::/.test(value)) {
    return 'That is not an address a repository is cloned from.';
  }
  if (HOLDS_SECRET.test(value)) {
    return 'An address with a password or a token in it is not taken here. Leave it out: git asks its credential helper, as in a terminal.';
  }
  return '';
}

/* A repository's name made of a project's name, as each hosting service takes one: letters, digits, - _ and . kept,
   spaces as one -, nothing else (research R2). */
export function repositoryName(projectName: string): string {
  return projectName
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^A-Za-z0-9._-]/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/^[.-]+|(?<!-)-+$/g, '');
}

/* a pattern of a hosting service with every {field} filled in; a field that is not given, or empty, stays as it is */
export function filled(pattern: string, fields: Record<string, string>): string {
  return pattern.replace(/\{(\w+)\}/g, (all, field: string) =>
    Object.hasOwn(fields, field) && fields[field] ? encodeURIComponent(fields[field]) : all,
  );
}

/** Plicea's own repository, which the online version's clone of the examples is of: it sends nothing there (spec 105). */
export const PLICEA_REPOSITORY = 'https://github.com/etalii-adp/etalii.adp.ide.plicea.git';
/** the host of an address or of a hosting service's pattern of one, in lower case, or nothing */
export function hostOf(address: string): string {
  const found = /^https:\/\/([^/@:?#]+)/i.exec(address);
  return found ? nth(found, 1).toLowerCase() : '';
}
