/* What the checks of the tools find wrong in the files of documents, beside what keeps a tool from reading one
   (src/core/platform/service/statement.ts, DocumentChecks): warnings, by the path of the file. */
import type { BesideReader } from './beside-files';
import type { CheckFound } from './looked';
import { textFormOf } from '../../../loader/documents';
import { userTools } from '../../../loader/set';
import { textOrder } from '../../../platform/texts/order';
import { ignored } from '../../../log';
import { spelledNow } from '../../../platform/texts/former-keys';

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
export interface CheckedFile extends Partial<BesideReader> {
  text?: string;
  start?: Uint8Array;
  document?: unknown;
  keys?: Readonly<Record<string, string>>;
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

/** The findings of a project's files, and the settings of the tools their checks go by. */
export class Findings {
  private readonly found = new Map<string, { itemId: string; messages: readonly CheckFound[] }>();
  /* the settings of each kind's tool as the project's, the workspace's and the host instance's levels say them, the
     most specific holding */
  private settings: ReadonlyMap<string, ToolSettings> = new Map();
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
     element: run whenever the file is another, whoever changed it. A check that fails says so, and stops nothing. */
  async check(path: string, itemId: string, kind: string | undefined, file: CheckedFile): Promise<void> {
    /* an empty file is a document nothing was written of yet, which its tool reads as it starts */
    const empty = file.document === undefined && !file.start && !file.text?.trim();
    this.say(path, itemId, kind && !empty ? await this.messagesOf(path, kind, file) : []);
  }
  private async messagesOf(path: string, kind: string, file: CheckedFile): Promise<readonly CheckFound[]> {
    const checks = userTools().checks?.[kind];
    if (!checks) {
      return [];
    }
    const settings = this.settings.get(kind);
    const { text = '', document: given, ...rest } = file;
    try {
      const document = given === undefined ? this.documentIn(kind, file.text) : given;
      return await checks({
        ...rest,
        text,
        name: path.split('/').pop() ?? path,
        ...(document !== undefined ? { document } : {}),
        ...(settings ? { settings } : {}),
      });
    } catch (error) {
      return [`it could not be checked: ${error instanceof Error ? error.message : String(error)}`];
    }
  }
  /* the document a text reads as; a file that is not JSON is read by the check itself, as its tool reads it */
  private documentIn(kind: string, source: string | undefined): unknown {
    if (source === undefined) {
      return undefined;
    }
    try {
      const form = textFormOf(this.typeNamed(kind) ?? '');
      return form ? form.read(source) : spelledNow(JSON.parse(source));
    } catch {
      return undefined;
    }
  }
}
