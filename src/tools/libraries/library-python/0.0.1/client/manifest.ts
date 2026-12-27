/* What the designer of a Python workspace and that of a project share of their pyproject.toml: the file read, and a change
   of it, written into the text in place (../pyproject.ts) as one step of Undo. What is wrong with the file is listed in
   the Problems by the tools' checks; a change that is refused goes there too, as a failure of the item. */
import type { Dispatch, StateUpdater } from 'preact/hooks';
import { useMemo, useState } from 'preact/hooks';
import type { Shown } from '../../../../../core/client/common/tool/kit';
import { readPyproject } from '../pyproject';
import type { Pyproject } from '../pyproject/reading';
import type { PyprojectBox, PythonSource } from '../pyproject/python-fields';

/** What the pages of a pyproject.toml draw, worked out of its file. */
export interface ManifestView {
  readonly read: Pyproject | null;
  /* why the file cannot be shown, where it is no TOML */
  readonly unreadable: string | null;
  readonly locked: boolean;
  /* changes the text with a change of ../pyproject.ts */
  edit: (by: (text: string) => string) => void;
}

/** Works out what the pages of a pyproject.toml draw, and how they change it. */
export function useManifest(shown: Shown<PyprojectBox>): ManifestView {
  const { host, item, doc, change, locked } = shown;
  const text = doc?.text ?? '';
  const read = useMemo(() => (doc ? readPyproject(text) : null), [doc, text]);
  return {
    read,
    unreadable: read && !read.read ? (read.findings[0]?.message ?? 'The file is no pyproject.toml.') : null,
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

/* what TypedDependency is drawn with (useTypedDependency) */
export interface DrawnTypedDependency {
  name: string;
  setName: Dispatch<StateUpdater<string>>;
  source: PythonSource;
  setSource: Dispatch<StateUpdater<PythonSource>>;
  value: string;
  setValue: Dispatch<StateUpdater<string>>;
  use: string;
  setUse: Dispatch<StateUpdater<string>>;
  group: string;
  setGroup: Dispatch<StateUpdater<string>>;
}

/** What is typed on the page Dependencies before it is added; its use is run, or one of `uses`. */
export function useTypedDependency(first: string): DrawnTypedDependency {
  const [name, setName] = useState('');
  const [source, setSource] = useState<PythonSource>('index');
  const [value, setValue] = useState('');
  const [use, setUse] = useState(first);
  const [group, setGroup] = useState('');
  return { name, setName, source, setSource, value, setValue, use, setUse, group, setGroup };
}
/** What is typed on the page Programs before it is added. */
export function useTypedScript(): {
  name: string;
  setName: Dispatch<StateUpdater<string>>;
  target: string;
  setTarget: Dispatch<StateUpdater<string>>;
} {
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  return { name, setName, target, setTarget };
}
