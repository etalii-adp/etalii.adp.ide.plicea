/* The targets of a crate, as cargo finds them (https://doc.rust-lang.org/cargo/reference/cargo-targets.html): its
   library (src/lib.rs), its programs (src/main.rs, src/bin/) and its integration tests (tests/), with those its
   Cargo.toml declares; and which target and module a file of it is, which its tests are named by. Worked out from the
   names of the files alone, so that a page does it as well as the service. */
import { crateNameOf } from './cargo-toml';
import type { CargoToml } from './read-cargo-toml';

/** A target of a crate: what it is, its name, and the file it starts in, from the crate's folder. */
export interface CargoTarget {
  readonly kind: 'lib' | 'bin' | 'test';
  readonly name: string;
  readonly path: string;
}

/* the targets of a folder cargo looks in: each file of Rust in it, and each folder with a main.rs */
const foundIn = (files: readonly string[], folder: string, kind: 'bin' | 'test'): CargoTarget[] =>
  files.flatMap(path => {
    const rest = path.startsWith(`${folder}/`) ? path.slice(folder.length + 1) : '';
    const name = /^([^/]+)\.rs$/.exec(rest)?.[1] ?? /^([^/]+)\/main\.rs$/.exec(rest)?.[1];
    return name ? [{ kind, name, path }] : [];
  });

/** The targets of a crate, by its Cargo.toml, the paths of its files from its folder, and that folder's name. */
export function targetsOf(read: CargoToml, files: readonly string[], folder: string): CargoTarget[] {
  if (!read.package) {
    return [];
  }
  const crate = crateNameOf(read, folder);
  const has = (path: string): boolean => files.includes(path);
  const found: CargoTarget[] = [
    ...(has('src/lib.rs') ? [{ kind: 'lib' as const, name: crate.replaceAll('-', '_'), path: 'src/lib.rs' }] : []),
    ...(has('src/main.rs') ? [{ kind: 'bin' as const, name: crate, path: 'src/main.rs' }] : []),
    ...foundIn(files, 'src/bin', 'bin'),
    ...foundIn(files, 'tests', 'test'),
  ];
  for (const one of read.declared) {
    const same = found.findIndex(
      other => other.kind === one.kind && (one.kind === 'lib' || other.name === one.name || other.path === one.path),
    );
    const was = found[same];
    const path = one.path || (was?.path ?? '');
    if (path) {
      found.splice(same < 0 ? found.length : same, was ? 1 : 0, {
        kind: one.kind,
        name: one.name || (was?.name ?? ''),
        path,
      });
    }
  }
  return found;
}

/** What a target of a crate is called where the tests of several are listed, as cargo nextest calls it: the crate alone
    for its library, else with the target after it. */
export const binaryOf = (crate: string, target: Pick<CargoTarget, 'kind' | 'name'>): string =>
  target.kind === 'lib' ? crate : target.kind === 'bin' ? `${crate}::bin/${target.name}` : `${crate}::${target.name}`;
/** The same for the tests in the documentation of its library. */
export const docsOf = (crate: string): string => `${crate}::doc`;

/** The target a file of a crate is compiled in, and the module it is there; none where it is of no target. */
export function moduleOf(
  targets: readonly CargoTarget[],
  file: string,
): { readonly target: CargoTarget; readonly modules: readonly string[] } | null {
  const own = targets.find(one => one.path === file);
  if (own) {
    return { target: own, modules: [] };
  }
  /* the target whose folder the file is in, the deepest one; a library before the program beside it */
  const [target] = targets
    .map(one => ({ one, folder: one.path.slice(0, one.path.lastIndexOf('/') + 1) }))
    /* a file of tests/ or src/bin/ is a target alone, and the folders beside it are of whichever names them */
    .filter(({ one, folder }) => file.startsWith(folder) && (one.path.endsWith('/main.rs') || one.kind === 'lib'))
    .sort((a, b) => b.folder.length - a.folder.length || Number(b.one.kind === 'lib') - Number(a.one.kind === 'lib'));
  if (!target || !file.endsWith('.rs')) {
    return null;
  }
  const modules = file.slice(target.folder.length, -'.rs'.length).split('/');
  return { target: target.one, modules: modules.at(-1) === 'mod' ? modules.slice(0, -1) : modules };
}
