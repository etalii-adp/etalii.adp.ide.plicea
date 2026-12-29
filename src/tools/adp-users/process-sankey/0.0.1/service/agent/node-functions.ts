/* What the agent can do with the nodes of a Sankey diagram. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  type Doc,
  FLOW_DETAILS,
  FLOW_TEXTS,
  NODE,
  NODE_DETAILS,
  NODE_TEXTS,
  nodeNamed,
  placeInColumn,
  setColumn,
  setNumbers,
  setTexts,
  valueArg,
} from './describe';
import {
  MOST_IMPORTED,
  agentFunction,
  copyOf,
  importEach,
  numberArg,
  refusedSaid,
  textArg,
} from '../../../../../../core/platform/service/agent-kit';
import { addFlow, addNode, labelOf, nodeOf, whyNotFlow } from '../../format/operations';
import type { SankeyFlow } from '../../document';
import { leading, nth } from '../../../../../../core/platform/present';

export const nodes: ReadonlyArray<AgentFunction<Doc>> = [
  agentFunction<Doc>(
    'add_node',
    'Adds a node: something a quantity flows into and out of. Its height is what flows through it, so it has no value of its own; draw flows to and from it.',
    { name: { type: 'string', description: 'What its label says.' }, ...NODE_DETAILS },
    ['name'],
    (before, args) => {
      const doc = copyOf(before);
      const name = textArg(args, 'name');
      const at = Number(addNode(doc, name).slice(2));
      const node = nth(doc.nodes, at);
      const said = [...setColumn(node, args), ...setTexts(node, args, NODE_TEXTS)];
      return {
        document: doc,
        said: `Added the node "${name}" (id ${node.id})${said.length ? `, ${said.join(', ')}` : ''}.`,
        label: `Add ${name}`,
      };
    },
  ),
  agentFunction<Doc>(
    'import_flows',
    `Imports many nodes and flows at once, as one change, so that a whole diagram is added in one call. A flow names its nodes by a key or a name of the list, or by a node of the diagram; a node a flow names that is neither is added. An entry that does not fit what this function takes refuses the call, with where and why; one that fits and cannot be added is refused alone, with its place in its list and why; the others are imported. ${MOST_IMPORTED} at most in each list.`,
    {
      nodes: {
        type: 'array',
        maxItems: MOST_IMPORTED,
        description: 'The nodes to add.',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'What its label says.' },
            key: {
              type: 'string',
              description: 'A name of your own for it, unique in this list, by which a flow of the list names it.',
            },
            ...NODE_DETAILS,
          },
          required: ['name'],
        },
      },
      flows: {
        type: 'array',
        maxItems: MOST_IMPORTED,
        description: 'The flows to add, each from one node to another.',
        items: {
          type: 'object',
          properties: {
            from: {
              type: 'string',
              description: 'The node it leaves: a key or a name of the list, or a node of the diagram.',
            },
            to: { type: 'string', description: 'The node it reaches, named in the same way.' },
            ...FLOW_DETAILS,
          },
          required: ['from', 'to', 'value'],
        },
      },
    },
    [],
    (before, args) => {
      const doc = copyOf(before);
      const keys = new Map<string, string>();
      if (args.nodes === undefined && args.flows === undefined) {
        throw new Error('Give nodes, flows or both.');
      }
      const nodes =
        args.nodes === undefined
          ? { taken: 0, refused: [] as string[] }
          : importEach(args, 'nodes', entry => {
              const name = textArg(entry, 'name');
              const key = textArg(entry, 'key', true);
              if (key && keys.has(key)) {
                throw new Error(`the key "${key}" is an earlier node's already.`);
              }
              const node = nth(doc.nodes, Number(addNode(doc, name).slice(2)));
              setColumn(node, entry);
              setTexts(node, entry, NODE_TEXTS);
              if (key) {
                keys.set(key, node.id);
              }
            });
      const endOf = (named: string): string => {
        const keyed = keys.get(named);
        if (keyed) {
          return keyed;
        }
        const found = doc.nodes.filter(node => node.id === named || labelOf(node) === named);
        if (found.length > 1) {
          throw new Error(`several nodes are called "${named}"; name one by its key or id.`);
        }
        if (found.length) {
          return nth(found, 0).id;
        }
        return nth(doc.nodes, Number(addNode(doc, named).slice(2))).id;
      };
      let added = 0;
      const flows =
        args.flows === undefined
          ? { taken: 0, refused: [] as string[] }
          : importEach(args, 'flows', entry => {
              const value = valueArg(entry, 'value');
              if (value === undefined) {
                throw new Error('value is a number from 0.');
              }
              const [fromName, toName] = [textArg(entry, 'from'), textArg(entry, 'to')];
              const start = doc.nodes.length;
              let flow: SankeyFlow;
              try {
                const [from, to] = [endOf(fromName), endOf(toName)];
                const why = whyNotFlow(doc, from, to);
                if (why) {
                  throw new Error(why);
                }
                flow = nth(doc.flows, Number(addFlow(doc, nodeOf(doc, from), nodeOf(doc, to), value).slice(2)));
              } catch (error) {
                /* the nodes it would have added go with it */
                doc.nodes.splice(start);
                throw error;
              }
              added += doc.nodes.length - start;
              setNumbers(flow, { step: entry.step });
              setTexts(flow, entry, FLOW_TEXTS);
            });
      const refused = [...nodes.refused.map(one => `node ${one}`), ...flows.refused.map(one => `flow ${one}`)];
      const count = nodes.taken + added;
      return {
        document: doc,
        said: [
          `Imported ${count} node${count === 1 ? '' : 's'} and ${flows.taken} flow${flows.taken === 1 ? '' : 's'}.`,
          refusedSaid(refused),
        ]
          .filter(Boolean)
          .join(' '),
        label: `Import ${count + flows.taken} nodes and flows`,
      };
    },
  ),
  agentFunction<Doc>(
    'change_node',
    'Changes a node: its name, colour, note, format, column, description or link. What is not given stays as it is.',
    { node: NODE, name: { type: 'string', description: 'What its label says now.' }, ...NODE_DETAILS },
    ['node'],
    (before, args) => {
      const doc = copyOf(before);
      const node = nth(doc.nodes, nodeNamed(doc, textArg(args, 'node')));
      const was = labelOf(node);
      const said: string[] = [];
      const name = textArg(args, 'name', true);
      if (name && name !== node.name) {
        node.name = name;
        said.push(`it is called "${name}"`);
      }
      said.push(...setColumn(node, args), ...setTexts(node, args, NODE_TEXTS));
      if (!said.length) {
        throw new Error('Say what to change: name, colour, note, format, column, description or link.');
      }
      return { document: doc, said: `Changed "${was}": ${said.join(', ')}.`, label: `Change ${was}` };
    },
  ),
  agentFunction<Doc>(
    'move_node',
    'Moves a node to another column, or to another place among the nodes of its column, top to bottom. Its column is otherwise placed by its flows.',
    {
      node: NODE,
      column: NODE_DETAILS.column,
      place: {
        type: 'integer',
        minimum: 0,
        description: 'Its place among the nodes of its column, counted from 0 at the top; last where it is not given.',
      },
    },
    ['node'],
    (before, args) => {
      const doc = copyOf(before);
      let at = nodeNamed(doc, textArg(args, 'node'));
      const node = nth(doc.nodes, at);
      const said = setColumn(node, args);
      const place = numberArg(args, 'place', true);
      if (place !== undefined) {
        if (place < 0) {
          throw new Error('place is a whole number from 0.');
        }
        placeInColumn(doc, at, place);
        at = doc.nodes.indexOf(node);
        said.push(`it is at place ${place} of its column`);
      }
      if (!said.length) {
        throw new Error('Say where to move it: column, or place.');
      }
      return { document: doc, said: `Moved "${labelOf(node)}": ${said.join(', ')}.`, label: `Move ${labelOf(node)}` };
    },
  ),
  agentFunction<Doc>(
    'remove_node',
    'Takes a node away, with every flow from or to it.',
    { node: NODE },
    ['node'],
    (before, args) => {
      const doc = copyOf(before);
      const at = nodeNamed(doc, textArg(args, 'node'));
      const [node] = leading(doc.nodes.splice(at, 1), 1);
      const count = doc.flows.length;
      doc.flows = doc.flows.filter(flow => flow.from !== node.id && flow.to !== node.id);
      const gone = count - doc.flows.length;
      return {
        document: doc,
        said: `Took "${labelOf(node)}" away${gone ? `, with its ${gone === 1 ? 'flow' : `${gone} flows`}` : ''}.`,
        label: `Remove ${labelOf(node)}`,
      };
    },
  ),
];
