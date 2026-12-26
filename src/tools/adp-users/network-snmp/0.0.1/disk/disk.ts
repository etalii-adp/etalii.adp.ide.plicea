/* The file of SNMP Devices: one `<name>.adp` in YAML that says what the document is and holds it, a device, a watched
   value and a setting to a line. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import { emptyDocument, type SnmpDocument } from '../document';

export const form = yamlForm<SnmpDocument>({ identified: true, empty: emptyDocument });
