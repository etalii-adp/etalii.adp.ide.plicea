/* Checks the folders of a project the tools want checked, whenever their files change. */
import {
  type CheckState,
  type Checked,
  type FolderFound,
  INSTALLED,
  MOST_FILES,
  PACKAGES,
  SETTLE_MS,
  joined,
  relative,
  resolved,
} from '../folder-checks';
import type { DiskProject } from '../../project';
import type { ToolChecked } from '../../../../platform/service/tool-service';
import { userTools } from '../../../../loader/set';
import type { Node } from '../../nodes';
import type { FolderChecked, FolderChecks } from '../../../../platform/service/statement';
import { ignored, log } from '../../../../log';
import { isAborted } from '../../../../platform/aborted';
import { Changes, type Following, Follows, within } from '../../../../platform/service/follows';
import { workersFor } from '../../tools/tool-workers';
import { ignoredOf } from '../../files/ignored';

/* The paths a change is told to the checks by: packages are not followed file by file, only the folder they are in, and
   by what is written when they are all there. */
function followed(paths: Iterable<string>): string[] {
  return [...paths].flatMap(path => {
    const parts = path.split('/');
    const packages = parts.lastIndexOf(PACKAGES);
    if (packages < 0 || path.endsWith('/.')) {
      return [path];
    }
    const whole = packages === parts.length - 1 || INSTALLED.has(parts.slice(packages + 1).join('/'));
    return whole ? [parts.slice(0, packages + 1).join('/')] : [];
  });
}

/** The folder checks of one open project. */
export class ProjectChecks {
  private readonly items = new Map<string, Checked>();
  /* what the check of each item listed and read, by the id of the item */
  private readonly follows = new Follows();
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

  private readonly disk: DiskProject;
  /* runs with the versions of the tools the project runs */
  private readonly as: <T>(run: () => T) => T;
  /* tells the pages what the Problems say now */
  private readonly tell: () => Promise<void>;

  constructor(disk: DiskProject, as: <T>(run: () => T) => T, tell: () => Promise<void>) {
    this.disk = disk;
    this.as = as;
    this.tell = tell;
  }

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
    for (const id of this.follows.touchedBy(new Changes(followed(paths)))) {
      const one = this.items.get(id);
      if (one) {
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
        this.keep(node, kinds.find(one => one.name === kind)?.name ?? '', checks, this.disk.toolSettingsOf(kind) ?? {});
      }
      for (const [id, one] of this.items) {
        if (!there.has(id)) {
          this.end(one);
          this.items.delete(id);
          this.follows.forget(id);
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
      };
      this.items.set(node.id, one);
      this.begin(one);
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
    this.begin(was);
    this.again(was);
  }

  /* The check of an item follows everything in its folder from here on, but for what it leaves out, and what it reads
     beside it. */
  private begin(one: Checked): { readonly following: Following; readonly skipped: Set<string> } {
    const following = this.follows.begin(one.id);
    /* the folders it leaves out as git ignores them, and those packages are put in */
    const skipped = new Set<string>();
    following.lists(
      one.path,
      path => path.split('/').includes(PACKAGES) || [...skipped].some(folder => within(path, folder)),
    );
    return { following, skipped };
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
    (one.timer as { unref?: () => void }).unref?.();
    this.say();
  }
  private async run(one: Checked, signal: AbortSignal): Promise<void> {
    if (isAborted(signal)) {
      return;
    }
    one.state = { ...one.state, state: 'checking' };
    this.say();
    const { following, skipped } = this.begin(one);
    let checked: FolderChecked;
    let failed = false;
    try {
      checked = await this.as(() =>
        one.checks({
          item: one.id,
          files: () => this.filesOf(one, skipped),
          read: path => this.readOf(one, following, path),
          real: path => this.realOf(one, path),
          settings: one.settings,
          worker: workersFor(one.tool, this.disk.id),
          signal,
        }),
      );
    } catch (error) {
      if (isAborted(signal)) {
        return;
      }
      failed = true;
      log.warn('workspace/folder-checks', `${one.path} could not be checked`, error);
      const message = `It could not be checked: ${error instanceof Error ? error.message : String(error)}`;
      checked = { findings: [{ path: '', message, severity: 'warning' }], state: { errors: 0, warnings: 0 } };
    }
    if (isAborted(signal)) {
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
  private async filesOf(one: Checked, skipped: Set<string>): Promise<readonly string[]> {
    const found: string[] = [];
    let folders = [one.path];
    while (folders.length && found.length < MOST_FILES) {
      const entries: Array<{ path: string; folder: boolean }> = [];
      for (const folder of folders) {
        for (const entry of await this.disk.entries(folder)) {
          const path = joined(folder, entry.name);
          if (entry.name === PACKAGES && entry.folder) {
            skipped.add(path);
          } else {
            entries.push({ path, folder: entry.folder });
          }
        }
      }
      const out = await ignoredOf(
        this.disk,
        entries.map(entry => entry.path),
      );
      folders = [];
      for (const { path, folder } of entries) {
        if (out.has(path)) {
          skipped.add(path);
        } else if (folder) {
          folders.push(path);
        } else {
          found.push(path);
        }
      }
    }
    const from = one.path ? one.path.length + 1 : 0;
    return found.map(path => path.slice(from));
  }
  private async readOf(one: Checked, following: Following, path: string): Promise<string | 'folder' | undefined> {
    const from = resolved(one.path, path);
    if (from === undefined) {
      return undefined;
    }
    following.reads(from);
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
