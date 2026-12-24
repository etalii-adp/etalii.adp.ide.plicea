/* The checks of items that are folders (etalii.adp spec 124, contracts/folder-checks.md): what a tool finds wrong in the
   files of an item of its kind as a whole, as a compiler does (FolderChecks, src/core/platform/service/statement.ts).
   They run beside everything else, one at a time in a project: once the project was read, and again a moment after a
   file changed that a check listed or read, or tried to read. What a check found stands until the next one ends. */
import { git } from '../../git/program/answers';
import { ignored, log } from '../../log';
import { userTools } from '../../loader/set';
import type { FolderChecked, FolderChecks, FolderFinding } from '../../platform/service/statement';
import type { ToolChecked } from '../../platform/service/tool-service';
import type { Node } from './nodes';
import type { DiskProject } from './project';
import { workersFor } from './tool-workers';

/* how long after the last change a check starts, so that several changes together are checked once */
const SETTLE_MS = 150;
/* a check is given no more files than this, so that a folder somebody unpacked into an item holds up nothing */
const MOST_FILES = 20_000;
/* where a package manager puts packages: read where a check asks, never listed */
const PACKAGES = 'node_modules';
/* the files a package manager writes last in such a folder, by which an installation nobody here started is seen */
const INSTALLED = new Set(['.package-lock.json', '.modules.yaml', '.yarn-state.yml', '.yarn-integrity']);

/** How far the check of an item is, and what the last one that ended came to. */
export interface CheckState {
  readonly itemId: string;
  readonly state: 'off' | 'waiting' | 'checking' | 'checked' | 'failed';
  readonly errors: number;
  readonly warnings: number;
  /* the packages whose types were not found, and what checked it, as `TypeScript 6.0.3` */
  readonly missing: readonly string[];
  readonly by: string;
}
/** What a check found, by the path of its file from the project's root folder; empty for the item as a whole. */
export interface FolderFound extends Omit<FolderFinding, 'path'> {
  readonly itemId: string;
  readonly path: string;
}

/* what is kept of one item that is checked */
interface Checked {
  readonly id: string;
  path: string;
  /* its tool, by its folder */
  readonly tool: string;
  checks: FolderChecks;
  settings: Readonly<Record<string, unknown>>;
  state: CheckState;
  found: readonly FolderFound[];
  /* the files it listed, those it read or tried to, and the folders that were left out as git ignores them, each from
     the project's root folder */
  listed: Set<string>;
  read: Set<string>;
  skipped: Set<string>;
  timer?: ReturnType<typeof setTimeout>;
  running?: AbortController;
}

const within = (path: string, folder: string): boolean => !folder || path === folder || path.startsWith(`${folder}/`);
const joined = (folder: string, name: string): string => (folder ? `${folder}/${name}` : name);

/* a path from a folder, with .. where it leads up, as one from the project's root folder; undefined above that */
function resolved(folder: string, path: string): string | undefined {
  const parts = folder ? folder.split('/') : [];
  for (const part of path.split('/')) {
    if (part === '..') {
      if (!parts.length) {
        return undefined;
      }
      parts.pop();
    } else if (part && part !== '.') {
      parts.push(part);
    }
  }
  return parts.join('/');
}

/* a path from the project's root folder as one from a folder */
function relative(folder: string, path: string): string {
  const from = folder ? folder.split('/') : [];
  const to = path.split('/');
  let same = 0;
  while (same < from.length && from[same] === to[same]) {
    same++;
  }
  return [...from.slice(same).map(() => '..'), ...to.slice(same)].join('/');
}

/** The folder checks of one open project. */
export class ProjectChecks {
  private readonly items = new Map<string, Checked>();
  /* one check at a time: the next one starts when the last ended */
  private queue: Promise<void> = Promise.resolve();
  /* whether the project was read, and whether somebody has asked what is wrong in it: a page that only needs its
     settings, as the New Project wizard, starts no check and so downloads no compiler */
  private wasRead = false;
  private wanted = false;
  private stopped = false;
  private told = JSON.stringify([[], []]);
  /* who waits for a check to end, told of every change */
  private readonly waiting = new Set<() => void>();

  constructor(
    private readonly disk: DiskProject,
    /* runs with the versions of the tools the project runs */
    private readonly as: <T>(run: () => T) => T,
    /* tells the pages what the Problems say now */
    private readonly tell: () => Promise<void>,
  ) {}

  /** The project was read: they start, where somebody wants them. */
  start(): void {
    this.wasRead = true;
    if (this.wanted) {
      this.follow();
    }
  }
  /** Somebody asks what is wrong in the project: they start, once it was read. */
  want(): void {
    if (this.wanted) {
      return;
    }
    this.wanted = true;
    if (this.wasRead && !this.stopped) {
      this.follow();
    }
  }
  private get started(): boolean {
    return this.wasRead && this.wanted;
  }
  /** Ends what runs and waits, when the project closes. */
  stop(): void {
    this.stopped = true;
    for (const one of this.items.values()) {
      this.end(one);
    }
    this.items.clear();
    this.wake();
  }

