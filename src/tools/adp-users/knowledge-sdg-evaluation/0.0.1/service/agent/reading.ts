/* What the agent reads for an SDG evaluation: the document it is about, in portions and by words, the targets of the 2030
   Agenda, and what is left to weigh. None of these change anything. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import { agentFunction, numberArg, textArg } from '../../../../../../core/platform/service/agent-kit';
import { findIn, rangeAt } from '../../../../../libraries/library-pdf-reader/0.0.1/public';
import { blockAt, placeOf } from '../../format/locate';
import { GOALS, TARGETS } from '../../format/goals';
import { type Block, isHeading } from '../../format/reading/source';
import { statesOf, weighed } from '../../format/weighing';
import { type Doc, goalArg, passageSaid, readFor, sourceOf } from './describe';

/* the most letters of the document, places and passages one call answers */
const MOST_READ = 40_000;
const MOST_FOUND = 50;
const MOST_PASSAGES = 100;

/** A function that reads the document of the evaluation before it runs. */
export const reading = (
  name: string,
  description: string,
  properties: Parameters<typeof agentFunction>[2],
  required: readonly string[],
  run: AgentFunction<Doc>['run'],
): AgentFunction<Doc> => ({
  ...agentFunction<Doc>(name, description, properties, required, run),
  prepares: (doc, _args, files) => readFor(doc.document, files),
});
const PORTION = (what: string): string => `The first ${what} to answer, counted from 1; the first where not given.`;

/* a paragraph as it is answered: its number, its page where the document has pages, and a # for each level of a heading */
const said = (block: Block, at: number, paged: boolean): string => {
  const heading = isHeading(block) ? `${'#'.repeat(Number(block.kind.slice(1)))} ` : '';
  return `[${at + 1}${paged ? `, page ${block.page}` : ''}] ${heading}${block.text}`;
};

