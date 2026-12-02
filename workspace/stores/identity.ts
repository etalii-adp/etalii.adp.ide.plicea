/* Identity, as the program answers it: the accounts of this computer, signing in with an email and a password, and a
   person's settings that belong to no project (research R17). Nothing of it reaches a repository. */
import type { MessageInitShape } from '@bufbuild/protobuf';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { Refused } from '../../src/storage/backend';
import type { Call } from '../../src/storage/backends/common/server/core';
import {
  Identity,
  IdentityChangesSchema,
  Way,
  type Settings,
  type SignedInSchema,
} from '../../src/storage/gen/adp/storage/v1/identity_pb';
import type { Account } from '../accounts';
import { readKept, writeKept } from '../system';
import { initialsOf } from '../../src/storage/text';
import { accountOf, type Workspace } from './shared';

type Kept = MessageInitShape<typeof IdentityChangesSchema>['settings'];

const userOf = (account: Account): { id: string; name: string; email: string; initials: string } => ({
  id: account.id,
  name: account.name,
  email: account.email,
  initials: initialsOf(account.name),
});

/* after a wrong start code the next one waits, as a wrong password does */
const FIRST_WAIT_MS = 500;
const LONGEST_WAIT_MS = 30_000;

export function serveIdentity(workspace: Workspace): void {
  const { server, accounts, startCode, clock } = workspace;
  let revision = 0;
  const file = (account: Account): string => join(workspace.folders.settings, 'accounts', account.id, 'settings.yaml');
  const settingsOf = async (account: Account): Promise<Kept> => {
    const text = await readKept(file(account));
    const kept = (text ? parse(text) : null) as Partial<Settings> | null;
    return {
      theme: kept?.theme === 'dark' || kept?.theme === 'light' ? kept.theme : '',
      fontSize: typeof kept?.fontSize === 'string' ? kept.fontSize : '',
      density: typeof kept?.density === 'string' ? kept.density : '',
      animation: typeof kept?.animation === 'boolean' ? kept.animation : undefined,
      update: kept?.update === 'merge' || kept?.update === 'rebase' ? kept.update : '',
      pushRejected: kept?.pushRejected === 'merge' || kept?.pushRejected === 'rebase' ? kept.pushRejected : '',
    };
  };

  /* the code that only the person at the computer reads, asked for where an account is made or a password is set */
  let wrongCodes = 0;
  let coding: Promise<unknown> = Promise.resolve();
  const withCode = (given: string): Promise<void> => {
    const checked = coding.then(async () => {
      if (wrongCodes) await clock.wait(Math.min(FIRST_WAIT_MS * 2 ** (wrongCodes - 1), LONGEST_WAIT_MS));
      if (startCode.matches(given)) {
        wrongCodes = 0;
        return;
      }
      wrongCodes++;
      throw new Refused(
        'start-code',
        'The start code is not right. It is in the output of the program that was started on this computer.',
      );
    });
    coding = checked.catch(() => undefined);
    return checked;
  };
  /* ends what an account is signed in with, on every connection, and tells each of them but the one that asked for
     it, which knows */
  const end = (account: Account, call: Call): void => {
    server.emit('Identity', '', ++revision, call, IdentityChangesSchema, connection => {
      if (connection.account !== account.id) return null;
      connection.account = '';
      return connection === call.connection ? null : { signedOut: true };
    });
  };
  const signIn = async (
    account: Account,
    keep: boolean,
    call: Call,
  ): Promise<MessageInitShape<typeof SignedInSchema>> => {
    const session = await accounts.signIn(account, keep);
    if (call.connection) call.connection.account = account.id;
    return { user: userOf(account), session, settings: await settingsOf(account) };
  };

  server.on(Identity.method.read, async (_request, call) => {
    const account = accounts.byId(call.connection?.account ?? '');
    return {
      workspace: workspace.name,
      user: account ? userOf(account) : undefined,
      signedIn: !!account,
      providers: [],
      ways: [Way.PASSWORD],
      accounts: accounts.any,
      fixedWorkspace: true,
      settings: account ? await settingsOf(account) : undefined,
    };
  });
  server.on(
    Identity.method.signIn,
    async (request, call) => signIn(await accounts.check(request.email, request.password), request.keep, call),
    true,
  );
  server.on(
    Identity.method.createAccount,
    async (request, call) => {
      await withCode(request.startCode);
      return signIn(await accounts.create(request.name, request.email, request.password), request.keep, call);
    },
    true,
  );
  server.on(
    Identity.method.resetPassword,
    async (request, call) => {
      await withCode(request.startCode);
      end(await accounts.setPassword(request.email, request.password), call);
      return {};
    },
    true,
  );
  /* a way this computer cannot carry out is not offered, and refused where it is asked for all the same (FR-056) */
  const notOffered = (): never => {
    throw new Refused('not-offered', 'On this computer you sign in with your email and password.');
  };
  server.on(Identity.method.singleSignOn, notOffered);
  server.on(Identity.method.providerSignIn, notOffered);
  server.on(Identity.method.signOut, async (_request, call) => {
    const account = accounts.byId(call.connection?.account ?? '');
    if (account) {
      await accounts.signOut(account);
      end(account, call);
    }
    return {};
  });
  server.on(Identity.method.setSettings, async (request, call) => {
    const account = accountOf(workspace, call);
    const {
      theme = '',
      fontSize = '',
      density = '',
      animation,
      update = '',
      pushRejected = '',
    } = request.settings ?? {};
    const kept = {
      theme,
      fontSize,
      density,
      ...(animation === undefined ? {} : { animation }),
      /* how "Update Project" updates without asking; left out where it asks */
      ...(update === 'merge' || update === 'rebase' ? { update } : {}),
      /* how a rejected push updates before it pushes again without asking; left out where it asks */
      ...(pushRejected === 'merge' || pushRejected === 'rebase' ? { pushRejected } : {}),
    };
    await writeKept(file(account), stringify(kept));
    server.emit('Identity', '', ++revision, call, IdentityChangesSchema, connection =>
      connection.account === account.id ? { settings: kept } : null,
    );
    return {};
  });
}
