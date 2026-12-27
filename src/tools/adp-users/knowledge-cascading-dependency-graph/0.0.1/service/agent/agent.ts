/* What the cascading dependency graph offers the agent a person set (src/core/platform/service/agent.ts): the graph in words,
   its elements with where they are, their thresholds, whether they are critical, the state each is in and why, and
   what each depends on; and the functions that add, change, move and take away its elements and dependencies, as a
   person does them on the canvas. An element is named by its id, or by its name where no other element has that name;
   a dependency by its id, or by its two elements. Every argument is checked for what it is before anything changes,
   and a mistake is answered in words. Nothing here reads a disk. */
import type { AgentForm } from '../../../../../../core/platform/service/agent';
import { type Doc, describe } from './describe';
import { readCascading, writeCascading } from '../../disk/disk';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import { functions } from './functions';
import { meta } from './meta';

export const agent: AgentForm<Doc> = {
  name: 'cascading_dependency_graph',
  about:
    'A cascading dependency graph shows how what goes wrong cascades: elements, each a box placed freely (x, y of its top left corner), and dependencies between them; a dependency from one element (the input) to another means the second depends on the first. The graph may run in a circle. Each element is green, yellow or red, worked out by the tool, never set: a critical element is always red; otherwise, with one input red at least, it is red once the share of its inputs that are still healthy (not red) is at most its knockout threshold (25% by default, so red once three quarters of its inputs are red; a lower threshold holds out longer), yellow once that share is at most its warning threshold (where it has one, above the knockout threshold), and green otherwise, so an element without inputs is green unless critical. Red starts at critical elements and cascades along the dependencies. Read a graph before you change it. Name an element by its id where you can.',
  read: source => {
    const read = readCascading(source);
    if ('error' in read) {
      throw new Error(read.error);
    }
    return read;
  },
  write: doc => writeCascading(doc.identity, doc.graph),
  describe,
  functions: withMeta(functions, meta),
};
