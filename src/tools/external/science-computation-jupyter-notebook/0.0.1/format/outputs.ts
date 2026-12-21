/* What an output of a cell says (etalii.adp spec 123, FR-024): which of a bundle's kinds is shown, in the order Jupyter
   prefers them, a stream's text as a terminal leaves it (a carriage return writes over its line, a backspace takes the
   character before it), and an output said in words, without the colours of its ANSI codes, as the agent reads it.
   Nothing here draws. */
import type { Bundle, Output } from './model';

/** The kinds a bundle may hold, best first, as JupyterLab's renderers rank them. */
export const PREFERRED: readonly string[] = [
  'application/vnd.jupyter.widget-view+json',
  'application/javascript',
  'text/html',
  'text/markdown',
  'text/latex',
  'image/svg+xml',
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/bmp',
  'application/pdf',
  'application/json',
  'text/plain',
];

/** The kinds of a bundle in the order they are offered: the known ones as ranked, then the others as written. */
export function kindsOf(data: Bundle): string[] {
  const known = PREFERRED.filter(kind => kind in data);
  return [...known, ...Object.keys(data).filter(kind => !PREFERRED.includes(kind))];
}

/** The kind a bundle shows first: the best that can be shown safely (scripts and widgets only where nothing else is). */
export function shownKindOf(data: Bundle): string | undefined {
  const kinds = kindsOf(data);
  return (
    kinds.find(kind => kind !== 'application/javascript' && !kind.startsWith('application/vnd.jupyter.widget')) ??
    kinds[0]
  );
}

// eslint-disable-next-line no-control-regex
const ANSI = /\u001b\[[0-9;?]*[ -/]*[@-~]|\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)|\u001b[@-Z\\-_]/g;

/** A text without its ANSI codes. */
export const withoutAnsi = (text: string): string => text.replace(ANSI, '');

/** A stream's text as a terminal shows it: a carriage return goes back to the start of its line and what follows
    writes over it, a backspace takes the character before it. */
export function asTerminal(text: string): string {
  return text
    .split('\n')
    .map(line => {
      if (!line.includes('\r') && !line.includes('\b')) {
        return line;
      }
      let out: string[] = [];
      let at = 0;
      for (const char of line) {
        if (char === '\r') {
          at = 0;
        } else if (char === '\b') {
          at = Math.max(0, at - 1);
        } else {
          out[at] = char;
          at += 1;
        }
      }
      out = out.map(one => one ?? ' ');
      return out.join('');
    })
    .join('\n');
}

/* the size of a picture a bundle holds, read from its PNG header where it is one */
function pictureSaid(kind: string, value: unknown, metadata: Readonly<Record<string, unknown>>): string {
  const sized = metadata[kind] as { width?: unknown; height?: unknown } | undefined;
  if (typeof sized?.width === 'number' && typeof sized.height === 'number') {
    return `[picture ${kind}, ${sized.width} × ${sized.height}]`;
  }
  if (kind === 'image/png' && typeof value === 'string') {
    try {
      const head = atob(value.replace(/\s+/g, '').slice(0, 44));
      if (head.slice(1, 4) === 'PNG') {
        const at = (i: number): number =>
          ((head.charCodeAt(i) << 24) |
            (head.charCodeAt(i + 1) << 16) |
            (head.charCodeAt(i + 2) << 8) |
            head.charCodeAt(i + 3)) >>>
          0;
        return `[picture ${kind}, ${at(16)} × ${at(20)}]`;
      }
    } catch {
      /* said without its size */
    }
  }
  return `[picture ${kind}]`;
}

/** An output in words: a bundle as its plain text (or what kinds it has), a stream's text, an error's name, value and
    traceback, all without ANSI codes. */
export function outputSaid(output: Output): string {
  switch (output.type) {
    case 'stream':
      return `${output.name}: ${withoutAnsi(asTerminal(output.text))}`;
    case 'error':
      return `error ${output.name}: ${withoutAnsi(output.value)}\n${output.traceback.map(withoutAnsi).join('\n')}`;
    case 'unknown':
      return `an output of the type "${output.name}", which nbformat does not know`;
    default: {
      const kinds = kindsOf(output.data);
      const said: string[] = [];
      const plain = output.data['text/plain'];
      if (typeof plain === 'string') {
        said.push(withoutAnsi(plain));
      }
      for (const kind of kinds) {
        if (kind.startsWith('image/') && kind !== 'image/svg+xml') {
          said.push(pictureSaid(kind, output.data[kind], output.metadata));
        }
      }
      const others = kinds.filter(
        kind => kind !== 'text/plain' && !(kind.startsWith('image/') && kind !== 'image/svg+xml'),
      );
      if (others.length) {
        said.push(`[also ${others.join(', ')}]`);
      }
      return `${output.type === 'execute_result' ? `result${output.count ? ` [${output.count}]` : ''}` : 'display'}: ${said.join('\n')}`;
    }
  }
}
