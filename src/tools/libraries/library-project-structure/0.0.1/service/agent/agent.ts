/* What the canvas of a project's structure offers the agent a person set (src/core/platform/service/agent.ts): the canvas
   in words, and the functions that put types of the source, shapes, design patterns and notes on it, link them, change what each is
   shown as, and take them away, as a person does. An element is named by its id, or by what it is called where no other
   is called so. A type is put on the canvas only where the file that is named declares it, which is read before
   anything changes. What a function is given is checked first, and a mistake is answered in words. */
import type { StructureLanguage } from '../../language';
import type { TextForm } from '../../../../../../core/platform/disk';
import { type Doc, describe } from './describe';
import type { AgentForm } from '../../../../../../core/platform/service/agent';
import { textFormOf } from '../../text';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import { functionsOf } from './functions-of';
import { metaOf } from './meta';

/** What the canvas of a language offers the agent, read and written with the text form of its file. */
export const structureAgent = (language: StructureLanguage, text: TextForm<Doc>): AgentForm<Doc> => ({
  name: language.agent.name,
  about: `The structure of ${language.project} is a canvas that shows how its ${language.name} code fits together: ${language.agent.shows} of the folder it is in and every folder below, each as a box of UML or as another visual, with shapes of UML and flowcharts, design patterns and notes beside them, and arrows between them. It changes no source file. Read the ${language.name} files of the folder to know what they declare before you add it. An arrow leads from one element to another and may be attached to a named anchor of each; an anchor of a design pattern says which role the type at it has. Name an element by its id where you can.`,
  ...textFormOf(text),
  describe,
  functions: withMeta(functionsOf(language), metaOf(language)),
});
