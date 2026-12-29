/* The keys of the IDE's commands, each written once: a menu shows them beside its command, and what answers a key asks
   whether it was pressed, so a menu cannot say one key while another one works. A key a menu shows is the key of that
   line wherever the focus is in what the menu is of (listenKeys, below). These are the defaults: the Keymap of the Settings dialog sets others at any of its levels, which take
   their place in KEYS (applyKeymap), so every menu and every key that answers follows them. */
import { KEYS } from './keys/default-keys';

/* the keys a menu names otherwise than the keyboard does */
const NAMED: Record<string, string> = {
  del: 'delete',
  up: 'arrowup',
  down: 'arrowdown',
  left: 'arrowleft',
  right: 'arrowright',
  space: ' ',
  esc: 'escape',
};
/* The keys of a command, as the Keymap writes them, are one press or several, each of them enough: "Tab, Insert". A
   press is the keys held down and then the key, "Ctrl+Shift+K"; the key "+" is written as itself, "Ctrl++". */
export const pressesOf = (keys: string): string[][] =>
  keys
    .split(', ')
    .map(one => one.trim())
    .filter(Boolean)
    .map(one => {
      if (one === '+') {
        return ['+'];
      }
      const parts = one.split('+');
      if (one.endsWith('++')) {
        return [...parts.slice(0, -2), '+'];
      }
      return parts;
    });
/* The keys of a command with Shift held as well, as those that go the other way: a press that has Shift already has
   no other way, and is left out. */
export const withShift = (keys: string): string =>
  pressesOf(keys)
    .filter(press => !press.includes('Shift'))
    .map(press => ['Shift', ...press].join('+'))
    .join(', ');
/* A command of two presses of one key in a row, as "D D" (Jupyter's delete): the press, where the keys are such a pair.
   The scope that has such a command answers it, with twice() below; a menu shows the pair as it is written. */
export const twicePressOf = (keys: string): string | undefined => {
  const found = /^(\S+) \1$/.exec(keys.trim());
  return found && found[1] !== 'Shift' ? found[1] : undefined;
};
/* Whether a press is the second of a pair of a command's keys within 800 ms of the first; the first is kept in last. */
export function twice(event: KeyboardEvent, keys: string, last: { at: number; keys: string }): boolean {
  const press = twicePressOf(keys);
  if (!press || !pressed(event, press)) {
    return false;
  }
  const now = performance.now();
  const second = last.keys === keys && now - last.at < 800;
  last.keys = second ? '' : keys;
  last.at = second ? 0 : now;
  return second;
}
/* the keys of a command as a menu shows them beside it: the first press it has */
export const shownKeys = (keys: string | undefined): string => (keys ? (pressesOf(keys)[0] ?? []).join('+') : '');

/* Whether a key press is one of a command's: its key, with exactly the keys it names held down, so that Ctrl+Up is not
   Ctrl+Shift+Up. Ctrl is Command as well, as on a Mac. Shift is not asked of a key that is a sign, as "+", which some
   keyboards give with Shift and others without. A letter is also the key at its place, as Alt+C is where Alt makes
   the key another letter. On a Mac, whose keyboard has no Delete of its own, Del is also the key it calls Delete,
   which a browser names Backspace. */
const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
export const pressed = (event: KeyboardEvent, keys: string): boolean =>
  pressesOf(keys).some(press => {
    const held = press.map(name => name.toLowerCase());
    const key = held.pop() ?? '';
    const name = NAMED[key] ?? key;
    const sign = name.length === 1 && !/[a-z0-9 ]/.test(name);
    const same =
      event.key.toLowerCase() === name ||
      (MAC && name === 'delete' && event.key === 'Backspace') ||
      (/^[a-z]$/.test(name) && event.code === `Key${name.toUpperCase()}`) ||
      (/^[0-9]$/.test(name) && event.code === `Digit${name}`);
    return (
      same &&
      (event.ctrlKey || event.metaKey) === held.includes('ctrl') &&
      event.altKey === held.includes('alt') &&
      (sign || event.shiftKey === held.includes('shift'))
    );
  });

