/* What cargo says of a build and of a run of tests, read as the tools show it: the errors and warnings of the compiler
   from the JSON lines cargo writes with --message-format=json, what cargo itself refuses (a Cargo.toml it cannot
   read), and the results of the tests from what the test harness of Rust writes: each test by its path, its outcome,
   and of one that failed where it panicked, its message and what it wrote. */

/** An error or warning of a build, where its file says it. */
export interface BuildDiagnostic {
  readonly severity: 'error' | 'warning';
  /* E0308, or the name of a lint, as unused_variables; empty where it has none */
  readonly code: string;
  readonly message: string;
  /* the file as the compiler names it, from the root of the workspace, and where in it from 1 */
  readonly file?: string;
  readonly line?: number;
  readonly column?: number;
}
/** A program of tests that a build made: the Cargo.toml of its crate, and the target it is of. */
export interface BuiltTests {
  readonly manifest: string;
  readonly kind: 'lib' | 'bin' | 'test';
  readonly name: string;
  /* the name of its file, by which cargo says that it runs it */
  readonly program: string;
}
/** What the JSON lines of a build say. */
export interface BuildSaid {
  readonly diagnostics: readonly BuildDiagnostic[];
  readonly tests: readonly BuiltTests[];
  /* the crates with a library whose documentation holds tests, by their Cargo.toml */
  readonly documented: readonly string[];
  /* what the compiler writes for a person */
  readonly rendered: string;
}

/* a line of cargo's JSON, as far as it is read here */
interface CargoLine {
  readonly reason?: string;
  readonly manifest_path?: string;
  readonly target?: { readonly kind?: readonly string[]; readonly name?: string; readonly doctest?: boolean };
  readonly profile?: { readonly test?: boolean };
  readonly executable?: string | null;
  readonly message?: {
    readonly level?: string;
    readonly message?: string;
    readonly rendered?: string | null;
    readonly code?: { readonly code?: string } | null;
    readonly spans?: ReadonlyArray<{
      readonly file_name: string;
      readonly line_start: number;
      readonly column_start: number;
      readonly is_primary: boolean;
    }>;
  };
}
function lineOf(line: string): CargoLine | null {
  if (!line.startsWith('{')) {
    return null;
  }
  try {
    return JSON.parse(line) as CargoLine;
  } catch {
    /* a line a build script wrote */
    return null;
  }
}
/* what the compiler says at its end of how many it said */
const COUNTED = /^(?:aborting due to|\d+ warnings? emitted)/;
const kindOf = (kinds: readonly string[]): BuiltTests['kind'] | null =>
  kinds.includes('bin')
    ? 'bin'
    : kinds.includes('test')
      ? 'test'
      : kinds.some(one => /lib|proc-macro/.test(one))
        ? 'lib'
        : null;

/* the name of a program's file, whatever its folder and its ending on Windows */
const programOf = (path: string): string => (path.split(/[\\/]/).pop() ?? '').replace(/\.exe$/i, '');

/** Reads the JSON lines of a build: each error and warning once, and the programs of tests it made. */
export function buildSaid(output: string): BuildSaid {
  const diagnostics = new Map<string, BuildDiagnostic>();
  const tests: BuiltTests[] = [];
  const documented = new Set<string>();
  const rendered = new Set<string>();
  for (const line of output.split(/\r?\n/)) {
    const said = lineOf(line);
    const manifest = said?.manifest_path ?? '';
    const kind = kindOf(said?.target?.kind ?? []);
    if (said?.reason === 'compiler-artifact' && kind === 'lib' && said.target?.doctest) {
      documented.add(manifest);
    }
    if (said?.reason === 'compiler-artifact' && said.profile?.test && said.executable && kind) {
      tests.push({ manifest, kind, name: said.target?.name ?? '', program: programOf(said.executable) });
    }
    const message = said?.reason === 'compiler-message' ? said.message : undefined;
    const severity = message?.level?.startsWith('error') ? 'error' : message?.level === 'warning' ? 'warning' : null;
    if (!message?.message || !severity || COUNTED.test(message.message)) {
      continue;
    }
    if (message.rendered) {
      rendered.add(message.rendered);
    }
    const span = message.spans?.find(one => one.is_primary);
    const diagnostic: BuildDiagnostic = {
      severity,
      code: message.code?.code ?? '',
      message: message.message,
      ...(span ? { file: span.file_name, line: span.line_start, column: span.column_start } : {}),
    };
    diagnostics.set(JSON.stringify(diagnostic), diagnostic);
  }
  return {
    diagnostics: [...diagnostics.values()],
    tests,
    documented: [...documented],
    rendered: [...rendered].join('\n'),
  };
}

/** What cargo itself refuses, from what it writes as errors: its first error with the last cause of it, where no
    diagnostic of the compiler says more. */
export function refusalOf(errors: string): BuildDiagnostic | null {
  const lines = errors.split(/\r?\n/);
  const at = lines.findIndex(line => /^error(?:\[\w+\])?: /.test(line));
  const first = lines[at];
  if (first === undefined) {
    return null;
  }
  const causes = lines
    .slice(at + 1)
    .map(line => line.trim())
    .filter(line => line && !/^(?:Caused by:|\d+:?$)/.test(line));
  const caused = lines.slice(at).some(line => line.startsWith('Caused by:')) ? causes.at(-1) : undefined;
  return {
    severity: 'error',
    code: '',
    message: first.replace(/^error(?:\[\w+\])?: /, '') + (caused ? `: ${caused.replace(/^\d+:\s*/, '')}` : ''),
  };
}

