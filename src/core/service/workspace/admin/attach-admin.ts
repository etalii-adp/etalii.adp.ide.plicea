/* Answers the calls of the administration on a connection. */
import { type AdminPortal, WITHOUT_SIGN_IN } from './service';
import type { Socket } from '../../backends/common/wire/socket';
import { serveOn } from '../../backends/common/wire/service';
import { signedOut } from '../stores/shared';

/* serves a page of the administration portal over its connection */
export function attachAdmin(portal: AdminPortal, socket: Socket): void {
  const { accounts } = portal.setUp;
  serveOn(portal.server, socket, {
    peer: 'adp-workspace-admin',
    greeted: (hello, connection) => {
      connection.account = accounts.who(hello.session)?.id ?? '';
    },
    allow: (method, connection) => {
      if (!WITHOUT_SIGN_IN.has(method) && !accounts.byId(connection.account)) {
        throw signedOut();
      }
    },
  });
}
