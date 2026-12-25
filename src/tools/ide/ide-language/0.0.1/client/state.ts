/* What the page knows of the languages of the open project (etalii.adp spec 126, contracts/page-language.md): which
   tool serves a file, how each language service is, what it found in the files that show, and the text it was told.
   The code editor tells the text of a file as it shows; it is told on to the language's service a little later, never
   on the key's own turn, and at most every TOLD_MS. What the service tells under the topic `language` is kept here and
   draws the status bar and the editor again. */
import type {
  Item,
  MenuEntry,
  PageCompleted,
  PageFix,
  PageLanguage,
  PagePlace,
  PageRenamed,
  PageReach,
  ServingTool,
} from '../../../../../core/client/common/tool/kit';
import { LANGUAGE, type LanguageMark, type LanguageStateOf, type LanguageTold } from '../served';
import { changed, marked, onStart, page, read } from './reach';
import { TRUST_NOTICE, trustQuestion } from './trust';

/* how long the text of a file waits before it is told on, so that typing tells it once */
export const TOLD_MS = 150;
/* the most text of one file that is told: a larger file gets no help */
const MOST_TEXT = 2_000_000;
/* how long a file that no longer shows is kept open for its language service */
const KEPT_MS = 5 * 60_000;

interface Shown {
  readonly item: Item;
  readonly by: ServingTool;
  text: string;
  version: number;
  /* the count of the text the service was told, 0 before it was told any */
  told: number;
  timer?: ReturnType<typeof setTimeout>;
  seen: number;
}
const shown = new Map<string, Shown>();
const marks = new Map<string, readonly LanguageMark[]>();
/* how each language's service is, by the type of its tool, as far as it was asked or told */
const states = new Map<string, LanguageStateOf>();
const followed = new Set<string>();

/** The tool that serves a file, by the file's address: the one with the longest ending the address ends in. */
export function servedBy(serving: readonly ServingTool[], address: string): ServingTool | undefined {
  const name = address.toLowerCase();
  let best: { tool: ServingTool; length: number } | undefined;
  for (const tool of serving) {
    for (const ending of tool.serves) {
      if (name.endsWith(ending.toLowerCase()) && (!best || ending.length > best.length)) {
        best = { tool, length: ending.length };
      }
    }
  }
  return best?.tool;
}
const serverOf = (address: string): ServingTool | undefined => {
  const reach = page();
  return reach ? servedBy(reach.serving(), address) : undefined;
};

/* the item of the file of each language that showed last, by the type of its tool: what is asked of a language as a
   whole (how it is, to start again, whether its project is trusted) is asked for that item */
const lastOf = new Map<string, Item>();
/* The item a language's service is asked for. A language service is of the folder its files are checked out in: the
   project's, or the one a link to a repository leads to, and the service learns which from the item of the call
   (ToolServiceHost.where). So a call about a file is made for the file's own item, never for the project's root, or
   a file under a link would be named to its language service by a path nothing is at. */
const itemOf = (reach: PageReach, by: ServingTool, item?: Item): string =>
  owner(item ?? lastOf.get(by.tool))?.id ?? reach.model.root().id;
/* a file of the File System view is no item of the project: the item it belongs to is asked for it */
const owner = (item?: Item): Item | undefined => (item?.pseudo && item.parent ? owner(item.parent) : item);

/* asks a language tool's service, for the item of a file or the one that showed last: nothing where it refuses, as
   when the tool is switched off */
async function ask<R>(
  reach: PageReach,
  by: ServingTool,
  name: string,
  args: Record<string, unknown>,
  item?: Item,
): Promise<R | undefined> {
  try {
    return await reach.project().tools.call<R>(itemOf(reach, by, item), name, args, by.tool);
  } catch {
    return undefined;
  }
}

/* follows what a language's service tells, once for each language */
function follow(reach: PageReach, by: ServingTool): void {
  if (followed.has(by.tool)) {
    return;
  }
  followed.add(by.tool);
  reach.project().tools.on(by.tool, LANGUAGE, body => {
    const told = body as LanguageTold;
    const was = states.get(by.tool);
    if (was?.state !== told.state) {
      /* its version, memory and what it offers are asked when its state changed */
      states.set(by.tool, { name: by.label, offers: [], ...was, state: told.state });
      void stateOf(reach, by);
    }
    if (told.file !== undefined) {
      if (told.marks?.length) {
        marks.set(told.file, told.marks);
      } else {
        marks.delete(told.file);
      }
      marked();
    } else {
      changed();
    }
  });
}

async function stateOf(reach: PageReach, by: ServingTool): Promise<void> {
  const state = await ask<LanguageStateOf>(reach, by, 'state', {});
  if (state) {
    states.set(by.tool, state);
    changed();
    trustAsked(reach, by, state);
  }
}

