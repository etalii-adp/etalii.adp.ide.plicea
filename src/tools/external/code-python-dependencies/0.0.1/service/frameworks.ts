/* The containers of Python that are known here: the dependencies of FastAPI, dependency-injector and injector. Each says
   in its own way what answers for what and how long it lives, and what it does not say is unknown. */
import {
  type Expr,
  type Fn,
  type Frameworks,
  type Given,
  type Handed,
  type Life,
  type Module,
  type Param,
  type Place,
  type Registered,
  type Run,
  type TypeAt,
  type Value,
  contained,
  objectsIn,
} from '../../../../libraries/library-dependencies/0.0.1/public';
import {
  PROVIDER,
  PROVIDERS,
  asks,
  bare,
  isMark,
  marked,
  pathOf,
  placeOf,
  provided,
  provider,
  providerCalled,
  serviceOf,
} from './provider';
import { nth } from '../../../../../core/platform/present';

/* ---- injector -------------------------------------------------------------------------------------------------------- */

const BINDER: Value = { is: 'unread', code: 'binder', path: 'injector.Binder', steady: true };
function scopeSaid(value: Value | undefined): Life | undefined {
  const path = pathOf(value);
  return /^injector\.(singleton|SingletonScope|threadlocal|ThreadLocalScope)$/.test(path)
    ? 'singleton'
    : /^injector\.(noscope|NoScope)$/.test(path)
      ? 'transient'
      : value
        ? 'unknown'
        : undefined;
}
const lifeOfMarks = (run: Run, marks: readonly Expr[] | undefined, module: Module): Life | undefined =>
  marked(run, marks, module, /^injector\.(singleton|threadlocal)$/) ? 'singleton' : undefined;
/* what a function of a program makes for a container, which hands it what its parameters say */
function madeBy(run: Run, fn: Value & { is: 'function' }): Pick<Registered, 'type' | 'gives'> {
  const { fn: does, scope } = fn;
  const handed = does.params.map(one => {
    const type = run.typeNamed(one.type?.name, scope.module);
    return { value: contained(type?.id ?? one.type?.text ?? one.name) };
  });
  return run.answerOf(run.laterOf(fn, handed, true));
}
function bind(run: Run, args: readonly Handed[], place: Place): void {
  const [token, second, third] = args;
  if (!token) {
    return;
  }
  const to = (args.find(one => one.name === 'to') ?? (second?.name === undefined ? second : undefined))?.value;
  const scope = (args.find(one => one.name === 'scope') ?? (third?.name === undefined ? third : undefined))?.value;
  const service = serviceOf(token.value);
  const target = to ?? token.value;
  if (target.is === 'type') {
    const life = scopeSaid(scope) ?? lifeOfMarks(run, target.at.type.marks, target.at.module) ?? 'transient';
    run.registered.push({ service, type: target.at, life, how: 'type', place });
  } else if (target.is === 'function') {
    run.registered.push({
      service,
      ...madeBy(run, target),
      life: scopeSaid(scope) ?? 'transient',
      how: 'factory',
      place,
    });
  } else {
    run.registered.push({ service, ...run.answerOf(target), life: 'singleton', how: 'instance', place });
  }
}
function configured(run: Run, module: Value): void {
  if (module.is === 'list') {
    module.items.forEach(one => {
      configured(run, one);
    });
  } else if (module.is === 'function') {
    run.laterOf(module, [{ value: BINDER }], true);
  } else if (module.is === 'type') {
    configured(run, run.make(module.at, [], placeOf(module.at.module, module.at.type.line, module.at.type.name)));
  }
  if (module.is !== 'made') {
    return;
  }
  const { at } = module.one;
  module.one.contained = true;
  const configure = run.functionOf(at, 'configure');
  if (configure) {
    run.laterOf(methodOf(configure, module), [{ value: BINDER }], true);
  }
  for (const own of run.lineOf(at)) {
    for (const fn of own.type.functions.filter(one =>
      marked(run, one.marks, own.module, /^injector\.(multi)?provider$/),
    )) {
      const service = run.typeNamed(fn.gives?.name, own.module)?.id ?? fn.gives?.text ?? fn.name;
      run.registered.push({
        service,
        ...madeBy(run, methodOf({ fn, at: own }, module)),
        life: lifeOfMarks(run, fn.marks, own.module) ?? 'transient',
        how: 'factory',
        place: placeOf(own.module, fn.line, `@provider ${fn.name}`),
      });
    }
  }
}
const methodOf = ({ fn, at }: { fn: Fn; at: TypeAt }, self: Value): Value & { is: 'function' } => ({
  is: 'function',
  fn,
  scope: { module: at.module, names: new Map(), self, type: at },
  self,
});
/* injector makes a class nothing was said of itself, with what its constructor takes */
function bound(run: Run): void {
  const known = new Set(run.registered.map(one => one.service));
  const waiting = [
    ...run.asked.map(one => one.type),
    ...run.registered.flatMap(one => (one.type ? run.takesOf(one.type).map(each => each.type) : [])),
  ];
  const types = new Map(run.allTypes().map(one => [one.id, one]));
  for (let service = waiting.shift(); service !== undefined; service = waiting.shift()) {
    const at = types.get(service);
    if (!at || known.has(service) || at.type.data || ['protocol', 'abstract'].includes(at.type.form)) {
      continue;
    }
    known.add(service);
    run.registered.push({
      service,
      type: at,
      life: lifeOfMarks(run, at.type.marks, at.module) ?? 'transient',
      how: 'type',
      place: placeOf(at.module, at.type.line, `class ${at.type.name}`),
    });
    waiting.push(...run.takesOf(at).map(one => one.type));
  }
}

