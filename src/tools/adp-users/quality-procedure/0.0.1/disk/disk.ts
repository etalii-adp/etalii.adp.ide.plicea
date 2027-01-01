/* The file of a validation procedure, which holds its document in YAML, or in JSON where it holds that; what it is, its level says. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import { emptyCheck, type CheckDocument } from '../../../../base/library-designers/0.0.1/disk/public';

export const form = yamlForm<CheckDocument>({ identified: false, empty: emptyCheck, json: 'kept' });
