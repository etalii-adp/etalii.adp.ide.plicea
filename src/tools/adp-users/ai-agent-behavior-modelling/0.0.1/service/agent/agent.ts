/* What the Agent Behavior Modelling diagram offers the agent a person set (src/core/platform/service/agent.ts): the
   model in words, its behavior tree with the kind, label and notes of every node, and the functions that add, change,
   move and take away nodes, as a person does them on the canvas. Each is an edit of the diagram's own (format/edit.ts),
   applied to the text of the Markdown file as the canvas applies it, so that what an agent writes is what the diagram
   writes and everything else in the file stays as it was. A node is named by its place in the tree (1, 1.2, 1.2.1),
   which changes when nodes before it move: read the model again after a change. The registration beside the file
   holds where nodes were dragged to: Arrange alone changes it, which forgets every such place. What a function is given is checked before anything
   changes, and a mistake is answered in words. Nothing here reads a disk. */
import type { AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  agentFunction,
  importEach,
  MOST_IMPORTED,
  numberArg,
  refusedSaid,
  textArg,
  withMeta,
} from '../../../../../../core/platform/service/agent-kit';
import { meta } from './meta';
import { findingsOf, keywordOfNode, readBehavior } from '../../format/body';
import type { AbmNode, Behavior } from '../../format/abm-shapes';
import { addNode, setAttempts, setKind, setLabel, setNotes, type Edited } from '../../format/edit';
import { moveNode, removeNode } from '../../format/move-node';
import { arrange } from '../../format/arrange';
import { registrationPath } from '../../format/registration';
import { counted, isKind, KIND_IDS, KINDS, kindOf } from '../../format/kinds';
import { present } from '../../../../../../core/platform/present';

type Doc = string;
type Args = Readonly<Record<string, unknown>>;

/* the text an edit made; a refusal is thrown, in the diagram's words */
function done(edited: Edited): { text: string; id: string } {
  if (edited.refused !== undefined) {
    throw new Error(edited.refused);
  }
  return edited;
}

/* the node a place names */
function nodeAt(behavior: Behavior, place: string, what = 'node'): AbmNode {
  const found = behavior.byId.get(place.trim());
  if (!found) {
    throw new Error(
      `No ${what} is at "${place}". A node is named by its place in the tree, as 1 or 1.2; read the model for them.`,
    );
  }
  return found;
}

/* a kind, as the agent names it */
function kindArg(args: Args, name = 'kind', optional = false): string | undefined {
  const value = textArg(args, name, optional);
  if (!value) {
    return undefined;
  }
  if (!isKind(value)) {
    throw new Error(`${name} is one of ${KIND_IDS.join(', ')}.`);
  }
  return value;
}
/* a whole number of attempts, where given */
function attemptsArg(args: Args): number | undefined {
  const value = numberArg(args, 'attempts', true);
  if (value !== undefined && value < 1) {
    throw new Error('attempts is a whole number of 1 or more.');
  }
  return value;
}
/* notes that may be empty, where given */
function notesArg(args: Args): string | undefined {
  const value = args.notes;
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new Error('notes is a text; "" takes them away.');
  }
  return value;
}

/* the model as the agent reads it: its tree as an outline, with places, and what is wrong in it */
function describe(text: Doc): string {
  const behavior = readBehavior(text);
  if (behavior.section === undefined) {
    return 'The file has no Behavior section yet: the first node added makes one (a heading "## Behavior" with its list).';
  }
  const lines: string[] = [];
  for (const node of behavior.nodes) {
    const depth = node.id.split('.').length - 1;
    const pad = '  '.repeat(depth);
    lines.push(
      `${pad}${node.id} [${node.kind}] ${keywordOfNode(node)}: ${node.label}${node.keyword ? '' : ' (no keyword)'}`,
    );
    if (node.notes) {
      for (const line of node.notes.split('\n')) {
        lines.push(`${pad}    ${line}`);
      }
    }
  }
  const findings = findingsOf(behavior).filter(finding => finding.severity !== 'info');
  return [
    `The behavior model holds ${counted(behavior.nodes.length, 'node', 'nodes')} in ${counted(behavior.roots.length, 'root', 'roots')}.`,
    lines.length ? lines.join('\n') : 'Its Behavior section has no nodes yet.',
    ...(findings.length
      ? [
          `Problems: ${findings.map(finding => `${finding.node ? `node ${finding.node}` : `line ${finding.line + 1}`}: ${finding.message}`).join(' ')}`,
        ]
      : []),
  ].join('\n\n');
}

