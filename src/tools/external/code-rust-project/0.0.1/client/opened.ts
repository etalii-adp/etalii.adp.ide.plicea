/* Designer: a Rust project's package, dependencies and features, as RustRover's view of a Cargo.toml lays them out
   (Peter, 2026-12-21). Its pages are tabs:

   - Package: its name, version, edition and what else its Cargo.toml says of it, each its own or the workspace's;
   - Dependencies: the crates it depends on, where each comes from, its features, and whether it is needed to run it, to
     test it or to build it;
   - Features: the features it has, each with what it turns on;
   - Output: what the last build, check, run of tests or program wrote.

   Above them stands the bar of actions: the profile, Build, Check, the program to run, Run and Stop (library-rust's
   RunBar). Every change is written into the TOML in place, one step of Undo, so the file stays what cargo and a person
   wrote; what is wrong with it is listed in the Problems by the tool's checks. Which program runs is this browser's. */
import { h, type VNode } from 'preact';
import { toolBy, type Shown, type Tool } from '../../../../../core/client/common/tool/kit';
import { removeFeature, setFeature, type CargoFeature } from '../../../../libraries/library-rust/0.0.1/public';
import {
  ownCrate,
  programChoices,
  useDesigner,
  useManifest,
  wordsOf,
  type ManifestView,
  type RustDesigner,
} from '../../../../libraries/library-rust/0.0.1/client/public';
import { kind } from '../tool';
import type { CargoBox } from '../document';
import { newEmptyFile } from '../disk/starter';

/** The type the service of the tool is called by, for what it tells of running programs. */
export const TYPE = `adp/${kind.called}`;

/** The pages of the designer, in the order of their tabs. */
export const PAGES = ['Package', 'Dependencies', 'Features', 'Output'] as const;
export type Page = (typeof PAGES)[number];

export type RustProjectShown = Shown<CargoBox>;

/** What the template draws, worked out of the Cargo.toml and the runs of the item. */
export interface RustProjectView {
  readonly m: ManifestView;
  readonly d: RustDesigner<Page>;
  readonly features: readonly CargoFeature[];
  /* sets what a feature turns on, typed with commas or spaces between */
  setFeature: (name: string, enables: string) => void;
  removeFeature: (name: string) => void;
}

/** Works out what the template draws of a project. */
export function useRustProject(shown: RustProjectShown): RustProjectView {
  const { host, item } = shown;
  const m = useManifest(shown);
  const read = m.read?.read ? m.read : null;
  const d = useDesigner(host, item, TYPE, PAGES, read ? programChoices(ownCrate(host, item, read)) : []);
  return {
    m,
    d,
    features: read?.features ?? [],
    setFeature: (name, enables) => {
      m.edit(text => setFeature(text, name, wordsOf(enables)));
    },
    removeFeature: name => {
      m.edit(text => removeFeature(text, name));
    },
  };
}

/* the tool, drawn with the component of its template (opened.tsx), which hands it in */
export const viewWith = ({ RustProject }: { RustProject: (props: RustProjectShown) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<CargoBox>({
      text: true,
      View: given => h(RustProject, given) as VNode,
      empty: () => ({ text: newEmptyFile('crate') }),
      sheet: () => null,
      onto: 'the crate',
    }),
  );