export const readers: ReadonlyArray<AgentFunction<Doc>> = [
  reading(
    'read_document',
    `Reads the document that is evaluated, each paragraph with its number (and its page, of a PDF file) and a # for each level of a heading. It answers ${MOST_READ} letters at most, and says which paragraph to go on from.`,
    { from: { type: 'integer', minimum: 1, description: PORTION('paragraph') } },
    [],
    (_doc, args, context) => {
      const { blocks, type } = sourceOf(context);
      const from = (numberArg(args, 'from', true) ?? 1) - 1;
      if (from >= blocks.length) {
        return { said: `The document has ${blocks.length} paragraphs.` };
      }
      const lines: string[] = [];
      let letters = 0;
      let at = from;
      for (; at < blocks.length; at++) {
        const block = blocks[at];
        if (!block || (letters && letters + block.text.length > MOST_READ)) {
          break;
        }
        letters += block.text.length;
        lines.push(said(block, at, type === 'pdf'));
      }
      const rest = at < blocks.length ? `The rest is not read here: go on from paragraph ${at + 1}.` : '';
      return { said: [`Of ${blocks.length} paragraphs:`, ...lines, rest].filter(Boolean).join('\n') };
    },
  ),
  reading(
    'find_in_document',
    `Finds words in the document that is evaluated, whatever their capitals, and answers the sentence of each place with its paragraph, ${MOST_FOUND} at most.`,
    { words: { type: 'string', minLength: 1, maxLength: 200, description: 'The words, as they stand together.' } },
    ['words'],
    (_doc, args, context) => {
      const { pages, blocks, type } = sourceOf(context);
      const words = textArg(args, 'words');
      const found = findIn(pages, words);
      if (!found.length) {
        return { said: `The document does not say "${words}".` };
      }
      const lines = found.slice(0, MOST_FOUND).flatMap(one => {
        const page = pages.find(({ number }) => number === one.page);
        const { from, to } = (page && rangeAt(page.sentences, one.from)) ?? one;
        const on = type === 'pdf' ? `, page ${one.page}` : '';
        return page ? [`- [${blockAt(blocks, one.page, one.from) + 1}${on}] ${page.text.slice(from, to)}`] : [];
      });
      const first = found.length > MOST_FOUND ? `, of which the first ${MOST_FOUND}` : '';
      return { said: `${found.length} places say "${words}"${first}:\n${lines.join('\n')}` };
    },
  ),
  agentFunction<Doc>(
    'find_targets',
    'Answers targets of the 2030 Agenda in their full words: those of a goal, those that say words, or, with neither, the 17 goals. Read the words of a target before you say that a passage touches it.',
    {
      goal: { type: 'integer', minimum: 1, maximum: 17, description: 'The goal whose targets are answered.' },
      words: { type: 'string', minLength: 2, maxLength: 100, description: 'Words a target says, as "food waste".' },
    },
    [],
    (_doc, args) => {
      const goal = goalArg(args);
      const words = textArg(args, 'words', true).toLowerCase();
      if (goal === undefined && !words) {
        return { said: GOALS.map(one => `${one.number} ${one.name} (${one.targets.length} targets)`).join('\n') };
      }
      const found = TARGETS.filter(
        one => (goal === undefined || one.goal === goal) && `${one.name} ${one.full}`.toLowerCase().includes(words),
      );
      return {
        said: found.map(one => `${one.number} ${one.name}: ${one.full}`).join('\n') || `No target says "${words}".`,
      };
    },
  ),
  agentFunction<Doc>(
    'list_passages',
    `Answers the passages with what each says and its verdicts, ${MOST_PASSAGES} at most: all of them, or those with a verdict on a goal.`,
    {
      from: { type: 'integer', minimum: 1, description: PORTION('passage') },
      goal: { type: 'integer', minimum: 1, maximum: 17, description: 'Only passages with a verdict on this goal.' },
    },
    [],
    (doc, args) => {
      const goal = goalArg(args);
      const at = weighed(doc);
      const asked = doc.passages.filter(
        one =>
          goal === undefined || (at.byPassage.get(one.id) ?? []).some(verdict => verdict.target.startsWith(`${goal}.`)),
      );
      const from = (numberArg(args, 'from', true) ?? 1) - 1;
      const listed = asked.slice(from, from + MOST_PASSAGES);
      const next = from + listed.length;
      return {
        said: [
          `${asked.length} passages${goal === undefined ? '' : ` with a verdict on goal ${goal}`}:`,
          ...listed.map(one => passageSaid(one, at)),
          ...(next < asked.length ? [`Go on from ${next + 1}.`] : []),
        ].join('\n'),
      };
    },
  ),
  reading(
    'check_evaluation',
    'Answers what is left to do: the targets nobody weighed yet, the passages without a verdict, what is only proposed, what people see differently, and the passages whose words the document no longer holds.',
    {},
    [],
    (doc, _args, context) => {
      const at = weighed(doc);
      const source = sourceOf(context);
      const open = TARGETS.filter(one => statesOf(one.number, at)[0] === 'open').map(one => one.number);
      const bare = doc.passages.filter(one => !at.byPassage.has(one.id));
      const lost = doc.passages.filter(one => !placeOf(source, one));
      const proposed = [...doc.verdicts, ...doc.tensions, ...doc.noConnection].filter(one => one.proposed).length;
      const names = (list: typeof bare): string => list.map(one => `"${one.name}" (id ${one.id})`).join(', ') || 'none';
      return {
        said: [
          `Targets not weighed yet (${open.length}): ${open.join(', ') || 'none'}`,
          `Passages without a verdict (${bare.length}): ${names(bare)}`,
          `Passages whose words are gone (${lost.length}): ${names(lost)}`,
          `Proposed and waiting for a person: ${proposed}`,
          `Verdicts people see differently: ${at.disputed.size}`,
        ].join('\n'),
      };
    },
  ),
];
