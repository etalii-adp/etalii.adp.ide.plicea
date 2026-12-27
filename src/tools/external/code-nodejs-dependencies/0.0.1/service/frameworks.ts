/* The containers of TypeScript that are known here: that of NestJS, tsyringe and InversifyJS. Each says in its own way
   what answers for what and how long it lives, and what it does not say is unknown. */
import {
  codeOf,
  contained,
  type Expr,
  type Frameworks,
  type Handed,
  type Life,
  type Marked,
  type Place,
  type Registered,
  type Run,
  type Scope,
  type TypeAt,
  type Value,
} from '../../../../libraries/library-dependencies/0.0.1/public';
import { nth } from '../../../../../core/platform/present';

/* what something is registered under: a type, or a token by its text or its name */
const serviceOf = (value: Value | undefined): string =>
  value === undefined
    ? ''
    : value.is === 'type'
      ? value.at.id
      : value.is === 'text' || value.is === 'case'
        ? value.text
        : codeOf(value).replace(/^Symbol(?:\.for)?\("([^"]*)"\)$/, '$1');
const entry = (value: Value | undefined, name: string): Value | undefined =>
  value?.is === 'object' ? value.entries.get(name) : undefined;
const itemsOf = (value: Value | undefined): readonly Value[] =>
  value?.is === 'list'
    ? value.items.flatMap(one => (one.is === 'list' ? itemsOf(one) : [one]))
    : value?.is === 'some'
      ? value.of.flatMap(itemsOf)
      : [];
/* the decorators of something, by what each is called with the package it is of, and what it is handed */
function markOf(
  run: Run,
  marks: readonly Expr[] | undefined,
  scope: Scope,
  name: RegExp,
): readonly Value[] | undefined {
  for (const one of marks ?? []) {
    const of = one.is === 'call' ? run.valueOf(one.of, scope) : run.valueOf(one, scope);
    if (of.is === 'unread' && name.test(of.path ?? '')) {
      return one.is === 'call' ? one.args.map(each => run.valueOf(each.value, scope)) : [];
    }
  }
  return undefined;
}
const marksOf = (run: Run, at: TypeAt, name: RegExp): readonly Value[] | undefined =>
  markOf(run, at.type.marks, run.scopeOf(at.module), name);
const placeOf = ({ module, type }: TypeAt, code: string): Place => ({ file: module.file, line: type.line ?? 0, code });

/* a provider that makes something with what the container hands it */
function made(run: Run, fn: Value, services: readonly string[]): Pick<Registered, 'type' | 'gives'> {
  return run.answerOf(
    run.laterOf(
      fn,
      services.map(one => ({ value: contained(one) })),
      true,
    ),
  );
}

/* ---- NestJS --------------------------------------------------------------------------------------------------------- */

const NEST = /^@nestjs\/common\.Injectable$/;
const NEST_LIVES: Readonly<Record<string, Life>> = {
  DEFAULT: 'singleton',
  REQUEST: 'scoped',
  TRANSIENT: 'transient',
};
function nestLife(options: Value | undefined): Life {
  const scope = entry(options, 'scope');
  return scope ? (NEST_LIVES[codeOf(scope).split('.').at(-1) ?? ''] ?? 'unknown') : 'singleton';
}
function provider(run: Run, one: Value, place: Place): void {
  if (one.is === 'type') {
    const life = nestLife(marksOf(run, one.at, NEST)?.at(0));
    run.registered.push({ service: one.at.id, type: one.at, life, how: 'type', place });
    return;
  }
  const provide = entry(one, 'provide');
  if (!provide) {
    return;
  }
  const service = serviceOf(provide);
  const as = entry(one, 'useClass');
  const value = entry(one, 'useValue');
  const same = entry(one, 'useExisting');
  const factory = entry(one, 'useFactory');
  if (as?.is === 'type') {
    const life = entry(one, 'scope') ? nestLife(one) : nestLife(marksOf(run, as.at, NEST)?.at(0));
    run.registered.push({ service, type: as.at, life, how: 'type', place });
  } else if (same) {
    run.registered.push({ service, life: 'singleton', how: 'type', same: serviceOf(same), place });
  } else if (factory) {
    const asks = itemsOf(entry(one, 'inject')).map(each => serviceOf(entry(each, 'token') ?? each));
    run.registered.push({ service, ...made(run, factory, asks), life: nestLife(one), how: 'factory', place });
  } else if (value) {
    run.registered.push({ service, ...run.answerOf(value), life: 'singleton', how: 'instance', place });
  } else {
    run.registered.push({ service, life: 'unknown', how: 'type', place });
  }
}
function nestModule(run: Run, of: Value, seen: Set<string>): void {
  const at = of.is === 'type' ? of.at : undefined;
  const dynamic = entry(of, 'module');
  if (dynamic) {
    nestModule(run, dynamic, seen);
  }
  if (at && seen.has(at.id)) {
    return;
  }
  const said = at ? marksOf(run, at, /^@nestjs\/common\.Module$/)?.at(0) : of;
  if (at) {
    seen.add(at.id);
  }
  const place = at ? placeOf(at, `@Module() ${at.type.name}`) : { file: '', line: 0, code: '' };
  itemsOf(entry(said, 'imports')).forEach(one => {
    nestModule(run, one, seen);
  });
  itemsOf(entry(said, 'providers')).forEach(one => {
    provider(run, one, place);
  });
  for (const one of itemsOf(entry(said, 'controllers'))) {
    if (one.is === 'type') {
      run.registered.push({ service: one.at.id, type: one.at, life: 'singleton', how: 'framework', place });
      run.roots.push({ type: one.at.id, note: 'Controller' });
    }
  }
}

