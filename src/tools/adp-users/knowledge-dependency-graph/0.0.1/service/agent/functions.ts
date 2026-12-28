/* What the agent can do with a dependency graph. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  type Args,
  DEPENDENCY,
  type Doc,
  NODE,
  STATE,
  dependencyNamed,
  labelOf,
  layOut,
  nodeNamed,
  relate,
  rowArg,
  setDetails,
  stateArg,
} from './describe';
import {
  MOST_IMPORTED,
  agentFunction,
  copyOf,
  importEach,
  numberArg,
  refusedSaid,
  textArg,
  textsArg,
} from '../../../../../../core/platform/service/agent-kit';
import {
  STEP,
  addDependency,
  addNode,
  attached,
  current,
  nodeOf,
  placeForNew,
  removeNode,
  turn,
  whyNotDependency,
} from '../../client/operations';
import { leading, nth } from '../../../../../../core/platform/present';

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  agentFunction<Doc>(
    'add_node',
    'Adds a node: something other nodes can depend on. Without a place it goes 240 to the right of the node named in right_of, and otherwise on a row under every node. It may depend on other nodes, and others on it, at once.',
    {
      label: { type: 'string', description: 'What the node is called: a few words.' },
      x: { type: 'number', description: 'Its left edge across the graph; a node is 160 wide, and 240 apart is roomy.' },
      row: { type: 'integer', description: 'Its row, a whole number; several nodes may share one.' },
      right_of: {
        ...NODE,
        description: 'A node it goes 240 to the right of, on the same row, where x and row are not given.',
      },
      state: STATE,
      owner: { type: 'string', description: 'Who looks after it.' },
      link: { type: 'string', description: 'A link to another document or an https address.' },
      depends_on: { type: 'array', items: { type: 'string' }, description: 'The nodes it depends on.' },
      depended_on_by: { type: 'array', items: { type: 'string' }, description: 'The nodes that depend on it.' },
    },
    ['label'],
    (before, args) => {
      const doc = copyOf(current(before));
      const label = textArg(args, 'label');
      const near = textArg(args, 'right_of', true);
      const place = placeForNew(doc, near ? nodeNamed(doc, near) : undefined);
      const x = numberArg(args, 'x') ?? place.x;
      const row = rowArg(args) ?? place.row;
      const at = Number(addNode(doc, x, row, label).slice(2));
      const said = [...setDetails(doc, at, args), ...relate(doc, at, args)];
      const node = nth(doc.elements, at);
      return {
        document: doc,
        said: `Added "${label}" (id ${node.id}) at x ${node.x}, row ${node.row}${said.length ? `, ${said.join(', ')}` : ''}.`,
        label: `Add ${label}`,
      };
    },
  ),
  agentFunction<Doc>(
    'add_nodes',
    'Adds several nodes at once, in a row from left to right, each 240 further, each depending on the one after it where chain is true (the first depends on the second, and so on).',
    {
      labels: {
        type: 'array',
        items: { type: 'string' },
        description: 'What each node is called, from left to right.',
      },
      row: { type: 'integer', description: 'The row they go on; a new row under every node where none is given.' },
      x: { type: 'number', description: 'The left edge of the first; 0 where none is given.' },
      chain: { type: 'boolean', description: 'Whether each depends on the one to its right.' },
    },
    ['labels'],
    (before, args) => {
      const doc = copyOf(current(before));
      const labels = textsArg(args, 'labels');
      if (!labels.length || labels.some(one => !one)) {
        throw new Error('labels is a list of texts that are not empty, one at least.');
      }
      if (args.chain !== undefined && typeof args.chain !== 'boolean') {
        throw new Error('chain is true or false.');
      }
      const row = rowArg(args) ?? placeForNew(doc).row;
      const x = numberArg(args, 'x') ?? 0;
      const places = labels.map((label, i) => Number(addNode(doc, x + i * STEP, row, label).slice(2)));
      if (args.chain) {
        for (let i = 0; i + 1 < places.length; i++) {
          addDependency(doc, nth(places, i), nth(places, i + 1));
        }
      }
      return {
        document: doc,
        said: `Added ${places.length} node${places.length === 1 ? '' : 's'} on row ${row}: ${places.map(at => `"${nth(doc.elements, at).label}" (id ${nth(doc.elements, at).id})`).join(', ')}${args.chain ? ', each depending on the next' : ''}.`,
        label: `Add ${places.length} nodes`,
      };
    },
  ),
  agentFunction<Doc>(
    'import_nodes',
    `Imports many nodes at once, as one change, with what each depends on: a node of the graph, or one of the list, wherever it is in it. A node without a place is laid out with the others of the list that have none, on new rows under every node, what depends on something to its left. A node that does not fit what this function takes refuses the call, with where and why; one that fits and cannot be added is refused alone, and so is a dependency that cannot be, each with its place in the list and why; the others are imported. ${MOST_IMPORTED} at most in one call.`,
    {
      nodes: {
        type: 'array',
        minItems: 1,
        maxItems: MOST_IMPORTED,
        description: 'The nodes to import.',
        items: {
          type: 'object',
          properties: {
            label: { type: 'string', description: 'What the node is called: a few words.' },
            key: {
              type: 'string',
              description:
                'A name of your own for it, unique in this list, by which another node of the list names it in depends_on.',
            },
            depends_on: {
              type: 'array',
              items: { type: 'string' },
              description:
                'The nodes it depends on: of the graph (their ids or labels), or of this list (their keys or labels).',
            },
            x: { type: 'number', description: 'Its left edge across the graph, where you place it yourself.' },
            row: { type: 'integer', description: 'Its row, a whole number, where you place it yourself.' },
            state: STATE,
            owner: { type: 'string', description: 'Who looks after it.' },
            link: { type: 'string', description: 'A link to another document or an https address.' },
          },
          required: ['label'],
        },
      },
    },
    ['nodes'],
    (before, args) => {
      const doc = copyOf(current(before));
      const firstRow = placeForNew(doc).row;
      /* the node each entry of the list made, by its place in the list; and those that were given no place */
      const made = new Map<number, string>();
      const keys = new Map<string, string>();
      const unplaced = new Set<string>();
      const { taken, refused: refusedNodes } = importEach(args, 'nodes', (entry, place) => {
        const label = textArg(entry, 'label');
        const key = textArg(entry, 'key', true);
        if (key && keys.has(key)) {
          throw new Error(`the key "${key}" is an earlier node's already.`);
        }
        const [x, row] = [numberArg(entry, 'x'), rowArg(entry)];
        stateArg(entry);
        for (const name of ['owner', 'link'] as const) {
          if (entry[name] !== undefined && entry[name] !== null && typeof entry[name] !== 'string') {
            throw new Error(`${name} is a text.`);
          }
        }
        textsArg(entry, 'depends_on');
        const at = Number(addNode(doc, x ?? 0, row ?? firstRow, label).slice(2));
        setDetails(doc, at, entry);
        const id = nth(doc.elements, at).id;
        made.set(place, id);
        if (key) {
          keys.set(key, id);
        }
        if (x === undefined && row === undefined) {
          unplaced.add(id);
        }
      });
      const refused = [...refusedNodes];
      /* the dependencies, once every node of the list is there, so that one may name a node later in the list */
      let dependencies = 0;
      for (const [place, id] of made) {
        for (const named of textsArg(nth(args.nodes as Args[], place - 1), 'depends_on')) {
          try {
            const on = keys.get(named) ?? nth(doc.elements, nodeNamed(doc, named)).id;
            const why = whyNotDependency(doc, id, on);
            if (why) {
              throw new Error(why);
            }
            if (doc.relations.some(relation => relation.from === id && relation.to === on)) {
              continue;
            }
            addDependency(doc, nodeOf(doc, id), nodeOf(doc, on));
            dependencies++;
          } catch (error) {
            refused.push(
              `${place}: its dependency on "${named}" was not made: ${(error instanceof Error ? error.message : String(error)).replace(/\.$/, '')}`,
            );
          }
        }
      }
      layOut(doc, unplaced, firstRow);
      return {
        document: doc,
        said: [
          `Imported ${taken} node${taken === 1 ? '' : 's'}${dependencies ? `, with ${dependencies} dependenc${dependencies === 1 ? 'y' : 'ies'}` : ''}.`,
          refusedSaid(refused),
        ]
          .filter(Boolean)
          .join(' '),
        label: `Import ${taken} node${taken === 1 ? '' : 's'}`,
      };
    },
  ),
  agentFunction<Doc>(
    'change_node',
    'Changes a node: its label, its place, how far it is, its owner or its link. What is not given stays as it is.',
    {
      node: NODE,
      label: { type: 'string', description: 'What it is called now.' },
      x: { type: 'number', description: 'Its left edge across the graph.' },
      row: { type: 'integer', description: 'Its row, a whole number.' },
      state: STATE,
      owner: { type: 'string', description: 'Who looks after it; "" takes it away.' },
      link: { type: 'string', description: 'Its link; "" takes it away.' },
    },
    ['node'],
    (before, args) => {
      const doc = copyOf(current(before));
      const at = nodeNamed(doc, textArg(args, 'node'));
      const node = nth(doc.elements, at);
      const was = node.label;
      const said: string[] = [];
      const label = textArg(args, 'label', true);
      if (label && label !== was) {
        node.label = label;
        said.push(`it is called "${label}"`);
      }
      const [x, row] = [numberArg(args, 'x'), rowArg(args)];
      if (x !== undefined) {
        node.x = x;
      }
      if (row !== undefined) {
        node.row = row;
      }
      if (x !== undefined || row !== undefined) {
        said.push(`it is at x ${node.x}, row ${node.row}`);
      }
      said.push(...setDetails(doc, at, args));
      if (!said.length) {
        throw new Error('Say what to change: label, x, row, state, owner or link.');
      }
      return { document: doc, said: `Changed "${was}": ${said.join(', ')}.`, label: `Change ${was}` };
    },
  ),
  agentFunction<Doc>(
    'remove_node',
    'Takes a node away, with every dependency on it or of it.',
    { node: NODE },
    ['node'],
    (before, args) => {
      const doc = copyOf(current(before));
      const at = nodeNamed(doc, textArg(args, 'node'));
      const node = nth(doc.elements, at);
      const going = attached(doc, at).length;
      removeNode(doc, at);
      return {
        document: doc,
        said: `Took "${node.label}" away${going ? `, with the ${going === 1 ? 'dependency' : `${going} dependencies`} attached to it` : ''}.`,
        label: `Remove ${node.label}`,
      };
    },
  ),
  agentFunction<Doc>(
    'add_dependency',
    'Makes one node depend on another: from depends on to, and the arrowhead is at to. A node does not depend on itself, and on another once at most.',
    {
      from: { ...NODE, description: 'The node that depends.' },
      to: { ...NODE, description: 'The node it depends on.' },
      label: { type: 'string', description: 'How it depends, in a few words, shown over its line.' },
    },
    ['from', 'to'],
    (before, args) => {
      const doc = copyOf(current(before));
      const [from, to] = [nodeNamed(doc, textArg(args, 'from')), nodeNamed(doc, textArg(args, 'to'))];
      const why = whyNotDependency(doc, nth(doc.elements, from).id, nth(doc.elements, to).id);
      if (why) {
        throw new Error(why);
      }
      const label = textArg(args, 'label', true);
      const there = doc.relations.some(
        relation => relation.from === nth(doc.elements, from).id && relation.to === nth(doc.elements, to).id,
      );
      if (there) {
        throw new Error(`"${nth(doc.elements, from).label}" depends on "${nth(doc.elements, to).label}" already.`);
      }
      const made = nth(doc.relations, Number(addDependency(doc, from, to, label || undefined).slice(2)));
      return {
        document: doc,
        said: `"${nth(doc.elements, from).label}" depends on "${nth(doc.elements, to).label}" now (dependency ${made.id}).`,
        label: `${nth(doc.elements, from).label} depends on ${nth(doc.elements, to).label}`,
      };
    },
  ),
  agentFunction<Doc>(
    'change_dependency',
    'Changes a dependency: its label, or its direction (turned, so that what depended is depended on).',
    {
      dependency: DEPENDENCY,
      from: { ...NODE, description: 'Where no id is given: the node that depends.' },
      to: { ...NODE, description: 'Where no id is given: the node it depends on.' },
      label: { type: 'string', description: 'How it depends; "" takes the label away.' },
      turned: { type: 'boolean', description: 'true turns it round.' },
    },
    [],
    (before, args) => {
      const doc = copyOf(current(before));
      const at = dependencyNamed(doc, args);
      const relation = nth(doc.relations, at);
      const said: string[] = [];
      if (args.label !== undefined && args.label !== null) {
        if (typeof args.label !== 'string') {
          throw new Error('label is a text; "" takes it away.');
        }
        if (args.label.trim()) {
          relation.label = args.label.trim();
        } else {
          delete relation.label;
        }
        said.push(args.label.trim() ? `its label is "${args.label.trim()}"` : 'its label taken away');
      }
      if (args.turned !== undefined && args.turned !== null) {
        if (typeof args.turned !== 'boolean') {
          throw new Error('turned is true or false.');
        }
        if (args.turned) {
          turn(doc, at);
          said.push(`turned: "${labelOf(doc, relation.from)}" depends on "${labelOf(doc, relation.to)}" now`);
        }
      }
      if (!said.length) {
        throw new Error('Say what to change: label, or turned.');
      }
      return {
        document: doc,
        said: `Changed dependency ${relation.id}: ${said.join(', ')}.`,
        label: 'Change dependency',
      };
    },
  ),
  agentFunction<Doc>(
    'remove_dependency',
    'Takes a dependency away; its two nodes stay.',
    {
      dependency: DEPENDENCY,
      from: { ...NODE, description: 'Where no id is given: the node that depends.' },
      to: { ...NODE, description: 'Where no id is given: the node it depends on.' },
    },
    [],
    (before, args) => {
      const doc = copyOf(current(before));
      const at = dependencyNamed(doc, args);
      const [relation] = leading(doc.relations.splice(at, 1), 1);
      return {
        document: doc,
        said: `"${labelOf(doc, relation.from)}" no longer depends on "${labelOf(doc, relation.to)}".`,
        label: 'Remove dependency',
      };
    },
  ),
];
