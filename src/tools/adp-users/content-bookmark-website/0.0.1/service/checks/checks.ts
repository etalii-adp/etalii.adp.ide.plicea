/* What is wrong in a website bookmark's .url file, as its tool reads it (document.ts): an Internet Shortcut whose
   section [InternetShortcut] holds the URL of the website. The service checks it whenever the file changes, whoever
   changed it, and the Problems list what it finds; nothing of it keeps the file from opening. An address that is not
   a web address is an error at its line; one of http, which only a browser opens, is a warning, and so is a file that
   is no Internet Shortcut. A bookmark that names no website yet is no fault: it waits for its address. */
import type { Finding, FindingChecks } from '../../../../../../core/platform/service/statement';
import { urlFault, urlLineOf, useOf } from '../../document';
import { present } from '../../../../../../core/platform/present';

export const checks: FindingChecks = ({ text }) => {
  const found: Finding[] = [];
  const lines = text.split(/\r?\n/);
  const section = lines.findIndex(line => /^\s*\[\s*internetshortcut\s*\]\s*$/i.test(line));
  if (section < 0 && text.trim()) {
    found.push({ message: 'it is no Internet Shortcut: it has no line [InternetShortcut]', severity: 'warning' });
  }
  const at = urlLineOf(text);
  if (!at) {
    if (section >= 0 && lines.slice(section + 1).some(line => /^\s*[^\s;#[][^=]*=/.test(line))) {
      found.push({
        message: 'it names no website: enter its URL in the Properties',
        severity: 'warning',
        line: section + 1,
      });
    }
    return found;
  }
  const line = at.line + 1;
  const fault = urlFault(at.url);
  if (fault) {
    found.push({
      message: `The URL ${fault}`,
      severity: 'error',
      line,
      column: present(lines[at.line], 'lines[at.line]').indexOf('=') + 2,
    });
  } else if (useOf(at.url) === 'browser') {
    found.push({
      message: `The URL ${at.url} is not https: Plicea shows https websites alone, and Open in Browser opens this one`,
      severity: 'warning',
      line,
    });
  }
  const more = lines.findIndex(
    (one, index) =>
      index > at.line && /^\s*url\s*=/i.test(one) && !lines.slice(at.line + 1, index).some(l => /^\s*\[/.test(l)),
  );
  if (more >= 0) {
    found.push({
      message: 'it holds a second URL, which is not read: the first one is the website',
      severity: 'warning',
      line: more + 1,
    });
  }
  return found;
};
