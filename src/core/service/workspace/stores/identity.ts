/* Identity, as the program answers it: the accounts of this computer, signing in with an email and a password, and a
   person's settings that belong to no project (research R17). Nothing of it reaches a repository. */
import { settingsNow } from '../../../platform/formerly';
import type { MessageInitShape } from '@bufbuild/protobuf';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { Refused } from '../../../storage/backend';
import type { Call } from '../../calls/core';
import {
  Identity,
  IdentityChangesSchema,
  Way,
  type Settings,
  type SignedInSchema,
} from '../../../storage/gen/adp/storage/v1/identity_pb';
import type { Account } from '../accounts';
import { readKept, writeKept } from '../system';
import { initialsOf } from '../../../storage/text';
import { accountOf, codeChecked, type Workspace } from './shared';
import { turnFor, type Collaborating } from '../deployment';

type Kept = MessageInitShape<typeof IdentityChangesSchema>['settings'];

const userOf = (account: Account): { id: string; name: string; email: string; initials: string } => ({
  id: account.id,
  name: account.name,
  email: account.email,
  initials: initialsOf(account.name),
});

/* Serves Identity. creates is false for the administration portal, whose one account the set-up makes (spec 101). */
/* how a collaboration connects, as a person's settings keep it: strings alone, at most a few of each */
interface KeptCollaborating {
  relays: string[];
  stun: string[];
  turnUrl: string;
  turnUsername: string;
  turnCredential: string;
}
const strings = (list: unknown): string[] =>
  Array.isArray(list) ? list.filter((one): one is string => typeof one === 'string').slice(0, 10) : [];
const text = (value: unknown): string => (typeof value === 'string' ? value : '');
function collaboratingOf(given: unknown): KeptCollaborating {
  const kept = (given ?? {}) as Partial<Record<keyof KeptCollaborating, unknown>>;
  return {
    relays: strings(kept.relays),
    stun: strings(kept.stun),
    turnUrl: text(kept.turnUrl),
    turnUsername: text(kept.turnUsername),
    turnCredential: text(kept.turnCredential),
  };
}
/* what the deployment says collaborations connect through, for one person: a TURN credential of their own where the
   deployment shares a secret with its TURN server */
function collaborateDefaults(collaborate: Collaborating, who: string) {
  const turn = turnFor(collaborate.turn, who);
  return {
    relays: [...collaborate.relays],
    stun: [...collaborate.stun],
    turnUrl: turn?.url ?? '',
    turnUsername: turn?.username ?? '',
    turnCredential: turn?.credential ?? '',
  };
}
const collaborateEmpty = (kept: KeptCollaborating): boolean =>
  !kept.relays.length && !kept.stun.length && !kept.turnUrl;
/* the person's own level of the settings of the Settings dialog, as a file or a request has it: the keys with a text
   each, and nothing else */
const valuesOf = (kept: unknown): Record<string, string> =>
  kept && typeof kept === 'object'
    ? settingsNow(
        Object.fromEntries(
          Object.entries(kept).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
        ),
      )
    : {};

/* the values of the person's own level of the Settings dialog, as kept for an account: what a part of the program
   that is no page reads of them (the author of the online version's commits, etalii.adp spec 105 FR-012) */
export async function ownValues(workspace: Workspace, account: Account): Promise<Record<string, string>> {
  if (workspace.users) {
    return valuesOf(((await workspace.users.settingsOf(account)) as Partial<Settings> | null)?.values);
  }
  const text = await readKept(join(workspace.folders.settings, 'accounts', account.id, 'settings.yaml'));
  return valuesOf(text ? (parse(text) as Partial<Settings> | null)?.values : undefined);
}