/** What came of one test. */
export type Outcome = 'passed' | 'failed' | 'skipped';
export interface TestResult {
  /* its full name: the target it is of (targets.ts, binaryOf) and its path, with a space between */
  readonly name: string;
  readonly outcome: Outcome;
  /* the crate it is of, by the path of its Cargo.toml from the item's folder, and that crate's name */
  readonly path: string;
  readonly crate: string;
  /* where it panicked, as file:line:column, with the file from the root of the workspace */
  readonly place?: string;
  readonly message?: string;
  /* what it wrote, with its panic */
  readonly output?: string;
}
export interface TestRun {
  readonly results: readonly TestResult[];
  readonly passed: number;
  readonly failed: number;
  readonly skipped: number;
  /* how long the tests ran, in milliseconds: Rust tells it of all tests of a target together */
  readonly ms: number;
}
/** The full name of a test: the target it is of, and its path there. */
export const fullNameOf = (binary: string, test: string): string => `${binary} ${test}`;
/** The target and the path of a full name. */
export function partsOfName(fullName: string): { readonly binary: string; readonly test: string } {
  const at = fullName.indexOf(' ');
  return { binary: fullName.slice(0, at), test: fullName.slice(at + 1) };
}

/** The counts of a run's results. */
export const runOf = (results: readonly TestResult[], ms = 0): TestRun => ({
  results,
  passed: results.filter(one => one.outcome === 'passed').length,
  failed: results.filter(one => one.outcome === 'failed').length,
  skipped: results.filter(one => one.outcome === 'skipped').length,
  ms,
});

const TESTED = /^test (.+?)(?: - (?:should panic|compile fail|compile))? \.\.\. (?:.*?)(ok|FAILED|ignored)(?:, (.*))?$/;
const PANICKED = /^thread '.*' (?:\(\d+\) )?panicked at (.+?):?$/;
/* the last outcomes, as they are read */
const OUTCOMES: Readonly<Record<string, Outcome>> = { ok: 'passed', FAILED: 'failed', ignored: 'skipped' };

/* what each test that failed wrote, by its path */
function writtenBy(lines: readonly string[]): Map<string, string[]> {
  const written = new Map<string, string[]>();
  let into: string[] | undefined;
  for (const line of lines) {
    const head = /^---- (.+?) stdout ----$/.exec(line)?.[1];
    if (head) {
      into = [];
      written.set(head, into);
    } else if (/^(?:failures:|test result: )/.test(line)) {
      into = undefined;
    } else {
      into?.push(line);
    }
  }
  return written;
}
/* where a test panicked and what it said: the line after "panicked at" up to an empty one or a note */
function panicOf(lines: readonly string[]): Pick<TestResult, 'place' | 'message'> {
  const at = lines.findIndex(line => PANICKED.test(line));
  const place = PANICKED.exec(lines[at] ?? '')?.[1];
  if (!place) {
    const error = lines.find(line => line.trim());
    return error ? { message: error } : {};
  }
  const said = lines.slice(at + 1);
  const end = said.findIndex(line => !line.trim() || line.startsWith('note: '));
  const message = said.slice(0, end < 0 ? undefined : end).join('\n');
  return { place, ...(message ? { message } : {}) };
}

/** What each program of a run of several wrote: cargo says on its errors which one it runs, one after the other, and
    each says at its start how many tests it has. Nothing where the two do not agree, as where a program of tests has no
    harness of Rust's, since a test would be given to the wrong crate. */
export function blocksOf(output: string, errors: string): Array<{ program: string; output: string }> | null {
  const programs = [...errors.matchAll(/^[ \t]+Running (.+)/gm)].map(one => {
    /* the program stands in the last parentheses, where cargo names what it is built from before them */
    const said = one[1] ?? '';
    return programOf(said.slice(said.lastIndexOf('(') + 1).replace(/\)$/, ''));
  });
  const blocks = output.split(/^(?=running \d+ tests?\r?$)/m).filter(one => one.startsWith('running '));
  return programs.length === blocks.length
    ? blocks.map((block, at) => ({ program: programs[at] ?? '', output: block }))
    : null;
}
/** Whether a program of tests came to its end, rather than being ended by what it tests. */
export const cameToEnd = (output: string): boolean => /^test result: /m.test(output);

/** The results of a target's run of tests, from what the harness wrote. */
export function resultsIn(output: string, of: { binary: string; path: string; crate: string }): TestRun {
  const lines = output.split(/\r?\n/);
  const written = writtenBy(lines);
  const results = lines.flatMap((line): TestResult[] => {
    const tested = TESTED.exec(line);
    const [, name = '', word = '', reason] = tested ?? [];
    const outcome = OUTCOMES[word];
    if (!tested || !outcome) {
      return [];
    }
    const wrote = written.get(name) ?? [];
    return [
      {
        name: fullNameOf(of.binary, name),
        outcome,
        path: of.path,
        crate: of.crate,
        ...(outcome === 'failed' ? panicOf(wrote) : reason ? { message: reason } : {}),
        ...(wrote.length ? { output: wrote.join('\n').trim() } : {}),
      },
    ];
  });
  const seconds = [...output.matchAll(/finished in ([\d.]+)s/g)].reduce((sum, one) => sum + Number(one[1]), 0);
  return runOf(results, Math.round(seconds * 1000));
}
