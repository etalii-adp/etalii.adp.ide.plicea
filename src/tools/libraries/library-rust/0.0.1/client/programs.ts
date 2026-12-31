/* The programs a Rust workspace or crate offers to run, from its bar of actions and the run widget of the title bar, as
   RustRover makes a run configuration of each: those of its own package and those of the crates of the workspace that
   the hierarchy holds. Which programs a crate has is worked out from its Cargo.toml and the names of its Rust files
   (../targets.ts). A program is chosen by a value that holds the path of its Cargo.toml from the item's folder (empty
   for the item's own) and its name. */
import type { KindName } from '../../../../../core/platform/shapes';
import type { Item, RunConfiguration, ToolHost } from '../../../../../core/client/portal/tool/kit';
import type { Profile } from '../service/calls/calls';
import { crateNameOf, workspaceHolds } from '../cargo-toml';
import { cratePathOf, readCargoToml, type CargoToml } from '../read-cargo-toml';
import { targetsOf, type CargoTarget } from '../targets';
import { rustOf, stateOf } from './runner';

/** The kind of a Rust file of the hierarchy. */
export const RUST_FILE = 'source-rust';

/** A crate the item holds: the path of its Cargo.toml from the item's folder (empty for the item's own), its name, what
    it holds and its targets; the item of the hierarchy it is, where it is one. */
export interface HeldCrate {
  readonly path: string;
  readonly name: string;
  readonly read: CargoToml;
  readonly targets: readonly CargoTarget[];
  readonly item?: Item;
}
/** A program the bar offers to run: its value, and how it is listed. */
export interface ProgramChoice {
  readonly value: string;
  readonly label: string;
}

/* what joins a crate's path and a program's name in the value a program is chosen by */
const SEPARATOR = '::';
/** The crate and the program a value chooses. */
export function programOf(value: string): { readonly path: string; readonly program: string } {
  const at = value.lastIndexOf(SEPARATOR);
  return { path: value.slice(0, Math.max(at, 0)), program: at < 0 ? value : value.slice(at + SEPARATOR.length) };
}

/** The text of an item of the hierarchy, as a Cargo.toml is read: undefined while it is on its way. */
export const cargoTextOf = (host: ToolHost, item: Item): string | undefined => {
  const doc = host.hierarchy.doc<unknown>(item);
  return typeof doc === 'string' ? doc : doc && typeof doc === 'object' && 'text' in doc ? String(doc.text) : undefined;
};
/** Whether an item is under another. */
export const isUnder = (one: Item, level: Item): boolean => {
  for (let at = one.parent; at; at = at.parent) {
    if (at.id === level.id) {
      return true;
    }
  }
  return false;
};
/** The Rust files of a crate that the hierarchy holds, by their paths from the crate's folder. A Rust project is the
    folder of its Cargo.toml and holds its files; the Cargo.toml of a solution is in the level that holds it. */
export function rustFilesOf(host: ToolHost, item: Item): Map<string, Item> {
  const folder = item.children ? item : item.parent;
  const files = folder ? host.hierarchy.ofKind(RUST_FILE).filter(one => isUnder(one, folder)) : [];
  return new Map(files.map(one => [host.hierarchy.addressOf(item, one), one]));
}
const heldCrate = (host: ToolHost, item: Item, read: CargoToml, path: string): HeldCrate => {
  const name = crateNameOf(read, path || item.name);
  return { path, name, read, targets: targetsOf(read, [...rustFilesOf(host, item).keys()], name), item };
};
/** The crate an item is itself; none where its Cargo.toml has no package. */
export const ownCrate = (host: ToolHost, item: Item, read: CargoToml): HeldCrate[] =>
  read.package ? [heldCrate(host, item, read, '')] : [];
/** The crates of the hierarchy, of a kind, that a workspace holds, each by its path from the workspace's folder. */
export function workspaceCrates(host: ToolHost, item: Item, read: CargoToml, kind: KindName): HeldCrate[] {
  const { workspace } = read;
  if (!workspace) {
    return [];
  }
  return host.hierarchy
    .ofKind(kind)
    .filter(one => one.id !== item.id)
    .map(one => ({ one, path: host.hierarchy.addressOf(item, one) }))
    .filter(({ path }) => workspaceHolds(workspace, cratePathOf(path)))
    .map(({ one, path }) => heldCrate(host, one, readCargoToml(cargoTextOf(host, one) ?? ''), path))
    .sort((a, b) => a.path.localeCompare(b.path));
}

/** The programs of crates, each listed with its crate where that is called something else. */
export const programChoices = (crates: readonly HeldCrate[]): ProgramChoice[] =>
  crates.flatMap(one =>
    one.targets
      .filter(target => target.kind === 'bin')
      .map(target => ({
        value: `${one.path}${SEPARATOR}${target.name}`,
        label: target.name === one.name ? target.name : `${target.name} (${one.name})`,
      })),
  );

/** The run configurations of the programs of an item's own package, as the title bar's run widget offers them. */
export function programRuns(
  host: ToolHost,
  item: Item,
  type: string,
  group: string,
  profile: () => Profile,
): RunConfiguration[] {
  const text = cargoTextOf(host, item);
  const crates = text === undefined ? [] : ownCrate(host, item, readCargoToml(text));
  return crates
    .flatMap(one => one.targets.filter(target => target.kind === 'bin'))
    .map(target => ({
      id: `${item.id}:program:${target.name}`,
      label: target.name === item.name ? target.name : `${target.name} (${item.name})`,
      icon: 'play',
      group,
      run: () => void rustOf(host, item, type).run(target.name, { profile: profile() }),
      stop: stateOf(item).running
        ? () => {
            rustOf(host, item, type).stop();
          }
        : undefined,
    }));
}
