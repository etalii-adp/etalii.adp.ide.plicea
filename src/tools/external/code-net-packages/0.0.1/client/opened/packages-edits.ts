/* What a person changes in the packages: updating them and writing their file. */
import { type OwnVersion, type Texts, ownVersions } from '../operations';
import type { Item } from '../../../../../../core/client/portal/tool/kit';
import type { PackageRow, ProjectRow, Section } from './packages-shared';
import { setCentralVersion } from '../../../../../libraries/library-dotnet/0.0.1/public';
import { readRestored } from '../live';
import type { PackagesState } from './packages-state';

/** What the rest of it takes of this. */
export interface PackagesEditsParts {
  readonly folded: readonly Section[];
  readonly ticked: PackageRow[];
  readonly updateThese: (rows: readonly PackageRow[]) => void;
  readonly editProps: (label: string, by: (props: string) => string) => void;
  readonly edit: (label: string, by: (texts: Texts) => Texts) => void;
  readonly placeOf: (project: ProjectRow) => number;
  readonly ownSaid: OwnVersion[];
  readonly showRestored: (force: boolean) => Promise<void>;
}

/** What a person changes in the packages: updating them and writing their file. */
export function makePackagesEdits({
  host,
  item,
  locked,
  projects,
  text,
  setTicks,
  setVersion,
  updates,
  ticks,
  props,
  look,
  runs,
  addresses,
  setWrong,
}: PackagesState): PackagesEditsParts {
  /* the changes, each one step of Undo over every file it touches */
  const failed = (error: unknown): void => {
    host.problems.failed(item, error instanceof Error ? error.message : String(error));
  };
  const edit = (label: string, by: (texts: Texts) => Texts): void => {
    if (locked) {
      return;
    }
    const readable = projects.filter(one => one.text !== undefined);
    const made = () => {
      const current = (one: Item, else_: string): string => {
        const read = host.hierarchy.doc<unknown>(one);
        return typeof read === 'string' ? read : else_;
      };
      const was: Texts = {
        props: current(item, text),
        projects: readable.map(one => current(one.item, one.text ?? '')),
      };
      try {
        const next = by(was);
        const writes = [
          ...(next.props === was.props ? [] : [{ item, doc: next.props, from: was.props }]),
          ...readable.flatMap((one, at) =>
            next.projects[at] === was.projects[at]
              ? []
              : [{ item: one.item, doc: next.projects[at], from: was.projects[at] }],
          ),
        ];
        return writes.length ? writes : undefined;
      } catch (error) {
        failed(error);
        return undefined;
      }
    };
    void host.shell.editSeveral(made, label).catch(failed);
  };
  const editProps = (label: string, by: (props: string) => string): void => {
    edit(label, texts => ({ ...texts, props: by(texts.props) }));
  };
  const placeOf = (project: ProjectRow): number =>
    projects.filter(one => one.text !== undefined).findIndex(one => one.item.id === project.item.id);
  const updateThese = (rows: readonly PackageRow[]): void => {
    const newer = rows.flatMap(row => (row.newer ? [{ name: row.name, version: row.newer }] : []));
    if (newer.length) {
      editProps(newer.length === 1 ? `Update ${newer[0]?.name ?? ''}` : `Update ${newer.length} packages`, was =>
        newer.reduce((now, one) => setCentralVersion(now, one.name, one.version), was),
      );
      setTicks(new Set());
      setVersion('');
    }
  };
  const ticked = updates.filter(row => ticks.has(row.name.toLowerCase()));
  const readTexts = projects.flatMap(one => (one.text === undefined ? [] : [one.text]));
  const ownSaid = props.managed === true ? ownVersions(readTexts) : [];
  const folded = look.folded ?? [];
  const showRestored = async (force: boolean): Promise<void> => {
    const problems = await runs.restore(addresses, force);
    if (problems) {
      setWrong(problems);
    }
    await readRestored(host, item, addresses);
  };
  return { folded, ticked, updateThese, editProps, edit, placeOf, ownSaid, showRestored };
}
