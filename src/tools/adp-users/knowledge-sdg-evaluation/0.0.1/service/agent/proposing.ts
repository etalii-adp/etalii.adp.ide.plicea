/* What the agent does to an SDG evaluation: it chooses the document, marks passages, and proposes verdicts, targets
   without a connection and tensions. A proposal counts once a person accepted it, so the agent accepts none, and what
   a person said it leaves as it is. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  agentFunction,
  copyOf,
  importEach,
  MOST_IMPORTED,
  numberArg,
  refusedSaid,
  textArg,
  textsArg,
} from '../../../../../../core/platform/service/agent-kit';
import { locate, rangeAt } from '../../../../../libraries/library-pdf-reader/0.0.1/public';
import { AGENT, DIRECTIONS, SUBSTANCES } from '../../disk/values';
import { TARGETS, targetSaid } from '../../format/goals';
import {
  changeVerdict,
  markPassage,
  removeElements,
  renamePassage,
  setNoConnection,
  setTension,
  setVerdict,
  whyNotTension,
} from '../../format/operations';
import type { Source } from '../../format/reading/source';
import { statesOf, weighed } from '../../format/weighing';
import {
  type Args,
  type Doc,
  clearedArg,
  directionArg,
  knownTarget,
  passageArg,
  readFor,
  slashed,
  sourceOf,
  substanceArg,
  targetArg,
} from './describe';
import { reading } from './reading';

const WHO = { by: AGENT, proposed: true } as const;
const many = (count: number, one: string): string => `${count} ${one}${count === 1 ? '' : 's'}`;

const PASSAGE = {
  type: 'string',
  minLength: 1,
  description: 'The passage, by its id, or by its name where no other has that name.',
} as const;
const TARGET = {
  type: 'string',
  minLength: 3,
  maxLength: 5,
  description: 'The number of the target, as 7.2 or 7.a.',
} as const;
const VERDICT = {
  direction: {
    type: 'string',
    enum: [...DIRECTIONS],
    description:
      'What the passage does: for where it advances the target, against where it works against it, named where it only mentions it and nothing follows.',
  },
  substance: {
    type: 'string',
    enum: [...SUBSTANCES],
    description: 'How much of the target it covers; partly where not given. Not for one that is only named.',
  },
  reason: {
    type: 'string',
    maxLength: 1000,
    description: 'Why, in one or two short sentences, from what the passage says.',
  },
  missing: {
    type: 'string',
    maxLength: 1000,
    description:
      'What the passage leaves out for it to count fully, as an amount or a date; leave it out where nothing.',
  },
} as const;

/* marks one passage by its quote, and answers its element */
function mark(doc: Doc, source: Source, entry: Args): string {
  const quote = textArg(entry, 'quote');
  const page = numberArg(entry, 'page', true);
  const pages = page === undefined ? source.pages : source.pages.filter(one => one.number === page);
  const at = locate(pages, { page: page ?? 1, quote });
  const on = source.pages.find(one => one.number === at?.page);
  if (!at || !on) {
    throw new Error(
      `${page === undefined ? 'the document does not say' : `page ${page} does not say`} "${quote.slice(0, 80)}"; quote it word for word, within one paragraph`,
    );
  }
  const whole = entry.extend === true ? rangeAt(on.sentences, at.from) : undefined;
  return markPassage(
    doc,
    source,
    { page: on.number, ...(whole ?? { from: at.from, to: at.to }) },
    textArg(entry, 'name', true),
  );
}
/* the verdict with an id, where it is one the agent may change */
function own(doc: Doc, args: Args): Doc['verdicts'][number] {
  const id = textArg(args, 'verdict');
  const verdict = doc.verdicts.find(one => one.id === id);
  if (!verdict) {
    throw new Error(`There is no verdict with the id "${id}".`);
  }
  if (!verdict.proposed) {
    throw new Error('A person gave or accepted that verdict, so only a person changes it. Propose your own beside it.');
  }
  return verdict;
}

