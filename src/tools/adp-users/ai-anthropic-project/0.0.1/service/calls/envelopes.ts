/* What a person reads of the envelopes Claude Code wraps around a session's user messages (etalii.adp spec 119): a
   session started from a Claude project begins with a wake that carries the person's message, the coordinator's notes
   arrive as relays, background work reports as task notifications, a slash command as its name and output, and the
   harness adds reminders the person never wrote. Each is turned into what it says, never shown as XML; a message that
   does not begin with such a tag is left as it is, as its XML may be the person's own. */
import type { Part } from '../../format/read';
import { nth, present } from '../../../../../../core/platform/present';

/* the tags of the envelopes Claude Code and a Claude project write, which a message may begin with */
const ENVELOPES = new Set([
  'wake',
  'relay',
  'coordinator-relay',
  'cross-session-message',
  'remote-control-device-report',
  'project_claude_message',
  'task-notification',
  'command-name',
  'command-message',
  'command-args',
  'local-command-stdout',
  'local-command-stderr',
  'local-command-caveat',
  'system-reminder',
  'system-note',
  'session-context',
  'user-prompt-submit-hook',
]);

/** The claude.ai project a session was started from, as its wake names it. */
export const PROJECT_IN = /<project\s+id="(chan_[A-Za-z0-9]+)"/;

/** What an envelope turns into: who it is from, and its parts; null where nothing in it is for a person. */
export interface Unwrapped {
  readonly from?: string;
  readonly parts: readonly Part[];
  /* the coordinator's notes it carries, which make up the coordinator's thread */
  readonly relays: readonly Relay[];
}

/** A note of the coordinator, with the person's messages it cites. */
export interface Relay {
  readonly at?: string;
  readonly text: string;
}

const attributeOf = (attributes: string, name: string): string | undefined =>
  new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attributes)?.[1];

const ENTITIES: Readonly<Record<string, string>> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const entitiesOf = (text: string): string =>
  text.replace(/&(lt|gt|amp|quot|apos);/g, (_all, name: string) => present(ENTITIES[name], 'ENTITIES[name]'));

