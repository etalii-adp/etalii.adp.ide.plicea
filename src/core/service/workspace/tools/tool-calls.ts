/* The calls a tool's page makes of its own service, and what its service tells the pages (etalii.adp spec 119, part A,
   contracts/tool-calls.md). A call is made for an item: the tool of the item's kind answers it, if it declares a call of
   that name, or a tool without a kind that a person added to the item, which the page may name in the call, with arguments that are what the call says it takes (held as an agent function's are, wrongArgs). The tool
   is handed what it may reach for the person who asks (ToolServiceHost): its own secrets, its own settings as the levels
   say them for that person, data of its own kept in the program's data folder for that person, and the pages that show
   an item of its kind in the project, to tell of a change. Nothing here answers a secret: a tool's answer goes to a
   page, and a tool that put a key in one would put it there itself. */
import type { KindName } from '../../../platform/shapes';
import { Refused } from '../../../storage/backend';
import { Tools } from '../../../storage/gen/adp/storage/v1/tools_pb';
import { userTools } from '../../../loader/set';
import { servesFile } from '../../../platform/kind';
import { wrongArgs } from '../agent/tools';
import { accountOf, type Workspace } from '../stores/shared';
import type { ToolCall, ToolFetching } from '../../../platform/service/tool-call';
import { toolsAdded, type Node } from '../nodes';
import { programsOf, settingIn, tellPages, toolServiceHost, type CalledTool } from './tool-host';
import { programOf, putProgram, removeProgram } from './tool-programs';
import { toolIo, toolOffer } from './tool-io';
import { ignored } from '../../../log';
import { mkdir } from '../../../files';

export { offerToolCalls } from './tool-io';

/* what a tool offers to do about what is wrong with a setting (ToolFetchable), read by its shape: a tool that was
   loaded from a package may hold a class of its own */
function fetchOf(error: unknown): { label: string; run: (told?: ToolFetching) => Promise<string> } | undefined {
  const fetch = (error as { fetch?: { label?: unknown; run?: unknown } } | null)?.fetch;
  return fetch && typeof fetch.label === 'string' && typeof fetch.run === 'function'
    ? { label: fetch.label, run: fetch.run as (told?: ToolFetching) => Promise<string> }
    : undefined;
}

/** The kind and the topic the pages are told under how far a fetch of a setting is (ToolFetching.progress). */
export const FETCHING = 'found';
export const fetchingTopic = (tool: string, key: string): string => `${tool}/${key}`;
/* the fetches that run, each with what ends it, by project, tool and setting */
const fetching = new Map<string, AbortController>();
/* who told the Problems that a fetch failed */
const FETCH_SOURCE = 'Settings';

/* the call of a name of a tool that was added to an item (Item.tools), of the tool that is asked by its type, or else of
   the first of them that has it */