const KIND = {
  type: 'string',
  description: `What the node is: ${KINDS.map(kind => `${kind.id} (${kind.keyword}, ${kind.family}) ${kind.meaning}`).join('; ')}.`,
  enum: KIND_IDS,
} as const;
const NODE = { type: 'string', description: 'A node, by its place in the tree, as 1 or 1.2.3.' } as const;
const LABEL = { type: 'string', description: 'What it does, on one line.', minLength: 1, maxLength: 400 } as const;
const NOTES = {
  type: 'string',
  description: 'Its notes: instructions in lines of their own beneath it, none of them a bullet. "" takes them away.',
} as const;
const ATTEMPTS = {
  type: 'integer',
  description: 'Of a retry: how many times it tries its child in all. 3 where not given.',
  minimum: 1,
  maximum: 100,
} as const;
const POSITION = {
  type: 'integer',
  description: 'Where among the children it goes, counted from 1; after the last where not given.',
  minimum: 1,
} as const;

/* adds a node with its notes, answering its place */
function added(
  text: Doc,
  under: string | undefined,
  position: number | undefined,
  args: Args,
): { text: Doc; id: string } {
  const kind = present(kindArg(args), 'kindArg(args)');
  const made = done(
    addNode(
      text,
      under,
      position === undefined ? undefined : position - 1,
      kind,
      textArg(args, 'label'),
      attemptsArg(args),
    ),
  );
  const notes = notesArg(args);
  return notes ? done(setNotes(made.text, made.id, notes)) : made;
}

