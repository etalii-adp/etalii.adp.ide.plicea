/* What a kernel says while it runs code, as the Jupyter messaging protocol says it on its IOPub channel (etalii.adp spec 123,
   FR-037, research R4): the content of a message of the types stream, display_data, update_display_data,
   execute_result, error and clear_output. How they come to the outputs a cell keeps, as nbformat writes them, is
   applied: a stream follows on from the stream before it of the same name, an update changes every output of its
   display id, and clear_output takes the outputs away, at once or, with wait, when the next output comes. */

/* a MIME bundle: a value by its MIME type */
export type MimeBundle = Readonly<Record<string, unknown>>;

export type OutputMessage =
  | { readonly type: 'stream'; readonly name: 'stdout' | 'stderr'; readonly text: string }
  | {
      readonly type: 'display_data' | 'update_display_data';
      readonly data: MimeBundle;
      readonly metadata?: MimeBundle;
      readonly transient?: { readonly display_id?: string };
    }
  | {
      readonly type: 'execute_result';
      readonly data: MimeBundle;
      readonly metadata?: MimeBundle;
      readonly count: number;
    }
  | { readonly type: 'error'; readonly ename: string; readonly evalue: string; readonly traceback: readonly string[] }
  | { readonly type: 'clear_output'; readonly wait: boolean };

/* an output of a cell as nbformat writes it */
export type CellOutput = Readonly<Record<string, unknown>> & { readonly output_type: string };

/* the outputs of a cell while it runs: what it shows, the display id of each where it has one, and whether the next
   output clears them first */
export interface Running {
  readonly outputs: readonly CellOutput[];
  readonly ids: ReadonlyArray<string | undefined>;
  readonly clearing: boolean;
}

export const NOTHING_RAN: Running = { outputs: [], ids: [], clearing: false };

const MESSAGE_TYPES: ReadonlySet<string> = new Set([
  'stream',
  'display_data',
  'update_display_data',
  'execute_result',
  'error',
  'clear_output',
]);

/* a text of a bundle as nbformat keeps it: lines, each but the last with its line ending */
const linesOf = (text: string): string[] =>
  text.split(/(?<=\n)/).filter((line, at, all) => line || at < all.length - 1);
const keptBundle = (data: MimeBundle): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(data).map(([mime, value]) => [
      mime,
      typeof value === 'string' && !/^application\/(.+\+)?json$/.test(mime) ? linesOf(value) : value,
    ]),
  );
const textOfStream = (output: CellOutput): string => {
  const text = output['text'];
  return Array.isArray(text) ? text.join('') : typeof text === 'string' ? text : '';
};

/** The outputs of a cell after one more message of its run. */
export function applied(running: Running, message: OutputMessage): Running {
  if (message.type === 'clear_output') {
    return message.wait ? { ...running, clearing: true } : NOTHING_RAN;
  }
  if (message.type === 'update_display_data') {
    const id = message.transient?.display_id;
    if (!id) {
      return running;
    }
    const outputs = running.outputs.map((output, at) =>
      running.ids[at] === id
        ? { ...output, data: keptBundle(message.data), metadata: { ...(message.metadata ?? {}) } }
        : output,
    );
    return { ...running, outputs };
  }
  const now = running.clearing ? NOTHING_RAN : running;
  const last = now.outputs[now.outputs.length - 1];
  if (message.type === 'stream') {
    if (last && last.output_type === 'stream' && last['name'] === message.name) {
      const joined = { output_type: 'stream', name: message.name, text: linesOf(textOfStream(last) + message.text) };
      return { ...now, outputs: [...now.outputs.slice(0, -1), joined] };
    }
    return {
      outputs: [...now.outputs, { output_type: 'stream', name: message.name, text: linesOf(message.text) }],
      ids: [...now.ids, undefined],
      clearing: false,
    };
  }
  const output: CellOutput =
    message.type === 'error'
      ? { output_type: 'error', ename: message.ename, evalue: message.evalue, traceback: [...message.traceback] }
      : message.type === 'execute_result'
        ? {
            output_type: 'execute_result',
            execution_count: message.count,
            data: keptBundle(message.data),
            metadata: { ...(message.metadata ?? {}) },
          }
        : { output_type: 'display_data', data: keptBundle(message.data), metadata: { ...(message.metadata ?? {}) } };
  const id = message.type === 'display_data' ? message.transient?.display_id : undefined;
  return { outputs: [...now.outputs, output], ids: [...now.ids, id], clearing: false };
}

/** A message of the protocol as a kernel's IOPub channel sends it (header.msg_type and content), as what it says, or
    undefined for one that says nothing of a cell's outputs, as status and execute_input. */
export function messageOf(wire: { readonly msg_type: string; readonly content: unknown }): OutputMessage | undefined {
  if (!MESSAGE_TYPES.has(wire.msg_type) || typeof wire.content !== 'object' || wire.content === null) {
    return undefined;
  }
  const content = wire.content as Readonly<Record<string, unknown>>;
  const bundle = (value: unknown): MimeBundle =>
    typeof value === 'object' && value !== null ? (value as MimeBundle) : {};
  const text = (value: unknown): string => (typeof value === 'string' ? value : '');
  switch (wire.msg_type) {
    case 'stream':
      return { type: 'stream', name: content['name'] === 'stderr' ? 'stderr' : 'stdout', text: text(content['text']) };
    case 'display_data':
    case 'update_display_data': {
      const transient = bundle(content['transient']);
      const id = transient['display_id'];
      return {
        type: wire.msg_type,
        data: bundle(content['data']),
        metadata: bundle(content['metadata']),
        ...(typeof id === 'string' ? { transient: { display_id: id } } : {}),
      };
    }
    case 'execute_result':
      return {
        type: 'execute_result',
        data: bundle(content['data']),
        metadata: bundle(content['metadata']),
        count: typeof content['execution_count'] === 'number' ? content['execution_count'] : 0,
      };
    case 'error':
      return {
        type: 'error',
        ename: text(content['ename']),
        evalue: text(content['evalue']),
        traceback: Array.isArray(content['traceback']) ? content['traceback'].map(text) : [],
      };
    default:
      return { type: 'clear_output', wait: content['wait'] === true };
  }
}
