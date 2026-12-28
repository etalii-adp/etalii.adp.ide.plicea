/* What the frameworks of Python provide a program with, and how long it lives. */
import {
  type Expr,
  type Given,
  type Handed,
  type Life,
  type Module,
  type Param,
  type Place,
  type Run,
  type Scope,
  type TypeAt,
  type Value,
  contained,
} from '../../../../libraries/library-dependencies/0.0.1/public';
import { nth, present } from '../../../../../core/platform/present';

export const placeOf = (module: Module, line: number | undefined, code: string): Place => ({
  file: module.file,
  line: line ?? 0,
  code,
});
export const pathOf = (value: Value | undefined): string => (value?.is === 'unread' ? (value.path ?? '') : '');
export const isMark = (run: Run, mark: Expr, scope: Scope, path: RegExp): boolean =>
  path.test(pathOf(run.valueOf(mark.is === 'call' ? mark.of : mark, scope)));
export const marked = (run: Run, marks: readonly Expr[] | undefined, module: Module, path: RegExp): boolean =>
  (marks ?? []).some(one => isMark(run, one, run.scopeOf(module), path));
/* what something is registered under: a type, or what else the program names it by */
export const serviceOf = (value: Value): string =>
  value.is === 'type'
    ? value.at.id
    : value.is === 'text' || value.is === 'case'
      ? value.text
      : value.is === 'unread'
        ? value.code
        : '…';
/* what the program asks for itself, which is then what the container has for it */
export function asks(run: Run, service: string, name: string, place: Place): Value {
  run.asked.push({ name, type: service, by: 'asked', line: place.line });
  return contained(service);
}
export const bare = (service: string): string => {
  const last = service.split('.').at(-1) ?? service;
  return last.replace(/(?<=[a-z0-9])([A-Z])/g, '_$1').toLowerCase();
};

/* ---- dependency-injector --------------------------------------------------------------------------------------------- */

export const PROVIDERS = /^dependency_injector\.providers\.(\w+)$/;
export const PROVIDER = 'dependency_injector a provider';
const LIVES: Readonly<Record<string, Life>> = {
  Singleton: 'singleton',
  ThreadSafeSingleton: 'singleton',
  ThreadLocalSingleton: 'singleton',
  Resource: 'singleton',
  ContextLocalSingleton: 'scoped',
  Factory: 'transient',
  Callable: 'transient',
  Coroutine: 'transient',
};
/* what a provider makes, and what that is given to is asked for as */
interface Provided {
  readonly type?: TypeAt;
  readonly life: Life;
  readonly how: string;
  readonly gives: Record<string, Given>;
  readonly place: Place;
  readonly as: Set<string>;
}
/* the providers a value may be: the one a program chose, or any of several */
const providedOf = new WeakMap<Value, Provided>();
const inRun = new WeakMap<Run, Provided[]>();
const providersIn = (value: Value): Provided[] =>
  value.is === 'some'
    ? value.of.flatMap(providersIn)
    : value.is === 'list'
      ? value.items.flatMap(providersIn)
      : [providedOf.get(value) ?? []].flat();

/* what each parameter of a class or a function is given by the providers it is handed */
function givenBy(run: Run, params: readonly Param[], module: Module, args: readonly Handed[]): Record<string, Given> {
  const gives: Record<string, Given> = {};
  const inOrder = args.filter(one => one.name === undefined);
  params.forEach((param, at) => {
    const handed = args.find(one => one.name === param.name) ?? (param.rest ? undefined : inOrder[at]);
    const providers = handed ? providersIn(handed.value) : [];
    const types = providers.flatMap(one => one.type?.id ?? []);
    const asked = run.typeNamed(param.type?.name, module);
    for (const one of providers) {
      if (asked && one.type && asked.id !== one.type.id) {
        one.as.add(asked.id);
      }
    }
    if (types.length) {
      gives[param.name] = types.length === 1 ? { type: nth(types, 0) } : { all: types };
    }
  });
  return gives;
}
/* A provider a program states. */
export function provider(run: Run, kind: string, args: readonly Handed[], place: Place): Value {
  const [first, ...rest] = args;
  const value: Value = { is: 'unread', code: `${kind}(…)`, path: PROVIDER, steady: false };
  if (kind === 'Selector') {
    const choices = new Map(rest.flatMap(one => (one.name === undefined ? [] : [[one.name, one.value] as const])));
    const picked = run.pickOf(choices, present(first, 'first').value);
    /* the others are never made then */
    const made = providersIn(picked);
    const others = new Set([...choices.values()].flatMap(providersIn).filter(one => !made.includes(one)));
    inRun.set(
      run,
      (inRun.get(run) ?? []).filter(one => !others.has(one)),
    );
    run.failed ||= made.length === 0;
    return picked;
  }
  if (kind === 'List') {
    return { is: 'list', items: args.map(one => one.value) };
  }
  const life = LIVES[kind];
  let provided: Provided | undefined;
  if (first?.value.is === 'type') {
    const { at } = first.value;
    const maker = run.makerOf(at);
    const gives = maker ? givenBy(run, maker.fn.params, maker.at.module, rest) : {};
    provided = { type: at, life: life ?? 'unknown', how: 'type', gives, place, as: new Set() };
  } else if (first?.value.is === 'function') {
    const { fn, scope } = first.value;
    const gives = givenBy(run, fn.params, scope.module, rest);
    const said = run.typeNamed(fn.gives?.name, scope.module);
    const { type = said } = run.answerOf(
      run.laterOf(
        first.value,
        fn.params.map(one => ({ value: contained(gives[one.name]?.type ?? one.name) })),
        true,
      ),
    );
    provided = { ...(type ? { type } : {}), life: life ?? 'unknown', how: 'factory', gives, place, as: new Set() };
    if (said && type && said.id !== type.id) {
      provided.as.add(said.id);
    }
  } else if (kind === 'Object' && first) {
    provided = { ...run.answerOf(first.value), life: 'singleton', how: 'instance', gives: {}, place, as: new Set() };
  }
  if (provided?.type) {
    providedOf.set(value, provided);
    inRun.set(run, [...(inRun.get(run) ?? []), provided]);
  }
  return value;
}
/* A provider that is made by a call. */
export function providerCalled(run: Run, of: Value, place: Place): Value | undefined {
  const [one] = providersIn(of);
  const service = one && ([...one.as][0] ?? one.type?.id);
  return service === undefined ? undefined : asks(run, service, bare(service), place);
}
/* what the providers of a run make, under what they were given as */
export function provided(run: Run): void {
  for (const { type, as, gives, ...one } of inRun.get(run) ?? []) {
    for (const service of as.size ? as : [type?.id ?? '']) {
      run.registered.push({
        service,
        ...(type ? { type } : {}),
        ...one,
        ...(Object.keys(gives).length ? { gives } : {}),
      });
    }
  }
}