export const proposers: ReadonlyArray<AgentFunction<Doc>> = [
  {
    ...agentFunction<Doc>(
      'set_document',
      'Sets the document that is evaluated, in Markdown, HTML or PDF. It has to be a file of the project already. The document itself is only read.',
      {
        path: {
          type: 'string',
          minLength: 4,
          maxLength: 1024,
          description:
            'The path of the document from the folder the evaluation is in, as "plan.pdf", or "../reports/plan.md" for one in another folder.',
        },
      },
      ['path'],
      (before, args, context) => {
        const doc = copyOf(before);
        doc.document = slashed(textArg(args, 'path'));
        const { blocks, pages, type } = sourceOf(context);
        const size = type === 'pdf' ? `${pages.length} pages` : `${blocks.length} paragraphs`;
        return { document: doc, said: `It evaluates "${doc.document}", of ${size}.`, label: 'Set document' };
      },
    ),
    prepares: (_doc, args, files) => readFor(slashed(textArg(args, 'path')), files),
  },
  reading(
    'mark_passages',
    `Marks passages of the document, each by a quote of what it says, as one change. A space, a line end or a hyphen at a line end makes no difference. One that is not found is refused alone, with its place in the list. ${MOST_IMPORTED} at most in one call. A marked passage is an item, which link_items links with items of other documents.`,
    {
      passages: {
        type: 'array',
        minItems: 1,
        maxItems: MOST_IMPORTED,
        description: 'The passages to mark.',
        items: {
          type: 'object',
          properties: {
            quote: { type: 'string', minLength: 1, maxLength: 5000, description: 'What it says, word for word.' },
            page: {
              type: 'integer',
              minimum: 1,
              description: 'The page of a PDF file it is on; the first that says it where not given.',
            },
            extend: { type: 'boolean', description: 'true to mark the whole sentence the quote starts in.' },
            name: {
              type: 'string',
              maxLength: 200,
              description: 'What it is called, in a few words; its first words where not given.',
            },
          },
          required: ['quote'],
        },
      },
    },
    ['passages'],
    (before, args, context) => {
      const doc = copyOf(before);
      const marked: string[] = [];
      const { taken, refused } = importEach(args, 'passages', entry => {
        const element = mark(doc, sourceOf(context), entry);
        const passage = doc.passages.find(one => `p:${one.id}` === element);
        marked.push(`"${passage?.name}" (id ${passage?.id})`);
      });
      return {
        document: doc,
        said: [`Marked ${taken}: ${marked.join(', ')}.`, refusedSaid(refused)].filter(Boolean).join(' '),
        label: `Mark ${many(taken, 'passage')}`,
      };
    },
  ),
  agentFunction<Doc>(
    'propose_verdicts',
    `Proposes what passages do for targets, as one change: a person accepts or refuses each. Read the full words of a target with find_targets first. Say against where a passage works against a target, and named where it only mentions it: most passages do not advance a target in full. A pair a person weighed already stays, and yours stands beside it. One that is wrong is refused alone. ${MOST_IMPORTED} at most in one call.`,
    {
      verdicts: {
        type: 'array',
        minItems: 1,
        maxItems: MOST_IMPORTED,
        description: 'The verdicts.',
        items: {
          type: 'object',
          properties: { passage: PASSAGE, target: TARGET, ...VERDICT },
          required: ['passage', 'target', 'direction', 'reason'],
        },
      },
    },
    ['verdicts'],
    (before, args) => {
      const doc = copyOf(before);
      const { taken, refused } = importEach(args, 'verdicts', entry => {
        const passage = passageArg(doc, entry);
        const target = targetArg(entry);
        const direction = directionArg(entry);
        if (!direction) {
          throw new Error('direction is for, against or named');
        }
        if (doc.verdicts.some(one => one.passage === passage.id && one.target === target.number && one.accepted)) {
          throw new Error(`a person accepted your verdict of "${passage.name}" on ${target.number} already`);
        }
        const [substance, missing] = [substanceArg(entry), textArg(entry, 'missing', true)];
        setVerdict(doc, passage.id, target.number, direction, WHO, {
          reason: textArg(entry, 'reason'),
          ...(substance ? { substance } : {}),
          ...(missing ? { missing } : {}),
        });
      });
      return {
        document: doc,
        said: [`Proposed ${many(taken, 'verdict')}. They count once a person accepted them.`, refusedSaid(refused)]
          .filter(Boolean)
          .join(' '),
        label: `Propose ${many(taken, 'verdict')}`,
      };
    },
  ),
  agentFunction<Doc>(
    'propose_no_connection',
    'Proposes that the document has nothing to do with targets, so that they are told apart from those nobody weighed: the targets given, or every one that is not weighed yet. Only after you read the whole document. A target a passage touches is left as it is.',
    {
      targets: { type: 'array', maxItems: 169, description: 'The numbers of the targets.', items: TARGET },
      all_not_weighed: {
        type: 'boolean',
        description: 'true for every target that is not weighed yet, instead of targets.',
      },
    },
    [],
    (before, args) => {
      const doc = copyOf(before);
      const at = weighed(doc);
      const targets =
        args.all_not_weighed === true
          ? TARGETS.map(one => one.number).filter(one => statesOf(one, at)[0] === 'open')
          : textsArg(args, 'targets').map(one => knownTarget(one).number);
      const said = setNoConnection(doc, targets, WHO);
      if (!said) {
        throw new Error('Name targets no passage touches and nobody weighed yet, or set all_not_weighed.');
      }
      return {
        document: doc,
        said: `Proposed that ${many(said, 'target')} ${said === 1 ? 'has' : 'have'} no connection.`,
        label: `Propose no connection for ${many(said, 'target')}`,
      };
    },
  ),
  agentFunction<Doc>(
    'propose_tensions',
    'Proposes how two targets the document touches work on each other in what it says, from -3 (the one makes the other impossible) to 3 (the one cannot do without the other). A pair that is there already is changed only where it is your own proposal.',
    {
      tensions: {
        type: 'array',
        minItems: 1,
        maxItems: MOST_IMPORTED,
        description: 'The pairs of targets.',
        items: {
          type: 'object',
          properties: {
            a: TARGET,
            b: TARGET,
            score: {
              type: 'integer',
              minimum: -3,
              maximum: 3,
              description: 'How they work on each other; below 0 for a tension.',
            },
            reason: { type: 'string', minLength: 1, maxLength: 1000, description: 'Why, from what the document says.' },
            source: {
              type: 'string',
              maxLength: 500,
              description: 'Where that is documented, as a web address; leave it out where you reason.',
            },
          },
          required: ['a', 'b', 'score', 'reason'],
        },
      },
    },
    ['tensions'],
    (before, args) => {
      const doc = copyOf(before);
      const { taken, refused } = importEach(args, 'tensions', entry => {
        const [a, b] = [targetArg(entry, 'a').number, targetArg(entry, 'b').number];
        const why = whyNotTension(doc, a, b);
        const had = doc.tensions.find(one => [one.a, one.b].includes(a) && [one.a, one.b].includes(b));
        if (why || (had && !had.proposed)) {
          throw new Error(why ?? 'a person gave or accepted how those two work on each other');
        }
        const source = textArg(entry, 'source', true);
        setTension(doc, [a, b], WHO, {
          score: numberArg(entry, 'score', true) ?? 0,
          reason: textArg(entry, 'reason'),
          ...(source ? { source } : {}),
        });
      });
      return {
        document: doc,
        said: [`Proposed ${many(taken, 'tension')}.`, refusedSaid(refused)].filter(Boolean).join(' '),
        label: `Propose ${many(taken, 'tension')}`,
      };
    },
  ),
  agentFunction<Doc>(
    'rename_passage',
    'Gives a passage another name, here and in every document it is linked with.',
    { passage: PASSAGE, name: { type: 'string', minLength: 1, maxLength: 200, description: 'Its new name.' } },
    ['passage', 'name'],
    (before, args) => {
      const doc = copyOf(before);
      const { id, name: was } = passageArg(doc, args);
      renamePassage(doc, `p:${id}`, textArg(args, 'name'));
      return { document: doc, said: `"${was}" is called "${textArg(args, 'name')}".`, label: 'Rename passage' };
    },
  ),
  agentFunction<Doc>(
    'change_verdict',
    'Changes a verdict you proposed: what is given of it. An empty reason or missing takes that away.',
    { verdict: { type: 'string', minLength: 1, description: 'The verdict, by its id.' }, ...VERDICT },
    ['verdict'],
    (before, args) => {
      const doc = copyOf(before);
      const { id } = own(doc, args);
      const [direction, substance] = [directionArg(args), substanceArg(args)];
      const [reason, missing] = [clearedArg(args, 'reason'), clearedArg(args, 'missing')];
      changeVerdict(doc, id, {
        ...(direction ? { direction } : {}),
        ...(substance ? { substance } : {}),
        ...(reason === undefined ? {} : { reason }),
        ...(missing === undefined ? {} : { missing }),
      });
      return {
        document: doc,
        said: `Changed the verdict on ${targetSaid(own(doc, args).target)}.`,
        label: 'Change verdict',
      };
    },
  ),
  agentFunction<Doc>(
    'remove_verdict',
    'Takes a verdict you proposed back.',
    { verdict: { type: 'string', minLength: 1, description: 'The verdict, by its id.' } },
    ['verdict'],
    (before, args) => {
      const doc = copyOf(before);
      const { id, target } = own(doc, args);
      removeElements(doc, [`v:${id}`]);
      return { document: doc, said: `The verdict on ${targetSaid(target)} is taken back.`, label: 'Remove verdict' };
    },
  ),
  agentFunction<Doc>(
    'remove_passage',
    'Takes the mark of a passage away with the verdicts you proposed on it. One that a person weighed stays. The document stays as it is.',
    { passage: PASSAGE },
    ['passage'],
    (before, args) => {
      const doc = copyOf(before);
      const { id, name } = passageArg(doc, args);
      if (doc.verdicts.some(one => one.passage === id && !one.proposed)) {
        throw new Error(`A person gave or accepted a verdict on "${name}", so only a person takes it away.`);
      }
      removeElements(doc, [`p:${id}`]);
      return { document: doc, said: `"${name}" is no longer marked.`, label: 'Remove passage' };
    },
  ),
];
