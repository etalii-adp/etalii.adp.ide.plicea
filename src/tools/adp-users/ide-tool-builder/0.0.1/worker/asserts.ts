/* What the tests of a tool are written with, as node:test and node:assert/strict have it, for the worker, which reaches
   no module of Node: test, describe and the hooks, and the assertions the tests of Plicea's tools use. */
type Body = () => unknown;
interface Entry {
  readonly name: string;
  readonly body: Body;
  readonly before: readonly Body[];
  readonly after: readonly Body[];
}

/** The tests of a tool, as its test files name them when they are imported. */
export class Suite {
  readonly entries: Entry[] = [];
  private readonly names: string[] = [];
  private hooks: { before: Body[]; after: Body[] } = { before: [], after: [] };

  /** What an import of node:test is given. */
  readonly module = {
    test: (name: string, ...rest: unknown[]): Promise<void> => this.add(name, rest),
    it: (name: string, ...rest: unknown[]): Promise<void> => this.add(name, rest),
    describe: (name: string, ...rest: unknown[]): void => {
      this.within(name, rest);
    },
    before: (body: Body): void => {
      this.hooks.before.push(once(body));
    },
    beforeEach: (body: Body): void => {
      this.hooks.before.push(body);
    },
    after: (body: Body): void => {
      this.hooks.after.push(body);
    },
    afterEach: (body: Body): void => {
      this.hooks.after.push(body);
    },
  };

  private add(name: string, rest: readonly unknown[]): Promise<void> {
    const body = rest.find((one): one is Body => typeof one === 'function') ?? (() => undefined);
    const { before, after } = this.hooks;
    this.entries.push({ name: [...this.names, name].join(' > '), body, before, after });
    return Promise.resolve();
  }
  private within(name: string, rest: readonly unknown[]): void {
    const outer = this.hooks;
    this.hooks = { before: [...outer.before], after: [...outer.after] };
    this.names.push(name);
    rest.find((one): one is Body => typeof one === 'function')?.();
    this.names.pop();
    this.hooks = outer;
  }
}
const once = (body: Body): Body => {
  let made: { readonly answer: unknown } | undefined;
  return () => (made ??= { answer: body() }).answer;
};

const shown = (value: unknown): string => {
  try {
    const text = typeof value === 'string' ? JSON.stringify(value) : String(JSON.stringify(value, null, 2));
    return text.length > 1500 ? `${text.slice(0, 1500)}…` : text;
  } catch {
    return String(value);
  }
};
const failed = (message: string | undefined, otherwise: string): never => {
  throw new Error(message ? `${message}\n${otherwise}` : otherwise);
};
const isObject = (value: unknown): value is object => typeof value === 'object' && value !== null;

/** Whether two values are the same, all the way down, as assert.deepStrictEqual holds them. */
export function same(one: unknown, other: unknown): boolean {
  if (Object.is(one, other)) {
    return true;
  }
  if (!isObject(one) || !isObject(other) || Object.getPrototypeOf(one) !== Object.getPrototypeOf(other)) {
    return false;
  }
  if (one instanceof Map && other instanceof Map) {
    return same([...one], [...other]);
  }
  if (one instanceof Set && other instanceof Set) {
    return same([...one], [...other]);
  }
  if (one instanceof Date && other instanceof Date) {
    return one.getTime() === other.getTime();
  }
  if (one instanceof RegExp && other instanceof RegExp) {
    return one.source === other.source && one.flags === other.flags;
  }
  const [mine, theirs] = [Object.entries(one), new Map(Object.entries(other))];
  return mine.length === theirs.size && mine.every(([key, value]) => theirs.has(key) && same(value, theirs.get(key)));
}

/* whether what was thrown is what was expected: words that fit a pattern, or an object whose members it has */
const expectedOf = (thrown: unknown, expected: unknown): boolean => {
  if (expected instanceof RegExp) {
    return expected.test(String(thrown));
  }
  if (typeof expected === 'function') {
    return expected.prototype !== undefined && thrown instanceof expected
      ? true
      : (expected as (value: unknown) => unknown)(thrown) === true;
  }
  return (
    !isObject(expected) ||
    Object.entries(expected).every(([key, value]) => {
      const has = (thrown as Record<string, unknown>)[key];
      return value instanceof RegExp ? value.test(String(has)) : same(has, value);
    })
  );
};
const heldTo = (thrown: unknown, expected: unknown): void => {
  if (!expectedOf(thrown, expected)) {
    failed(undefined, `It threw ${String(thrown)}, which is not what was expected.`);
  }
};

const ok = (value: unknown, message?: string): void => {
  if (!value) {
    failed(message, `Expected a value that is true, and it is ${shown(value)}.`);
  }
};
const equal = (one: unknown, other: unknown, message?: string): void => {
  if (!Object.is(one, other)) {
    failed(message, `Expected ${shown(other)}, and it is ${shown(one)}.`);
  }
};
const deepEqual = (one: unknown, other: unknown, message?: string): void => {
  if (!same(one, other)) {
    failed(message, `Expected ${shown(other)}, and it is ${shown(one)}.`);
  }
};
const throws = (run: Body, expected?: unknown, message?: string): void => {
  let thrown: { readonly error: unknown } | undefined;
  try {
    run();
  } catch (error) {
    thrown = { error };
  }
  if (!thrown) {
    failed(typeof expected === 'string' ? expected : message, 'It was expected to throw, and it did not.');
  } else {
    heldTo(thrown.error, expected);
  }
};
const rejects = async (run: Promise<unknown> | Body, expected?: unknown): Promise<void> => {
  let thrown: { readonly error: unknown } | undefined;
  try {
    await (typeof run === 'function' ? run() : run);
  } catch (error) {
    thrown = { error };
  }
  if (!thrown) {
    failed(undefined, 'It was expected to be refused, and it was not.');
  } else {
    heldTo(thrown.error, expected);
  }
};

const assertions = {
  ok,
  equal,
  strictEqual: equal,
  notEqual(one: unknown, other: unknown, message?: string): void {
    if (Object.is(one, other)) {
      failed(message, `Expected another value than ${shown(other)}.`);
    }
  },
  deepEqual,
  deepStrictEqual: deepEqual,
  notDeepEqual(one: unknown, other: unknown, message?: string): void {
    if (same(one, other)) {
      failed(message, `Expected another value than ${shown(other)}.`);
    }
  },
  match(text: string, pattern: RegExp, message?: string): void {
    if (!pattern.test(text)) {
      failed(message, `Expected words that fit ${String(pattern)}, and they are ${shown(text)}.`);
    }
  },
  doesNotMatch(text: string, pattern: RegExp, message?: string): void {
    if (pattern.test(text)) {
      failed(message, `Expected words that do not fit ${String(pattern)}, and they are ${shown(text)}.`);
    }
  },
  throws,
  doesNotThrow(run: Body): void {
    run();
  },
  rejects,
  async doesNotReject(run: Promise<unknown> | Body): Promise<void> {
    await (typeof run === 'function' ? run() : run);
  },
  fail(message?: string): never {
    return failed(message, 'It failed.');
  },
};
/** What an import of node:assert/strict is given. */
export const asserts = Object.assign((value: unknown, message?: string) => {
  ok(value, message);
}, assertions);