/* ---- tsyringe ------------------------------------------------------------------------------------------------------- */

const LIFECYCLES: Readonly<Record<string, Life>> = {
  Singleton: 'singleton',
  Transient: 'transient',
  ContainerScoped: 'scoped',
  ResolutionScoped: 'scoped',
};
/* what the program itself asks for, which is then what the container has for it */
function asks(run: Run, args: readonly Handed[], place: Place, many = false): Value {
  const [of] = args;
  const service = serviceOf(of?.value);
  const last = service.split(/[.:/]/).at(-1) ?? service;
  const name = last ? nth(last, 0).toLowerCase() + last.slice(1) : service;
  run.asked.push({ name, type: service, by: 'asked', line: place.line, ...(many ? { many } : {}) });
  return contained(service);
}
function tsyringe(run: Run, does: string, args: readonly Handed[], place: Place, chain: Value): Value | undefined {
  const [token, as, options] = args.map(one => one.value);
  if (!token) {
    return undefined;
  }
  switch (does) {
    case 'register': {
      const said = entry(options, 'lifecycle');
      const life = said ? (LIFECYCLES[codeOf(said).split('.').at(-1) ?? ''] ?? 'unknown') : 'transient';
      const service = serviceOf(token);
      const type = as?.is === 'type' ? as : entry(as, 'useClass');
      const same = entry(as, 'useToken');
      const value = entry(as, 'useValue');
      const factory = entry(as, 'useFactory');
      if (type?.is === 'type') {
        run.registered.push({ service, type: type.at, life, how: 'type', place });
      } else if (same) {
        run.registered.push({ service, life, how: 'type', same: serviceOf(same), place });
      } else if (value) {
        run.registered.push({ service, ...run.answerOf(value), life: 'singleton', how: 'instance', place });
      } else if (factory) {
        run.registered.push({ service, ...made(run, factory, []), life, how: 'factory', place });
      }
      return chain;
    }
    case 'registerType':
      run.registered.push(
        as?.is === 'type'
          ? { service: serviceOf(token), type: as.at, life: 'transient', how: 'type', place }
          : { service: serviceOf(token), life: 'transient', how: 'type', same: serviceOf(as), place },
      );
      return chain;
    case 'registerSingleton': {
      const type = as ?? token;
      run.registered.push({
        service: serviceOf(token),
        ...(type.is === 'type' ? { type: type.at } : {}),
        life: 'singleton',
        how: 'type',
        place,
      });
      return chain;
    }
    case 'registerInstance':
      run.registered.push({
        service: serviceOf(token),
        ...(as ? run.answerOf(as) : {}),
        life: 'singleton',
        how: 'instance',
        place,
      });
      return chain;
    case 'resolve':
      return asks(run, args, place);
    case 'resolveAll':
      return asks(run, args, place, true);
    case 'createChildContainer':
      return chain;
    default:
      return undefined;
  }
}
/* a class that is marked for the container answers for itself where nothing was said of it */
function marked(run: Run): void {
  const asked = new Set(run.registered.map(one => one.service));
  for (const at of run.allTypes()) {
    const single = marksOf(run, at, /^tsyringe\.singleton$/);
    const scoped = marksOf(run, at, /^tsyringe\.scoped$/);
    const usual = marksOf(run, at, /^tsyringe\.(injectable|autoInjectable)$/);
    if ((single ?? scoped ?? usual) && !asked.has(at.id)) {
      const life = single ? 'singleton' : scoped ? 'scoped' : 'transient';
      const place = placeOf(at, `@${single ? 'singleton' : scoped ? 'scoped' : 'injectable'}()`);
      run.registered.push({ service: at.id, type: at, life, how: 'type', place });
    }
  }
}