function addedCall(
  node: Node,
  name: string,
  asked: string,
  file: unknown,
): { call: ToolCall; tool: CalledTool } | undefined {
  const { calls, added } = userTools();
  /* a tool that serves files by their endings (ToolNamed.serves) answers, asked by its type, for a file it serves, and
     for the project where the call names no file (as how its language service is), whether or not it was added to the
     item; a file it does not serve it is not asked about */
  const serving = asked ? added?.[asked] : undefined;
  const served = asked ? calls?.[asked] : undefined;
  if (
    serving?.serves?.length &&
    served &&
    Object.hasOwn(served, name) &&
    (file === undefined || servesFile(serving.serves, file))
  ) {
    return { call: served[name] as ToolCall, tool: { name: asked.replace(/^adp\//, '') as KindName } };
  }
  for (const type of toolsAdded(node)) {
    const called = added?.[type];
    const of = calls?.[type];
    if ((!asked || asked === type) && called && of && Object.hasOwn(of, name)) {
      return { call: of[name] as ToolCall, tool: { name: type.replace(/^adp\//, '') as KindName } };
    }
  }
  return undefined;
}

/* Has the workspace's server answer the calls of the tools' own services, each for the account that calls. */
export function serveToolCalls(workspace: Workspace): void {
  const { server } = workspace;

  server.on(
    Tools.method.call,
    async (request, call) => {
      const account = accountOf(workspace, call);
      const project = await workspace.opened.of(call, request.projectId);
      const node = project.disk.node(request.itemId);
      if (!node) {
        throw new Refused('not-found', 'That item is no longer in the project.');
      }
      let args: unknown;
      try {
        args = request.arguments ? JSON.parse(request.arguments) : {};
      } catch {
        throw new Refused('invalid', `The arguments of ${request.name} are no JSON.`);
      }
      if (!args || typeof args !== 'object' || Array.isArray(args)) {
        throw new Refused('invalid', `The arguments of ${request.name} are no object.`);
      }
      const name = project.disk.kind(node)?.name;
      const kind = name ? userTools().kinds.find(one => one.name === name) : undefined;
      const own = kind && !request.tool ? userTools().calls?.[`adp/${kind.name}`]?.[request.name] : undefined;
      /* the tool of its kind answers first, and then those that were added to it, which have no kind of their own */
      const file = (args as { file?: unknown }).file;
      const added = own ? undefined : addedCall(node, request.name, request.tool, file);
      const one = own ?? added?.call;
      const tool = added?.tool ?? kind;
      if (request.tool && !added) {
        throw new Refused(
          'invalid',
          `${request.tool.replace(/^adp\//, '')} answers no call named ${request.name} for "${node.found.name}": Add Tool in its context menu adds a tool to an item.`,
        );
      }
      if (!one || !tool) {
        throw new Refused(
          'invalid',
          kind
            ? `The ${kind.label} answers no call named ${request.name}.`
            : 'That item is of no kind a tool answers calls for.',
        );
      }
      if (request.forGuest && !one.looked) {
        throw new Refused('read-only', `${one.title}: only the host can do that.`);
      }
      const wrong = wrongArgs(one.arguments, args as Record<string, unknown>);
      if (wrong) {
        throw new Refused('invalid', `${one.title}: ${wrong}.`);
      }

      const host = await toolServiceHost(workspace, account, project, node, tool, true, call);
      const answer: unknown = await one.run(args as Record<string, unknown>, host);
      return { answer: JSON.stringify(answer ?? null) };
    },
    true,
  );

  /* What a setting of a tool comes to on this computer, for the Settings dialog: asked with the tool's settings as the
     dialog holds them, which are the person's own to set, and kept nowhere. */
  server.on(
    Tools.method.found,
    async (request, call) => {
      const project = await workspace.opened.of(call, request.projectId);
      const found = userTools().found?.[request.tool];
      const one = found && Object.hasOwn(found, request.key) ? found[request.key] : undefined;
      if (!one) {
        throw new Refused('invalid', `No tool called ${request.tool} says what its setting ${request.key} comes to.`);
      }
      const offered = toolOffer();
      const root = offered.online
        ? undefined
        : await Promise.resolve(project.disk.absolute('')).catch(ignored('workspace/tool-calls'));
      /* a folder of the program's data for the programs the tool fetched, made where one is fetched */
      const programs = programsOf(workspace, request.tool);
      const running = `${project.disk.id}\n${request.tool}\n${request.key}`;
      if (request.cancel) {
        fetching.get(running)?.abort();
        return { said: '', ok: true };
      }
      const value = settingIn(request.settings, request.key);
      const fetched = typeof value === 'string' && !offered.online ? programOf(programs, value) : undefined;
      if (request.remove) {
        /* the person asked to have a program the tool fetched taken away: the setting is empty then */
        if (typeof value !== 'string' || !(await removeProgram(programs, value))) {
          throw new Refused('invalid', `The setting ${request.key} names no program that was downloaded for Plicea.`);
        }
        return { said: '', ok: true, value: '' };
      }
      try {
        const said = await one({
          setting: key => Promise.resolve(settingIn(request.settings, key)),
          offered,
          ...(root ? { root } : {}),
          ...(offered.online ? {} : { system: { platform: process.platform, arch: process.arch, programs } }),
          io: tool => toolIo(tool),
        });
        return { said, ok: true, removes: !!fetched };
      } catch (error) {
        const said = error instanceof Error ? error.message : String(error);
        const fetch = fetchOf(error);
        if (!fetch) {
          return { said, ok: false, removes: !!fetched };
        }
        if (!request.fetch) {
          return { said, ok: false, fetches: fetch.label, removes: !!fetched };
        }
        /* the person asked to have it put right: what the setting takes then, or why it could not be done, which the
           Problems say too */
        if (fetching.has(running)) {
          throw new Refused('invalid', `${fetch.label} of ${request.key} is running already.`);
        }
        const ending = new AbortController();
        fetching.set(running, ending);
        project.told.forget(request.tool, FETCH_SOURCE);
        await mkdir(programs, { recursive: true });
        try {
          const took = await fetch.run({
            signal: ending.signal,
            progress: (done, of) => {
              tellPages(workspace, project.disk.id, FETCHING, fetchingTopic(request.tool, request.key), { done, of });
            },
            put: (folder, files) => putProgram(programs, folder, files),
          });
          return { said: '', ok: true, value: took };
        } catch (failed) {
          const why = failed instanceof Error ? failed.message : String(failed);
          if (!ending.signal.aborted) {
            project.told.told(request.tool, FETCH_SOURCE, {
              '': [{ severity: 'error', message: `${fetch.label}: ${why}`, line: 0, column: 0 }],
            });
          }
          throw new Refused('invalid', ending.signal.aborted ? `${fetch.label} was cancelled.` : why);
        } finally {
          fetching.delete(running);
        }
      }
    },
    true,
  );
}