/* Keeps what the person answered about trusting the project, for a language that waits for it, and reads how every
   language that was asked is then: the answer is for the project, so each that waited for it starts. */
function trusts(reach: PageReach, by: ServingTool, trusted: boolean): void {
  void ask(reach, by, 'trust', { trusted }).then(() => {
    for (const one of reach.serving()) {
      if (followed.has(one.tool)) {
        void stateOf(reach, one);
      }
    }
  });
}

/* Asks once whether the person trusts the project, when the first language that needs it waits for the answer
   (FR-029): the question stays until it is answered, and either answer is kept, so it is not asked again. */
let asking = false;
function trustAsked(reach: PageReach, by: ServingTool, state: LanguageStateOf): void {
  if (state.state !== 'untrusted' || state.trust !== 'unasked' || asking) {
    return;
  }
  asking = true;
  const question = trustQuestion(by.label);
  reach.popups.notice(TRUST_NOTICE, question.title, question.text, [
    {
      label: question.trust,
      action: () => {
        asking = false;
        trusts(reach, by, true);
      },
    },
    {
      label: question.not,
      action: () => {
        asking = false;
        trusts(reach, by, false);
      },
    },
  ]);
}

/* tells the service the text of a file, where it changed since it was told */
async function tell(address: string): Promise<void> {
  const reach = page();
  const one = shown.get(address);
  if (!reach || !one || one.told === one.version) {
    return;
  }
  const version = one.version;
  const first = !one.told;
  one.told = version;
  await ask(reach, one.by, first ? 'opened' : 'typed', { file: address, text: one.text, version }, one.item);
  if (first) {
    await stateOf(reach, one.by);
  }
}

/* tells the files that have not shown for a while as closed */
function sweep(reach: PageReach): void {
  const now = Date.now();
  for (const [address, one] of shown) {
    if (now - one.seen > KEPT_MS && !one.timer) {
      shown.delete(address);
      void ask(reach, one.by, 'closed', { file: address }, one.item);
    }
  }
}

function shows(item: Item, address: string, text: string): void {
  const reach = page();
  const by = serverOf(address);
  if (!reach || !by || text.length > MOST_TEXT) {
    return;
  }
  follow(reach, by);
  const one = shown.get(address) ?? { item, by, text: '', version: 0, told: 0, seen: 0 };
  shown.set(address, one);
  lastOf.set(by.tool, item);
  one.seen = Date.now();
  if (one.version && one.text === text) {
    return;
  }
  one.text = text;
  one.version++;
  clearTimeout(one.timer);
  one.timer = setTimeout(() => {
    one.timer = undefined;
    void tell(address);
    sweep(reach);
  }, TOLD_MS);
}

const WORDS: Readonly<Record<LanguageStateOf['state'], string>> = {
  'not-installed': 'not installed',
  off: 'off',
  untrusted: 'not trusted',
  starting: 'starting',
  running: '',
  resting: '',
  stopped: 'stopped',
};
const megabytes = (bytes: number): string => `${Math.max(1, Math.round(bytes / (1024 * 1024)))} MB`;

/** What the status bar says of a language that is not served where this Plicea runs. */
export function elsewhereSaid(by: ServingTool): { text: string; title: string; menu: () => MenuEntry[] } {
  const how = 'Its language service is a program, which needs Plicea on your own computer.';
  return {
    text: `${by.label}: needs Plicea on your own computer`,
    title: `${by.label}. ${how}`,
    menu: () => [{ label: how, disabled: true }],
  };
}

/** What the status bar says of a language, and the lines of its menu. */
export function statusOf(
  by: ServingTool,
  state: LanguageStateOf | undefined,
  does: { restart: () => void; settings: () => void; trust: (trusted: boolean) => void },
): { text: string; title: string; menu: () => MenuEntry[] } {
  const word = state ? WORDS[state.state] : '';
  const how = state
    ? state.state === 'running'
      ? 'Its language service runs.'
      : state.state === 'resting'
        ? 'Its language service starts when it is needed.'
        : (state.why ?? `Its language service is ${word}.`)
    : 'Its language service was not asked yet.';
  return {
    text: word ? `${by.label}: ${word}` : by.label,
    title: `${by.label}. ${how}`,
    menu: () => [
      { label: how, disabled: true },
      ...(state?.version ? [{ label: `Version ${state.version}`, disabled: true }] : []),
      ...(state?.memory ? [{ label: `Uses ${megabytes(state.memory)} of memory`, disabled: true }] : []),
      { label: 'Restart', icon: 'refresh', disabled: !state || state.state === 'off', action: does.restart },
      /* of a language whose service can run code of the project: the person's answer, which they can change here */
      ...(state?.trust && state.trust !== 'trusted'
        ? [
            {
              label: 'Trust Project',
              icon: 'shield',
              action: () => {
                does.trust(true);
              },
            },
          ]
        : []),
      ...(state?.trust === 'trusted'
        ? [
            {
              label: 'Stop Trusting Project',
              icon: 'shield',
              action: () => {
                does.trust(false);
              },
            },
          ]
        : []),
      { label: 'Tool Settings', icon: 'settings', action: does.settings },
    ],
  };
}

