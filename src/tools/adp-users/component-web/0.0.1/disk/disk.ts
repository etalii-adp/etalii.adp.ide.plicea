/* The file of a component, which holds its document in YAML, or in JSON where it holds that; what it is, its level says. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import { emptyForm, type FormDocument } from '../../../../base/library-designers/0.0.1/disk/public';

export const form = yamlForm<FormDocument>({ identified: false, empty: emptyForm, json: 'kept' });