/* What answers the keys, wherever the focus is (Peter, 2026-12-19: every shortcut works where the focus is, the same
   way everywhere). Each part of the page that has commands of its own is a scope: the Explorer, a tool window, the
   document area, the tool that draws a document. A key runs the command of the menu of what has the focus that shows
   it, so that a menu and its key are one: the scope says which lines its menu has now (commands), and the dispatcher
   runs the one whose keys were pressed, or does nothing where it is out of use. What is no command of a menu, as the
   arrows that walk from one element to the next, a scope answers itself (keys). The scopes are asked from the one that
   has the focus outwards, and then the IDE's own commands, those of its menus. Where the focus fell to the page, as
   when what had it was drawn anew, the scope that had it last answers, so that the keys do not stop working. */
export interface KeyScope {
  /* the lines of the menu of what is selected in it now, each with its keys */
  readonly commands?: () => readonly KeyedEntry[];
  /* the keys it answers that are no command of a menu; answers whether it took the press */
  readonly keys?: (event: KeyboardEvent) => boolean;
  /* that its keys hear a press in a field of it too, as Tab that goes from the cell typed in to the next one */
  readonly fields?: boolean;
}
/* what the dispatcher reads of a line of a menu */
export type KeyedEntry =
  | {
      readonly shortcut?: string | undefined;
      readonly disabled?: string | boolean | null | undefined;
      readonly action?: (() => void) | undefined;
      readonly submenu?: readonly KeyedEntry[] | undefined;
    }
  | { readonly heading: string }
  | '-'
  | false
  | null
  | undefined;
const SCOPES = new WeakMap<Element, KeyScope>();
/* makes an element a scope, as the ref of what draws it: <div ref={keyScope({ commands, keys })}> */
export const keyScope =
  (scope: KeyScope) =>
  (element: Element | null): void => {
    if (element) {
      SCOPES.set(element, scope);
    }
  };
/* the scopes an element is in, the innermost first */
const scopesOf = (from: Element | null): Array<[Element, KeyScope]> => {
  const found: Array<[Element, KeyScope]> = [];
  for (let at = from; at; at = at.parentElement) {
    const scope = SCOPES.get(at);
    if (scope) {
      found.push([at, scope]);
    }
  }
  return found;
};
/* whether a key press is typed into a field rather than meant as a command */
const FIELD = 'input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=range]), textarea, select';
export const inField = (target: EventTarget | null): boolean =>
  target instanceof Element && (!!target.closest(FIELD) || (target instanceof HTMLElement && target.isContentEditable));
/* The presses a field keeps for its text even where a command has them: anything without Ctrl or Alt but the function
   keys, and with Ctrl the ones that edit and move in a text. */
const fieldKeeps = (event: KeyboardEvent): boolean => {
  const ctrl = event.ctrlKey || event.metaKey;
  if (!ctrl && !event.altKey) {
    return !/^F\d{1,2}$/.test(event.key) && event.key !== 'Escape';
  }
  if (!ctrl || event.altKey) {
    return false;
  }
  return /^(a|c|v|x|z|y|arrow\w+|home|end|backspace|delete)$/i.test(event.key);
};
/* the lines of a menu with their submenus, as a flat list */
const linesOf = (entries: readonly KeyedEntry[]): Array<Exclude<KeyedEntry, '-' | false | null | undefined>> =>
  entries.flatMap(entry =>
    !entry || entry === '-' ? [] : 'submenu' in entry && entry.submenu ? [entry, ...linesOf(entry.submenu)] : [entry],
  );
/* The line of a menu whose keys were pressed, run. Answers whether there was one in use: a line that is out of use now
   leaves the key to the scopes around it, as Commit of an item without changes leaves Ctrl+K to the IDE's Commit. */
