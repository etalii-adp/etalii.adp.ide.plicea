/* What the worker that checks files does (check-worker.ts): it loads the code of a tool when a file of it is first
   checked, and asks with its answer for what only the service has, as a file beside the one it checks, which it is given
   with the next thing it is asked (CheckAnswered, CheckAsked). */
import { ignored } from '../../../../log';
import { faceOwner, lendFaces, lendFor } from '../../../../loader/loaded';
import { moduleOf } from '../../../../loader/module-text';
import { PACKAGE_INDEX, packageSides, type PackageIndex, type ServiceSide } from '../../../../loader/packaged';
import type { LoadedCode } from '../../../../loader/set';
import type { ToolWork } from '../../../../platform/service/tool-work';
import {
  type BesideReader,
  type CheckAnswered,
  type CheckAsked,
  type CheckingTool,
  type CheckJob,
  type CheckNeed,
  type CheckResult,
  checkedWith,
  wordsOf,
} from '../check-job';

/* what was asked of the service and not given yet, each once however many wait for it */
class Needs {
  private readonly waiting = new Map<string, { readonly need: CheckNeed; readonly give: (value: unknown) => void }>();
  private readonly coming = new Map<string, Promise<unknown>>();
  private asked: () => void = () => undefined;

  ask(need: CheckNeed): Promise<unknown> {
    const key = `${need.of} ${need.name}`;
    let coming = this.coming.get(key);
    if (!coming) {
      coming = new Promise(give => {
        this.waiting.set(key, { need, give });
      });
      this.coming.set(key, coming);
      this.asked();
    }
    return coming;
  }
  give({ of, name }: CheckNeed, value: unknown): void {
    const key = `${of} ${name}`;
    this.waiting.get(key)?.give(value);
    this.waiting.delete(key);
  }
  all(): readonly CheckNeed[] {
    return [...this.waiting.values()].map(one => one.need);
  }
  /* done once something is asked for */
  some(): Promise<void> {
    return this.waiting.size ? Promise.resolve() : new Promise(done => (this.asked = done));
  }
}
interface Run {
  readonly needs: Needs;
  readonly result: Promise<CheckResult>;
}
const runs = new Map<number, Run>();

/* a loaded version of a tool as it is said here, without its text */
type LoadedSaid = Omit<LoadedCode, 'text'>;

/* ---- the code of the tools ------------------------------------------------------------------------------------ */

/* a page's worker loads a package by its address; a thread of the program has none, and is given the text */
const place = (globalThis as { readonly location?: { readonly href: string } }).location?.href;
/* the code of the tools is every check's, so what is asked for of it is too */
const shared = new Needs();
const textOf = async (need: CheckNeed): Promise<string> => {
  const text = await shared.ask(need);
  if (typeof text !== 'string') {
    throw new Error(`${need.name} is not among the tools`);
  }
  return text;
};
const packaged = async (path: string): Promise<unknown> =>
  place ? import(new URL(path, place).href) : moduleOf(await textOf({ of: 'packaged', name: path }), path);
const textRun = (text: string, name: string): unknown =>
  place ? import(URL.createObjectURL(new Blob([text], { type: 'text/javascript' }))) : moduleOf(text, name);

let index: Promise<{ default: PackageIndex }> | undefined;
const packageIndex = (): Promise<{ default: PackageIndex }> =>
  (index ??= packaged(PACKAGE_INDEX) as Promise<{ default: PackageIndex }>);

/* The service sides of the tools this worker checks with: those Plicea comes with, and in their place the versions
   that were loaded, of which a worker has the same as long as it runs (../ask-check.ts). */
type Side = () => Promise<ServiceSide>;
let sides: Promise<(tool: string) => Side | undefined> | undefined;
async function sidesWith(loaded: readonly LoadedSaid[]): Promise<(tool: string) => Side | undefined> {
  const own = new Map<string, Side>();
  for (const { tool, key, imports } of loaded) {
    let coming: Promise<ServiceSide> | undefined;
    const run = async (): Promise<ServiceSide> => {
      await lendFor(imports);
      return (await textRun(await textOf({ of: 'loaded', name: key }), key)) as ServiceSide;
    };
    own.set(tool, () => (coming ??= run()));
  }
  const comesWith = packageSides((await packageIndex()).default, packaged);
  const sideOf = (tool: string): Side | undefined => own.get(tool) ?? comesWith.get(tool);
  lendFaces(name => sideOf(faceOwner(name) ?? '')?.().then(made => made.faces?.[name]));
  return sideOf;
}
async function toolOf(tool: string, loaded: readonly LoadedSaid[]): Promise<CheckingTool> {
  const made = await (await (sides ??= sidesWith(loaded)))(tool)?.();
  if (!made) {
    throw new Error(`${tool} is not among the tools`);
  }
  return { form: made.tool?.form?.text, reads: made.reads, checks: made.service?.checks };
}

/* ---- the checks ------------------------------------------------------------------------------------------------ */

const besideWith = (needs: Needs): BesideReader => ({
  beside: async path => (await needs.ask({ of: 'beside', name: path })) as string | undefined,
  besideBytes: async path => (await needs.ask({ of: 'besideBytes', name: path })) as Uint8Array | undefined,
});
async function begun(job: CheckJob, loaded: readonly LoadedSaid[], needs: Needs): Promise<CheckResult> {
  try {
    return await checkedWith(await toolOf(job.tool, loaded), job, besideWith(needs));
  } catch (error) {
    /* the code of its tool could not be loaded, or its answer is none */
    return { found: [`it could not be checked: ${wordsOf(error)}`] };
  }
}

/* goes on with a check until it is done or waits for what the service has: also for what another check asked for and
   was not given yet, since the two may wait for the same */
async function answerOf(run: number, { needs, result }: Run): Promise<CheckAnswered> {
  const done = result.then(made => ({ result: made }));
  const made = await Promise.race([done, needs.some(), shared.some()]);
  if (made) {
    runs.delete(run);
    return made;
  }
  /* a moment more, so that what is asked for together is given together */
  await new Promise(go => setTimeout(go, 0));
  return { needs: [...needs.all(), ...shared.all()] };
}

/** The work of the worker that checks files: one check goes on while another waits for what the service has. */
export const work: ToolWork = {
  run: request => {
    const asked = request as CheckAsked;
    if ('there' in asked) {
      /* what every check needs is brought meanwhile */
      packageIndex().catch(ignored('workspace/checks'));
      return true;
    }
    if ('job' in asked) {
      const needs = new Needs();
      runs.set(asked.run, { needs, result: begun(asked.job, asked.loaded, needs) });
    }
    const one = runs.get(asked.run);
    if (!one) {
      return { unknown: true } satisfies CheckAnswered;
    }
    for (const { need, value } of 'given' in asked ? asked.given : []) {
      (need.of === 'packaged' || need.of === 'loaded' ? shared : one.needs).give(need, value);
    }
    return answerOf(asked.run, one);
  },
};