/* ---- FastAPI --------------------------------------------------------------------------------------------------------- */

const ROUTE = /^fastapi\.(FastAPI|APIRouter)\(\)\.(get|post|put|delete|patch|head|options|websocket|api_route)$/;
const DEPENDS = /^fastapi\.(Depends|Security|params\.Depends)$/;
/* what a parameter depends on, said beside it, in its Annotated, or by a name for such a type */
function dependsOf(run: Run, param: Param, module: Module): { on?: Value; type?: TypeAt } | undefined {
  const scope = run.scopeOf(module);
  const own = param.marks?.find(one => isMark(run, one, scope, DEPENDS));
  const type = run.typeNamed(param.type?.name, module);
  if (own?.is === 'call') {
    return { ...(own.args[0] ? { on: run.valueOf(own.args[0].value, scope) } : {}), ...(type ? { type } : {}) };
  }
  if (type || param.type?.name === undefined || param.type.name.includes('.')) {
    return undefined;
  }
  const alias = run.valueOf({ is: 'name', name: param.type.name }, scope);
  const marks = alias.is === 'object' ? alias.entries.get('marks') : undefined;
  const said = alias.is === 'object' ? alias.entries.get('type') : undefined;
  const on = marks?.is === 'list' ? marks.items.find(one => pathOf(one) === DEPENDED) : undefined;
  return on?.is === 'unread'
    ? { ...(on.holds?.[0] ? { on: on.holds[0] } : {}), ...(said?.is === 'type' ? { type: said.at } : {}) }
    : undefined;
}
const DEPENDED = 'fastapi a dependency';
/* what something depends on: the service that answers for it, unless it only holds values, and what it is handed */
interface Depended {
  readonly service?: string;
  readonly value: Value;
}
type Seen = Map<string, Depended | undefined>;
/* what each parameter of a function or a class depends on, registered as well, by the service it is */
function dependencies(run: Run, params: readonly Param[], module: Module, seen: Seen): Map<string, Depended> {
  const services = new Map<string, Depended>();
  for (const param of params) {
    const one = dependsOf(run, param, module);
    const on = one?.on ?? (one?.type ? { is: 'type' as const, at: one.type } : undefined);
    const given = on && depended(run, on, one?.type, seen);
    if (given) {
      services.set(param.name, given);
    }
  }
  return services;
}
function depended(run: Run, on: Value, asked: TypeAt | undefined, seen: Seen): Depended | undefined {
  if (on.is === 'type') {
    const { at } = on;
    const maker = run.makerOf(at);
    if (at.type.data) {
      return undefined;
    }
    if (!seen.has(at.id)) {
      seen.set(at.id, { service: at.id, value: contained(at.id) });
      const from = maker ? dependencies(run, maker.fn.params, maker.at.module, seen) : new Map<string, Depended>();
      run.registered.push({
        service: at.id,
        type: at,
        life: 'scoped',
        how: 'type',
        ...givesOf(from),
        place: placeOf(at.module, at.type.line, `Depends(${at.type.name})`),
      });
    }
    return seen.get(at.id);
  }
  if (on.is !== 'function') {
    return undefined;
  }
  const { fn, scope } = on;
  const key = `${scope.module.id}.${fn.name}`;
  if (seen.has(key)) {
    return seen.get(key);
  }
  seen.set(key, undefined);
  const from = dependencies(run, fn.params, scope.module, seen);
  const there = new Set(run.objects);
  const value = run.laterOf(
    on,
    fn.params.map(one => ({ value: from.get(one.name)?.value ?? contained(one.name) })),
    true,
  );
  /* an object that was there already, or that is kept once it is made, is the same for every request */
  const single =
    objectsIn(value).some(one => there.has(one)) ||
    marked(run, fn.marks, scope.module, /^functools\.(lru_cache|cache)$/);
  const answer = run.answerOf(value);
  const said = run.typeNamed(fn.gives?.name, scope.module) ?? asked;
  if (!answer.type && !said) {
    return undefined;
  }
  const service = said?.id ?? answer.type?.id ?? key;
  if (said?.type.data || answer.type?.type.data) {
    /* settings and the like are handed on as they are, and nothing answers for them */
    seen.set(key, { value });
    return seen.get(key);
  }
  seen.set(key, { service, value: contained(service) });
  run.registered.push({
    service,
    ...answer,
    life: single ? 'singleton' : 'scoped',
    how: 'factory',
    place: placeOf(scope.module, fn.line, `Depends(${fn.name})`),
  });
  return seen.get(key);
}
function givesOf(from: ReadonlyMap<string, Depended>): Pick<Registered, 'gives'> {
  const services = [...from].flatMap(([name, { service }]) => (service === undefined ? [] : [[name, { service }]]));
  return services.length ? { gives: Object.fromEntries(services) as Record<string, Given> } : {};
}
/* the endpoints of an application, and what each depends on */
function endpoints(run: Run): void {
  const seen: Seen = new Map();
  for (const { fn, module } of run.allFunctions()) {
    if (!fn.marks || !marked(run, fn.marks, module, ROUTE)) {
      continue;
    }
    for (const [name, { service }] of dependencies(run, fn.params, module, seen)) {
      if (service !== undefined) {
        run.asked.push({ name, type: service, by: 'asked', ...(fn.line === undefined ? {} : { line: fn.line }) });
      }
    }
  }
}

