/* Identity: the workspace, who is signed in, the ways to sign in, and a person's settings that belong to no project. */
import { ignored } from '../../log';
import { fromBinary } from '@bufbuild/protobuf';
import { Refused } from '../backend';
import {
  Identity,
  IdentityChangesSchema,
  Way,
  type Collaborating,
  type Settings,
  type SignedIn,
} from '../gen/adp/storage/v1/identity_pb';
import type { Link } from '../link';
import { personal, type Personal } from '../local';
import { session } from '../local/session-kept';
import type { UserInfo } from '../views';

/* a way to sign in, as a page asks for it */
export type WayName = 'password' | 'single-sign-on' | 'git-provider';
const WAYS: Record<number, WayName> = {
  [Way.PASSWORD]: 'password',
  [Way.SINGLE_SIGN_ON]: 'single-sign-on',
  [Way.GIT_PROVIDER]: 'git-provider',
};

/* a person's settings as the browser keeps them, and as the contract has them */
const personalOf = (settings: Settings): Personal => ({
  theme: settings.theme === 'dark' || settings.theme === 'light' ? settings.theme : null,
  ...(settings.fontSize ? { '--fs': settings.fontSize } : {}),
  ...(settings.density ? { '--row': settings.density } : {}),
  ...(settings.animation === undefined ? {} : { anim: settings.animation }),
  ...(settings.update === 'merge' || settings.update === 'rebase' ? { update: settings.update } : {}),
  ...(settings.pushRejected === 'merge' || settings.pushRejected === 'rebase'
    ? { pushRejected: settings.pushRejected }
    : {}),
  ...(settings.collaborate ? { collaborate: collaborateOf(settings.collaborate) } : {}),
  ...(Object.keys(settings.values).length ? { values: { ...settings.values } } : {}),
});
/* how a collaboration connects, as the contract has it and as a page uses it */
export const collaborateOf = (kept: Collaborating): NonNullable<Personal['collaborate']> => ({
  relays: [...kept.relays],
  stun: [...kept.stun],
  ...(kept.turnUrl
    ? { turn: { url: kept.turnUrl, username: kept.turnUsername, credential: kept.turnCredential } }
    : {}),
});
const collaboratingOf = (kept: NonNullable<Personal['collaborate']>) => ({
  relays: kept.relays ?? [],
  stun: kept.stun ?? [],
  turnUrl: kept.turn?.url ?? '',
  turnUsername: kept.turn?.username ?? '',
  turnCredential: kept.turn?.credential ?? '',
});
const settingsOf = (
  kept: Personal,
): {
  theme: string;
  fontSize: string;
  density: string;
  animation?: boolean;
  update: string;
  pushRejected: string;
  collaborate?: ReturnType<typeof collaboratingOf>;
  values: Record<string, string>;
} => ({
  theme: kept.theme ?? '',
  fontSize: kept['--fs'] ?? '',
  density: kept['--row'] ?? '',
  ...(kept.anim === undefined ? {} : { animation: kept.anim }),
  update: kept.update ?? '',
  pushRejected: kept.pushRejected ?? '',
  ...(kept.collaborate ? { collaborate: collaboratingOf(kept.collaborate) } : {}),
  values: { ...kept.values },
});

/* Who is signed in, in which workspace, and the ways the storage offers to sign in. */
export class IdentityStore {
  workspace = '';
  user: UserInfo = { id: '', name: '', email: '', initials: '' };
  signedIn = false;
  providers: readonly string[] = [];
  /* the ways to sign in the storage offers */
  ways: readonly WayName[] = [];
  /* whether an account was made yet, where the storage has accounts of its own */
  accounts = true;
  /* true where the workspace is the computer itself: its name shows and cannot be changed, and accounts are made on
     the sign-in page */
  fixedWorkspace = false;
  /* true where the accounts are kept in this browser only, the online version's (etalii.adp spec 105, amendment 1): an account
     is made without a start code, and a password is not reset */
  inBrowser = false;
  /* how a collaboration connects where the person set nothing, and the shared view its links open, where the
     storage's deployment says so (spec 102, R11) */
  collaborateDefaults: Personal['collaborate'] = undefined;
  sharedView = '';
  /* whether the storage keeps the person's settings; where it does not, the browser's copy is the only one */
  private keepsSettings = false;
  /* how many changes of the settings were sent; only the answer to the last one says that nothing is left unsent */
  private sent = 0;
  /* true while the last of them is not answered yet, and what the storage told of the settings since */
  private waiting = false;
  private told: Settings | undefined;

  private readonly link: Link;

