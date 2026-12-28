/* The versions of tools the project that is open runs, beside the ones Plicea comes with (src/core/loader/loaded.ts): the
   program that loaded a version serves its side for the pages, and this page takes it in in place of the tool it came
   with, as the Layers snapshot tells it, and back again once the project runs the one it came with. Plicea lends the
   code of such a version what it has of its own (plicea:lent/client, page-tools-given.ts). */
import { provideTools } from '../../loader/set';
import { addedBy, PAGE_TOOLS } from '../../loader/client/page-tools';
import type { ToolClient } from '../contract/statement';
import { saidNow } from '../../loader/package-said';
import { faceOwner, importsRefused, lendFor, lentNow, unlendFacesOf, packageAddress } from '../../loader/loaded';
import { sharedWithLoaded, type LoadedTool } from '../../loader/tool-sets';
import { LoadedRegistry } from '../../loader/registry';
import { failed } from './ide/failed';
import type { LoadedFiles } from './ide/window/portal';
import { GIVEN_TO_PAGES, onFormsArrived, placeReads } from './tools-given';
import { textOrder } from '../../platform/texts/order';
import { present } from '../../platform/present';
/* what a version's code for the pages takes of the page is lent as it is to the packages Plicea comes with */
import './page-tools-given';
import { ignored } from '../../log';

/* the versions taken in last, which the sets are given with again whenever forms of the tools Plicea comes with came */
let given: readonly LoadedTool[] = [];
const provide = (): void => {
  provideTools({ ...GIVEN_TO_PAGES, user: sharedWithLoaded(GIVEN_TO_PAGES.user, statementsOf(), given) });
};
onFormsArrived(provide);

/* the tools as this page came with them, which a version that is no longer run gives back */
/* what a version takes the place of: the tool's statement, and how its documents were shared; the page carries no
   more of a tool's service than that (etalii.adp spec 116, part I) */
const statementsOf = () => ({
  shared: PAGE_TOOLS.kindsOnly,
  /* how the documents were shared, as far as that came already */
  served: Object.entries(PAGE_TOOLS.sharingOf).map(([type, collaborate]) => ({ type, tool: { collaborate } })),
});
/* what each version that runs on this page registered, so that one the project runs no more is unloaded: its own
   dispose, then its style sheet (src/core/loader/registry.ts) */
const registry = new LoadedRegistry();
/* the versions that are loaded on this page now, with what each registered */
export const loadedOnPage = (): Array<{
  tool: string;
  version: string;
  holds: Readonly<Record<string, readonly string[]>>;
}> => [...registry.all().values()].map(({ tool, version, holds }) => ({ tool, version, holds }));
/* what was taken in last, by tool@version, so that what did not change is not taken in again */
let taken = '';
/* what ran of each tool last, by tool: its version and the hash of its package */
let ranBefore = new Map<string, string>();
/* how often the code of a version was loaded anew because a tool whose public face it takes is another now, by tool:
   its address says it, so that the browser runs it again and it takes the faces that are lent now */
const turnOf = new Map<string, number>();
/* the tools whose versions offered their faces last */
let facedBefore: readonly string[] = [];

/* what a version's code for the pages holds */
interface ClientSide {
  readonly tool?: LoadedTool['shared'];
  readonly client?: ToolClient;
  readonly service?: LoadedTool['service'];
  readonly reads?: LoadedTool['reads'];
  readonly faces?: Readonly<Record<string, object>>;
}

/* Takes in the versions a project runs that it did not come with, each by its tool and version, and gives back the
   tools it came with for the rest. Answers whether what the page shows changed; a version that cannot be taken in is
   left out, and the program says why in the project's Problems. */
