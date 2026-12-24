/* The Python of an item as one program: the module each import leads to, by the packages its files are in, and where the
   program begins: the scripts of a pyproject.toml, a module that is run by itself, and an application a server runs. */
import type {
  Fn,
  Import,
  Module,
  ProgramSeen,
  SourceFile,
  Start,
  Step,
  TypeSeen,
} from '../../../../libraries/library-dependencies/0.0.1/public';
import { readPyproject } from '../../../../libraries/library-python/0.0.1/public';

/* the files that say what a program is, and those with source */
export const LOOKED = {
  manifests: ['pyproject.toml', 'setup.py', 'setup.cfg', 'requirements.txt'],
  endings: ['.py'],
  skip: ['test', 'tests', 'site-packages', 'migrations', 'fixtures', 'docs'],
};
/** Whether a file is source that is read. */
export const isSource = (path: string): boolean =>
  path.endsWith('.py') && !/(^|\/)(test_[^/]*|[^/]*_test|conftest|setup|noxfile)\.py$/.test(path);

/* what the parser (parser.ts) says of a file */
interface Imported {
  readonly name: string;
  readonly from: string;
  readonly what?: string;
  readonly level: number;
}
interface Parsed {
  readonly file: string;
  readonly imports: readonly Imported[];
  readonly all: ReadonlyArray<{ readonly from: string; readonly level: number }>;
  readonly types: ReadonlyArray<TypeSeen & { readonly record?: true }>;
  readonly functions: readonly Fn[];
  readonly body: readonly Step[];
}
export interface Answered {
  readonly modules: readonly Parsed[];
  readonly notes: ProgramSeen['notes'];
}

const upOf = (path: string): string => path.slice(0, Math.max(path.lastIndexOf('/'), 0));

