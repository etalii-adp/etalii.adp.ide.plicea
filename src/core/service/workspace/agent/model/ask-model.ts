/* Asks a model, again where it was too busy, and adds the sources it names. */
import { API_NAMES, MODEL_MS, type ModelSettings, dialectOf } from '../model';
import type { Conversation } from '../../../../storage/gen/adp/storage/v1/agent_pb';
import { MOST_NUDGES, MOST_ROUNDS, MOST_SAME, type ModelTools, type Source, cut } from './answers';
import type { Answer } from '../conversations';
import { DOWNLOAD_CHECK, downloadsOf, logUnchecked, uncheckedOf, uncheckedSaid } from '../downloads';
import { BROKEN, CUT_OFF, SILENT, askOnce, sendable } from './ask-once';
import type { AgentToolAnswer } from '../tools';
import { showingTools } from './show-functions';
import { present } from '../../../../platform/present';

/* words said after words said before, a paragraph apart */
const after = (before: string, text: string): string => (before && text ? `${before}\n\n${text}` : before || text);

/** Asks a model, with the conversation as it is with the question in it, and gives its answer. Where the server
    streams it, what it said so far is told to partial as it comes. Where functions are offered, each one the model
    calls is run, and the model is asked again with what it answered, until it answers in words alone. */
