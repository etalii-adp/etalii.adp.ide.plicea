/* What each function of the SDG evaluation's agent statement tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  read_document: {
    title: 'Read the document of an SDG evaluation',
    effect: { does: 'reads' },
    when: 'Use it first, and to the end, before you say what a document does or leaves out.',
  },
  find_in_document: { title: 'Find words in the document of an SDG evaluation', effect: { does: 'reads' } },
  find_targets: {
    title: 'Find targets of the 2030 Agenda',
    effect: { does: 'reads' },
    when: 'Use it to read the full words of a target before you propose a verdict on it.',
    examples: [{ goal: 7 }, { words: 'food waste' }],
  },
  list_passages: { title: 'List the passages of an SDG evaluation', effect: { does: 'reads' } },
  check_evaluation: {
    title: 'Check an SDG evaluation',
    effect: { does: 'reads' },
    when: 'Use it to see what is left to weigh, and after a newer edition of the document came in.',
  },
  set_document: { title: 'Set the document of an SDG evaluation', effect: { does: 'changes' } },
  mark_passages: {
    title: 'Mark passages for an SDG evaluation',
    effect: { does: 'adds', repeatable: true },
    when: 'Use it before you propose verdicts: a verdict is about a marked passage.',
    examples: [
      { passages: [{ quote: 'We halve food waste in our stores by 2028', name: 'Half the food waste', extend: true }] },
    ],
  },
  propose_verdicts: {
    title: 'Propose SDG verdicts',
    effect: { does: 'adds', repeatable: true },
    when: 'Use it to say what marked passages do for targets, for a person to accept.',
    examples: [
      {
        verdicts: [
          {
            passage: 'Half the food waste',
            target: '12.3',
            direction: 'for',
            substance: 'partly',
            reason: 'It halves waste in stores.',
            missing: 'Losses at growers are left out.',
          },
        ],
      },
    ],
  },
  propose_no_connection: {
    title: 'Propose SDG targets without a connection',
    effect: { does: 'adds', repeatable: true },
    examples: [{ targets: ['14.1', '14.2'] }, { all_not_weighed: true }],
  },
  propose_tensions: { title: 'Propose tensions between SDG targets', effect: { does: 'adds', repeatable: true } },
  rename_passage: { title: 'Rename a passage of an SDG evaluation', effect: { does: 'changes' } },
  change_verdict: { title: 'Change a proposed SDG verdict', effect: { does: 'changes' } },
  remove_verdict: { title: 'Take back a proposed SDG verdict', effect: { does: 'removes' } },
  remove_passage: { title: 'Remove a passage of an SDG evaluation', effect: { does: 'removes' } },
};
