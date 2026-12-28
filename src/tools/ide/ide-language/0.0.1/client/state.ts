/* What the page knows of the languages of the open project (etalii.adp spec 126, contracts/page-language.md): which
   tool serves a file, how each language service is, what it found in the files that show, and the text it was told.
   The code editor tells the text of a file as it shows; it is told on to the language's service a little later, never
   on the key's own turn, and at most every TOLD_MS. What the service tells under the topic `language` is kept here and
   draws the status bar and the editor again. */
import type {
  Item,
  PageCompleted,
  PageFix,
  PageLanguage,
  PagePlace,
  PageReach,
  PageRenamed,
  ServingTool,
} from '../../../../../core/client/common/tool/kit';
import {
  MOST_TEXT,
  TOLD_MS,
  ask,
  elsewhereSaid,
  everyShown,
  follows,
  followsNone,
  isFollowed,
  itemOf,
  lastIs,
  lastNone,
  marksAre,
  marksAt,
  marksGone,
  marksNone,
  servedBy,
  serverOf,
  shownAt,
  showsAt,
  showsNone,
  stateIs,
  knownStateOf,
  statesNone,
  statusOf,
  sweep,
} from './status-of';
import { LANGUAGE, type LanguageStateOf, type LanguageTold } from '../served';
import { changed, marked, onStart, page, read } from './reach';
import { TRUST_NOTICE, trustQuestion } from './trust';

/* follows what a language's service tells, once for each language */
function follow(reach: PageReach, by: ServingTool): void {
  if (isFollowed(by.tool)) {
    return;
  }
  follows(by.tool);
  reach.project().tools.on(by.tool, LANGUAGE, body => {
    const told = body as LanguageTold;
    const was = knownStateOf(by.tool);
    if (was?.state !== told.state) {
      /* its version, memory and what it offers are asked when its state changed */
      stateIs(by.tool, { name: by.label, offers: [], ...was, state: told.state });
      void stateOf(reach, by);
    }
    if (told.file !== undefined) {
      if (told.marks?.length) {
        marksAre(told.file, told.marks);
      } else {
        marksGone(told.file);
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
    stateIs(by.tool, state);
    changed();
    trustAsked(reach, by, state);
  }
}

/* Keeps what the person answered about trusting the project, for a language that waits for it, and reads how every
   language that was asked is then: the answer is for the project, so each that waited for it starts. */
function trusts(reach: PageReach, by: ServingTool, trusted: boolean): void {
  void ask(reach, by, 'trust', { trusted }).then(() => {
    for (const one of reach.serving()) {
      if (isFollowed(one.tool)) {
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
  const one = shownAt(address);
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

function shows(item: Item, address: string, text: string): void {
  const reach = page();
  const by = serverOf(address);
  if (!reach || !by || text.length > MOST_TEXT) {
    return;
  }
  follow(reach, by);
  const one = shownAt(address) ?? { item, by, text: '', version: 0, told: 0, seen: 0 };
  showsAt(address, one);
  lastIs(by.tool, item);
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

/* Asks the language service of a file about a place in the text that shows. The text is told first where it was not,
   so that the answer is of what the person sees; and an answer that comes when the text is another is dropped. */
async function askAt<R>(name: string, address: string, line: number, column: number): Promise<R | undefined> {
  const reach = page();
  const one = shownAt(address);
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
  return shownAt(address) === one && one.version === version ? (answer ?? undefined) : undefined;
}

/** What the page asks of the part (PageLanguage). */
export const language: PageLanguage = {
  serves: address => {
    read();
    const by = serverOf(address);
    if (!by) {
      return undefined;
    }
    const state = knownStateOf(by.tool);
    return { name: by.label, state: state?.state ?? 'resting', offers: state?.offers ?? [] };
  },
  shown: shows,
  marks: address => {
    read();
    return marksAt(address) ?? [];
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
    return statusOf(by, knownStateOf(by.tool), {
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
    const one = shownAt(address);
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
    const one = shownAt(address);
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
        if (isFollowed(by.tool)) {
          void stateOf(reach, by);
        }
      }
    }, SETTLED_MS);
  });
});

/* a project opened anew has languages of its own: nothing of the one before is kept */
onStart(() => {
  for (const one of everyShown()) {
    clearTimeout(one.timer);
  }
  showsNone();
  marksNone();
  statesNone();
  lastNone();
  followsNone();
  asking = false;
});
