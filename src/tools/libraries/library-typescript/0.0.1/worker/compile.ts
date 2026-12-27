/* One folder and the compiler over it: what it was handed, the options its tsconfig.json says, and the programs, each
   kept for the next check, which works out again only what another file changed. */
import type { CheckAnswer, CheckAsked, CheckFound, Held } from '../work';
import type { Compiler, TypeScript } from './compiler';
import { Findings } from './findings';
import { fromRoot, holdsRoot, LANGUAGE, PACKAGES, ROOT, whole } from './places';

/* nothing is written, so what says where to or what of is of no use; and a word an older compiler knew is one */
const WRITING = [
  'incremental',
  'composite',
  'tsBuildInfoFile',
  'outDir',
  'outFile',
  'declarationDir',
  'emitDeclarationOnly',
  'plugins',
];

/** The texts that come with the library: of the language, by the names of their files, and of packages, by package. */
export interface Declarations {
  readonly language: Readonly<Record<string, string>>;
  readonly packages: Readonly<Record<string, Readonly<Record<string, string>>>>;
}

/* the compiler's own reading of the patterns of a tsconfig.json, which its declarations leave out */
interface MatchesFiles {
  readonly matchFiles: (
    folder: string,
    endings: readonly string[] | undefined,
    excluded: readonly string[] | undefined,
    included: readonly string[] | undefined,
    matchCase: boolean,
    current: string,
    depth: number | undefined,
    entries: (path: string) => { files: string[]; directories: string[] },
    real: (path: string) => string,
  ) => string[];
}

const CODE = /\.[cm]?tsx?$/;
const CONFIG = 'tsconfig.json';
/* a configuration and those it names: what a tool of the project made of them is no reason to look further */
const MOST_CONFIGS = 50;

/* a set of files that is checked together, with the options they are checked with */
interface Checked {
  readonly key: string;
  readonly names: readonly string[];
  readonly options: Compiler.CompilerOptions;
  readonly faults: readonly Compiler.Diagnostic[];
}
interface Kept {
  readonly options: string;
  readonly program: Compiler.Program;
}

/** The compiler over one folder, and what it was handed of it. */
export class FolderCompiler {
  token = '';
  private readonly held = new Map<string, Held | null>();
  private files = new Set<string>();
  private folders = new Set<string>();
  private lacks = new Set<string>();
  /* the syntax of each file that was read, by the options it was read with */
  private readonly syntax = new Map<string, { text: string; file: Compiler.SourceFile }>();
  private readonly programs = new Map<string, Kept>();
  /* a file came, went or is another package.json since the programs were made: what a name leads to may be another */
  private moved = true;

  private readonly ts: TypeScript;
  private readonly declarations: Declarations;

  constructor(ts: TypeScript, declarations: Declarations) {
    this.ts = ts;
    this.declarations = declarations;
  }

  /** Checks the folder with what was handed now and before, or says what it lacks. */
  check(asked: CheckAsked): CheckAnswer {
    this.take(asked);
    this.lacks = new Set();
    const { ts } = this;
    const findings = new Findings(ts, path => this.there(path));
    const sets = this.sets();
    if (this.lacks.size) {
      return { lacks: [...this.lacks] };
    }
    const made = sets.map(set => ({ set, program: this.programOf(set) }));
    if (this.lacks.size) {
      return { lacks: [...this.lacks] };
    }
    for (const { set, program } of made) {
      findings.add(this.faultsOf(set, program), program);
    }
    const { found, missing } = findings.result();
    /* whether a file that is no code is there may still have to be asked */
    if (this.lacks.size) {
      return { lacks: [...this.lacks] };
    }
    for (const { set, program } of made) {
      this.programs.set(set.key, { options: JSON.stringify(set.options), program });
    }
    this.moved = false;
    return { found: once(found), missing, version: ts.version };
  }

  private take({ token, files, held }: CheckAsked): void {
    this.token = token;
    const were = this.files;
    this.files = new Set(files.map(whole));
    this.folders = new Set();
    for (const path of this.files) {
      for (let cut = path.lastIndexOf('/'); cut > ROOT.length; cut = path.lastIndexOf('/', cut - 1)) {
        this.folders.add(path.slice(0, cut));
      }
    }
    this.moved ||= were.size !== this.files.size || [...were].some(path => !this.files.has(path));
    for (const [path, now] of Object.entries(held)) {
      const was = this.held.get(whole(path));
      this.moved ||= typeof was !== typeof now || was === null || now === null || path.endsWith('package.json');
      this.held.set(whole(path), now);
    }
  }

