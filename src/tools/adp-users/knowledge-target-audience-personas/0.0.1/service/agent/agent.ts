/* What the target audience personas diagram offers the agent a person set (src/core/platform/service/agent.ts): the
   diagram in words, and the functions that add, change, describe and take away its parts, as a person does them on the
   canvas and in the panel of descriptions. A topic and a persona are named by their id, or by their name where no other
   has that name; an opinion by its id, its name, or the persona and the topic it joins. Every argument is checked before
   anything changes, and a mistake is answered in words. Nothing here reads a disk. */
import type { AgentForm } from '../../../../../../core/platform/service/agent';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import { form } from '../../disk/disk';
import { newEmptyFile } from '../../disk/starter';
import { isPersonas } from '../collaborate/objects';
import { type Doc, describe } from './describe';
import { functions } from './functions';
import { meta } from './meta';

export const agent: AgentForm<Doc> = {
  name: 'target_audience_personas_diagram',
  about:
    'A target audience personas diagram models who something is for and what each of them thinks of it. A topic is what they have an opinion on: an application, a feature of one, a product, a policy, or something that concerns society. A persona stands for one group of people of the target audience, drawn as one imagined person. An opinion joins one persona with one topic: what that persona thinks of it, in a few words. It is the most important part, as the same topic is seen differently by each persona. A persona can have no opinion at all, and one on a topic at most; two topics are never joined, and neither are two personas. Topics, personas and opinions are each described by entries, such as Goals and Frustrations of personas, What it is for of topics, Why of opinions. Every persona has the same entries, as every topic and every opinion has those of its sort, so that they can be compared: an entry that is added is there for all of that sort, and one that is removed is gone for all of them, with what was written under it. Use this diagram when people ask who something is for, who is for or against it and why, what different groups need, or how a message, a feature or a policy lands with each. Do not use it for a process, for causes and effects, for conflicting wishes of named parties that have to be settled (that is a tension graph), or for how people are organized. How to build one: read it first; agree on the topics, one to three of them; choose three to six personas that really differ in what they want, as one for everybody says nothing; choose only the entries the person needs for what they want to decide, three to five for each sort; give each persona an opinion on a topic only where it has one; then describe each. Name a persona by a role or a situation ("Commuter in a hurry"), not by age, gender, origin or other traits that say nothing of the topic, and avoid stereotypes. What you know from a source, say so; what you made up is an assumption: say that to the person, and where it matters write it in the description. Never present an invented opinion as what people think. Colors can show what kind of opinion it is, as green for in favor and red for against: use one color for one meaning, and tell the person which.',
  read: source => {
    const doc: unknown = source.trim() ? form.text.read(source) : newEmptyFile();
    if (!isPersonas(doc)) {
      throw new Error('A target audience personas diagram has topics, personas, opinions, aspects and texts.');
    }
    return doc;
  },
  write: form.text.write,
  describe,
  functions: withMeta(functions, meta),
};
