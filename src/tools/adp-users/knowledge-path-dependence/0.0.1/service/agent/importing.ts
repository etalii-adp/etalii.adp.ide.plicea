/* How the agent brings a whole path dependency graph in, as one change, and how it tries values without changing any. */
import type { AgentFunction, AgentParameter } from '../../../../../../core/platform/service/agent';
import {
  MOST_IMPORTED,
  agentFunction,
  copyOf,
  importEach,
  refusedSaid,
  textArg,
} from '../../../../../../core/platform/service/agent-kit';
import { addGravity, addStep, addWay, setGravity, wayNamed, whyNotWay } from '../../format/operations';
import { arrange } from '../../format/places';
import { nth } from '../../../../../../core/platform/present';
import {
  FROM,
  GRAVITY,
  HAPPENED_AT,
  LOOKS,
  NAME,
  PATH,
  STEP,
  STRENGTH,
  TO,
  VALUES,
  WHEN,
  made,
  percentArg,
  setTexts,
  setValues,
} from './arguments';
import { type Args, type Doc, gravityAt, pathAt, routeSaid, stepAt } from './describe';

const listOf = (
  description: string,
  properties: NonNullable<AgentParameter['properties']>,
  required: readonly string[],
) =>
  ({ type: 'array', maxItems: MOST_IMPORTED, description, items: { type: 'object', properties, required } }) as const;

/* a name nothing of a list has yet */
function fresh(list: ReadonlyArray<{ name: string }>, entry: Args): string {
  const name = textArg(entry, 'name');
  if (list.some(one => one.name.toLowerCase() === name.toLowerCase())) {
    throw new Error(`"${name}" is in the graph already.`);
  }
  return name;
}
/* what each list of an import adds; what it throws refuses the entry alone, which is then taken back */
const TAKES: Readonly<Record<'steps' | 'paths' | 'gravity', (doc: Doc, entry: Args) => void>> = {
  steps: (doc, entry) => {
    setTexts(doc, addStep(doc, { x: 0, y: 0 }, fresh(doc.steps, entry)), entry);
  },
  paths: (doc, entry) => {
    const [from, to] = [stepAt(doc, textArg(entry, 'from')), stepAt(doc, textArg(entry, 'to'))];
    const why = whyNotWay(doc, nth(doc.steps, from).id, nth(doc.steps, to).id);
    if (why) {
      throw new Error(why);
    }
    const element = addWay(doc, from, to);
    setTexts(doc, element, entry);
    setValues(doc, made(element), entry);
  },
  gravity: (doc, entry) => {
    const element = addGravity(doc, stepAt(doc, textArg(entry, 'step')), undefined, fresh(doc.gravity, entry));
    setTexts(doc, element, entry);
    const strength = percentArg(entry, 'strength');
    setGravity(doc, made(element), strength === undefined ? {} : { strength });
  },
};

export const importing: ReadonlyArray<AgentFunction<Doc>> = [
  agentFunction<Doc>(
    'import_graph',
    `Imports many steps, paths and gravity at once, as one change, and lays the graph out. A path and gravity name a step of the graph or of these lists by its name. A step whose name the graph has already is refused; a path that is there already is changed. What cannot be imported is refused alone, each with its list, its place in it and why; the others are imported. ${MOST_IMPORTED} at most in each list.`,
    {
      steps: listOf('What happened or could happen.', { name: NAME, when: WHEN, ...LOOKS }, ['name']),
      paths: listOf(
        'What leads from what to what.',
        { from: FROM, to: TO, name: NAME, ...VALUES, happened: HAPPENED_AT, ...LOOKS },
        ['from', 'to'],
      ),
      gravity: listOf(
        'What holds everybody on the path from a step on.',
        { name: NAME, step: STEP, strength: STRENGTH, ...LOOKS },
        ['name', 'step'],
      ),
    },
    [],
    (before, args) => {
      let doc = copyOf(before);
      const refused: string[] = [];
      let taken = 0;
      for (const list of ['steps', 'paths', 'gravity'] as const) {
        if (args[list] === undefined || args[list] === null) {
          continue;
        }
        importEach(args, list, (entry, place) => {
          const tried = copyOf(doc);
          try {
            TAKES[list](tried, entry);
            doc = tried;
            taken += 1;
          } catch (error) {
            refused.push(
              `${list} ${place}: ${(error instanceof Error ? error.message : String(error)).replace(/\.$/, '')}`,
            );
          }
        });
      }
      if (!taken) {
        throw new Error(`Nothing was imported. ${refusedSaid(refused)}`.trim());
      }
      arrange(doc);
      return {
        document: doc,
        said: [`Imported ${taken} of the parts given.`, routeSaid(doc), refusedSaid(refused)].filter(Boolean).join(' '),
        label: `Import ${taken} part${taken === 1 ? '' : 's'}`,
      };
    },
  ),
  agentFunction<Doc>(
    'try_values',
    'Tells where the main path would go with other values, and changes nothing. Use it to find what would have opened a door, or what it would take to turn the path from here on.',
    {
      paths: listOf('Paths with another pull or distance.', { path: PATH, from: FROM, to: TO, ...VALUES }, []),
      gravity: listOf(
        'Gravity with another strength; 0 is as if it were not there.',
        { gravity: GRAVITY, strength: STRENGTH },
        ['gravity', 'strength'],
      ),
    },
    [],
    (before, args) => {
      const doc = copyOf(before);
      const said: string[] = [];
      const each = (list: string, take: (entry: Args) => void): void => {
        if (args[list] !== undefined && args[list] !== null) {
          importEach(args, list, take);
        }
      };
      each('paths', entry => {
        const at = pathAt(doc, entry);
        setValues(doc, at, { pull: entry.pull, distance: entry.distance });
        const way = nth(doc.ways, at);
        said.push(`"${wayNamed(doc, way)}" at pull ${way.pull} and distance ${way.distance}`);
      });
      each('gravity', entry => {
        const at = gravityAt(doc, textArg(entry, 'gravity'));
        setGravity(doc, at, { strength: percentArg(entry, 'strength') ?? nth(doc.gravity, at).strength });
        said.push(`"${nth(doc.gravity, at).name}" at strength ${nth(doc.gravity, at).strength}`);
      });
      if (!said.length) {
        throw new Error('Give paths or gravity to try.');
      }
      return { said: `With ${said.join(', ')}: ${routeSaid(doc)}` };
    },
  ),
];