export async function askModel(
  settings: ModelSettings,
  system: string,
  conversation: Conversation,
  partial: (text: string, steps: readonly string[]) => void = () => {
    /* nothing to do */
  },
  timeoutMs = MODEL_MS,
  given?: ModelTools,
  /* aborted where the person stopped the answer */
  stop?: AbortSignal,
): Promise<Answer> {
  /* the conversation as it was when the question was asked, sent alike in every request of this answer: the answer
     grows in the conversation itself while it comes (conversations.ts tells partial so), and a request that sent it
     along would hold the model's own words twice and change what came before the thinking Claude gives back, which
     its API then refuses as "bound to a different conversation" */
  const asked: Conversation = { ...conversation, messages: [...conversation.messages] };
  const tools = given && showingTools(settings, given);
  const steps = [`Asked ${settings.model} through ${API_NAMES[settings.api]}`];
  const itemIds = new Set<string>();
  const exchanged: unknown[] = [];
  let words = '';
  let nudges = 0;
  /* the last calls with what they were answered, and how many times in a row they were the same */
  let last = '';
  let same = 0;
  /* the sandbox Anthropic's server tools ran code in, which the next request of this answer goes on in, and the pages
     the answer cites */
  let container = '';
  const asks = { reasoning: true, stop };
  const sources = new Map<string, Source>();
  const cited = (text: string): string => withSources(text, [...sources.values()]);
  /* where the check of a download is offered (downloads.ts), what web fetch read and what was checked; a model that
     stops with a download unchecked is told to check it, once */
  const checks = !!tools?.tools.some(one => one.name === DOWNLOAD_CHECK);
  const fetched: string[] = [];
  const checked: string[] = [];
  let reminded = false;
  /* the bytes of the files the model was shown, which each of its requests holds again */
  let shown = 0;
  for (let round = 1; ; round++) {
    /* the person stopped the answer: no more requests, and what was said so far is what it said */
    if (stop?.aborted) {
      return { text: cited(words), itemIds: [...itemIds], steps };
    }
    const answered = await askOnce(
      settings,
      system,
      asked,
      tools?.tools ?? [],
      exchanged,
      text => {
        partial(after(words, text), steps);
      },
      timeoutMs,
      container,
      asks,
    );
    if ('failed' in answered) {
      const so = after(words, answered.text.trim());
      return { text: cited(so ? `${so}\n\n(${answered.failed})` : answered.failed), itemIds: [...itemIds], steps };
    }
    const { gathered } = answered;
    words = after(words, gathered.text.trim());
    container = gathered.container || container;
    for (const [url, source] of gathered.sources) {
      if (!sources.has(url)) {
        sources.set(url, source);
      }
    }
    fetched.push(...gathered.fetched());
    const searched = gathered.serverSteps();
    if (searched.length) {
      steps.push(...searched);
      partial(words, steps);
    }
    /* an answer Anthropic paused while its server tools were at work goes on where it is asked again with what it said
       so far, and no word more */
    if (gathered.paused) {
      if (round > MOST_ROUNDS) {
        words = after(words, `(Stopped: ${settings.model} paused ${MOST_ROUNDS} times in one answer.)`);
        break;
      }
      exchanged.push(...gathered.resumed());
      continue;
    }
    const calls = tools ? gathered.called() : [];
    if (!calls.length) {
      /* a model that stopped without a word, or was cut off before it was done, is asked to go on, a few times */
      const silent = !gathered.text.trim() && !!tools;
      if (tools && (silent || gathered.cut) && nudges < MOST_NUDGES && round <= MOST_ROUNDS) {
        nudges++;
        steps.push(
          gathered.cut
            ? `${settings.model} was cut off, and asked to go on`
            : `${settings.model} stopped without a word, and was asked to go on`,
        );
        partial(words, steps);
        exchanged.push(...gathered.nudged(gathered.cut ? CUT_OFF : SILENT));
        continue;
      }
      const unchecked = checks ? uncheckedOf(fetched, checked) : [];
      if (unchecked.length && !reminded && round <= MOST_ROUNDS) {
        reminded = true;
        steps.push(`${settings.model} read ${unchecked.length} download(s) without checking them, and was told to`);
        partial(words, steps);
        exchanged.push(...gathered.nudged(uncheckedSaid(unchecked)));
        continue;
      }
      break;
    }
    if (round > MOST_ROUNDS) {
      words = after(
        words,
        `(Stopped: ${settings.model} called functions ${MOST_ROUNDS} times in one answer. Ask it to go on, and it goes on from there.)`,
      );
      break;
    }
    const answers: AgentToolAnswer[] = [];
    const api = dialectOf(settings);
    for (const call of calls) {
      const answer: AgentToolAnswer = call.broken
        ? { said: BROKEN, failed: true }
        : sendable(await present(tools, 'tools').run(call.name, call.args), api, settings.model, shown);
      shown += answer.file?.bytes.length ?? 0;
      answers.push(answer);
      if (call.name === DOWNLOAD_CHECK && !answer.failed) {
        checked.push(...downloadsOf(call.args));
      }
      for (const id of answer.changed ?? []) {
        itemIds.add(id);
      }
      steps.push(
        answer.failed ? `${call.name} was refused: ${cut(answer.said, 120)}` : (answer.step ?? `Called ${call.name}`),
      );
      partial(words, steps);
    }
    exchanged.push(...gathered.exchanged(calls, answers));
    const now = JSON.stringify([calls.map(({ name, args }) => [name, args]), answers.map(({ said }) => said)]);
    same = now === last ? same + 1 : 1;
    last = now;
    if (same === MOST_SAME) {
      words = after(
        words,
        `(Stopped: ${settings.model} made the same call ${MOST_SAME} times and was answered the same.)`,
      );
      break;
    }
  }
  const unchecked = checks ? uncheckedOf(fetched, checked) : [];
  if (unchecked.length) {
    logUnchecked(unchecked);
    steps.push(`Not checked: ${unchecked.map(url => cut(url, 120)).join(', ')}`);
  }
  return { text: cited(words || `${settings.model} answered without words.`), itemIds: [...itemIds], steps };
}

/* an answer with the pages it cites listed after it, each a link, where it cites any */
const withSources = (text: string, sources: readonly Source[]): string =>
  sources.length
    ? `${text}\n\n**Sources**\n\n${sources.map(one => `- [${markdownLabel(one.title || one.url)}](${markdownUrl(one.url)})`).join('\n')}`
    : text;
/* a label and an address as a link of Markdown takes them: the brackets of a label and the parentheses and spaces of
   an address escaped, so a page's title cannot end the link */
const markdownLabel = (text: string): string =>
  text
    .replace(/[\\[\]]/g, '\\$&')
    .replace(/\s+/g, ' ')
    .trim();
const markdownUrl = (url: string): string =>
  url.replace(/[()\s]/g, char => (char === '(' ? '%28' : char === ')' ? '%29' : '%20'));