/* text with every tag and comment taken out, and its blank lines folded */
const bare = (text: string): string =>
  entitiesOf(text.replace(/<!--[\s\S]*?-->/g, '').replace(/<\/?[A-Za-z][\w:-]*(\s[^<>]*)?\/?>/g, ''))
    .replace(/(?<![ \t])[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

/* the elements of a tag in a text, with their attributes and what they hold */
function* elementsOf(text: string, tag: string): Generator<{ attributes: string; body: string }> {
  const pattern = new RegExp(`<${tag}(\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'g');
  for (const found of text.matchAll(pattern)) {
    yield { attributes: found[1] ?? '', body: nth(found, 2) };
  }
}

const quoted = (text: string): string =>
  text
    .split('\n')
    .map(line => `> ${line}`)
    .join('\n');

/* the coordinator's relays in a text: its notes, with the person's messages they cite */
function relaysOf(text: string): Relay[] {
  const relays: Relay[] = [];
  for (const relay of elementsOf(text, 'relay')) {
    const from = attributeOf(relay.attributes, 'from') ?? '';
    if (from && from !== 'coordinator') {
      continue;
    }
    const at = attributeOf(relay.attributes, 'current-time');
    const lines: string[] = [];
    for (const cited of elementsOf(relay.body, 'cited')) {
      const name = attributeOf(cited.attributes, 'name') ?? attributeOf(cited.attributes, 'author') ?? 'Someone';
      lines.push(`**${name}** wrote:\n\n${quoted(bare(cited.body))}`);
    }
    for (const note of elementsOf(relay.body, 'note')) {
      lines.push(bare(note.body));
    }
    if (lines.length) {
      relays.push({ ...(at ? { at } : {}), text: lines.join('\n\n') });
    }
  }
  return relays;
}

/* the messages of people a wake carries, each as who wrote it and what */
function peopleOf(text: string): Array<{ from: string; text: string }> {
  const said: Array<{ from: string; text: string }> = [];
  for (const message of elementsOf(text, 'message')) {
    const from =
      attributeOf(message.attributes, 'author') ??
      attributeOf(message.attributes, 'name') ??
      (attributeOf(message.attributes, 'from') === 'human' ? 'Someone' : 'Claude');
    const body = bare(message.body);
    if (body) {
      said.push({ from, text: body });
    }
  }
  return said;
}

/* the events a wake carries, as what happened: an event of GitHub, a check, a trigger */
function eventsOf(text: string): string[] {
  const told: string[] = [];
  for (const event of elementsOf(text, 'event')) {
    const source = attributeOf(event.attributes, 'source') ?? 'event';
    const kind = attributeOf(event.attributes, 'kind') ?? '';
    const body = bare(event.body);
    told.push([`${source}${kind ? `: ${kind}` : ''}`, body].filter(Boolean).join('\n'));
  }
  return told;
}

/** The leading tag of a text, where it begins with one of the envelopes; undefined where it is a person's own text. */
export function envelopeOf(text: string): string | undefined {
  const tag = /^\s*<([A-Za-z][\w-]*)/.exec(text)?.[1];
  return tag && ENVELOPES.has(tag) ? tag : undefined;
}

/** What a user message's text is to a person: the text itself where it is theirs, else what its envelope says. */
export function unwrap(text: string): Unwrapped {
  /* what the harness adds for Claude alone is never shown */
  const told = text.replace(/<(system-reminder|system-note)(\s[^>]*)?>[\s\S]*?<\/\1>/g, '').trim();
  const tag = envelopeOf(told);
  if (!tag) {
    return told ? { parts: [{ kind: 'text', text: told }], relays: [] } : { parts: [], relays: [] };
  }
  const relays = relaysOf(told);
  if (tag === 'command-name' || tag === 'command-message' || tag === 'command-args') {
    const name = [...elementsOf(told, 'command-name')][0]?.body.trim() ?? '';
    const args = [...elementsOf(told, 'command-args')][0]?.body.trim() ?? '';
    const command = [name, args].filter(Boolean).join(' ');
    return { parts: command ? [{ kind: 'text', text: `\`${command}\`` }] : [], relays };
  }
  if (tag === 'local-command-stdout' || tag === 'local-command-stderr') {
    const output = bare(told);
    return {
      from: 'Command',
      parts: output ? [{ kind: 'tool', name: 'Command output', input: '', result: output }] : [],
      relays,
    };
  }
  if (tag === 'local-command-caveat' || tag === 'session-context' || tag === 'user-prompt-submit-hook') {
    return { parts: [], relays };
  }
  if (tag === 'task-notification') {
    const summary = [...elementsOf(told, 'summary')][0]?.body;
    const result = bare(summary ?? told);
    return {
      from: 'Notification',
      parts: result ? [{ kind: 'tool', name: 'Notification', input: '', result }] : [],
      relays,
    };
  }
  const people = peopleOf(told);
  if (people.length) {
    const from = people.length === 1 ? nth(people, 0).from : undefined;
    const text = people.map(one => (from ? one.text : `**${one.from}**: ${one.text}`)).join('\n\n');
    return { ...(from ? { from } : {}), parts: [{ kind: 'text', text }], relays };
  }
  if (relays.length) {
    return { from: 'Coordinator', parts: [{ kind: 'text', text: relays.map(one => one.text).join('\n\n') }], relays };
  }
  const events = eventsOf(told);
  if (events.length) {
    return {
      from: 'Notification',
      parts: [{ kind: 'tool', name: 'Event', input: '', result: events.join('\n\n') }],
      relays,
    };
  }
  const rest = bare(told);
  return { parts: rest ? [{ kind: 'text', text: rest }] : [], relays };
}

/** A thread's title from the first thing a person said in it, on one line. */
export function titleFrom(text: string): string | undefined {
  const unwrapped = unwrap(text);
  if (unwrapped.from === 'Notification' || unwrapped.from === 'Command') {
    return undefined;
  }
  const first = unwrapped.parts.find(part => part.kind === 'text');
  if (!first) {
    return undefined;
  }
  const line = first.text
    .replace(/^\*\*[^*]+\*\*( wrote)?:\s*/, '')
    .replace(/^>\s?/gm, '')
    .replace(/[`*_]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return line || undefined;
}
