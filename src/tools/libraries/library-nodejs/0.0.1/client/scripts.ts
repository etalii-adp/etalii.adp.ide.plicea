/* The scripts a Node.js solution or package offers to run, from its bar of actions and the run widget of the title bar,
   as WebStorm's npm tool window and Visual Studio Code's NPM Scripts list them: those of its own package.json, and those
   of the packages of its workspaces, each named with its package. A script is chosen by a value that holds the path of
   its package.json from the item's folder (empty for the item's own) and its name. */
import type { KindName } from '../../../../../core/platform/shapes';
import type { Item, RunConfiguration, ToolHost } from '../../../../../core/client/portal/tool/kit';
import { packageNameOf, readPackageJson } from '../read-package-json';
import { workspaceTakes } from '../package-json';
import type { PackageJson } from '../package-shapes';
import { debugItem } from '../../../../ide/ide-debug/0.0.1/client/public';
import { NODE_DEBUGS } from '../debugs';
import { nodeOf, stateOf } from './runner';

/** A script the bar offers to run: its value (the package's path and the script's name), and how it is listed. */
export interface ScriptChoice {
  readonly value: string;
  readonly label: string;
}

/** A package whose scripts are offered: the path of its package.json from the item's folder (empty for the item's
    own), its name, and what it holds; the item of the hierarchy it is, where it is one. */
export interface OfferedPackage {
  readonly path: string;
  readonly name: string;
  readonly read: PackageJson;
  readonly item?: Item;
}

/* what joins a package's path and a script's name in the value a script is chosen by */
const SEPARATOR = '::';
/** The value a script of a package is chosen by. */
export const scriptValue = (path: string, script: string): string => `${path}${SEPARATOR}${script}`;
/** The package and the script a value chooses. */
export function scriptOf(value: string): { readonly path: string; readonly script: string } {
  const at = value.lastIndexOf(SEPARATOR);
  return at < 0
    ? { path: '', script: value }
    : { path: value.slice(0, at), script: value.slice(at + SEPARATOR.length) };
}

/* the text of an item of the hierarchy, as a package.json is read: undefined while it is on its way */
const textOf = (host: ToolHost, item: Item): string | undefined => {
  const doc = host.hierarchy.doc<unknown>(item);
  return typeof doc === 'string' ? doc : doc && typeof doc === 'object' && 'text' in doc ? String(doc.text) : undefined;
};

/** The packages of the hierarchy of a kind that the workspaces of a solution take, each by its path from the
    solution's folder. */
export function workspacePackages(host: ToolHost, item: Item, read: PackageJson, kind: KindName): OfferedPackage[] {
  return host.hierarchy
    .ofKind(kind)
    .filter(one => one.id !== item.id)
    .map(one => ({ one, path: host.hierarchy.addressOf(item, one) }))
    .filter(({ path }) =>
      read.workspaces.some(workspace => workspaceTakes(workspace.path, path.replace(/\/?package\.json$/i, ''))),
    )
    .map(({ one, path }) => {
      const text = textOf(host, one);
      const held = readPackageJson(text ?? '{}');
      return { path, name: packageNameOf(held, path), read: held, item: one };
    })
    .sort((a, b) => a.path.localeCompare(b.path));
}

/** The scripts of the packages, the item's own first, each listed with its package where it is not the item's own. */
export const scriptChoices = (packages: readonly OfferedPackage[]): ScriptChoice[] =>
  packages.flatMap(one =>
    one.read.scripts.map(script => ({
      value: scriptValue(one.path, script.name),
      label: one.path ? `${script.name} (${one.name})` : script.name,
    })),
  );

/** The run configurations of the scripts of an item's own package.json, as the title bar's run widget offers them:
    every script but build and test, which Build and the Tests view run, each run or debugged under the inspector of
    Node.js in the Debug tool window. */
export function scriptRuns(host: ToolHost, item: Item, type: string, group: string, icon: string): RunConfiguration[] {
  const text = textOf(host, item);
  const read = text === undefined ? null : readPackageJson(text);
  return (read?.scripts ?? [])
    .filter(script => !['build', 'test'].includes(script.name))
    .map(script => ({
      id: `${item.id}:script:${script.name}`,
      label: `${script.name} (${item.name})`,
      icon,
      group,
      run: () => void nodeOf(host, item, type).run(script.name),
      debug: () => void debugItem(host, item, type, NODE_DEBUGS, { script: script.name }),
      stop: stateOf(item).running
        ? () => {
            nodeOf(host, item, type).stop();
          }
        : undefined,
    }));
}
