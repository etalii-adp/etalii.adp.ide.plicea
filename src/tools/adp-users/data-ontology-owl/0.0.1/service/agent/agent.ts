/* What an OWL ontology offers the agent a person set (src/core/platform/service/agent.ts): the ontology in words, its
   header, its classes as a hierarchy, its properties with their domains, ranges and characteristics, and its
   individuals with their types and assertions, and the functions that change it as the designer does (model/edit.ts):
   entities added, renamed and taken away, annotations, parents, relations, restrictions, characteristics and
   assertions. An entity is named by its IRI, its prefixed name, its local name or its label. Each argument is held to
   its type before a function runs; what only the ontology can say, as whether a class is there, is said in an Error. */
import { DECLARES, SORTS, SORT_NAMES, ontologyOfText } from '../../format/owl';
import type { AgentForm } from '../../../../../../core/platform/service/agent';
import { type Doc, describe } from './describe';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import { functions } from './functions';
import { meta } from './meta';

/* the declaration of each sort, so that the agent is told how an entity is declared */
const DECLARED = SORTS.map(
  sort =>
    `${SORT_NAMES[sort][0].toLowerCase()} (${DECLARES[sort].replace(/^.*[#/]/, 'owl:').replace('owl:Datatype', 'rdfs:Datatype')})`,
).join(', ');

export const agent: AgentForm<Doc> = {
  name: 'owl_ontology',
  about: `An OWL ontology is a .ttl file of Turtle that holds one ontology of OWL 2, as Protégé edits one: its entities, each a ${DECLARED}, with annotations (labels, comments), superclasses and class expressions, property domains, ranges and characteristics, and individuals with their types and property assertions. Entities are named by IRI, prefixed name, local name or label. Change it with these functions rather than by rewriting its text: only the statements a function changes are written again.`,
  read: source => source,
  write: doc => doc,
  unread: doc => ontologyOfText(doc).turtle.fault?.message,
  describe,
  functions: withMeta(functions, meta),
};
