/* The file of a release pipeline, which holds its document in YAML, or in JSON where it holds that; what it is, its level says. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import { emptyFlow, type FlowDocument } from '../../../../base/library-designers/0.0.1/disk/public';

export const form = yamlForm<FlowDocument>({ identified: false, empty: emptyFlow, json: 'kept' });
