/* The accounts of a computer, and who is signed in (research R17). An account has a name, an email and a password, one
   per email. The password is never kept: what is kept is what scrypt makes of it with a salt of the account's own, with
   the parameters beside it so that they can be raised later. A sign-in is a random token the page holds; kept here is
   only its SHA-256, in memory, and in the data folder for a sign-in that is kept on the computer: the accounts in
   accounts.yaml, the kept sign-ins in sessions.yaml (contracts/workspace-service.md). */
import { ignored } from '../../log';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { Refused } from '../../storage/backend';
import { newShortGuid } from '../../storage/ids';
import { readKept, writeKept } from './system';
import { present } from '../../platform/present';

export interface Account {
  id: string;
  name: string;
  email: string;
  /* what scrypt made of the password, the salt, and scrypt's parameters, each as it is needed to make it again */
  hash: string;
  salt: string;
  cost: number;
  blockSize: number;
  parallel: number;
}
interface SignIn {
  /* the SHA-256 of the token */
  hash: string;
  accountId: string;
  /* when it ends, in milliseconds since 1970, for one that is kept; one that is not ends with the program */
  until: number;
  kept: boolean;
}
/* the time and waiting, so that a test need not wait */
export interface Clock {
  now: () => number;
  wait: (ms: number) => Promise<void>;
}
const CLOCK: Clock = { now: () => Date.now(), wait: ms => new Promise(done => setTimeout(done, ms)) };

/* scrypt as OWASP has it for a password that is typed: 2^17 would be asked of a server, and a sign-in on one's own
   computer is answered in a tenth of a second with 2^15 */
const COST = 2 ** 15;
const BLOCK_SIZE = 8;
const PARALLEL = 1;
const LENGTH = 32;
const KEPT_MS = 30 * 24 * 60 * 60 * 1000;
/* after a wrong try the next answer waits this long, and twice as long after each further one, up to the longest */
const FIRST_WAIT_MS = 500;
const LONGEST_WAIT_MS = 30_000;
/* of how many emails wrong tries are counted; the one tried longest ago is forgotten first */
const TRIED = 1000;

/* one message for a wrong email and a wrong password alike (FR-052) */
const wrong = (): Refused => new Refused('wrong', 'The email or the password is not right.');

const made = (password: string, salt: Buffer, cost: number, blockSize: number, parallel: number): Promise<Buffer> =>
  new Promise((done, failed) => {
    scrypt(
      password.normalize('NFKC'),
      salt,
      LENGTH,
      { N: cost, r: blockSize, p: parallel, maxmem: 256 * cost * blockSize },
      (error, key) => {
        error ? failed(error) : done(key);
      },
    );
  });
const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex');
const same = (a: Buffer, b: Buffer): boolean => a.length === b.length && timingSafeEqual(a, b);
const key = (email: string): string => email.trim().toLowerCase();

/* What an account signs in with: an email for a person of the user portal, and a name for the administrator of the
   administration portal (spec 101, research R4). valid says whether a text is one, and enter what is said where it is
   not. */
export interface SignInName {
  valid: (text: string) => boolean;
  enter: string;
  /* what the name is called where an account has it already, or has not */
  taken: (text: string) => string;
  none: (text: string) => string;
}
export const EMAIL: SignInName = {
  valid: text => /^[^@\s]+@[^@\s]+$/.test(text),
  enter: 'Enter your email address.',
  taken: text => `There is an account for ${text} on this computer already.`,
  none: text => `There is no account for ${text || 'that email'} on this computer.`,
};

/* A code only the person at the computer reads: the program shows it in its own output. It is compared in constant
   time, and without its dashes and in either case, as a person types it. */
export class StartCode {
  readonly text: string;
  constructor(bytes: Buffer = randomBytes(8)) {
    /* letters and digits that are not taken for each other */
    const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const code = [...bytes.subarray(0, 8)].map(byte => letters[byte % letters.length]).join('');
    this.text = code.slice(0, 4) + '-' + code.slice(4);
  }
  matches(given: string): boolean {
    const bare = (text: string): Buffer => Buffer.from(sha256(text.replace(/[\s-]/g, '').toUpperCase()), 'hex');
    return same(bare(given), bare(this.text));
  }
}

/* The accounts of a Plicea program and who is signed in, with the wrong tries of each address held back. */
export class Accounts {
  private accounts: Account[] = [];
  private signIns: SignIn[] = [];
  /* how many wrong tries an email had since its last right one, and the try of it that is under way */
  private readonly tries = new Map<string, number>();
  private readonly trying = new Map<string, Promise<unknown>>();
  private writing: Promise<void> = Promise.resolve();
  /* Why an account does not sign in although its password is right, where something outside says so: the lock-out of
     a user of the data folder (spec 101). It is asked after the password was found right, so that it says nothing to
     who does not know it. */
  refusal: (account: Account) => string | undefined = () => undefined;

