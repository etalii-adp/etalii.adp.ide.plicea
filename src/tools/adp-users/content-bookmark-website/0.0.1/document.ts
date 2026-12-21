/* A website bookmark, as its tool reads it: the text of its .url file, as it is. The file is an Internet Shortcut, as
   Windows and the browsers write one: a section [InternetShortcut] whose URL is the address of the website, so that the
   same file opens the website from the person's own file manager. Every other line is kept as it is. */
import { present } from '../../../../core/platform/present';
export type BookmarkDocument = string;

const SECTION = '[InternetShortcut]';
/* a line that starts a section, and the line of the URL, whose key is read in any case, as Windows reads it */
const SECTION_LINE = /^\s*\[([^\]]*)\]\s*$/;
const URL_LINE = /^\s*url\s*=(.*)$/i;

/* the lines of a text, without the ends of its lines */
const linesOf = (text: string): string[] => text.split(/\r?\n/);

/** Where the URL of the [InternetShortcut] section is: its line, from 0, and its value; null where the file has none. */
export function urlLineOf(text: string): { line: number; url: string } | null {
  let inShortcut = false;
  const lines = linesOf(text);
  for (let at = 0; at < lines.length; at++) {
    const section = SECTION_LINE.exec(present(lines[at], 'lines[at]'));
    if (section) {
      inShortcut = present(section[1], 'section[1]').trim().toLowerCase() === 'internetshortcut';
      continue;
    }
    const url = inShortcut ? URL_LINE.exec(present(lines[at], 'lines[at]')) : null;
    if (url) {
      return { line: at, url: present(url[1], 'url[1]').trim() };
    }
  }
  return null;
}

/** The address a bookmark's file names, or '' where it names none. */
export const urlOf = (text: string): string => urlLineOf(text)?.url ?? '';

/** The text of a bookmark's file with another address, every other line kept as it was; '' names none. */
export function withUrl(text: string, url: string): string {
  const value = url.trim();
  const ending = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text ? linesOf(text) : [];
  const found = urlLineOf(text);
  if (found) {
    lines[found.line] = `URL=${value}`;
    return lines.join(ending);
  }
  const section = lines.findIndex(line => SECTION_LINE.exec(line)?.[1]?.trim().toLowerCase() === 'internetshortcut');
  if (section >= 0) {
    lines.splice(section + 1, 0, `URL=${value}`);
    return lines.join(ending);
  }
  const kept = lines.join(ending).replace(/\s+$/, '');
  return (kept ? kept + ending : '') + SECTION + ending + `URL=${value}` + ending;
}

/* what an address is, for the tool: one it shows inside Plicea (https), one only a browser opens (http), or none */
export type UrlUse = 'shown' | 'browser';

/** What is wrong with an address, in words that follow "The URL ", or undefined where nothing is; '' is no fault. */
export function urlFault(url: string): string | undefined {
  if (!url) {
    return undefined;
  }
  if (/\s/.test(url)) {
    return 'holds a space: a web address has none';
  }
  let read: URL;
  try {
    read = new URL(url);
  } catch {
    return `"${url}" is not a web address: it starts with https://`;
  }
  if (read.protocol !== 'https:' && read.protocol !== 'http:') {
    return `"${url}" is no website: a web address starts with https:// or http://`;
  }
  if (!read.hostname) {
    return `"${url}" names no website after ${read.protocol}//`;
  }
  return undefined;
}

/** How an address that is not wrong is used: shown inside Plicea where it is https, and opened in a browser alone
    where it is http, as a page of Plicea frames https websites only. */
export const useOf = (url: string): UrlUse | undefined =>
  !url || urlFault(url) ? undefined : url.toLowerCase().startsWith('https:') ? 'shown' : 'browser';
