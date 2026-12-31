/* Designer: a Rust solution's members, what its crates share and its dependencies, as RustRover's view of a Cargo.toml
   and cargo's workspaces lay them out (Peter, 2026-12-21). Its pages are tabs:

   - Members: the folders its members name, each with the crates of the hierarchy it takes, opened from their rows; a
     crate of the hierarchy is added from a list, or a folder by its path (crates/*);
   - Shared: the fields its crates take from it (version, edition, license), and the resolver of its dependencies;
   - Dependencies: the crates its own crates take from it, each with where it comes from and its features;

   Above them stands the bar of actions: the profile, Build, Check, the program to run of its crates, Run and Stop
   (library-rust's RunBar). Every change is written into the TOML in place, one step of Undo, so the file stays what
   cargo and a person wrote; what is wrong with it is listed in the Problems by the tool's checks. Which program runs is
   this browser's, as RustRover keeps a run configuration beside the project rather than in it. */
import type { Dispatch, StateUpdater } from 'preact/hooks';
import { h, type VNode } from 'preact';
import { useState } from 'preact/hooks';
import { toolBy, type Item, type Shown, type Tool } from '../../../../../core/client/portal/tool/kit';
import {
  addMember,
  cratePathOf,
  memberTakes,
  removeMember,
  setResolver,
} from '../../../../libraries/library-rust/0.0.1/public';
import {
  ownCrate,
  programChoices,
  useDesigner,
  useManifest,
  workspaceCrates,
  type HeldCrate,
  type ManifestView,
  type RustDesigner,
} from '../../../../libraries/library-rust/0.0.1/client/public';
import { kind } from '../tool';
import type { CargoBox } from '../document';
import { newEmptyFile } from '../disk/starter';

/** The type the service of the tool is called by, for what it tells of running programs. */
export const TYPE = `adp/${kind.name}`;
/** The kind of the crates a solution holds. */
const CRATE_KIND = 'code-rust-project';

/** The pages of the designer, in the order of their tabs. */
export const PAGES = ['Members', 'Shared', 'Dependencies'] as const;
export type Page = (typeof PAGES)[number];

/** A crate of a member's row, with its version, which may be the one the workspace gives. */
export interface CrateRow extends HeldCrate {
  readonly version: string;
}
/** A member of the workspace as its row shows it: its path, and the crates of the hierarchy it takes. */
export interface MemberRow {
  readonly path: string;
  readonly crates: readonly CrateRow[];
}
/** A crate of the hierarchy below the solution that no member takes yet, by the folder it would be added as. */
export interface Addable {
  readonly item: Item;
  readonly folder: string;
}

export type RustSolutionShown = Shown<CargoBox>;

/** What the template draws, worked out of the Cargo.toml and the runs of the item. */
export interface RustSolutionView {
  readonly m: ManifestView;
  readonly d: RustDesigner<Page>;
  readonly members: readonly MemberRow[];
  readonly addable: readonly Addable[];
  addMember: (path: string) => void;
  removeMember: (path: string) => void;
  setResolver: (resolver: string) => void;
  open: (item: Item) => void;
}

/** Works out what the template draws of a solution. */
export function useRustSolution(shown: RustSolutionShown): RustSolutionView {
  const { host, item } = shown;
  const m = useManifest(shown);
  const read = m.read?.read ? m.read : null;
  const crates = read ? workspaceCrates(host, item, read, CRATE_KIND) : [];
  const d = useDesigner(
    host,
    item,
    TYPE,
    PAGES,
    read ? programChoices([...ownCrate(host, item, read), ...crates]) : [],
  );
  const shared = read?.workspace?.fields;
  const taken = new Set(crates.map(one => one.item?.id));
  return {
    m,
    d,
    members: (read?.workspace?.members ?? []).map(member => ({
      path: member.path,
      crates: crates
        .filter(one => memberTakes(member.path, cratePathOf(one.path)))
        .map(one => ({
          ...one,
          version:
            (one.read.package?.inherited.includes('version') ? shared?.version : one.read.package?.fields.version) ??
            '',
        })),
    })),
    addable: host.hierarchy
      .ofKind(CRATE_KIND)
      .filter(one => !taken.has(one.id))
      .map(one => ({ item: one, folder: cratePathOf(host.hierarchy.addressOf(item, one)) }))
      .filter(one => one.folder && !one.folder.startsWith('..'))
      .sort((a, b) => a.folder.localeCompare(b.folder)),
    addMember: path => {
      if (path.trim()) {
        m.edit(text => addMember(text, path));
      }
    },
    removeMember: path => {
      m.edit(text => removeMember(text, path));
    },
    setResolver: resolver => {
      m.edit(text => setResolver(text, resolver));
    },
    open: one => {
      host.shell.openDoc(one);
    },
  };
}

/** What is typed in the designer before it is added: a crate chosen, or a folder by its path. */
export function useTyped(): {
  chosen: string;
  choose: Dispatch<StateUpdater<string>>;
  path: string;
  setPath: Dispatch<StateUpdater<string>>;
} {
  const [chosen, choose] = useState('');
  const [path, setPath] = useState('');
  return { chosen, choose, path, setPath };
}

/* the tool, drawn with the component of its template (opened.tsx), which hands it in */
export const viewWith = ({ RustSolution }: { RustSolution: (props: RustSolutionShown) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<CargoBox>({
      text: true,
      View: given => h(RustSolution, given) as VNode,
      empty: () => ({ text: newEmptyFile('solution') }),
      sheet: () => null,
      onto: 'the solution',
    }),
  );

export const RESOLVES: Readonly<Record<string, string>> = { 3: 'edition 2024', 2: 'edition 2021', 1: 'older editions' };