export const runKeyed = (entries: readonly KeyedEntry[], event: KeyboardEvent | string): boolean => {
  const line = linesOf(entries).find(
    one =>
      'shortcut' in one &&
      !!one.shortcut &&
      !one.disabled &&
      !!one.action &&
      (typeof event === 'string' ? one.shortcut === event : pressed(event, one.shortcut)),
  );
  if (!line || 'heading' in line) {
    return false;
  }
  line.action?.();
  return true;
};
/* the keys a press of Shift twice is written as */
export const SHIFT_TWICE = 'Shift Shift';

interface Listening {
  /* the commands of the IDE: the lines of its menus, for the key press they are asked for */
  readonly global: (event?: KeyboardEvent) => readonly KeyedEntry[];
  /* opens the menu of a scope at a point of the page */
  readonly open: (entries: readonly KeyedEntry[], x: number, y: number) => void;
  /* whether a dialog has the keys now */
  readonly blocked: () => boolean;
  /* whether a menu or a popup is open, which has the keys that are no command of the IDE's, as the arrows and Enter */
  readonly popup: () => boolean;
}
/* Starts answering the keys, once for the page. */
export function listenKeys({ global, open, blocked, popup }: Listening): void {
  /* the scope that had the focus or was pressed last */
  let active: Element | null = null;
  const remember = (event: Event): void => {
    const target = event.target instanceof Element ? event.target : null;
    const found = scopesOf(target)[0];
    if (found) {
      active = found[0];
    } else if (target && target !== document.body) {
      active = null;
    }
  };
  addEventListener('focusin', remember, true);
  addEventListener('pointerdown', remember, true);
  /* Shift tapped twice in a row: pressed and let go at once, with no other key, no press of the pointer and no wheel
     between, so that Shift held for a gesture, as a frame drawn with it, is no tap */
  let shiftAlone = false;
  let shiftDown = 0;
  let shiftAt = 0;
  const untapped = (): void => {
    shiftAlone = false;
    shiftAt = 0;
  };
  addEventListener('pointerdown', untapped, true);
  addEventListener('wheel', untapped, { capture: true, passive: true });
  addEventListener(
    'keyup',
    event => {
      if (event.key !== 'Shift' || !shiftAlone || blocked() || popup()) {
        return;
      }
      const now = performance.now();
      if (now - shiftDown > 300) {
        untapped();
        return;
      }
      if (now - shiftAt < 400) {
        shiftAt = 0;
        runKeyed(global(), SHIFT_TWICE);
      } else {
        shiftAt = now;
      }
    },
    true,
  );
  addEventListener('keydown', event => {
    if (event.key === 'Shift') {
      if (!event.repeat) {
        shiftDown = performance.now();
      }
      shiftAlone = !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey;
      return;
    }
    shiftAlone = false;
    shiftAt = 0;
    if (event.isComposing || blocked()) {
      return;
    }
    /* while a menu is open its keys are its own, and the IDE's commands that are pressed with Ctrl or Alt, as Undo, still
       run, as the commands of what the menu is of do not */
    if (popup()) {
      if ((event.ctrlKey || event.metaKey || event.altKey) && runKeyed(global(event), event)) {
        event.preventDefault();
        event.stopPropagation();
      }
      return;
    }
    const target = event.target instanceof Element ? event.target : null;
    const lost = !target || target === document.body || target === document.documentElement;
    const typing = inField(target);
    const take = (): void => {
      event.preventDefault();
      event.stopPropagation();
    };
    for (const [element, scope] of scopesOf(lost ? (active?.isConnected ? active : null) : target)) {
      if (typing) {
        if (scope.fields && scope.keys?.(event)) {
          take();
          return;
        }
        continue;
      }
      const commands = scope.commands?.() ?? [];
      if (runKeyed(commands, event)) {
        take();
        return;
      }
      if (scope.keys?.(event)) {
        take();
        return;
      }
      if (linesOf(commands).length && pressed(event, KEYS.contextMenu)) {
        take();
        const at = (lost ? element : target).getBoundingClientRect();
        open(commands, Math.max(at.left, 0) + 16, Math.min(at.bottom, innerHeight - 8));
        return;
      }
    }
    if (typing && fieldKeeps(event)) {
      return;
    }
    if (runKeyed(global(event), event)) {
      take();
    }
  });
}
