/* The file of a theme, which holds its document in JSON, as its name says; what it is, its level says. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import { emptyForm, type FormDocument } from '../../../../base/library-designers/0.0.1/disk/public';

export const form = yamlForm<FormDocument>({ identified: false, empty: emptyForm, json: 'only' });
