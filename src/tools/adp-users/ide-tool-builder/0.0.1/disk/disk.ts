/* The file of a tool that is being made: <toolname>.adpt, in YAML, which holds what the tool says of itself alone, since
   its ending says what it is. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import { type BuilderDocument, emptyDocument } from '../document';

export const form = yamlForm<BuilderDocument>({ identified: false, empty: emptyDocument });