/* ---- together ------------------------------------------------------------------------------------------------------- */

const uses = (run: Run, name: string): boolean =>
  run.allModules().some(one => one.imports.some(each => each.from === name || each.from.startsWith(`${name}.`)));

export const frameworks: Frameworks = {
  called(run, path, args, place, of) {
    const kind = PROVIDERS.exec(path)?.[1];
    if (kind !== undefined) {
      return kind === 'Configuration'
        ? { is: 'unread', code: 'config', steady: true }
        : provider(run, kind, args, place);
    }
    if (path === PROVIDER && of) {
      return providerCalled(run, of, place);
    }
    if (path === 'dependency_injector.wiring.Provide' && args.length) {
      return providerCalled(run, nth(args, 0).value, place);
    }
    if (path === 'injector.Injector') {
      args.forEach(one => {
        configured(run, one.value);
      });
      return undefined;
    }
    if (path === 'injector.Binder.bind' && args.length) {
      bind(run, args, place);
      return BINDER;
    }
    if (path === 'injector.Binder.install' && args.length) {
      configured(run, nth(args, 0).value);
      return BINDER;
    }
    if (/^injector\.Injector\(\)\.(get|create_object)$/.test(path) && args.length) {
      const service = serviceOf(nth(args, 0).value);
      return asks(run, service, bare(service), place);
    }
    if (DEPENDS.test(path)) {
      return {
        is: 'unread',
        code: 'Depends(…)',
        path: DEPENDED,
        steady: false,
        ...(args.length ? { holds: [nth(args, 0).value] } : {}),
      };
    }
    return undefined;
  },
  ended(run) {
    provided(run);
    if (uses(run, 'injector')) {
      bound(run);
    }
    if (uses(run, 'fastapi')) {
      endpoints(run);
    }
  },
};