  /** Every state there is, in the order the items were found. */
  states(): CheckState[] {
    return [...this.items.values()].map(one => one.state);
  }
  found(): FolderFound[] {
    return [...this.items.values()].flatMap(one => one.found);
  }

  /** What the check of an item came to, once the one that waits or runs ended, or after so many milliseconds;
      undefined where its kind has none. */
  async checked(itemId: string, waitMs: number): Promise<ToolChecked | undefined> {
    this.want();
    const until = Date.now() + waitMs;
    for (;;) {
      const one = this.items.get(itemId);
      const left = until - Date.now();
      if (!one) {
        return undefined;
      }
      if (!['waiting', 'checking'].includes(one.state.state) || left <= 0) {
        const { itemId: _, ...state } = one.state;
        return {
          ...state,
          findings: one.found.map(({ itemId: __, path, ...found }) => ({
            ...found,
            path: path && relative(one.path, path),
          })),
        };
      }
      await new Promise<void>(go => {
        const ended = (): void => {
          clearTimeout(timer);
          this.waiting.delete(ended);
          go();
        };
        const timer = setTimeout(ended, left);
        this.waiting.add(ended);
      });
    }
  }

  /** Files changed, each by its path from the project's root folder; one that ends in /. is a folder that was read
      again as a whole. Follows the items there are now too, with their tools and settings. */
  changed(paths: Iterable<string>): void {
    if (!this.started || this.stopped) {
      return;
    }
    this.follow();
    const named = [...paths];
    for (const one of this.items.values()) {
      if (named.some(path => this.touches(one, path))) {
        this.again(one);
      }
    }
  }
  /** The item with an id and those under it are checked again, as after its packages were installed. */
  checkAgain(itemId: string): void {
    const node = this.disk.node(itemId);
    if (!node || !this.started || this.stopped) {
      return;
    }
    for (const one of this.items.values()) {
      if (within(one.path, node.path)) {
        this.again(one);
      }
    }
  }

  /* the items whose kind has such a check now: one that is new, moved, or has another tool or other settings is
     checked, and one that is gone is let go */
  private follow(): void {
    this.as(() => {
      const { folderChecks: byKind = {}, kinds } = userTools();
      const there = new Set<string>();
      for (const node of Object.keys(byKind).length ? this.disk.all() : []) {
        const kind = this.disk.kind(node)?.name ?? '';
        const checks = Object.hasOwn(byKind, kind) ? byKind[kind] : undefined;
        if (!checks) {
          continue;
        }
        there.add(node.id);
        this.keep(
          node,
          kinds.find(one => one.name === kind)?.called ?? '',
          checks,
          this.disk.toolSettingsOf(kind) ?? {},
        );
      }
      for (const [id, one] of this.items) {
        if (!there.has(id)) {
          this.end(one);
          this.items.delete(id);
        }
      }
    });
    this.say();
  }
  private keep(node: Node, tool: string, checks: FolderChecks, settings: Readonly<Record<string, unknown>>): void {
    const was = this.items.get(node.id);
    if (!was) {
      const one: Checked = {
        id: node.id,
        path: node.path,
        tool,
        checks,
        settings,
        state: { itemId: node.id, state: 'waiting', errors: 0, warnings: 0, missing: [], by: '' },
        found: [],
        listed: new Set(),
        read: new Set(),
        skipped: new Set(),
      };
      this.items.set(node.id, one);
      this.again(one);
      return;
    }
    if (was.path === node.path && was.checks === checks && JSON.stringify(was.settings) === JSON.stringify(settings)) {
      return;
    }
    if (was.path !== node.path) {
      was.found = [];
    }
    Object.assign(was, { path: node.path, checks, settings });
    this.again(was);
  }

  /* whether a change of a path is one of what a check listed, read or tried to read */
  private touches(one: Checked, path: string): boolean {
    if (path === '.' || path.endsWith('/.')) {
      const folder = path.slice(0, -2);
      return within(one.path, folder) || within(folder, one.path) || [...one.read].some(read => within(read, folder));
    }
    const parts = path.split('/');
    const packages = parts.lastIndexOf(PACKAGES);
    if (packages >= 0) {
      /* packages are not followed file by file: only the folder itself, and what is written when they are all there */
      const folder = parts.slice(0, packages + 1).join('/');
      const whole = packages === parts.length - 1 || INSTALLED.has(parts.slice(packages + 1).join('/'));
      return whole && [...one.read].some(read => within(read, folder));
    }
    if (one.read.has(path) || one.listed.has(path)) {
      return true;
    }
    if (one.path !== path && within(path, one.path)) {
      return ![...one.skipped].some(folder => within(path, folder));
    }
    /* a folder above what was read, as one that was moved here or away */
    return [...one.read].some(read => within(read, path));
  }