  /* ---- what the compiler reads ----------------------------------------------------------------------------------- */

  /* what a path holds; one nobody handed over yet is asked for, and holds nothing for now */
  private at(asked: string): Held | null {
    const path = asked.length > 1 && asked.endsWith('/') ? asked.slice(0, -1) : asked;
    if (path.startsWith(`${LANGUAGE}/`)) {
      const text = this.declarations.language[path.slice(LANGUAGE.length + 1)];
      return text === undefined ? null : { text };
    }
    if (path === PACKAGES || path.startsWith(`${PACKAGES}/`)) {
      return this.packaged(path);
    }
    if (holdsRoot(path) || this.folders.has(path)) {
      return 'folder';
    }
    if (!path.startsWith('/~1/') && path !== '/~1') {
      return null;
    }
    const held = this.held.get(path);
    if (held !== undefined) {
      return held;
    }
    /* nothing is in a folder that is not there */
    const folder = path.slice(0, path.lastIndexOf('/'));
    if (!holdsRoot(folder) && !this.folders.has(folder) && this.at(folder) !== 'folder') {
      return null;
    }
    this.lacks.add(fromRoot(path));
    return null;
  }
  private packaged(path: string): Held | null {
    for (const [name, files] of Object.entries(this.declarations.packages)) {
      const folder = `${PACKAGES}/${name}`;
      if (path === folder || folder.startsWith(`${path}/`)) {
        return 'folder';
      }
      if (path.startsWith(`${folder}/`)) {
        const text = files[path.slice(folder.length + 1)];
        return text === undefined ? null : { text };
      }
    }
    return null;
  }
  private there(path: string): boolean {
    return this.at(path) !== null;
  }
  private textAt(path: string): string | undefined {
    const held = this.at(path);
    return held && held !== 'folder' ? held.text : undefined;
  }

  private hostOf(options: Compiler.CompilerOptions): Compiler.CompilerHost {
    const { ts } = this;
    const by = JSON.stringify([options.module, options.moduleDetection, options.jsx, options.jsxImportSource]);
    return {
      fileExists: path => this.textAt(path) !== undefined,
      readFile: path => this.textAt(path),
      directoryExists: path => this.at(path) === 'folder',
      realpath: path => {
        const held = this.at(path);
        return held && held !== 'folder' && held.real !== undefined ? whole(held.real) : path;
      },
      getSourceFile: (path, how) => {
        const text = this.textAt(path);
        if (text === undefined) {
          return undefined;
        }
        const target = typeof how === 'object' ? [how.languageVersion, how.impliedNodeFormat] : [how];
        const key = `${path}\n${by}\n${target.join()}`;
        const was = this.syntax.get(key);
        if (was?.text === text) {
          return was.file;
        }
        const file = ts.createSourceFile(path, text, how);
        this.syntax.set(key, { text, file });
        return file;
      },
      getDefaultLibFileName: of => `${LANGUAGE}/${ts.getDefaultLibFileName(of)}`,
      getDefaultLibLocation: () => LANGUAGE,
      getCurrentDirectory: () => ROOT,
      getCanonicalFileName: path => path,
      useCaseSensitiveFileNames: () => true,
      getNewLine: () => '\n',
      writeFile: () => undefined,
      hasInvalidatedResolutions: () => this.moved,
    };
  }

  /* ---- what is checked ------------------------------------------------------------------------------------------- */

