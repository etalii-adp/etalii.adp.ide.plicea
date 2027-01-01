/* What a tool whose document is a checklist offers the agent a person set (src/core/platform/service/agent.ts): its rows
   with their results, and the functions that add, change, move and take rows away and start a new run, as a person does
   in the table and in the Properties. No function runs a row: a result is what somebody says came of it. */
import { nth } from '../../../../../core/platform/present';
import type { AgentForm, AgentFunction } from '../../../../../core/platform/service/agent';
import {
  copyOf,
  agentFunction as fn,
  importEach,
  MOST_IMPORTED,
  namedIn,
  numberArg,
  refusedSaid,
  textArg,
  withMeta,
} from '../../../../../core/platform/service/agent-kit';
import { RESULTS, type CheckDocument, type CheckResult } from '../check/document';
import { addRow, newRun, removeRows, rowElement, setRow, tally } from '../check/edits';
import type { AgentOf } from './agent-of';

const ROW = { type: 'string', description: 'The row, by what it checks.' } as const;
const WHAT = { type: 'string', description: 'What is checked, in a few words.' } as const;
const OWNER = { type: 'string', description: 'Who it is of: a person or a team; "" for nobody.' } as const;
const RESULT = {
  type: 'string',
  enum: RESULTS,
  description: 'What came of it. Only say Passed or Failed of what was really carried out.',
} as const;

const placeOf = (doc: CheckDocument, named: string): number =>
  namedIn(
    doc.rows,
    named,
    'row',
    () => undefined,
    row => row[0],
  );
/* refuses what another row checks already: two of them cannot be told apart */
function free(doc: CheckDocument, what: string, own = -1): void {
  if (doc.rows.some((row, at) => at !== own && row[0].toLowerCase() === what.toLowerCase())) {
    throw new Error(`There is a row "${what}" already`);
  }
}

const functions: ReadonlyArray<AgentFunction<CheckDocument>> = [
  fn(
    'add_rows',
    'Adds rows at the end, each not run yet.',
    {
      rows: {
        type: 'array',
        minItems: 1,
        maxItems: MOST_IMPORTED,
        items: { type: 'object', properties: { what: WHAT, owner: OWNER }, required: ['what'] },
        description: 'The rows, in their order.',
      },
    },
    ['rows'],
    (before, args) => {
      const document = copyOf(before);
      const { taken, refused } = importEach(args, 'rows', row => {
        const what = textArg(row, 'what');
        free(document, what);
        addRow(document, what, textArg(row, 'owner', true));
      });
      return { document, said: `Added ${taken}. ${refusedSaid(refused)}`.trim(), label: 'Add Rows' };
    },
  ),
  fn(
    'set_row',
    'Changes what a row checks, its result or its owner. What is left out stays as it is.',
    { row: ROW, what: WHAT, result: RESULT, owner: OWNER },
    ['row'],
    (before, args) => {
      const document = copyOf(before);
      const at = placeOf(document, textArg(args, 'row'));
      const what = textArg(args, 'what', true);
      const result = textArg(args, 'result', true);
      if (what) {
        free(document, what, at);
      }
      setRow(document, rowElement(at), {
        ...(what ? { what } : {}),
        ...(result ? { result: result as CheckResult } : {}),
        ...(args.owner === undefined ? {} : { owner: textArg(args, 'owner', true) }),
      });
      const [now, came, owner] = nth(document.rows, at);
      return { document, said: `"${now}": ${came}, ${owner || 'no owner'}.`, label: 'Change Row' };
    },
  ),
  fn(
    'move_row',
    'Moves a row to another place in the list.',
    { row: ROW, to: { type: 'integer', minimum: 1, description: 'The place it gets, counted from 1.' } },
    ['row', 'to'],
    (before, args) => {
      const document = copyOf(before);
      const [row] = document.rows.splice(placeOf(document, textArg(args, 'row')), 1);
      const to = Math.min(document.rows.length, (numberArg(args, 'to', true) ?? 1) - 1);
      if (row) {
        document.rows.splice(to, 0, row);
      }
      return { document, said: `It is number ${to + 1} now.`, label: 'Move Row' };
    },
  ),
  fn('remove_row', 'Removes a row.', { row: ROW }, ['row'], (before, args) => {
    const document = copyOf(before);
    const at = placeOf(document, textArg(args, 'row'));
    const [what] = nth(document.rows, at);
    removeRows(document, [rowElement(at)]);
    return { document, said: `Removed "${what}".`, label: 'Remove Row' };
  }),
  fn(
    'start_run',
    'Starts going through the list again: every result becomes Not run.',
    { when: { type: 'string', description: 'When, and where, in a few words, as "1 January on Staging".' } },
    ['when'],
    (before, args) => {
      const document = copyOf(before);
      newRun(document, textArg(args, 'when'));
      return { document, said: `A new run of ${document.rows.length} rows.`, label: 'New Run' };
    },
  ),
];

const describe = (doc: CheckDocument): string =>
  [
    `Last run: ${doc.lastRun || 'never'}. ${doc.rows.length} rows: ${tally(doc)}.`,
    ...doc.rows.map(([what, result, owner], at) => `${at + 1}. "${what}": ${result}, ${owner || 'no owner'}`),
  ].join('\n');

/** What a tool whose document is a checklist offers the agent. */
export const checkAgent = ({ name, about, file }: AgentOf<CheckDocument>): AgentForm<CheckDocument> => ({
  name,
  about,
  read: source => file.text.read(source) as CheckDocument,
  write: (document, was) => file.text.write(document, was),
  describe,
  functions: withMeta(functions, {
    add_rows: {
      title: 'Add rows to a checklist',
      effect: { does: 'adds' },
      examples: [{ rows: [{ what: 'The page opens', owner: 'QA' }, { what: 'A change is kept' }] }],
    },
    set_row: {
      title: 'Change a row of a checklist',
      effect: { does: 'changes' },
      examples: [{ row: 'The page opens', result: 'Passed' }],
    },
    move_row: { title: 'Move a row of a checklist', effect: { does: 'changes' } },
    remove_row: { title: 'Remove a row of a checklist', effect: { does: 'removes' } },
    start_run: {
      title: 'Start a new run of a checklist',
      effect: { does: 'removes' },
      when: 'Only when asked to start again: the results there are go.',
    },
  }),
});