const functions: ReadonlyArray<AgentFunction<Doc>> = [
  agentFunction<Doc>(
    'add_node',
    'Adds a node under another, or as a root where none is named. A composite takes any number of children, a decorator exactly one, a leaf none. A file without a Behavior section gets one with the first node.',
    {
      kind: KIND,
      label: LABEL,
      under: { ...NODE, description: 'The node it goes under, by its place; a root where none is given.' },
      position: POSITION,
      attempts: ATTEMPTS,
      notes: NOTES,
    },
    ['kind', 'label'],
    (before, args) => {
      const under = textArg(args, 'under', true);
      const behavior = readBehavior(before);
      if (under) {
        nodeAt(behavior, under);
      }
      const made = added(before, under || undefined, numberArg(args, 'position', true), args);
      const node = readBehavior(made.text).byId.get(made.id);
      return {
        document: made.text,
        said: `Added ${made.id} "${keywordOfNode(present(node, 'node'))}: ${present(node, 'node').label}".`,
        label: `Add ${kindOf(present(node, 'node').kind).menu}`,
      };
    },
  ),
  agentFunction<Doc>(
    'import_nodes',
    `Adds many nodes at once, as one change, so that a whole behavior is written in one call. Each goes at the end of the children of a node of the model or of an earlier node of the list, or at the end of the roots. A node that does not fit what this function takes refuses the call; one that fits and cannot be added is refused alone, with its place in the list and why, and so is every node beneath it; the others are added. ${MOST_IMPORTED} at most in one call.`,
    {
      nodes: {
        type: 'array',
        minItems: 1,
        maxItems: MOST_IMPORTED,
        description: 'The nodes to add, each after the node it goes under.',
        items: {
          type: 'object',
          properties: {
            kind: KIND,
            label: LABEL,
            key: {
              type: 'string',
              description:
                'A name of your own for it, unique in this list, by which a later node of the list names it in under.',
            },
            under: {
              type: 'string',
              description:
                'The node it goes under: of the model (its place, as 1.2) or of this list (its key); a root where not given.',
            },
            attempts: ATTEMPTS,
            notes: NOTES,
          },
          required: ['kind', 'label'],
        },
      },
    },
    ['nodes'],
    (before, args) => {
      let text = before;
      const keys = new Map<string, string>();
      const model = readBehavior(before);
      const { taken, refused } = importEach(args, 'nodes', entry => {
        const key = textArg(entry, 'key', true);
        if (key && keys.has(key)) {
          throw new Error(`the key "${key}" is an earlier node's already`);
        }
        const under = textArg(entry, 'under', true);
        let parent: string | undefined;
        if (under) {
          parent = keys.get(under) ?? (model.byId.has(under) ? under : undefined);
          if (!parent) {
            throw new Error(`under names no node of the model and no earlier key: "${under}"`);
          }
        }
        /* each goes after the last child, so no place of a node before it changes */
        const made = added(text, parent, undefined, entry);
        text = made.text;
        if (key) {
          keys.set(key, made.id);
        }
      });
      return {
        document: text,
        said: `Added ${counted(taken, 'node', 'nodes')}. ${refusedSaid(refused)}`.trim(),
        label: 'Import nodes',
      };
    },
  ),
  agentFunction<Doc>(
    'change_node',
    'Changes a node: its label, its kind, a retry’s attempts and its notes. What is not given stays as it is. A kind that cannot hold the children the node has is refused.',
    {
      node: NODE,
      label: { ...LABEL, minLength: 0 },
      kind: { ...KIND, description: 'What it becomes.' },
      attempts: ATTEMPTS,
      notes: NOTES,
    },
    ['node'],
    (before, args) => {
      const node = nodeAt(readBehavior(before), textArg(args, 'node'));
      let text = before;
      const said: string[] = [];
      const label = textArg(args, 'label', true);
      if (label && label !== node.label) {
        text = done(setLabel(text, node.id, label)).text;
        said.push('its label set');
      }
      const kind = kindArg(args, 'kind', true);
      const attempts = attemptsArg(args);
      if (kind && kind !== node.kind) {
        text = done(setKind(text, node.id, kind, attempts)).text;
        said.push(`it is a ${kindOf(kind).menu} now`);
      } else if (attempts !== undefined) {
        text = done(setAttempts(text, node.id, attempts)).text;
        said.push(`it tries ${counted(attempts, 'time', 'times')}`);
      }
      const notes = notesArg(args);
      if (notes !== undefined && notes.trim() !== node.notes.trim()) {
        text = done(setNotes(text, node.id, notes)).text;
        said.push(notes.trim() ? 'its notes set' : 'its notes taken away');
      }
      if (!said.length) {
        throw new Error('Say what to change: label, kind, attempts or notes, other than they are.');
      }
      return { document: text, said: `Changed ${node.id}: ${said.join(', ')}.`, label: `Change ${node.id}` };
    },
  ),
  agentFunction<Doc>(
    'move_node',
    'Moves a node, with everything beneath it, under another node or to the roots, at a position among the children there. The places of nodes change with it: read the model again before naming another.',
    {
      node: NODE,
      under: { ...NODE, description: 'The node it goes under, by its place; to the roots where none is given.' },
      position: {
        ...POSITION,
        description:
          'Where among the children there it goes, counted from 1 as they are now; after the last where not given.',
      },
    },
    ['node'],
    (before, args) => {
      const behavior = readBehavior(before);
      const node = nodeAt(behavior, textArg(args, 'node'));
      const under = textArg(args, 'under', true);
      if (under) {
        nodeAt(behavior, under);
      }
      const position = numberArg(args, 'position', true);
      const moved = done(
        moveNode(before, node.id, under || undefined, position === undefined ? undefined : position - 1),
      );
      return { document: moved.text, said: `Moved ${node.id}; it is at ${moved.id} now.`, label: `Move ${node.id}` };
    },
  ),
  agentFunction<Doc>(
    'remove_node',
    'Takes a node away, with its notes and every node beneath it. The places of the nodes after it change.',
    { node: NODE },
    ['node'],
    (before, args) => {
      const node = nodeAt(readBehavior(before), textArg(args, 'node'));
      return {
        document: done(removeNode(before, node.id)).text,
        said: `${node.id} "${node.label}" is gone, with ${counted(node.end - node.line + 1, 'line', 'lines')}.`,
        label: `Delete ${node.id}`,
      };
    },
  ),
  agentFunction<Doc>(
    'arrange_diagram',
    'Lays the tree out again: every node a person dragged to a height of its own goes back to where the tree puts it. The behavior itself does not change.',
    {},
    [],
    (before, _args, context) => {
      const arranged = arrange(before, context?.beside);
      if (arranged.refused !== undefined) {
        throw new Error(arranged.refused);
      }
      return { beside: arranged.registration, said: 'The tree is laid out again.', label: 'Arrange diagram' };
    },
  ),
];

export const agent: AgentForm<Doc> = {
  name: 'agent_behavior_model',
  about:
    'An agent behavior model is the instructions of an AI agent written as a behavior tree in Markdown: under the heading "Behavior", a bulleted list in which every item is a node, `- **<Keyword>:** <label>`, with its children indented beneath it and its notes as indented lines that are no bullets. Composites run their children (Do in order fails as soon as one fails, Try in order succeeds as soon as one succeeds, Do at the same time runs them together); decorators wrap exactly one child (Retry up to N times, Repeat until, Only if, Ask approval); leaves do the work (Check, Do, Ask, Delegate). Everything else in the file is the author’s and stays as it is. A node is named by its place in the tree, as 1 or 1.2.3. Read the model before you change it, and again after a change that moves nodes.',
  beside: registrationPath,
  read: text => text,
  write: text => text,
  describe,
  functions: withMeta(functions, meta),
};
