/* What an ontology model offers the agent a person set (src/core/platform/service/agent.ts): its entity types with
   their attributes and how they relate, and the functions that change them. */
import type { AgentForm } from '../../../../../../core/platform/service/agent';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import { form as file } from '../../disk/disk';
import type { OntologyDocument } from '../../document';
import { describe } from './describe';
import { functions } from './functions';
import { META } from './meta';

export const agent: AgentForm<OntologyDocument> = {
  name: 'ontology',
  about:
    'An ontology model is a diagram of the types of things in a domain, each with its attributes, and how they relate.',
  read: source => file.text.read(source) as OntologyDocument,
  write: (document, was) => file.text.write(document, was),
  describe,
  functions: withMeta(functions, META),
};