  private readonly file: string;
  private readonly sessions: string;
  private readonly clock: Clock;
  private readonly naming: SignInName;
  private readonly cost: number;

  private constructor(file: string, sessions: string, clock: Clock, naming: SignInName, cost: number) {
    this.file = file;
    this.sessions = sessions;
    this.clock = clock;
    this.naming = naming;
    this.cost = cost;
  }

  /* The accounts as the data folder has them. cost is scrypt's for a password that is kept from now on; a test of the
     program hands in a smaller one, so that making an account does not take a tenth of a second of the processor. An
     account is held against the cost it was kept with, so the two never mix. */
  static async open(
    data: string,
    clock: Clock = CLOCK,
    naming: SignInName = EMAIL,
    cost: number = COST,
  ): Promise<Accounts> {
    const accounts = new Accounts(join(data, 'accounts.yaml'), join(data, 'sessions.yaml'), clock, naming, cost);
    const read = async <T>(file: string): Promise<T | null> => {
      const text = await readKept(file);
      return (text ? parse(text) : null) as T | null;
    };
    accounts.accounts = (await read<{ accounts?: Account[] }>(accounts.file))?.accounts ?? [];
    accounts.signIns = ((await read<{ sessions?: Array<Omit<SignIn, 'kept'>> }>(accounts.sessions))?.sessions ?? [])
      .filter(signIn => signIn.until > clock.now())
      .map(signIn => ({ ...signIn, kept: true }));
    return accounts;
  }

  /* whether the computer has an account yet */
  get any(): boolean {
    return this.accounts.length > 0;
  }
  byId(id: string): Account | undefined {
    return this.accounts.find(account => account.id === id);
  }
  /* every account, in the order they were made */
  get all(): readonly Account[] {
    return this.accounts;
  }
  /* Another name or another sign-in name for an account, as the user's file of the data folder has them (spec 101,
     research R3). One that another account has is refused with `taken`, and nothing changes. */
  async change(id: string, to: { name: string; email: string }): Promise<void> {
    const account = this.byId(id);
    const given = { name: to.name.trim(), email: to.email.trim() };
    if (!account || (account.name === given.name && account.email === given.email)) {
      return;
    }
    if (this.accounts.some(other => other !== account && key(other.email) === key(given.email))) {
      throw new Refused('taken', this.naming.taken(given.email));
    }
    this.tries.delete(key(account.email));
    Object.assign(account, given);
    await this.write(this.file);
  }

  async create(name: string, email: string, password: string): Promise<Account> {
    const given = { name: name.trim(), email: email.trim() };
    if (!given.name) {
      throw new Refused('incomplete', 'Enter your name.');
    }
    if (!this.naming.valid(given.email)) {
      throw new Refused('incomplete', this.naming.enter);
    }
    if (!password) {
      throw new Refused('incomplete', 'Enter a password.');
    }
    if (this.accounts.some(account => key(account.email) === key(given.email))) {
      throw new Refused('taken', this.naming.taken(given.email));
    }
    const account: Account = { id: newShortGuid(), ...given, ...(await this.kept(password)) };
    this.accounts.push(account);
    await this.write(this.file);
    return account;
  }

  /* The account an email and a password are of. A try after a wrong one waits first, twice as long each time, and the
     tries of one email are answered one after the other, so that many at once are no faster than one. */
  check(email: string, password: string): Promise<Account> {
    const of = key(email);
    const before = this.trying.get(of) ?? Promise.resolve();
    const tried = before.then(() => this.tried(of, password));
    const settled = tried.catch(ignored('workspace/accounts'));
    this.trying.set(of, settled);
    void settled.then(() => {
      if (this.trying.get(of) === settled) {
        this.trying.delete(of);
      }
    });
    return tried;
  }
  private async tried(of: string, password: string): Promise<Account> {
    const before = this.tries.get(of) ?? 0;
    if (before) {
      await this.clock.wait(Math.min(FIRST_WAIT_MS * 2 ** (before - 1), LONGEST_WAIT_MS));
    }
    const account = this.accounts.find(account => key(account.email) === of);
    /* an email nobody has is answered after the same work as one somebody has */
    const { hash, salt, cost, blockSize, parallel } = account ?? NOBODY;
    const right = same(
      await made(password, Buffer.from(salt, 'hex'), cost, blockSize, parallel),
      Buffer.from(hash, 'hex'),
    );
    if (account && right) {
      this.tries.delete(of);
      const refused = this.refusal(account);
      if (refused) {
        throw new Refused('locked', refused);
      }
      return account;
    }
    this.tries.delete(of);
    this.tries.set(of, before + 1);
    if (this.tries.size > TRIED) {
      this.tries.delete(present(this.tries.keys().next().value, 'this.tries.keys().next().value'));
    }
    throw wrong();
  }

