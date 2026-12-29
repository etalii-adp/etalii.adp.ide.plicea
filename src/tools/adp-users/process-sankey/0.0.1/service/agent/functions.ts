/* What the agent can do with a Sankey diagram. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  type Doc,
  FLOW_DETAILS,
  FLOW_TEXTS,
  NODE,
  flowNamed,
  nameOf,
  nodeNamed,
  setNumbers,
  setTexts,
  valueArg,
} from './describe';
import { agentFunction, copyOf, numberArg, textArg } from '../../../../../../core/platform/service/agent-kit';
import { addFlow, formatted, labelOf, whyNotArrange, whyNotFlow } from '../../format/operations';
import { THICKEST, THINNEST, arrange } from '../../format/arranging/thickness-and-findings';
import { nodes } from './node-functions';
import { leading, nth } from '../../../../../../core/platform/present';

const flows: ReadonlyArray<AgentFunction<Doc>> = [
  agentFunction<Doc>(
    'add_flow',
    'Draws a flow from one node to another, as thick as its value. Two nodes are joined once in each direction; change the value of a flow that is there already.',
    {
      from: { ...NODE, description: 'The node it leaves.' },
      to: { ...NODE, description: 'The node it reaches.' },
      ...FLOW_DETAILS,
    },
    ['from', 'to', 'value'],
    (before, args) => {
      const doc = copyOf(before);
      const [from, to] = [nodeNamed(doc, textArg(args, 'from')), nodeNamed(doc, textArg(args, 'to'))];
      const value = valueArg(args, 'value');
      if (value === undefined) {
        throw new Error('value is a number from 0.');
      }
      const why = whyNotFlow(doc, nth(doc.nodes, from).id, nth(doc.nodes, to).id);
      if (why) {
        throw new Error(why);
      }
      const flow = nth(doc.flows, Number(addFlow(doc, from, to, value).slice(2)));
      setNumbers(flow, { step: args.step });
      setTexts(flow, args, FLOW_TEXTS);
      return {
        document: doc,
        said: `"${labelOf(doc.nodes[from])}" flows into "${labelOf(doc.nodes[to])}" now: ${formatted(doc.format, value)} (flow ${flow.id}).`,
        label: `Flow from ${labelOf(doc.nodes[from])} to ${labelOf(doc.nodes[to])}`,
      };
    },
  ),
  agentFunction<Doc>(
    'change_flow',
    'Changes a flow: its value, step, colour, description, or one of its nodes. What is not given stays as it is.',
    {
      flow: { type: 'string', description: 'A flow, by its id.' },
      from: { ...NODE, description: 'Where no id is given: the node it leaves.' },
      to: { ...NODE, description: 'Where no id is given: the node it reaches.' },
      new_from: { ...NODE, description: 'The node it leaves from now on.' },
      new_to: { ...NODE, description: 'The node it reaches from now on.' },
      ...FLOW_DETAILS,
    },
    [],
    (before, args) => {
      const doc = copyOf(before);
      const at = flowNamed(doc, args);
      const flow = nth(doc.flows, at);
      const said = [...setNumbers(flow, args), ...setTexts(flow, args, FLOW_TEXTS)];
      const [newFrom, newTo] = [textArg(args, 'new_from', true), textArg(args, 'new_to', true)];
      if (newFrom || newTo) {
        const from = newFrom ? nth(doc.nodes, nodeNamed(doc, newFrom)).id : flow.from;
        const to = newTo ? nth(doc.nodes, nodeNamed(doc, newTo)).id : flow.to;
        const why = whyNotFlow({ ...doc, flows: doc.flows.filter(one => one !== flow) }, from, to);
        if (why) {
          throw new Error(why);
        }
        [flow.from, flow.to] = [from, to];
        said.push(`it runs from "${nameOf(doc, from)}" to "${nameOf(doc, to)}"`);
      }
      if (!said.length) {
        throw new Error('Say what to change: value, step, colour, description, new_from or new_to.');
      }
      return { document: doc, said: `Changed flow ${flow.id}: ${said.join(', ')}.`, label: 'Change flow' };
    },
  ),
  agentFunction<Doc>(
    'remove_flow',
    'Takes a flow away; its two nodes stay.',
    {
      flow: { type: 'string', description: 'A flow, by its id.' },
      from: { ...NODE, description: 'Where no id is given: the node it leaves.' },
      to: { ...NODE, description: 'Where no id is given: the node it reaches.' },
    },
    [],
    (before, args) => {
      const doc = copyOf(before);
      const [flow] = leading(doc.flows.splice(flowNamed(doc, args), 1), 1);
      return {
        document: doc,
        said: `The flow from "${nameOf(doc, flow.from)}" to "${nameOf(doc, flow.to)}" is gone.`,
        label: 'Remove flow',
      };
    },
  ),
  agentFunction<Doc>(
    'change_diagram',
    'Changes what holds for the whole diagram: how a value is written, whose colour a flow that states none takes, and how thick the bars and bands are drawn.',
    {
      format: {
        type: 'string',
        description:
          'How a value is written: {value} stands for the number, as "€{value}M" or "{value} TWh"; "" writes the number alone.',
      },
      flow_colour: {
        type: 'string',
        enum: ['source', 'target'],
        description:
          'Whose colour a flow that states none takes: source, the node it leaves, or target, the node it reaches.',
      },
      thickness: {
        type: 'number',
        minimum: THINNEST,
        maximum: THICKEST,
        description:
          'How thick every bar and band is drawn, as a multiple of what they are drawn at; 1 is as they are.',
      },
    },
    [],
    (before, args) => {
      const doc = copyOf(before);
      const said: string[] = [];
      if (args.format !== undefined && args.format !== null) {
        if (typeof args.format !== 'string') {
          throw new Error('format is a text; "" writes the number alone.');
        }
        if (args.format.trim()) {
          doc.format = args.format.trim();
        } else {
          delete doc.format;
        }
        said.push(
          args.format.trim() ? `values are written as "${args.format.trim()}"` : 'values are written as numbers',
        );
      }
      if (args.flow_colour !== undefined && args.flow_colour !== null) {
        if (args.flow_colour !== 'source' && args.flow_colour !== 'target') {
          throw new Error('flow_colour is source or target.');
        }
        if (args.flow_colour === 'source') {
          doc['flow-color'] = 'source';
        } else {
          delete doc['flow-color'];
        }
        said.push(`flows take the colour of the node they ${args.flow_colour === 'source' ? 'leave' : 'reach'}`);
      }
      const thickness = numberArg(args, 'thickness');
      if (thickness !== undefined) {
        if (thickness < THINNEST || thickness > THICKEST) {
          throw new Error(`thickness is a number from ${THINNEST} to ${THICKEST}.`);
        }
        if (thickness === 1) {
          delete doc.thickness;
        } else {
          doc.thickness = thickness;
        }
        said.push(`it is drawn ${thickness} times as thick`);
      }
      if (!said.length) {
        throw new Error('Say what to change: format, flow_colour or thickness.');
      }
      return { document: doc, said: `Changed the diagram: ${said.join(', ')}.`, label: 'Change diagram' };
    },
  ),
  agentFunction<Doc>(
    'arrange_diagram',
    'Gives the nodes of each column the order in which the bands cross least, weighed by how thick they are.',
    {},
    [],
    before => {
      const doc = copyOf(before);
      const why = whyNotArrange(doc);
      if (why) {
        throw new Error(why);
      }
      arrange(doc);
      return { document: doc, said: 'Arranged the diagram.', label: 'Arrange diagram' };
    },
  ),
];

export const functions: ReadonlyArray<AgentFunction<Doc>> = [...nodes, ...flows];
