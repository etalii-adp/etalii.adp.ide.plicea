/* The file of an ontology model, which holds its document in YAML, or in JSON where it holds that; what it is, its
   level says. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import { emptyOntology, type OntologyDocument } from '../document';

export const form = yamlForm<OntologyDocument>({ identified: false, empty: emptyOntology, json: 'kept' });