  constructor(link: Link) {
    this.link = link;

    /* a sign-in that ended in another window ends here, and settings that were changed there are the ones here */
    link.listen(
      'Identity',
      '',
      event => {
        const changes = fromBinary(IdentityChangesSchema, event.changes);
        if (this.waiting) {
          this.told = changes.settings ?? this.told;
        } else {
          this.took(changes.settings);
        }
        if (changes.signedOut) {
          this.signedIn = false;
          session.end();
        }
      },
      () => this.load().catch(ignored('storage/stores/identity')),
      true,
    );
    /* a setting the person changes is kept by the storage, where somebody is signed in to one that keeps them */
    personal.onSet(kept => {
      if (this.signedIn && this.keepsSettings) {
        this.send(kept);
      }
    });
  }

  async load(): Promise<void> {
    const i = await this.link.call(Identity.method.read, {});
    this.workspace = i.workspace;
    this.signedIn = i.signedIn;
    this.providers = i.providers;
    this.ways = i.ways.map(way => WAYS[way]).filter(Boolean);
    this.accounts = i.accounts;
    this.fixedWorkspace = i.fixedWorkspace;
    this.inBrowser = i.inBrowser;
    this.collaborateDefaults = i.collaborateDefaults ? collaborateOf(i.collaborateDefaults) : undefined;
    this.sharedView = i.sharedView;
    if (i.user) {
      this.user = { id: i.user.id, name: i.user.name, email: i.user.email, initials: i.user.initials };
    }
    this.took(i.settings, true);
    /* a token the storage no longer takes is dropped, and a page that needs a sign-in shows the sign-in page */
    if (i.fixedWorkspace && !i.signedIn && session.get()) {
      session.end();
    }
  }
  /* each of them signs in, or is refused with the reason */
  async signIn(workspace: string, email: string, password: string, keep: boolean): Promise<void> {
    this.signed(await this.link.call(Identity.method.signIn, { workspace, email, password, keep }), keep);
  }
  async singleSignOn(workspace: string): Promise<void> {
    this.signed(await this.link.call(Identity.method.singleSignOn, { workspace }), false);
  }
  async providerSignIn(workspace: string, provider: string): Promise<void> {
    this.signed(await this.link.call(Identity.method.providerSignIn, { workspace, provider }), false);
  }
  /* makes an account with the code only the person at the computer reads, and signs it in */
  async createAccount(name: string, email: string, password: string, startCode: string, keep: boolean): Promise<void> {
    this.signed(await this.link.call(Identity.method.createAccount, { name, email, password, startCode, keep }), keep);
  }
  /* sets a new password with that code; whoever was signed in with the old one no longer is */
  async resetPassword(email: string, startCode: string, password: string): Promise<void> {
    await this.link.call(Identity.method.resetPassword, { email, startCode, password });
  }
  async signOut(): Promise<void> {
    try {
      await this.link.call(Identity.method.signOut, {});
    } catch (error) {
      /* nobody was signed in over this connection any more: that is what was asked for */
      if (!(error instanceof Refused) || error.code !== 'signed-out') {
        throw error;
      }
    }
    this.signedIn = false;
    personal.sending(false);
    session.clear();
  }

  private signed(answer: SignedIn, keep: boolean): void {
    this.signedIn = true;
    if (answer.user) {
      this.user = {
        id: answer.user.id,
        name: answer.user.name,
        email: answer.user.email,
        initials: answer.user.initials,
      };
    }
    if (answer.session) {
      session.set(answer.session, keep);
    }
    this.took(answer.settings);
  }
  /* The settings the storage keeps take the place of the browser's copy. On the page's first reading they do not where
     a change made on a page before it never reached the storage: that one is sent again. */
  private took(settings: Settings | undefined, first = false): void {
    if (!settings) {
      return;
    }
    this.keepsSettings = true;
    if (first && this.signedIn && personal.unsent()) {
      this.send(personal.get());
      return;
    }
    if (first) {
      personal.sending(false);
    }
    personal.take(personalOf(settings));
  }
  /* Asks the storage to keep the settings; until it has, the browser's copy is the one that counts. What the storage
     tells of meanwhile may be a change this page made before its last one, which would be undone for a moment: a theme
     chosen right after another went back to the first. A change is told before the answer to it, so what was told last
     is what the storage holds when the last change is answered, and is taken then. */
  private send(kept: Personal): void {
    const one = ++this.sent;
    this.waiting = true;
    personal.sending(true);
    void this.link
      .call(Identity.method.setSettings, { settings: settingsOf(kept) })
      .then(() => {
        if (one === this.sent) {
          personal.sending(false);
          this.waiting = false;
          this.took(this.told);
        }
      })
      .catch(ignored('storage/stores/identity'))
      .finally(() => {
        if (one === this.sent) {
          this.waiting = false;
          this.told = undefined;
        }
      });
  }
}