/* Asks the language service of a file about a place in the text that shows. The text is told first where it was not,
   so that the answer is of what the person sees; and an answer that comes when the text is another is dropped. */
async function askAt<R>(name: string, address: string, line: number, column: number): Promise<R | undefined> {
  const reach = page();
  const one = shown.get(address);
  if (!reach || !one) {
    return undefined;
  }
  if (one.timer) {
    clearTimeout(one.timer);
    one.timer = undefined;
  }
  await tell(address);
  const version = one.version;
  const answer = await ask<R | null>(reach, one.by, name, { file: address, line, column, version }, one.item);
  return shown.get(address) === one && one.version === version ? (answer ?? undefined) : undefined;
}

/** What the page asks of the part (PageLanguage). */
export const language: PageLanguage = {
  serves: address => {
    read();
    const by = serverOf(address);
    if (!by) {
      return undefined;
    }
    const state = states.get(by.tool);
    return { name: by.label, state: state?.state ?? 'resting', offers: state?.offers ?? [] };
  },
  shown: shows,
  marks: address => {
    read();
    return marks.get(address) ?? [];
  },
  status: address => {
    read();
    const reach = page();
    const by = serverOf(address);
    if (reach && !by) {
      /* a language that is served on a person's own computer alone says so, and offers nothing (US1, scenario 5) */
      const elsewhere = servedBy(reach.servingElsewhere(), address);
      return elsewhere && elsewhereSaid(elsewhere);
    }
    if (!reach || !by) {
      return undefined;
    }
    return statusOf(by, states.get(by.tool), {
      restart: () => {
        void ask(reach, by, 'restart', {}).then(() => stateOf(reach, by));
      },
      settings: () => {
        reach.openToolSettings();
      },
      trust: trusted => {
        reach.popups.closeNotice(TRUST_NOTICE);
        asking = false;
        trusts(reach, by, trusted);
      },
    });
  },
  describe: (address, line, column) => askAt<{ text: string }>('describe', address, line, column),
  complete: (address, line, column) => askAt<PageCompleted>('complete', address, line, column),
  definition: async (address, line, column) =>
    (await askAt<readonly PagePlace[]>('definition', address, line, column)) ?? [],
  uses: async (address, line, column) => (await askAt<readonly PagePlace[]>('uses', address, line, column)) ?? [],
  fixes: async (address, line, column) =>
    (await askAt<{ readonly fixes: readonly PageFix[] }>('fixes', address, line, column))?.fixes ?? [],
  fix: async (address, line, column, id, title) => {
    const reach = page();
    const one = shown.get(address);
    if (!reach || !one) {
      return { files: [], applied: false };
    }
    /* the language service is told the text that shows first; what it refuses is the reason the page gives */
    clearTimeout(one.timer);
    one.timer = undefined;
    await tell(address);
    return reach
      .project()
      .tools.call<PageRenamed>(
        itemOf(reach, one.by, one.item),
        'fix',
        { file: address, line, column, version: one.version, fix: id, title, apply: true },
        one.by.tool,
      );
  },
  rename: async (address, line, column, to, apply) => {
    const reach = page();
    const one = shown.get(address);
    if (!reach || !one) {
      return { files: [], applied: false };
    }
    /* the language service is told the text that shows first; what it refuses is the reason the page gives */
    clearTimeout(one.timer);
    one.timer = undefined;
    await tell(address);
    return reach
      .project()
      .tools.call<PageRenamed>(
        itemOf(reach, one.by, one.item),
        'rename',
        { file: address, line, column, to, apply },
        one.by.tool,
      );
  },
};

/* the settings were kept: how each language that was asked is, is asked again, since its tool may have been switched
   off or given its program; a moment later, so that the service holds what was kept */
const SETTLED_MS = 300;
let settling: ReturnType<typeof setTimeout> | undefined;
let unheard: (() => void) | undefined;
onStart(reach => {
  unheard?.();
  unheard = reach.onSettings(() => {
    clearTimeout(settling);
    settling = setTimeout(() => {
      for (const by of reach.serving()) {
        if (followed.has(by.tool)) {
          void stateOf(reach, by);
        }
      }
    }, SETTLED_MS);
  });
});

/* a project opened anew has languages of its own: nothing of the one before is kept */
onStart(() => {
  for (const one of shown.values()) {
    clearTimeout(one.timer);
  }
  shown.clear();
  marks.clear();
  states.clear();
  lastOf.clear();
  followed.clear();
  asking = false;
});
