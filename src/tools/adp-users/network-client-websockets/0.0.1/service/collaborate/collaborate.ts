/* How a WebSocket client is shared by a collaboration (spec 102): each request and each variable an object of its own. */
import { sharingOf } from '../../../../../libraries/library-network-client/0.0.1/public';
import { form as disk } from '../../disk/disk';
import { protocol } from '../../format/protocol';

export const form = sharingOf(protocol, disk.text);