export async function loadTools(versions: readonly LoadedFiles[]): Promise<boolean> {
  const now = versions
    .map(one => `${one.tool}@${one.version}#${one.hash ?? ''}`)
    .sort(textOrder)
    .join(' ');
  if (now === taken) {
    return false;
  }
  taken = now;
  const loaded: Array<LoadedTool & { client?: ToolClient }> = [];
  /* the code of each version, loaded once: the public faces a version offers other tools are lent from it, also to the
     versions loaded with it, and no longer those of the version that ran before (src/core/loader/loaded.ts, lendFaces) */
  const importing = new Map<string, () => Promise<ClientSide>>();
  /* a package that changed at the same version is asked for at another address, so that the browser loads it anew */
  /* A version that stays while a tool whose public face it takes is another now (another version or package of it, or
     the one Plicea comes with again) is loaded anew too: its code holds the faces it was lent when it was loaded. */
  const ranNow = new Map(versions.map(one => [one.tool, `${one.version}#${one.hash ?? ''}`]));
  const others = new Set(
    [...new Set([...ranBefore.keys(), ...ranNow.keys()])].filter(tool => ranBefore.get(tool) !== ranNow.get(tool)),
  );
  for (const { tool, clientImports } of versions) {
    if (
      !others.has(tool) &&
      Object.keys(clientImports ?? {}).some(name => {
        const owner = faceOwner(name);
        return !!owner && owner !== tool && others.has(owner);
      })
    ) {
      turnOf.set(tool, (turnOf.get(tool) ?? 0) + 1);
    }
  }
  ranBefore = ranNow;
  const anew = (hash: string | undefined, tool = ''): string => {
    const said = [...(hash ? [`h=${hash}`] : []), ...(turnOf.get(tool) ? [`t=${turnOf.get(tool)}`] : [])];
    return said.length ? `?${said.join('&')}` : '';
  };
  const hashOf = new Map(versions.map(one => [`${one.tool}@${one.version}`, one.hash ?? '']));
  for (const { tool, version, client, hash } of versions) {
    if (!client) {
      continue;
    }
    let coming: Promise<ClientSide> | undefined;
    importing.set(
      tool,
      () => (coming ??= import(packageAddress(tool, version, client) + anew(hash, tool)) as Promise<ClientSide>),
    );
  }
  const facesOf = (tools: Iterable<string>) =>
    new Map(
      [...tools].map(
        tool => [tool, () => present(importing.get(tool), 'importing.get(tool)')().then(made => made.faces)] as const,
      ),
    );
  unlendFacesOf(new Set([...facedBefore, ...importing.keys()]));
  PAGE_TOOLS.placeFaces(facesOf(importing.keys()));
  for (const { tool, version, client, style, clientImports } of versions) {
    if (!client) {
      continue;
    }
    /* what its code for the pages takes that this page does not lend: refused before the code runs, in the Problems;
       what the page lends only when a tool needs it is brought first */
    try {
      await lendFor(clientImports);
    } catch {
      failed(`${tool} ${version} is not run on this page: what it takes of this page could not be loaded.`);
      continue;
    }
    const refused = importsRefused(clientImports, lentNow());
    if (refused) {
      failed(`${tool} ${version} is not run on this page: ${refused}`);
      continue;
    }
    try {
      const made = await present(importing.get(tool), 'importing.get(tool)')();
      /* a tool of a kind is that tool; a tool without a kind, as the xUnit tests or a library, is taken in too */
      const shared = made.tool && saidNow(tool, made.tool);
      if (!shared || (shared.kind && shared.kind.name !== tool)) {
        continue;
      }
      loaded.push({
        package: { tool, version, plicea: '', client, ...(style ? { style } : {}) },
        shared,
        ...(made.service ? { service: made.service } : {}),
        ...(made.reads ? { reads: made.reads } : {}),
        ...(made.client ? { client: made.client } : {}),
      });
    } catch (error) {
      /* the program says in the project's Problems what went wrong; the page shows the tool it came with */ ignored(
        'client/tools-loaded',
      )(error);
    }
  }
  const placed = new Map<string, ToolClient | undefined>();
  /* the versions of tools without a kind, and of those that add ways beside a kind of their own, by their folders: what each adds to the kinds of others says it adds it */
  const adders = new Map<string, ToolClient>();
  const readsOf = new Map<string, LoadedTool['reads']>();
  /* the versions that ran and run no more are unloaded, and Problems says what failed in that */
  const keyOf = (one: LoadedTool): string =>
    `${one.package.tool}@${one.package.version}#${hashOf.get(`${one.package.tool}@${one.package.version}`) ?? ''}#${turnOf.get(one.package.tool) ?? 0}`;
  for (const message of await registry.retain(new Set(loaded.map(keyOf)))) {
    failed(message);
  }
  for (const one of loaded) {
    const kind = one.shared.kind?.name;
    if (kind) {
      placed.set(kind, one.client);
      readsOf.set(kind, one.reads);
      if (one.client?.adds) {
        adders.set(one.package.tool, { adds: addedBy(one.package.tool, one.client.adds) });
      }
    } else if (one.client) {
      adders.set(
        one.package.tool,
        one.client.adds ? { ...one.client, adds: addedBy(one.package.tool, one.client.adds) } : one.client,
      );
    }
    if (registry.has(keyOf(one))) {
      continue;
    }
    let link: HTMLLinkElement | undefined;
    if (one.package.style) {
      link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href =
        packageAddress(one.package.tool, one.package.version, one.package.style) +
        anew(hashOf.get(`${one.package.tool}@${one.package.version}`));
      link.dataset.toolVersion = `${one.package.tool}@${one.package.version}`;
      document.head.append(link);
    }
    await registry.enter(keyOf(one), {
      tool: one.package.tool,
      version: one.package.version,
      holds: { kinds: kind ? [kind] : [], styles: one.package.style ? [one.package.style] : [] },
      ...(one.client?.dispose ? { dispose: one.client.dispose } : {}),
      takeBack: () => link?.remove(),
    });
  }
  /* the faces of the versions that run, and of the tools Plicea comes with for the rest */
  const running = loaded.map(one => one.package.tool);
  if (running.length !== importing.size) {
    unlendFacesOf(new Set(importing.keys()));
  }
  PAGE_TOOLS.placeFaces(facesOf(running));
  /* the versions that run now, which the guests of a collaboration are told (PageTools.versionOf) */
  PAGE_TOOLS.runs(
    new Map(loaded.map(one => [one.package.tool, one.package.version])),
    new Map(loaded.flatMap(one => (one.shared.kind ? [[one.shared.kind.name, one.package.tool] as const] : []))),
  );
  facedBefore = running;
  PAGE_TOOLS.shown.place(placed);
  PAGE_TOOLS.shown.placeAdders(adders);
  placeReads(readsOf);
  given = loaded;
  provide();
  return true;
}
