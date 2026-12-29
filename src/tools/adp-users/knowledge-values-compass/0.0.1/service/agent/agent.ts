/* What the values compass offers the agent a person set (src/core/platform/service/agent.ts): the compass in words, with
   where each value stands, what is still to be asked and what contradicts itself, and the functions that add, change
   and take away values, answer comparisons and say what living by a value looks like, as a person does. A value is
   named by its id, or by its name where no other has that name; a comparison by its two values. Every argument is
   checked before anything changes, and a mistake is answered in words. Nothing here reads a disk. */
import { type Doc, describe } from './describe';
import type { AgentForm } from '../../../../../../core/platform/service/agent';
import { form } from '../../disk/disk';
import { newEmptyFile } from '../../disk/starter';
import { isCompassDocument } from '../collaborate/objects';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import { functions } from './functions';
import { meta } from './meta';

export const agent: AgentForm<Doc> = {
  name: 'values_compass',
  about:
    'A values compass helps somebody find out what matters most to them. Its values are compared two by two: which one matters more, and on the scale "degrees" also whether by much. The tool works out where each value stands from the answers, draws the most valued nearest the middle, and finds contradictions (A over B, B over C, yet C over A); none of that can be set. A contradiction is no mistake to repair for the person: it is a question to ask them. The most valued are then thought through as virtues, after Aristotle: what there is where there is too little of it, where there is too much, in which situation it is lived by, and an example. Read a compass before you change it. The answers are the person\'s own: ask the questions next_comparisons gives one at a time and record only what the person said; never answer, rank or resolve a contradiction for them. You may suggest values and what too little or too much of one could be.',
  read: source => {
    const doc: unknown = source.trim() ? form.text.read(source) : newEmptyFile();
    if (!isCompassDocument(doc)) {
      throw new Error('A values compass has values and the comparisons between them.');
    }
    return doc;
  },
  write: form.text.write,
  describe,
  functions: withMeta(functions, meta),
};
