/* What is wrong with an SDG evaluation that its file still reads as, each at what it is about, as the rest of it still
   shows: an id given twice, a verdict on what is not there, a target weighed two ways at once, a tension that cannot be,
   and, where the document is read, a passage whose words it no longer holds. */
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import type { SdgDocument } from '../document';
import { targetOf } from './goals';
import { placeOf } from './locate';
import type { Source } from './reading/source';

export interface Finding {
  readonly element: string;
  readonly message: string;
}
type Evaluation = DeepReadonly<SdgDocument>;

/* the ids that more than one part has */
function doubles(doc: Evaluation): Finding[] {
  const seen = new Set<string>();
  const parts = [
    ...doc.passages.map(one => ({ id: one.id, element: `p:${one.id}` })),
    ...doc.verdicts.map(one => ({ id: one.id, element: `v:${one.id}` })),
    ...doc.tensions.map(one => ({ id: one.id, element: `x:${one.id}` })),
  ];
  return parts.flatMap(({ id, element }) => {
    const twice = seen.has(id);
    seen.add(id);
    return twice
      ? [{ element, message: `The id '${id}' is given more than once, so what names it can mean either.` }]
      : [];
  });
}
const unknownTarget = (element: string, what: string, target: string): Finding[] =>
  targetOf(target)
    ? []
    : [{ element, message: `${what} names target '${target}', which the 2030 Agenda does not have.` }];

function ofVerdicts(doc: Evaluation): Finding[] {
  const names = new Map(doc.passages.map(one => [one.id, one.name]));
  const pairs = new Set<string>();
  return doc.verdicts.flatMap(verdict => {
    const element = `v:${verdict.id}`;
    const name = names.get(verdict.passage);
    const pair = [verdict.passage, verdict.target, verdict.by].join('\n');
    const twice = pairs.has(pair);
    pairs.add(pair);
    return [
      ...(name === undefined
        ? [
            {
              element,
              message: `A verdict on ${verdict.target} names the passage '${verdict.passage}', which is not there.`,
            },
          ]
        : []),
      ...unknownTarget(element, `A verdict of '${name ?? verdict.passage}'`, verdict.target),
      ...(twice
        ? [
            {
              element,
              message: `'${name ?? verdict.passage}' has more than one verdict on ${verdict.target} by the same person.`,
            },
          ]
        : []),
    ];
  });
}
function ofTargets(doc: Evaluation): Finding[] {
  const touched = new Set(doc.verdicts.map(one => one.target));
  const none = doc.noConnection.flatMap(({ target }) => {
    const element = `t:${target}`;
    return [
      ...unknownTarget(element, 'What has no connection', target),
      ...(touched.has(target)
        ? [{ element, message: `Target ${target} is said to have no connection, and a passage has a verdict on it.` }]
        : []),
    ];
  });
  const linked = doc.linkedTargets.flatMap(({ target }) => unknownTarget(`t:${target}`, 'A link', target));
  return [...none, ...linked];
}
const ofTensions = (doc: Evaluation): Finding[] =>
  doc.tensions.flatMap(({ id, a, b }) => {
    const element = `x:${id}`;
    return [
      ...unknownTarget(element, 'A tension', a),
      ...unknownTarget(element, 'A tension', b),
      ...(a === b ? [{ element, message: `Target ${a} is tied to itself, which says nothing.` }] : []),
    ];
  });

/** What is wrong with an evaluation by itself. */
export const findingsOf = (doc: Evaluation): Finding[] => [
  ...doubles(doc),
  ...ofVerdicts(doc),
  ...ofTargets(doc),
  ...ofTensions(doc),
];
/** The passages whose words the document no longer holds. */
export const lostIn = (doc: Evaluation, source: Source): Finding[] =>
  doc.passages.flatMap(passage =>
    placeOf(source, passage)
      ? []
      : [
          {
            element: `p:${passage.id}`,
            message: `The words of "${passage.name}" are no longer in "${doc.document}": they were changed or taken out.`,
          },
        ],
  );
