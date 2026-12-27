/* `node:path` in the worker of the online version (etalii.adp spec 105, research R2): POSIX, because the browser's file system
   is. The working folder is the root. */

import { nth } from '../../../platform/present';
export const sep = '/';
export const delimiter = ':';

export const isAbsolute = (path: string): boolean => path.startsWith('/');

/* the path with . and .. taken out and every / once; '.' for nothing */
export function normalize(path: string): string {
  if (path === '') {
    return '.';
  }
  const absolute = isAbsolute(path);
  const trailing = path.endsWith('/');
  const names: string[] = [];
  for (const name of path.split('/')) {
    if (name === '' || name === '.') {
      continue;
    }
    if (name === '..') {
      if (names.length && names[names.length - 1] !== '..') {
        names.pop();
      } else if (!absolute) {
        names.push('..');
      }
    } else {
      names.push(name);
    }
  }
  const joined = names.join('/');
  if (absolute) {
    return '/' + joined + (trailing && joined ? '/' : '');
  }
  return (joined || '.') + (trailing && joined ? '/' : '');
}

export const join = (...paths: string[]): string => normalize(paths.filter(path => path !== '').join('/'));

/* The absolute path that the paths give, read from right to left, as node:path does. */
export function resolve(...paths: string[]): string {
  let resolved = '';
  for (let i = paths.length - 1; i >= 0 && !isAbsolute(resolved); i--) {
    if (paths[i]) {
      resolved = resolved ? `${paths[i]}/${resolved}` : nth(paths, i);
    }
  }
  const normal = normalize('/' + resolved);
  return normal.length > 1 && normal.endsWith('/') ? normal.slice(0, -1) : normal;
}

/* The folder of a path, as node:path does. */
export function dirname(path: string): string {
  if (path === '') {
    return '.';
  }
  const trimmed = path.length > 1 ? path.replace(/(?<!\/)\/+$/, '') : path;
  const at = trimmed.lastIndexOf('/');
  if (at < 0) {
    return '.';
  }
  if (at === 0) {
    return '/';
  }
  return trimmed.slice(0, at);
}

/* The last part of a path, without ext where it ends in it, as node:path does. */
export function basename(path: string, ext?: string): string {
  const trimmed = path.length > 1 ? path.replace(/(?<!\/)\/+$/, '') : path;
  const name = trimmed.slice(trimmed.lastIndexOf('/') + 1);
  return ext && name.endsWith(ext) && name !== ext ? name.slice(0, -ext.length) : name;
}

/* The extension of a path's last part, from its last dot, as node:path does. */
export function extname(path: string): string {
  const name = basename(path);
  const at = name.lastIndexOf('.');
  return at <= 0 || name === '..' ? '' : name.slice(at);
}

/* The path that leads from one path to another, as node:path does. */
export function relative(from: string, to: string): string {
  const a = resolve(from).split('/').filter(Boolean);
  const b = resolve(to).split('/').filter(Boolean);
  let same = 0;
  while (same < a.length && same < b.length && a[same] === b[same]) {
    same++;
  }
  return [...a.slice(same).map(() => '..'), ...b.slice(same)].join('/');
}

export interface Parsed {
  root: string;
  dir: string;
  base: string;
  ext: string;
  name: string;
}
/* The parts of a path, as node:path does. */
export function parse(path: string): Parsed {
  const base = basename(path);
  const ext = extname(path);
  const dir = path.includes('/') ? dirname(path) : '';
  return { root: isAbsolute(path) ? '/' : '', dir, base, ext, name: ext ? base.slice(0, -ext.length) : base };
}
export const format = (parsed: Partial<Parsed>): string => {
  const base = parsed.base ?? `${parsed.name ?? ''}${parsed.ext ?? ''}`;
  const dir = parsed.dir ?? parsed.root ?? '';
  return dir ? (dir.endsWith('/') ? dir + base : `${dir}/${base}`) : base;
};

const posixPath = {
  sep,
  delimiter,
  isAbsolute,
  normalize,
  join,
  resolve,
  dirname,
  basename,
  extname,
  relative,
  parse,
  format,
};
export const posix: typeof posixPath & { posix: unknown; win32: unknown } = {
  ...posixPath,
  posix: undefined,
  win32: undefined,
};
/* Windows' paths are never asked for in a browser; what names them gets POSIX's answer */
export const win32 = posix;
posix.posix = posix;
posix.win32 = posix;
// oxlint-disable-next-line import/no-default-export -- a module of Node is imported as one thing too
export default posix;
