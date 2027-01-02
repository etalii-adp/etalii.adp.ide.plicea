/* What the socio-technical configuration offers the agent a person set (src/core/platform/service/agent.ts): the
   configuration in words, with what the topics share, and the functions that add, change, move, merge and take away
   its parts, as a person does them on the canvas; and one that answers what is shared and changes nothing. A part is
   named by its id, or by its name where no other has that name. Every argument is checked before anything changes,
   and a mistake is answered in words. Nothing here reads a disk. */
import type { AgentForm } from '../../../../../../core/platform/service/agent';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import { form } from '../../disk/disk';
import { newEmptyFile } from '../../disk/starter';
import { isConfigDocument } from '../collaborate/objects';
import { type Doc, describe } from './describe';
import { functions } from './functions';
import { meta } from './meta';

/* what the agent knows of the tool before it reads a document: what it is, when it helps, and how it is filled */
const ABOUT = [
  'A socio-technical configuration shows what a technology, a service or a practice needs around it to work: no technology works by itself, it rests on infrastructure, money, skills, habits, rules and what people find normal. The method is from constructive technology assessment (CTA).',
  'What it is called: with ONE topic the diagram is a "socio-technical configuration", one wheel, exactly as the CTA toolbox draws it; call it that to the person. With several topics it is the same method for each, side by side, and what it adds is what the topics SHARE. A configuration with one topic is complete and useful: do not add topics only to fill it.',
  'How it is built: every topic is a wheel. All wheels have the same rings, from the middle outward, and a ring can be cut into segments. A new configuration starts with the rings of the CTA template: "Infrastructure" in the middle; "Aspects", cut into Artifact, Finance, Distribution, Maintenance, User practices, Disposal, Supply and Production; "Rules and regulations"; "Cultural and ethical norms and meanings"; and "Changes in the wider world" (climate, ageing, scarcity, geopolitics). The inner rings are technical and material, the outer ones social. Rings and segments can be renamed, added, moved and removed, and a change to them changes every wheel.',
  'An element is one thing a topic rests on, in one segment or ring, with a state: present (in place), needed (has to be there and is not yet) or strained (there, but under strain or challenged by the new technology). An element lists every topic that rests on it. An element of two or more topics is what those topics share: the diagram draws one bridge between every two wheels, with the number of elements they share. Two elements that are not the same thing and still ask the same of people are marked alike (mark_alike); two that are the same thing under two names are merged (merge_elements).',
  'When to use it: when somebody asks what an innovation needs to succeed, why it does not take off, what it will disturb, or who and what has to change with it; when several technologies, projects or policies compete for the same installers, cables, budgets, rules or trust; to prepare a workshop, an assessment or a plan of what to arrange first; and to compare a new system with the one it replaces. It is not for a sequence of events (use a timeline or a path dependency graph), for cause and effect that loops (a causal loop diagram), or for who wants what (a tension graph).',
  'How to fill it, in the three steps of the method. 1: map, per topic, what must be in place for it to work, ring by ring and segment by segment; ask of every segment "what does this topic need here?" and leave a segment empty where the answer is nothing. 2: compare with the system that is there: mark what exists as present, what is missing as needed, and what the topic challenges or overloads as strained. 3: look at the outer ring: which changes in the wider world push on which elements. Then look across the wheels: the same thing under two names is one element with both topics.',
  'Rules of thumb: read the configuration before you change it. Before you add an element, check whether it is there already under another name, and share it (change_element with add_topics) rather than add a second; shared elements are the point of more than one wheel. Keep names short, a few words, and put the explanation and the source in the note. Give an element only the topics that really rest on it. Say which states are your estimate. To fill a configuration from what you read or were told, use import_configuration in one call. Use find_shared to answer what topics have in common, and point out elements that many topics lean on and that are needed or strained: those are where one measure helps several topics, or where one shortage stalls them all.',
  'A person can link a topic, a ring, a segment and an element with an item of another document in Plicea (link_items, find_items), as an element with a requirement, a risk or a step of a plan; the linked parts then keep one name.',
].join(' ');

export const agent: AgentForm<Doc> = {
  name: 'socio_technical_configuration',
  about: ABOUT,
  read: source => {
    const doc: unknown = source.trim() ? form.text.read(source) : newEmptyFile();
    if (!isConfigDocument(doc)) {
      throw new Error('A socio-technical configuration has rings, segments, topics, elements and what is alike.');
    }
    return doc;
  },
  write: form.text.write,
  describe,
  functions: withMeta(functions, meta),
};