  private end(one: Checked): void {
    clearTimeout(one.timer);
    one.timer = undefined;
    one.running?.abort();
    one.running = undefined;
  }
  /* checks an item a moment from now, in place of a check that waits or runs */
  private again(one: Checked): void {
    this.end(one);
    one.state = { ...one.state, state: 'waiting' };
    const running = new AbortController();
    one.running = running;
    one.timer = setTimeout(() => {
      this.queue = this.queue.then(() => this.run(one, running.signal)).catch(ignored('workspace/folder-checks'));
    }, SETTLE_MS);
    one.timer.unref?.();
    this.say();
  }
  private async run(one: Checked, signal: AbortSignal): Promise<void> {
    if (signal.aborted) {
      return;
    }
    one.state = { ...one.state, state: 'checking' };
    this.say();
    one.listed = new Set();
    one.read = new Set();
    one.skipped = new Set();
    let checked: FolderChecked;
    let failed = false;
    try {
      checked = await this.as(() =>
        one.checks({
          item: one.id,
          files: () => this.filesOf(one),
          read: path => this.readOf(one, path),
          real: path => this.realOf(one, path),
          settings: one.settings,
          worker: workersFor(one.tool, this.disk.id),
          signal,
        }),
      );
    } catch (error) {
      if (signal.aborted) {
        return;
      }
      failed = true;
      log.warn('workspace/folder-checks', `${one.path} could not be checked`, error);
      const message = `It could not be checked: ${error instanceof Error ? error.message : String(error)}`;
      checked = { findings: [{ path: '', message, severity: 'warning' }], state: { errors: 0, warnings: 0 } };
    }
    if (signal.aborted) {
      return;
    }
    const { findings, state } = checked;
    one.running = undefined;
    one.state =
      state === 'off'
        ? { itemId: one.id, state: 'off', errors: 0, warnings: 0, missing: [], by: '' }
        : {
            itemId: one.id,
            state: failed ? 'failed' : 'checked',
            errors: state.errors,
            warnings: state.warnings,
            missing: state.missing ?? [],
            by: state.by ?? '',
          };
    one.found =
      state === 'off'
        ? []
        : findings.map(finding => ({
            ...finding,
            itemId: one.id,
            path: finding.path ? (resolved(one.path, finding.path) ?? '') : '',
          }));
    this.say();
  }

  /* every file under the item, without those git ignores and what a package manager put there */
  private async filesOf(one: Checked): Promise<readonly string[]> {
    const found: string[] = [];
    let folders = [one.path];
    while (folders.length && found.length < MOST_FILES) {
      const entries: Array<{ path: string; folder: boolean }> = [];
      for (const folder of folders) {
        for (const entry of await this.disk.entries(folder)) {
          const path = joined(folder, entry.name);
          if (entry.name === PACKAGES && entry.folder) {
            one.skipped.add(path);
          } else {
            entries.push({ path, folder: entry.folder });
          }
        }
      }
      const out = await this.ignoredOf(entries);
      folders = [];
      for (const { path, folder } of entries) {
        if (out.has(path)) {
          one.skipped.add(path);
        } else if (folder) {
          folders.push(path);
        } else {
          found.push(path);
        }
      }
    }
    for (const path of found) {
      one.listed.add(path);
    }
    const from = one.path ? one.path.length + 1 : 0;
    return found.map(path => path.slice(from));
  }
  /* those of some paths that git ignores, asked of the repository each is in; none where there is no git */
  private async ignoredOf(entries: ReadonlyArray<{ path: string }>): Promise<ReadonlySet<string>> {
    const byRepository = new Map<string, Map<string, string>>();
    for (const { path } of entries) {
      const { repository, at } = this.disk.repositoryAt(path);
      const asked = byRepository.get(repository) ?? new Map<string, string>();
      byRepository.set(repository, asked.set(at, path));
    }
    const out = new Set<string>();
    for (const [repository, asked] of byRepository) {
      const said = await git()
        .checkIgnore(repository, [...asked.keys()])
        .catch((): string[] => []);
      for (const at of said) {
        const path = asked.get(at);
        if (path !== undefined) {
          out.add(path);
        }
      }
    }
    return out;
  }
  private async readOf(one: Checked, path: string): Promise<string | 'folder' | undefined> {
    const from = resolved(one.path, path);
    if (from === undefined) {
      return undefined;
    }
    one.read.add(from);
    return this.disk.readAt(from);
  }

  private async realOf(one: Checked, path: string): Promise<string | undefined> {
    const from = resolved(one.path, path);
    const real = from === undefined ? undefined : await this.disk.realAt(from);
    return real === undefined ? undefined : relative(one.path, real);
  }

  private wake(): void {
    for (const ended of [...this.waiting]) {
      ended();
    }
  }
  /* tells the pages where what there is to say is another */
  private say(): void {
    if (this.stopped) {
      return;
    }
    this.wake();
    const now = JSON.stringify([this.states(), this.found()]);
    if (now !== this.told) {
      this.told = now;
      void this.tell().catch(ignored('workspace/folder-checks'));
    }
  }
}
