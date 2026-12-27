/* What the designer of a Rust workspace and that of a crate share of their Cargo.toml: the file read, and a change of
   it, written into the text in place (../cargo-toml.ts) as one step of Undo. What is wrong with the file is listed in
   the Problems by the tools' checks; a change that is refused goes there too, as a failure of the item. */
import type { Dispatch, StateUpdater } from 'preact/hooks';
import { useMemo, useState } from 'preact/hooks';
import type { Shown } from '../../../../../core/client/common/tool/kit';
import { readCargoToml, type CargoToml } from '../read-cargo-toml';
import type { CargoBox } from '../cargo-fields';

/** What the pages of a Cargo.toml draw, worked out of its file. */
export interface ManifestView {
  readonly read: CargoToml | null;
  /* why the file cannot be shown, where it is no TOML */
  readonly unreadable: string | null;
  readonly locked: boolean;
  /* changes the text with a change of ../cargo-toml.ts */
  edit: (by: (text: string) => string) => void;
}

/** Works out what the pages of a Cargo.toml draw, and how they change it. */
export function useManifest(shown: Shown<CargoBox>): ManifestView {
  const { host, item, doc, change, locked } = shown;
  const text = doc?.text ?? '';
  const read = useMemo(() => (doc ? readCargoToml(text) : null), [doc, text]);
  return {
    read,
    unreadable: read && !read.read ? (read.findings[0]?.message ?? 'The file is no Cargo.toml.') : null,
    locked,
    edit: by => {
      if (!locked) {
        void change(box => {
          box.text = by(box.text);
        }).catch((error: unknown) => {
          host.problems.failed(item, error instanceof Error ? error.message : String(error));
        });
      }
    },
  };
}

/** Where a new dependency comes from, as the page Dependencies offers it. */
export type Source = 'version' | 'path' | 'git' | 'workspace';
/** What is typed on the page Dependencies before it is added. */
export function useTypedDependency(): {
  name: string;
  setName: Dispatch<StateUpdater<string>>;
  source: Source;
  setSource: Dispatch<StateUpdater<Source>>;
  value: string;
  setValue: Dispatch<StateUpdater<string>>;
  use: string;
  setUse: Dispatch<StateUpdater<string>>;
} {
  const [name, setName] = useState('');
  const [source, setSource] = useState<Source>('version');
  const [value, setValue] = useState('');
  const [use, setUse] = useState('run');
  return { name, setName, source, setSource, value, setValue, use, setUse };
}
/** What is typed on the page Features before it is added. */
export function useTypedFeature(): {
  name: string;
  setName: Dispatch<StateUpdater<string>>;
  enables: string;
  setEnables: Dispatch<StateUpdater<string>>;
} {
  const [name, setName] = useState('');
  const [enables, setEnables] = useState('');
  return { name, setName, enables, setEnables };
}
/** The words of a list typed with commas or spaces between them. */
export const wordsOf = (typed: string): string[] => typed.split(/[\s,]+/).filter(Boolean);
