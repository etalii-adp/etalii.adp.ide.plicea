/* What is wrong in the file of SNMP Devices, checked on the service whenever the file changes: what keeps a device from
   being asked, a setting from being made or a value from being watched, and a community that is written in the file. */
import type { FindingChecks } from '../../../../../../core/platform/service/statement';
import { isSnmpDocument } from '../../document';
import { findingsOf } from '../../format/findings';

export const checks: FindingChecks = ({ document }) => (isSnmpDocument(document) ? findingsOf(document) : []);
