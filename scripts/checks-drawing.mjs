/* How a page is drawn: by its templates, which hold nothing, and by the parts of the window, which are drawn again when
   what they read changed. Each rule answers what it finds in one file (checks.mjs). */
import { posix } from 'node:path';
import { ofTypes, statementsIn } from './statements.mjs';
import { behind, foundAt, tools } from './checks-shared.mjs';

/* pages of their own that a tool writes as files, copied unchanged from where they are made: their scripts run in the
   page a person opens from the file, never in Plicea's, so what they draw is no template's */
const OWN_PAGES = new Set(['src/tools/adp-users/knowledge-causal-loop-visualization/client/flow-page/template.ts']);

/* What a script draws is in the template file beside it. A script that sets the HTML of an element itself draws without
   one. */
const DRAWN = /\.(innerHTML|outerHTML|insertAdjacentHTML)\b/g;
/* A template says what something looks like, and asks for what a click does through what it is handed. It holds no
   state and changes none: not the state of the page, not the storage, not what is open or drawn. */
const HELD = /^(?:.*\/)?(state|storage|open)$/;

/* The window's state and the parts that show it (etalii.adp spec 109, contracts/window-state.md): a part is drawn
   again when what it read changed, so nothing names a part to have it drawn, and the state is kept by the one effect
   of state.ts. The parts are registered by the shell; a lookup that waits for the storage says so to parts.ts. */
const PARTS = 'src/core/client/portal/ide/window/parts.ts';
const PARTS_OPEN = new Set([
  PARTS,
  'src/core/client/portal/ide/window/shell.ts',
  'src/core/client/portal/ide/model.ts',
]);
const STATE = 'src/core/client/portal/ide/state.ts';
const REPAINT = /(?<![\w.'"])(repaint\w*)\s*\(|import\s*\{[^}]*\b(repaint\w*)\b[^}]*\}\s*from/g;
const IMPORTS = /import\s*(?:type\s*)?\{([^}]*)\}\s*from\s+'(\.[^']*)'/g;
const reachedFrom = (file, named) => posix.join(posix.dirname(file), named).replace(/(\.tsx?)?$/, '.ts');
/* a function handed to part: from its name to the end of its body, by its braces */
const PART_DRAW = /\b(?:part|shown)\(\s*'[^']*'\s*,(?:\s*\[[^\]]*\]\s*,)?\s*\(\)\s*=>\s*\{/g;
const STATE_WRITE = /\bstate\.\w+\s*=(?!=)|\b(?:update|updateState|changes)\s*\(/;
function bodyAt(text, open) {
  let depth = 0;
  for (let at = open; at < text.length; at++) {
    if (text[at] === '{') {
      depth++;
    } else if (text[at] === '}' && --depth === 0) {
      return text.slice(open, at + 1);
    }
  }
  return text.slice(open);
}
const isDrawn = file => file.startsWith('src/core/client/') || file.startsWith(tools);

/* a script that draws without a template */
export function drawnIn({ file, text }) {
  return file.endsWith('.ts') && !behind(file) && !OWN_PAGES.has(file)
    ? [...text.matchAll(DRAWN)].map(m =>
        foundAt(file, text, m.index, `a script sets ${m[1]}; what it draws belongs in its template file`),
      )
    : [];
}
/* a template that holds state */
export function templatesIn({ file, text }) {
  const found = [];
  for (const one of file.endsWith('.tsx') ? statementsIn(text) : []) {
    const held = one.word === 'import' && !ofTypes(one) && HELD.exec(one.module);
    if (held) {
      found.push(
        foundAt(
          file,
          text,
          one.index,
          `a template imports ${held[1]}; it is handed what it shows and what it can ask for`,
        ),
      );
    }
  }
  return found;
}
/* a part that is named to have it drawn */
export function repaintsIn({ file, text }) {
  return isDrawn(file) && file !== PARTS
    ? [...text.matchAll(REPAINT)].map(m =>
        foundAt(
          file,
          text,
          m.index,
          `${m[1] ?? m[2]} names a part to draw; a part is drawn again when what it read changed (contracts/window-state.md)`,
        ),
      )
    : [];
}
/* what registers the parts or keeps the state, imported by a module that does neither */
export function partsIn({ file, text }) {
  const found = [];
  for (const m of isDrawn(file) ? text.matchAll(IMPORTS) : []) {
    const reached = reachedFrom(file, m[2]);
    if (reached === PARTS && !PARTS_OPEN.has(file)) {
      found.push(foundAt(file, text, m.index, 'parts.ts is imported outside the modules that register a part'));
    }
    if (reached === STATE && /(^|,)\s*keep\s*(,|$)/.test(m[1])) {
      found.push(
        foundAt(file, text, m.index, "keep is imported from state.ts; the window's state is kept by its one effect"),
      );
    }
  }
  return found;
}
/* a part that changes the state while it draws */
export function partWritesIn({ file, text }) {
  const found = [];
  for (const m of isDrawn(file) ? text.matchAll(PART_DRAW) : []) {
    const open = m.index + m[0].length - 1;
    const write = bodyAt(text, open).match(STATE_WRITE);
    if (write) {
      found.push(
        foundAt(
          file,
          text,
          open + (write.index ?? 0),
          `a part changes the window's state while it draws: ${write[0].trim()}`,
        ),
      );
    }
  }
  return found;
}
