/* How SNMP Devices is shared by a collaboration (spec 102): each device, watched value and setting an object of its own. */
import { form as disk } from '../../disk/disk';
import { sharingOf } from '../../format/sharing';

export const form = sharingOf(disk.text);