/* ---- InversifyJS ---------------------------------------------------------------------------------------------------- */

const BINDING = 'inversify a binding';
const SCOPES: Readonly<Record<string, Life>> = {
  inSingletonScope: 'singleton',
  inTransientScope: 'transient',
  inRequestScope: 'scoped',
};
function inversify(run: Run, path: string, args: readonly Handed[], place: Place, of?: Value): Value | undefined {
  if (path === 'inversify.ContainerModule') {
    const bind: Value = { is: 'unread', code: 'bind', path: 'inversify.Container().bind', steady: true };
    const all: Value = { is: 'object', entries: new Map([['bind', bind]]) };
    for (const each of args) {
      const asks = each.value.is === 'function' ? each.value.fn.params.at(0) : undefined;
      run.laterOf(each.value, [{ value: asks?.parts || asks?.name !== 'bind' ? all : bind }], true);
    }
    return undefined;
  }
  const [, does] = /^inversify\.Container\(\)\.(\w+)$/.exec(path) ?? [];
  if (does === 'bind' || does === 'rebind') {
    return {
      is: 'unread',
      code: serviceOf(nth(args, 0).value),
      path: BINDING,
      steady: false,
      holds: [nth(args, 0).value],
    };
  }
  if (does === 'get' || does === 'getAsync' || does === 'getAll') {
    return asks(run, args, place, does === 'getAll');
  }
  const [, to] = /^inversify a binding\.(\w+)$/.exec(path) ?? [];
  if (to === undefined || of?.is !== 'unread') {
    return undefined;
  }
  const binding: Value = { ...of, code: of.code.replace(/\.\w+$/, ''), path: BINDING };
  const [token] = of.holds ?? [];
  const last = run.registered.at(-1);
  const value = args.at(0)?.value;
  if (SCOPES[to] && last) {
    last.life = SCOPES[to];
  } else if ((to === 'whenTargetNamed' || to === 'whenNamed') && last && value?.is === 'text') {
    last.key = value.text;
  } else if (token) {
    const service = serviceOf(token);
    const type = to === 'toSelf' ? token : to === 'to' ? value : undefined;
    if (type?.is === 'type') {
      run.registered.push({ service, type: type.at, life: 'transient', how: 'type', place });
    } else if (to === 'toConstantValue' && value) {
      run.registered.push({ service, ...run.answerOf(value), life: 'singleton', how: 'instance', place });
    } else if (to === 'toDynamicValue' && value) {
      run.registered.push({ service, ...made(run, value, []), life: 'transient', how: 'factory', place });
    } else if (to === 'toService' && value) {
      run.registered.push({ service, life: 'transient', how: 'type', same: serviceOf(value), place });
    }
  }
  return binding;
}

/* ---- together ------------------------------------------------------------------------------------------------------- */

const INJECTS = /^(@nestjs\/common\.Inject|tsyringe\.(inject|injectAll)|inversify\.(inject|multiInject))$/;
export const frameworks: Frameworks = {
  called(run, path, args, place, of) {
    if (/^@nestjs\/core\.NestFactory\.create\w*$/.test(path) && args.length) {
      nestModule(run, nth(args, 0).value, new Set());
      return undefined;
    }
    const [, does] = /^tsyringe\.container(?:\.createChildContainer\(\))?\.(\w+)$/.exec(path) ?? [];
    if (does !== undefined) {
      return tsyringe(run, does, args, place, {
        is: 'unread',
        code: 'container',
        path: 'tsyringe.container',
        steady: true,
      });
    }
    return path.startsWith('inversify') ? inversify(run, path, args, place, of) : undefined;
  },
  marked(run, marks, scope): Marked | undefined {
    const token = markOf(run, marks, scope, INJECTS);
    const named = markOf(run, marks, scope, /^inversify\.named$/)?.at(0);
    const optional = markOf(run, marks, scope, /^(@nestjs\/common\.Optional|inversify\.optional)$/);
    /* a package hands on what it has itself, as @InjectRepository() */
    const given = markOf(run, marks, scope, /^@nestjs\/(?!common\.)[\w/-]+\.Inject\w+$/);
    if (!token && !named && !optional && !given) {
      return undefined;
    }
    const of = token?.at(0);
    return {
      ...(of ? { type: serviceOf(of) } : {}),
      ...(named?.is === 'text' ? { key: named.text } : {}),
      ...(optional ? { optional: true } : {}),
      ...(given ? { given: true } : {}),
    };
  },
  ended(run) {
    if (run.asked.length || run.registered.length) {
      marked(run);
    }
  },
};
