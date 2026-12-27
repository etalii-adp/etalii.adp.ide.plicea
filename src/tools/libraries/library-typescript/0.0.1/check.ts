/* The types of a folder's files checked (etalii.adp spec 124, contracts/library-typescript.md): the service reads what the
   compiler beside it asks for, round after round, until it lacks nothing. What a folder's last check read is read again
   at once for the next one, and only what is another is handed over. */
import { newShortGuid } from '../../../../core/platform/ids';
import type { FolderChecks, FolderFinding } from '../../../../core/platform/service/statement';
import type { CheckAnswer, CheckAsked, CheckFound, Held } from './work';

/** What a folder check is handed (src/core/platform/service/statement.ts, FolderChecks). */
export type CheckedFolder = Pick<Parameters<FolderChecks>[0], 'item' | 'files' | 'read' | 'real' | 'worker' | 'signal'>;
export interface TypeScriptChecked {
  readonly findings: readonly FolderFinding[];
  /** the packages whose types were not found; a warning among the findings names them too */
  readonly missing: readonly string[];
  /** the version of the compiler, as 6.0.3 */
  readonly version: string;
  readonly errors: number;
  readonly warnings: number;
  /** false where the folder holds no TypeScript file: nothing was checked */
  readonly checked: boolean;
}

/* the files that are checked where no tsconfig.json says which are */
const CODE = /\.[cm]?tsx?$/;
/* rounds of reading after which something is wrong with what is asked, not with the folder */
const MOST_ROUNDS = 500;
/* the folders whose last reading is kept, the one that was checked longest ago let go first */
const KEPT = 8;
/* a folder that makes more faults than this lists the first of them */
const MOST_FOUND = 500;

/* what the compiler was handed last of each folder */
const handed = new Map<string, { token: string; held: Map<string, string> }>();

async function heldAt(folder: CheckedFolder, path: string): Promise<Held | null> {
  const text = await folder.read(path);
  if (text === undefined) {
    return null;
  }
  if (text === 'folder') {
    return text;
  }
  /* only packages are put in place by links */
  const real = path.includes('node_modules/') ? await folder.real(path) : undefined;
  return real === undefined || real === path ? { text } : { text, real };
}

function listed(found: readonly CheckFound[]): FolderFinding[] {
  const findings: FolderFinding[] = found.slice(0, MOST_FOUND).map(({ code, ...one }) => ({
    ...one,
    ...(code ? { code } : {}),
  }));
  return found.length > MOST_FOUND
    ? [
        ...findings,
        { path: '', severity: 'warning', message: `${found.length - MOST_FOUND} more faults are not listed.` },
      ]
    : findings;
}

/** Checks the types of the TypeScript files of a folder, as its tsconfig.json says or as a component with none is made. */
export async function checkTypeScript(folder: CheckedFolder): Promise<TypeScriptChecked> {
  const files = await folder.files();
  if (!files.some(path => CODE.test(path))) {
    return { findings: [], missing: [], version: '', errors: 0, warnings: 0, checked: false };
  }
  const last = handed.get(folder.item);
  handed.delete(folder.item);
  /* what every path holds that this check read, and what the compiler was handed of it */
  const now = new Map<string, Held | null>();
  const read = async (paths: Iterable<string>): Promise<void> => {
    await Promise.all(
      [...new Set(paths)].map(async path => {
        now.set(path, await heldAt(folder, path));
      }),
    );
  };
  await read(['tsconfig.json', ...files.filter(path => CODE.test(path)), ...(last?.held.keys() ?? [])]);
  let since = last?.token;
  let sent = last?.held ?? new Map<string, string>();
  for (let round = 0; round < MOST_ROUNDS; round++) {
    if (folder.signal.aborted) {
      throw new Error('a newer check took its place');
    }
    const other = [...now].filter(([path, held]) => sent.get(path) !== JSON.stringify(held));
    const token = newShortGuid();
    const answer: CheckAnswer = await folder.worker.ask<CheckAnswer>(
      'library-typescript',
      {
        item: folder.item,
        token,
        ...(since ? { since } : {}),
        files,
        held: Object.fromEntries(other),
      } satisfies CheckAsked,
      { signal: folder.signal },
    );
    if ('lost' in answer) {
      since = undefined;
      sent = new Map();
      continue;
    }
    since = token;
    for (const [path, held] of other) {
      sent.set(path, JSON.stringify(held));
    }
    /* kept at once, so that a check that takes the place of this one goes on from here */
    handed.set(folder.item, { token, held: sent });
    if ('lacks' in answer) {
      await read(answer.lacks);
      continue;
    }
    for (const item of [...handed.keys()].slice(0, -KEPT)) {
      handed.delete(item);
    }
    const errors = answer.found.filter(one => one.severity === 'error').length;
    return {
      findings: listed(answer.found),
      missing: answer.missing,
      version: answer.version,
      errors,
      warnings: answer.found.length - errors,
      checked: true,
    };
  }
  throw new Error('the compiler asked for files without end');
}
