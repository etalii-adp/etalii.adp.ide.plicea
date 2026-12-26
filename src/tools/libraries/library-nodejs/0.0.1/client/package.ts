/* What the designer of a Node.js solution and that of a Node.js project share of their package.json: the file read, and the
   changes the pages Package, Scripts and Dependencies make to it (pages.tsx draws them), each written into the text as
   npm writes it (../package-json.ts), one step of Undo. What is wrong with the file is listed in the Problems by the
   tools' checks; a change that is refused goes there too, as a failure of the item. */
import type { Dispatch, StateUpdater } from 'preact/hooks';
import { useMemo, useState } from 'preact/hooks';
import type { Shown } from '../../../../../core/client/common/tool/kit';
import { readPackageJson } from '../read-package-json';
import { removeDependency, removeScript, setDependency, setField, setScript, type PackageField } from '../package-json';
import type { PackageBox, PackageJson } from '../package-shapes';

/** What the pages of a package draw, worked out of its file. */
export interface PackageView {
  readonly read: PackageJson | null;
  /* why the file cannot be shown, where it is no object of JSON */
  readonly unreadable: string | null;
  readonly locked: boolean;
  /* changes the text with a change of ../package-json.ts */
  edit: (by: (text: string) => string) => void;
  setField: (field: PackageField, value: string) => void;
  setScript: (name: string, command: string) => void;
  removeScript: (name: string) => void;
  setDependency: (name: string, range: string, dev: boolean) => void;
  removeDependency: (name: string) => void;
}

/** Works out what the pages of a package draw, and how they change it. */
export function usePackage(shown: Shown<PackageBox>): PackageView {
  const { host, item, doc, change, locked } = shown;
  const text = doc?.text ?? '';
  const read = useMemo(() => (doc ? readPackageJson(text) : null), [doc, text]);
  const edit = (by: (text: string) => string): void => {
    if (locked) {
      return;
    }
    void change(box => {
      box.text = by(box.text);
    }).catch((error: unknown) => {
      host.problems.failed(item, error instanceof Error ? error.message : String(error));
    });
  };
  return {
    read,
    unreadable: read && !read.read ? (read.findings[0]?.message ?? 'The file is no package.json.') : null,
    locked,
    edit,
    setField: (field, value) => {
      if (read && value.trim() !== read[field]) {
        edit(was => setField(was, field, value));
      }
    },
    setScript: (name, command) => {
      if (name.trim() && command.trim()) {
        edit(was => setScript(was, name, command));
      }
    },
    removeScript: name => {
      edit(was => removeScript(was, name));
    },
    setDependency: (name, range, dev) => {
      if (name.trim() && range.trim()) {
        edit(was => setDependency(was, name, range, dev));
      }
    },
    removeDependency: name => {
      edit(was => removeDependency(was, name));
    },
  };
}

/* what TypedPackage is drawn with (useTypedPackage) */
export interface DrawnTypedPackage {
  script: string;
  setScriptName: Dispatch<StateUpdater<string>>;
  command: string;
  setCommand: Dispatch<StateUpdater<string>>;
  dependency: string;
  setDependencyName: Dispatch<StateUpdater<string>>;
  range: string;
  setRange: Dispatch<StateUpdater<string>>;
  dev: boolean;
  setDev: Dispatch<StateUpdater<boolean>>;
}

/** What is typed on the pages before it is added: a script and its command, a dependency, its versions and its use. */
export function useTypedPackage(): DrawnTypedPackage {
  const [script, setScriptName] = useState('');
  const [command, setCommand] = useState('');
  const [dependency, setDependencyName] = useState('');
  const [range, setRange] = useState('');
  const [dev, setDev] = useState(false);
  return { script, setScriptName, command, setCommand, dependency, setDependencyName, range, setRange, dev, setDev };
}