/* the modules of the files, each by the name the program imports it by */
class Names {
  private readonly ids = new Map<string, string>();
  private readonly packages: ReadonlySet<string>;
  constructor(files: readonly string[]) {
    this.packages = new Set(files.filter(one => /(^|\/)__init__\.py$/.test(one)).map(upOf));
    const taken = new Set<string>();
    for (const file of files) {
      const name = this.nameOf(file);
      const id = taken.has(name) ? file.replace(/\.py$/, '').replaceAll('/', '.') : name;
      taken.add(id);
      this.ids.set(file, id);
    }
  }
  /* reading_collector.store of src/reading_collector/store.py: from the topmost folder that is a package */
  private nameOf(file: string): string {
    let top = upOf(file);
    while (this.packages.has(top)) {
      top = upOf(top);
    }
    /* a folder without an __init__.py is a package too, but for one that holds the source */
    const path = this.packages.has(upOf(file))
      ? file.slice(top ? top.length + 1 : 0)
      : file.replace(/^(.*\/)?src\//, '');
    return path.replace(/(\/__init__)?\.py$/, '').replaceAll('/', '.');
  }
  idOf(file: string): string {
    return this.ids.get(file) ?? file;
  }
  /* the module a name says in a file, one beside it before one that is elsewhere */
  leads(file: string, from: string, level: number): string | undefined {
    const ids = [...this.ids.values()];
    if (level > 0) {
      const own = this.idOf(file).split('.');
      const steps = file.endsWith('__init__.py') ? level - 1 : level;
      const name = [...own.slice(0, own.length - steps), ...(from ? [from] : [])].join('.');
      return ids.find(one => one === name);
    }
    const beside = [...this.idOf(file).split('.').slice(0, -1), from].join('.');
    return ids.find(one => one === from) ?? ids.find(one => one === beside);
  }
  /* the modules in a package */
  within(id: string): string[] {
    return [...this.ids.values()].filter(one => one.startsWith(`${id}.`) && !one.slice(id.length + 1).includes('.'));
  }
}

function imported(names: Names, file: string, { name, from, what, level }: Imported): Import {
  const whole = what === undefined ? undefined : names.leads(file, from ? `${from}.${what}` : what, level);
  if (whole !== undefined) {
    return { name, from, module: whole };
  }
  const module = names.leads(file, from, level);
  return {
    name,
    from,
    ...(module === undefined ? {} : { module }),
    ...(what === undefined ? {} : { what }),
  };
}

const LAST = (path: string): string => path.slice(path.lastIndexOf('/') + 1).replace(/\.py$/, '');
/* a program by the folder it is in where its file has a name that says nothing: load_forecast of load_forecast/main.py */
function labelOf(file: string): string {
  const folder = upOf(file)
    .split('/')
    .filter(one => one && one !== 'src')
    .at(-1);
  return ['main', '__main__', 'app', 'server', 'run', '__init__'].includes(LAST(file)) && folder ? folder : LAST(file);
}
/* an application that a server runs, as FastAPI, which begins where it is made */
const isServed = (one: Step): boolean =>
  one.is === 'let' &&
  one.to?.is === 'call' &&
  /^((fastapi\.)?FastAPI|(flask\.)?Flask|(litestar\.)?Litestar)\(/.test(one.to.code ?? '');
const does = (one: Step): boolean => (one.is === 'do' && one.of.is === 'call') || one.is === 'loop' || one.is === 'try';

/* where the program begins: what is installed of it as a command, and otherwise what is run by itself or served */
function startsOf(modules: readonly Module[], manifests: readonly SourceFile[]): Start[] {
  const scripts = manifests
    .filter(one => one.path.endsWith('pyproject.toml'))
    .flatMap(one => scriptsOf(one.text))
    .flatMap(({ name, target }): Start[] => {
      const [module, call] = target.split(':');
      const own = modules.find(one => one.id === module.trim());
      return own && call && own.functions.some(one => one.name === call.trim())
        ? [{ module: own.id, call: call.trim(), label: name }]
        : [];
    });
  /* a module that only begins what is a script as well is that script */
  const said = (one: Module): boolean =>
    scripts.some(
      each =>
        each.module === one.id || one.imports.some(other => other.module === each.module && other.what === each.call),
    );
  const alone = modules
    .filter(one => one.functions.some(each => each.name === '__main__') && !said(one))
    .map((one): Start => ({ module: one.id, call: '__main__', label: labelOf(one.file) }));
  const taken = new Set([...scripts, ...alone].map(one => one.module));
  const served = modules
    .filter(
      one => !taken.has(one.id) && !said(one) && (one.body.some(isServed) || /(^|\/)__main__\.py$/.test(one.file)),
    )
    .map((one): Start => ({ module: one.id, label: labelOf(one.file) }));
  const starts = [...scripts, ...alone, ...served];
  if (starts.length) {
    return starts;
  }
  const used = new Set(modules.flatMap(one => one.imports.flatMap(each => (each.typed ? [] : (each.module ?? [])))));
  return modules
    .filter(one => !used.has(one.id) && one.body.some(does))
    .map(one => ({ module: one.id, label: labelOf(one.file) }));
}

/* settings that pydantic reads from the environment, so what the source says of a field is only what it is without that */
const isSettings = (module: Module, { bases }: TypeSeen): boolean =>
  bases.some(base => {
    const [first, ...rest] = base.split('.');
    const from = module.imports.find(one => one.name === first);
    return from?.from === 'pydantic_settings' && (from.what ?? rest.join('.')) === 'BaseSettings';
  });
const asked = (type: TypeSeen): TypeSeen =>
  type.makes
    ? { ...type, makes: { ...type.makes, params: type.makes.params.map(({ kept: _, ...one }) => one) } }
    : type;

/* A record of values with something to ask it, as a period or an amount, is data as well, unless something that is none
   takes it, as what a collector writes with. */
class Records {
  private readonly own = new Map<string, TypeSeen>();
  private readonly data = new Set<string>();
  constructor(
    private readonly modules: readonly Module[],
    parsed: readonly Parsed[],
  ) {
    parsed.forEach((one, at) => {
      for (const type of one.types) {
        const id = `${modules[at].id}.${type.name}`;
        this.own.set(id, type);
        if (type.data || (type.record && !type.bases.length)) {
          this.data.add(id);
        }
      }
    });
    while (this.fewer()) {
      /* what one of them is not decides on another */
    }
  }
  isData(module: Module, type: TypeSeen): boolean {
    return this.data.has(`${module.id}.${type.name}`);
  }
  private fewer(): boolean {
    const before = this.data.size;
    for (const module of this.modules) {
      for (const type of module.types) {
        const takes = (type.makes?.params ?? []).map(one => ({ one, id: this.idOf(module, one.type?.name) }));
        const id = `${module.id}.${type.name}`;
        const isRecord = this.data.has(id) && !type.data;
        if (
          isRecord &&
          takes.some(
            ({ one, id: of }) => !one.type?.value && !this.data.has(of ?? '') && !this.isAmount(module, one.type?.name),
          )
        ) {
          this.data.delete(id);
        }
        if (!this.data.has(id)) {
          takes.filter(each => !this.own.get(each.id ?? '')?.data).forEach(each => this.data.delete(each.id ?? ''));
        }
      }
    }
    return this.data.size < before;
  }
  /* numbers in rows and tables, by the package they are of or by a name the source has for them */
  private isAmount(module: Module, name = ''): boolean {
    const [first] = name.split('.');
    const from = module.imports.find(one => one.name === first);
    if (from?.module === undefined) {
      return from
        ? /^(numpy|pandas|polars)\b/.test(from.from)
        : module.body.some(one => one.is === 'let' && one.name === first);
    }
    const there = this.modules.find(one => one.id === from.module);
    return !!there && there !== module && this.isAmount(there, from.what);
  }
  private idOf(module: Module, name: string | undefined): string | undefined {
    const from = module.imports.find(one => one.name === name);
    return from ? `${from.module}.${from.what}` : name && `${module.id}.${name}`;
  }
}

/** The program the parser found in the files. */
export function programOf(answered: Answered, manifests: readonly SourceFile[]): ProgramSeen {
  const names = new Names(answered.modules.map(one => one.file));
  const read = answered.modules.map((one): Module => {
    const id = names.idOf(one.file);
    const own = one.imports.map(each => imported(names, one.file, each));
    const known = new Set(own.map(each => each.name));
    /* what is in a package is a name of it, once it was imported by its whole name */
    const within = names
      .within(id)
      .map((module): Import => ({ name: module.slice(id.length + 1), from: module, module, typed: true }))
      .filter(each => !known.has(each.name));
    return {
      id,
      file: one.file,
      imports: [...own, ...within],
      all: one.all.flatMap(each => names.leads(one.file, each.from, each.level) ?? []),
      types: one.types,
      functions: one.functions,
      body: one.body,
    };
  });
  const records = new Records(read, answered.modules);
  const modules = read.map(one => ({
    ...one,
    types: one.types
      .map(type => (isSettings(one, type) ? asked(type) : type))
      .map(type => (records.isData(one, type) ? { ...type, data: true } : type)),
  }));
  return {
    modules,
    starts: startsOf(modules, manifests),
    notes: answered.notes,
    files: answered.modules.length + answered.notes.length,
  };
}
function scriptsOf(text: string): ReadonlyArray<{ readonly name: string; readonly target: string }> {
  return readPyproject(text).scripts;
}
