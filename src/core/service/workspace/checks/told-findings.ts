/* What the services of tools told is wrong in files of a project as they found it (etalii.adp spec 126, research R6):
   a language service says what it finds when it has it, not when it is asked, so a call is handed `found`
   (ToolServiceHost) and what it tells is kept here, by who told it and the file it is in. What a source says of a file
   replaces what it said of that file before; the Problems list it beside what the checks found (stores/status.ts). */
import type { FoundInFile } from '../../../platform/service/tool-service';
import { ignored } from '../../../log';

/** One thing a service told, with the file it is in, by its path from the project's root folder, who found it, as
    the name of a language service, and the tool that told it, by its folder. */
export interface ToldFinding extends FoundInFile {
  readonly file: string;
  readonly source: string;
  readonly tool: string;
}

/* how long after the last telling the pages are told, so that a service that tells file after file tells them once */
const SETTLE_MS = 50;
/* the most that is kept of one source in one file, and files of one source: a service that finds more says the first */
const MOST_IN_FILE = 500;
const MOST_FILES = 2000;

const keyOf = (tool: string, source: string, file: string): string => `${tool}\n${source}\n${file}`;

/** What the services told of one open project. */
export class ProjectTold {
  private readonly by = new Map<string, readonly ToldFinding[]>();
  private timer?: ReturnType<typeof setTimeout>;
  private stopped = false;
  /* who is told which files of the project changed (ToolServiceHost.follows) */
  private readonly following = new Set<{ changed: (paths: readonly string[]) => void; closed?: () => void }>();

  /* tells the pages what the Problems say now */
  private readonly tell: () => Promise<void>;

  constructor(tell: () => Promise<void>) {
    this.tell = tell;
  }

  /** A tool's service tells what a source found in files: each file's findings replace what the source said of it
      before, and a file with none is clean. */
  told(tool: string, source: string, files: Readonly<Record<string, readonly FoundInFile[]>>): void {
    if (this.stopped) {
      return;
    }
    let changed = false;
    for (const [file, findings] of Object.entries(files)) {
      const key = keyOf(tool, source, file);
      const was = this.by.get(key);
      if (!findings.length) {
        changed = this.by.delete(key) || changed;
        continue;
      }
      if (!was && this.filesOf(tool, source) >= MOST_FILES) {
        continue;
      }
      const now = findings.slice(0, MOST_IN_FILE).map((one): ToldFinding => ({ ...one, file, source, tool }));
      if (JSON.stringify(was) !== JSON.stringify(now)) {
        this.by.set(key, now);
        changed = true;
      }
    }
    if (changed) {
      this.soon();
    }
  }

  /** Forgets what a tool told, of one source or of all: as when a language service is switched off or its tool goes. */
  forget(tool: string, source?: string): void {
    let changed = false;
    for (const key of [...this.by.keys()]) {
      const [of, from] = key.split('\n');
      if (of === tool && (source === undefined || from === source)) {
        this.by.delete(key);
        changed = true;
      }
    }
    if (changed) {
      this.soon();
    }
  }

  /** Has a service told which files of the project changed, whoever changed them, until it lets go, and once that
      the project closed. */
  follow(changed: (paths: readonly string[]) => void, closed?: () => void): () => void {
    if (this.stopped) {
      closed?.();
      return () => undefined;
    }
    const one = { changed, ...(closed ? { closed } : {}) };
    this.following.add(one);
    return () => {
      this.following.delete(one);
    };
  }

  /** Files changed, each by its path from the project's root folder. */
  changed(paths: readonly string[]): void {
    for (const told of [...this.following]) {
      try {
        told.changed(paths);
      } catch (error) {
        /* what a service does with it is its own to go wrong */ ignored('workspace/told-findings')(error);
      }
    }
  }

  /** Everything that was told and stands. */
  found(): ToldFinding[] {
    return [...this.by.values()].flat();
  }

  /** The project closes: nothing more is kept or told. */
  stop(): void {
    this.stopped = true;
    clearTimeout(this.timer);
    this.by.clear();
    const following = [...this.following];
    this.following.clear();
    for (const one of following) {
      try {
        one.closed?.();
      } catch (error) {
        /* what a service does with it is its own to go wrong */ ignored('workspace/told-findings')(error);
      }
    }
  }

  private filesOf(tool: string, source: string): number {
    const start = `${tool}\n${source}\n`;
    let count = 0;
    for (const key of this.by.keys()) {
      if (key.startsWith(start)) {
        count++;
      }
    }
    return count;
  }

  private soon(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      if (!this.stopped) {
        this.tell().catch(ignored('workspace/told-findings'));
      }
    }, SETTLE_MS);
  }
}
