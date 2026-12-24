/* What a language tool of JSON or YAML files has the worker asked of a file (etalii.adp spec 126, FR-037): the text is
   held to the schema it names, found with what the tool's host offers. A schema of the project is read through the
   storage, wherever Plicea runs; one on the internet is fetched by ide-io, for the tool that declares it, only where
   the person switched that on and the program may ask the network. */
import type { ToolCallIo, ToolDeclaring, ToolOffer } from '../../../../core/platform/service/tool-service';
import type { DataAsked, DataForm, DataPosition } from './asked';
import { heldTo, type SchemaReach } from './named';

/** What the host of a language tool's call offers, as far as this reads it. */
export interface DataHost {
  setting: (key: string) => Promise<string | boolean | undefined>;
  readonly settingsSchemas?: () => readonly object[];
  readonly text?: (address: string) => Promise<string | undefined>;
  readonly io?: (tool: ToolDeclaring) => ToolCallIo;
  readonly offered?: ToolOffer;
}

/** The setting that switches fetching a schema from the internet on, which only a person or the host instance sets. */
export const FETCH_SCHEMAS = 'fetchSchemas';
/* how long a schema that was fetched is kept, and one that could not be: typing asks at every pause */
const KEPT_MS = 10 * 60_000;
const MISSED_MS = 60_000;
const FETCH_MS = 8000;
const MOST_BYTES = 2_000_000;
/* the JSON files that tools read with comments in them: the settings of TypeScript and of an editor */
const LENIENT = /(?:^|\/)(?:(?:tsconfig|jsconfig)[^/]*\.json|\.vscode\/[^/]+\.json|\.eslintrc\.json)$/;
const fetched = new Map<string, { readonly at: number; readonly text: string | undefined }>();
/** Forgets what was fetched, as a test does. */
export const forgetFetched = (): void => {
  fetched.clear();
};

async function fetchedBy(io: ToolCallIo, address: string): Promise<string | undefined> {
  const kept = fetched.get(address);
  if (kept && Date.now() - kept.at < (kept.text === undefined ? MISSED_MS : KEPT_MS)) {
    return kept.text;
  }
  let text: string | undefined;
  try {
    const answer = await io.call({
      address,
      method: 'GET',
      headers: [['accept', 'application/schema+json, application/json;q=0.9, */*;q=0.1']],
      timeoutMs: FETCH_MS,
      most: MOST_BYTES,
      follow: true,
    });
    text = answer.status === 200 && !answer.cut ? new TextDecoder().decode(answer.body) : undefined;
  } catch {
    text = undefined;
  }
  fetched.set(address, { at: Date.now(), text });
  return text;
}

/** What the worker is asked of a file, for a language tool: undefined for what the data languages do not answer. */
export async function dataAsked(
  of: { readonly as: DataForm; readonly language: string; readonly tool: ToolDeclaring },
  what: string,
  file: { readonly address: string; readonly text: string },
  position: DataPosition | undefined,
  host: DataHost,
): Promise<DataAsked | undefined> {
  if (what !== 'check' && ((what !== 'describe' && what !== 'complete') || !position)) {
    return undefined;
  }
  const on = await host.setting(FETCH_SCHEMAS);
  let internet: SchemaReach['internet'] = 'off';
  if (on === true || on === 'true') {
    const { offered } = host;
    const io = offered?.network && !offered.online ? host.io?.(of.tool) : undefined;
    internet = io ? address => fetchedBy(io, address) : 'nowhere';
  }
  const held = await heldTo(of.as, file.address, file.text, {
    ...(host.text ? { text: host.text } : {}),
    known: host.settingsSchemas?.() ?? [],
    internet,
    language: of.language,
  });
  const lenient = of.as === 'json' && LENIENT.test(file.address);
  const asked = { as: of.as, text: file.text, ...held, ...(lenient ? { lenient: true as const } : {}) };
  return what === 'check' ? { do: 'check', ...asked } : { do: what, position: position as DataPosition, ...asked };
}
