/* What an open document of SNMP devices shows and does, kept while it is open. */
import type { Dialogs, SnmpPage, SnmpShown } from '../page';
import { useSnmpState } from './use-snmp/snmp-state';
import { makeSnmpPage } from './use-snmp/snmp-page';

/** Works out what the page draws of a document of SNMP Devices. */
export function useSnmp(shown: SnmpShown, dialogs: Dialogs): SnmpPage {
  const snmpState = useSnmpState(shown);
  const { page } = makeSnmpPage(shown, dialogs, snmpState);
  return page;
}