  /* the files the folder's tsconfig.json names, and those of every tsconfig.json in the folder that it refers to; or
     every file of TypeScript, as a component for the browser is made, where it has none */
  private sets(): Checked[] {
    const { ts } = this;
    const first = `${ROOT}/${CONFIG}`;
    if (this.textAt(first) === undefined) {
      if (this.lacks.size) {
        return [];
      }
      return [
        {
          key: '',
          names: [...this.files].filter(path => CODE.test(path)),
          options: {
            strict: true,
            target: ts.ScriptTarget.ES2022,
            lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
            module: ts.ModuleKind.ESNext,
            moduleResolution: ts.ModuleResolutionKind.Bundler,
            jsx: ts.JsxEmit.ReactJSX,
            skipLibCheck: true,
            noEmit: true,
          },
          faults: [],
        },
      ];
    }
    const sets: Checked[] = [];
    const paths = [first];
    /* those it finds on the way are looked at too */
    for (const path of paths) {
      if (sets.length === MOST_CONFIGS) {
        break;
      }
      if (this.textAt(path) === undefined) {
        sets.push({ key: path, names: [], options: {}, faults: [this.gone(path)] });
        continue;
      }
      const { set, refers } = this.configured(path);
      sets.push(set);
      paths.push(...refers.filter(one => one.startsWith(`${ROOT}/`) && !paths.includes(one)));
    }
    return sets;
  }
  /* that a configuration another refers to is not there, as the compiler says it */
  private gone(path: string): Compiler.Diagnostic {
    return {
      category: this.ts.DiagnosticCategory.Error,
      code: 6053,
      messageText: `File '${path}' not found.`,
      file: undefined,
      start: undefined,
      length: undefined,
    };
  }
  private configured(path: string): { set: Checked; refers: string[] } {
    const { ts } = this;
    const file = ts.readJsonConfigFile(path, at => this.textAt(at));
    const read = ts.parseJsonSourceFileConfigFileContent(
      file,
      {
        useCaseSensitiveFileNames: true,
        fileExists: at => this.textAt(at) !== undefined,
        readFile: at => this.textAt(at),
        directoryExists: at => this.at(at) === 'folder',
        readDirectory: (folder, endings, excluded, included, depth) =>
          (ts as unknown as MatchesFiles).matchFiles(
            folder,
            endings,
            excluded,
            included,
            true,
            ROOT,
            depth,
            at => this.entries(at),
            at => at,
          ),
      },
      path.slice(0, path.lastIndexOf('/')),
      undefined,
      path,
    );
    /* the options stay the object they are: the compiler keeps the file it read them from on it, out of sight of a copy,
       to say at which line of that file a fault is */
    const { options } = read;
    for (const name of WRITING) {
      options[name] = undefined;
    }
    options.noEmit = true;
    options.ignoreDeprecations = '6.0';
    const refers = (read.projectReferences ?? []).map(one => ts.resolveProjectReferencePath(one));
    return {
      set: {
        key: path,
        names: read.fileNames,
        options,
        faults: [
          ...((file as unknown as { parseDiagnostics?: Compiler.Diagnostic[] }).parseDiagnostics ?? []),
          ...read.errors,
        ].filter((one, at, all) => all.indexOf(one) === at),
      },
      refers,
    };
  }
  /* what a folder holds, as far as its files were named: what the patterns of a tsconfig.json choose from */
  private entries(folder: string): { files: string[]; directories: string[] } {
    const under = folder.endsWith('/') ? folder : `${folder}/`;
    const own = (paths: Iterable<string>): string[] =>
      [...paths]
        .filter(path => path.startsWith(under) && !path.includes('/', under.length))
        .map(path => path.slice(under.length));
    return { files: own(this.files), directories: own(this.folders) };
  }

  private programOf(set: Checked): Compiler.Program {
    const was = this.programs.get(set.key);
    return this.ts.createProgram({
      rootNames: set.names,
      options: set.options,
      host: this.hostOf(set.options),
      configFileParsingDiagnostics: set.faults,
      ...(was && was.options === JSON.stringify(set.options) ? { oldProgram: was.program } : {}),
    });
  }
  /* what is wrong, in the order and as far as the compiler run by hand says it: what the types say only where the syntax
     and the options are right */
  private faultsOf(set: Checked, program: Compiler.Program): readonly Compiler.Diagnostic[] {
    /* a folder that has no file yet is no fault of its tsconfig.json */
    const config = set.faults.filter(one => one.code !== NO_FILES);
    if (!set.names.length) {
      return config;
    }
    const syntax = program.getSyntacticDiagnostics();
    if (syntax.length) {
      return [...config, ...syntax];
    }
    const options = [...program.getOptionsDiagnostics(), ...program.getGlobalDiagnostics()];
    /* types that are not installed are no reason to say nothing of the rest */
    if (options.some(one => one.code !== NO_TYPES)) {
      return [...config, ...options];
    }
    const types = program.getSemanticDiagnostics();
    return [
      ...config,
      ...options,
      ...types,
      ...(set.options.declaration && !types.length ? program.getDeclarationDiagnostics() : []),
    ];
  }
}
/* TS18003: No inputs were found in config file */
const NO_FILES = 18003;
/* TS2688: Cannot find type definition file for */
const NO_TYPES = 2688;

/* a file two configurations name is said to be wrong once */
function once(found: readonly CheckFound[]): CheckFound[] {
  const seen = new Set<string>();
  return found.filter(one => {
    const key = JSON.stringify(one);
    return !seen.has(key) && seen.add(key);
  });
}
