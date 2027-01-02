/* What the checks of the tools find wrong in the files of documents, beside what keeps a tool from reading one
   (src/core/platform/service/statement.ts, DocumentChecks): warnings, by the path of the file. */
import type { BesideReader, CheckFound } from '../checks/check-job';
import { askCheck, CheckStopped, isChecked } from '../checks/ask-check';
import type { Turn } from '../checks/check-lanes';
import { textOrder } from '../../../platform/texts/order';
import { ignored } from '../../../log';

/* the settings of a kind's tool, by key */
type ToolSettings = Readonly<Record<string, unknown>>;
/** What is wrong with a file, as a page is told it. */
export interface Warning {
  message: string;
  path: string;
  itemId?: string;
  error?: true;
  line?: number;
  column?: number;
}
/** What a check is given of a file: its text, its start where it is no text, or its document where that was read. */
export interface CheckedFile {
  text?: string;
  start?: Uint8Array;
  document?: unknown;
  keys?: Readonly<Record<string, string>>;
  /* whether its tool has to read it (CheckJob) */
  strict?: boolean;
  beside?: BesideReader;
}
/** What keeps the tool of a file from reading it: why, in words, and whether its check was stopped, so that nothing is
    known of what the tool does with it. */
export interface CheckFault {
  why: string;
  stopped?: true;
}

const warningOf = (path: string, itemId: string, found: CheckFound): Warning =>
  typeof found === 'string'
    ? { message: found, path, itemId }
    : {
        message: found.message,
        path,
        itemId,
        ...(found.severity === 'error' ? { error: true as const } : {}),
        ...(found.line ? { line: found.line } : {}),
        ...(found.column ? { column: found.column } : {}),
      };
/* the settings of the tools by kind and key, of values that are each a JSON text by toolSettings.<kind>.<key> */
function settingsOf(values: Readonly<Record<string, string>>): Map<string, ToolSettings> {
  const settings = new Map<string, ToolSettings>();
  for (const [key, value] of Object.entries(values)) {
    const [, kind, name] = /^toolSettings\.([^.]+)\.(.+)$/.exec(key) ?? [];
    if (!kind || !name) {
      continue;
    }
    try {
      settings.set(kind, { ...settings.get(kind), [name]: JSON.parse(value) as unknown });
    } catch (error) {
      /* a value that is not JSON is set by no level */ ignored('workspace/findings')(error);
    }
  }
  return settings;
}

/* all that a check is given of a file, as one text */
const asChecked = (kind: string, file: CheckedFile, settings: ToolSettings | undefined): string =>
  JSON.stringify([kind, file, settings]);

/** The findings of a project's files, and the settings of the tools their checks go by. */
export class Findings {
  private readonly found = new Map<string, { itemId: string; messages: readonly CheckFound[] }>();
  /* the settings of each kind's tool as the project's, the workspace's and the host instance's levels say them, the
     most specific holding */
  private settings: ReadonlyMap<string, ToolSettings> = new Map();
  /* the files whose check was stopped, by path, each as it was then */
  private readonly stopped = new Map<string, { as: string; fault: CheckFault }>();
  /* the type of a kind by the name the pages call it by */
  private readonly typeNamed: (kind: string) => string | undefined;

  constructor(typeNamed: (kind: string) => string | undefined) {
    this.typeNamed = typeNamed;
  }

  settingsOf(kind: string): ToolSettings | undefined {
    return this.settings.get(kind);
  }
  /* takes the settings of the tools as the levels say them now, and answers the kinds whose settings are others */
  useSettings(values: Readonly<Record<string, string>>): Set<string> {
    const before = this.settings;
    const now = settingsOf(values);
    this.settings = now;
    return new Set(
      [...now.keys(), ...before.keys()].filter(
        kind => JSON.stringify(now.get(kind) ?? {}) !== JSON.stringify(before.get(kind) ?? {}),
      ),
    );
  }

  has(path: string): boolean {
    return this.found.has(path);
  }
  clear(path: string): void {
    this.found.delete(path);
  }
  /* a file whose check was stopped is checked all the same the next time, as where a file it reads is another */
  retry(path: string): void {
    this.stopped.delete(path);
  }
  /* what is wrong in a file, which is nothing where there are no messages */
  say(path: string, itemId: string, messages: readonly CheckFound[]): void {
    if (messages.length) {
      this.found.set(path, { itemId, messages });
    } else {
      this.found.delete(path);
    }
  }
  /* the findings of the elements that are there, by the paths of their files */
  warnings(there: (itemId: string) => boolean): Warning[] {
    return [...this.found.entries()]
      .filter(([, one]) => there(one.itemId))
      .sort(([a], [b]) => textOrder(a, b))
      .flatMap(([path, one]) => one.messages.map(found => warningOf(path, one.itemId, found)));
  }

  /* What the check of the tool of a kind finds wrong in the file of one of its documents, kept as warnings of the
     element, and what keeps the tool from reading it, which is answered: run whenever the file is another, whoever
     changed it. A check that fails says so, and stops nothing; one that does not end is stopped (ask-check.ts). */
  async check(
    path: string,
    itemId: string,
    kind: string | undefined,
    { beside, ...file }: CheckedFile,
    turn?: Turn,
  ): Promise<CheckFault | undefined> {
    if (!kind || !isChecked(kind, !!file.strict)) {
      this.say(path, itemId, []);
      return undefined;
    }
    const settings = this.settings.get(kind);
    /* a file whose check was stopped is not checked again as it is: its level may be read again with every change */
    const before = this.stopped.get(path);
    const as = before && asChecked(kind, file, settings);
    if (before && before.as === as) {
      return before.fault;
    }
    this.stopped.delete(path);
    try {
      const { fault, found } = await askCheck(
        { name: kind, type: this.typeNamed(kind) ?? '' },
        { ...file, name: path.split('/').pop() ?? path, ...(settings ? { settings } : {}) },
        beside,
        turn,
      );
      if (!turn || turn.still()) {
        this.say(path, itemId, found);
      }
      return fault ? { why: fault } : undefined;
    } catch (error) {
      if (!(error instanceof CheckStopped)) {
        throw error;
      }
      if (!turn || turn.still()) {
        this.say(path, itemId, []);
      }
      const fault: CheckFault = { why: `The check of it failed: ${error.message}.`, stopped: true };
      this.stopped.set(path, { as: asChecked(kind, file, settings), fault });
      return fault;
    }
  }
}