/* Has the workspace's server answer the calls of Identity: sign in and out, accounts and their own settings. */
export function serveIdentity(workspace: Workspace, creates = true): void {
  const { server, accounts, startCode, clock } = workspace;
  let revision = 0;
  const file = (account: Account): string => join(workspace.folders.settings, 'accounts', account.id, 'settings.yaml');
  /* with a data folder the settings are in the user's .adp there (spec 101, FR-014); without one, where they were */
  const settingsOf = async (account: Account): Promise<Kept> => {
    const text = workspace.users ? null : await readKept(file(account));
    const kept = (
      workspace.users ? await workspace.users.settingsOf(account) : text ? parse(text) : null
    ) as Partial<Settings> | null;
    return {
      theme: kept?.theme === 'dark' || kept?.theme === 'light' ? kept.theme : '',
      fontSize: typeof kept?.fontSize === 'string' ? kept.fontSize : '',
      density: typeof kept?.density === 'string' ? kept.density : '',
      animation: typeof kept?.animation === 'boolean' ? kept.animation : undefined,
      update: kept?.update === 'merge' || kept?.update === 'rebase' ? kept.update : '',
      pushRejected: kept?.pushRejected === 'merge' || kept?.pushRejected === 'rebase' ? kept.pushRejected : '',
      ...(kept?.collaborate ? { collaborate: collaboratingOf(kept.collaborate) } : {}),
      values: valuesOf(kept?.values),
    };
  };

  const withCode = codeChecked(startCode, clock);
  /* ends what an account is signed in with, on every connection, and tells each of them but the one that asked for
     it, which knows */
  const end = (account: Account, call: Call): void => {
    server.emit('Identity', '', ++revision, call, IdentityChangesSchema, connection => {
      if (connection.account !== account.id) {
        return null;
      }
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
    if (call.connection) {
      call.connection.account = account.id;
    }
    await workspace.users?.signedIn(account);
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
      /* how collaborations connect is told to who is signed in alone: a TURN credential is not for anybody who reaches
         the program (the second architecture review, recommendation 3) */
      ...(workspace.collaborate && account
        ? { collaborateDefaults: collaborateDefaults(workspace.collaborate, account.id) }
        : {}),
      sharedView: workspace.sharedView ?? '',
      inBrowser: !!workspace.inBrowser,
    };
  });
  workspace.signedOut = account => {
    end(account, { id: '', user: '' });
  };
  /* what the users' files say now is the accounts' before anybody is checked: who was locked out since is signed
     out in every window */
  const inLine = async (call: Call): Promise<void> => {
    for (const account of (await workspace.users?.sync()) ?? []) {
      end(account, call);
    }
  };
  server.on(
    Identity.method.signIn,
    async (request, call) => {
      await inLine(call);
      return signIn(await accounts.check(request.email, request.password), request.keep, call);
    },
    true,
  );
  server.on(
    Identity.method.createAccount,
    async (request, call) => {
      if (!creates) {
        throw new Refused('not-offered', 'The administrator of this portal is made when it is set up.');
      }
      /* in the online version anybody makes an account in their own browser, which no start code could guard (R12) */
      if (!workspace.inBrowser) {
        await withCode(request.startCode);
      }
      await inLine(call);
      const account =
        (await workspace.inBrowser?.adopts?.(request.name, request.email, request.password)) ??
        (await accounts.create(request.name, request.email, request.password));
      await workspace.users?.created(account);
      return signIn(account, request.keep, call);
    },
    true,
  );
  server.on(
    Identity.method.resetPassword,
    async (request, call) => {
      if (workspace.inBrowser) {
        throw new Refused(
          'not-offered',
          'Accounts of the online version are kept in this browser only: a password cannot be reset.',
        );
      }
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
      /* one sign-in less of the user is open: the administrator's windows are told */
      workspace.users?.changed();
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
      collaborate,
      values = {},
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
      /* how a collaboration connects, where the person set anything (spec 102, R11) */
      ...(collaborate && !collaborateEmpty(collaboratingOf(collaborate))
        ? { collaborate: collaboratingOf(collaborate) }
        : {}),
      /* the person's own level of the settings of the Settings dialog, where the person set anything */
      ...(Object.keys(valuesOf(values)).length ? { values: valuesOf(values) } : {}),
    };
    if (workspace.users) {
      await workspace.users.setSettings(account, kept);
    } else {
      await writeKept(file(account), stringify(kept));
    }
    server.emit('Identity', '', ++revision, call, IdentityChangesSchema, connection =>
      connection.account === account.id ? { settings: kept } : null,
    );
    return {};
  });
}
