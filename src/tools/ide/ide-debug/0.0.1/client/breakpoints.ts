/* The breakpoints of a project: the lines of its files a program stops at, by each file's address from the project's
   root. They are the person's, kept in this browser for each project (as a JetBrains IDE keeps them in the workspace
   file, never in the files a team shares), and set in every program that is debugged and takes the file. */
import { drop } from '../../../../../core/platform/drop';

/** The lines of each file that hold a breakpoint, in order, by the file's address. */
export type Kept = Readonly<Record<string, readonly number[]>>;

/** What holds the breakpoints of a project: read from what was kept, and keeping each change. */
export class Breakpoints {
  private held: Record<string, number[]>;

  private readonly keep: (kept: Kept | null) => void;

  constructor(kept: unknown, keep: (kept: Kept | null) => void) {
    this.keep = keep;

    this.held = Breakpoints.read(kept);
  }

  /* what was kept, as far as it is breakpoints: a file's lines are whole numbers from 1, each once and in order */
  private static read(kept: unknown): Record<string, number[]> {
    if (!kept || typeof kept !== 'object' || Array.isArray(kept)) {
      return {};
    }
    const held: Record<string, number[]> = {};
    for (const [address, lines] of Object.entries(kept as Record<string, unknown>)) {
      if (!Array.isArray(lines)) {
        continue;
      }
      const fine = [...new Set(lines.filter((line): line is number => Number.isInteger(line) && line > 0))].sort(
        (a, b) => a - b,
      );
      if (fine.length) {
        held[address] = fine;
      }
    }
    return held;
  }

  /** The lines of a file that hold a breakpoint. */
  lines(address: string): readonly number[] {
    return this.held[address] ?? [];
  }

  /** Every file that holds a breakpoint, with its lines, by address. */
  all(): ReadonlyArray<readonly [address: string, lines: readonly number[]]> {
    return Object.entries(this.held).sort(([a], [b]) => a.localeCompare(b));
  }

  /** Sets a breakpoint on a line, or takes the one there away; answers the lines of the file now. */
  toggle(address: string, line: number): readonly number[] {
    const now = this.lines(address);
    return this.put(address, now.includes(line) ? now.filter(one => one !== line) : [...now, line]);
  }

  /** Takes the breakpoint of a line away; answers the lines of the file now. */
  remove(address: string, line: number): readonly number[] {
    return this.put(
      address,
      this.lines(address).filter(one => one !== line),
    );
  }

  private put(address: string, lines: readonly number[]): readonly number[] {
    const sorted = [...lines].sort((a, b) => a - b);
    if (sorted.length) {
      this.held[address] = sorted;
    } else {
      drop(this.held, address);
    }
    this.keep(Object.keys(this.held).length ? { ...this.held } : null);
    return sorted;
  }
}