  /* a new password for the account of an email; every sign-in of the account ends, and nothing else of it changes */
  async setPassword(email: string, password: string): Promise<Account> {
    const account = this.accounts.find(account => key(account.email) === key(email));
    if (!account) {
      throw new Refused('wrong', this.naming.none(email.trim()));
    }
    if (!password) {
      throw new Refused('incomplete', 'Enter a new password.');
    }
    Object.assign(account, await this.kept(password));
    this.tries.delete(key(email));
    this.signIns = this.signIns.filter(signIn => signIn.accountId !== account.id);
    await Promise.all([this.write(this.file), this.write(this.sessions)]);
    return account;
  }

  /* A password for an account by its id, as the administrator sets it for a user (spec 101): every sign-in of the
     account ends. Where no account has the id, as for a user whose folder was put in the data folder by hand, the
     account is made with the id, the name and the email given. */
  async setPasswordOf(id: string, password: string, as: { name: string; email: string }): Promise<Account> {
    if (!password) {
      throw new Refused('incomplete', 'Enter a new password.');
    }
    let account = this.byId(id);
    if (account) {
      Object.assign(account, await this.kept(password));
    } else {
      if (this.accounts.some(other => key(other.email) === key(as.email))) {
        throw new Refused('taken', this.naming.taken(as.email));
      }
      account = { id, name: as.name.trim(), email: as.email.trim(), ...(await this.kept(password)) };
      this.accounts.push(account);
    }
    this.tries.delete(key(account.email));
    this.signIns = this.signIns.filter(signIn => signIn.accountId !== id);
    await Promise.all([this.write(this.file), this.write(this.sessions)]);
    return account;
  }
  /* an account is no more, with every sign-in of it */
  async remove(id: string): Promise<void> {
    const account = this.byId(id);
    if (!account) {
      return;
    }
    this.accounts = this.accounts.filter(other => other !== account);
    this.signIns = this.signIns.filter(signIn => signIn.accountId !== id);
    this.tries.delete(key(account.email));
    await Promise.all([this.write(this.file), this.write(this.sessions)]);
  }
  /* how many sign-ins of an account are good now */
  signInsOf(account: Pick<Account, 'id'>): number {
    return this.signIns.filter(signIn => signIn.accountId === account.id && signIn.until > this.clock.now()).length;
  }

  /* signs an account in: the token the page holds from then on */
  async signIn(account: Account, keep: boolean): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    this.signIns.push({ hash: sha256(token), accountId: account.id, until: this.clock.now() + KEPT_MS, kept: keep });
    if (keep) {
      await this.write(this.sessions);
    }
    return token;
  }
  /* the account a token signs in, and nothing for a token that is not good or no longer is */
  who(token: string): Account | undefined {
    if (!token) {
      return undefined;
    }
    const hash = Buffer.from(sha256(token), 'hex');
    const signIn = this.signIns.find(signIn => same(Buffer.from(signIn.hash, 'hex'), hash));
    if (!signIn || signIn.until <= this.clock.now()) {
      return undefined;
    }
    const account = this.byId(signIn.accountId);
    return account && !this.refusal(account) ? account : undefined;
  }
  /* ends every sign-in of an account, in every window and browser */
  async signOut(account: Account): Promise<number> {
    const kept = this.signIns.some(signIn => signIn.accountId === account.id && signIn.kept);
    const ended = this.signInsOf(account);
    this.signIns = this.signIns.filter(signIn => signIn.accountId !== account.id);
    if (kept) {
      await this.write(this.sessions);
    }
    return ended;
  }

  private async kept(password: string): Promise<Pick<Account, 'hash' | 'salt' | 'cost' | 'blockSize' | 'parallel'>> {
    const salt = randomBytes(16);
    return {
      hash: (await made(password, salt, this.cost, BLOCK_SIZE, PARALLEL)).toString('hex'),
      salt: salt.toString('hex'),
      cost: this.cost,
      blockSize: BLOCK_SIZE,
      parallel: PARALLEL,
    };
  }
  /* one write after the other, each of a file as everything is then */
  private write(file: string): Promise<void> {
    const written = this.writing.then(() =>
      writeKept(
        file,
        stringify(
          file === this.file
            ? { accounts: this.accounts }
            : {
                sessions: this.signIns
                  .filter(signIn => signIn.kept && signIn.until > this.clock.now())
                  .map(({ hash, accountId, until }) => ({ hash, accountId, until })),
              },
        ),
      ),
    );
    this.writing = written.catch(ignored('workspace/accounts'));
    return written;
  }
}

/* what a password is held against where no account has the email: a hash nothing makes */
const NOBODY = {
  hash: '00'.repeat(LENGTH),
  salt: '00'.repeat(16),
  cost: COST,
  blockSize: BLOCK_SIZE,
  parallel: PARALLEL,
};
