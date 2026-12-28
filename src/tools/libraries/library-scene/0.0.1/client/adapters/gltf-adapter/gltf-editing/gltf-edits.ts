/* The edits of a glTF scene, as changes of its document. */
import {
  type Named,
  type PropRow,
  type Sheets,
  numbered,
  typed,
} from '../../../../../../../../core/client/portal/tool/kit';
import { type Box, shown, typedNumber, why } from '../../adapter';
import { type GltfJson, named } from '../../../../gltf/read';
import { changed } from '../../gltf-adapter';
import { rename } from '../../../../gltf/nodes';

/** What the rest of it takes of this. */
export interface GltfEditsParts {
  readonly edit: (
    sheets: Pick<Sheets<Box>, 'change' | 'host' | 'item'>,
    by: (json: GltfJson, named: Named) => readonly string[],
    pick?: boolean,
  ) => void;
  readonly naming: (json: GltfJson, key: string, sheets: Sheets<Box>) => PropRow;
  readonly three: (
    label: string,
    values: readonly number[],
    set: (values: [number, number, number]) => void,
    locked: boolean,
    unit?: string,
  ) => PropRow[];
  readonly editPart: (
    sheets: Pick<Sheets<Box>, 'change' | 'host' | 'item'>,
    part: string,
    by: (json: GltfJson, key: string) => readonly string[],
  ) => void;
}

/** The edits of a glTF scene, as changes of its document. */
export function makeGltfEdits(glb: boolean): GltfEditsParts {
  const edit = (
    sheets: Pick<Sheets<Box>, 'change' | 'host' | 'item'>,
    by: (json: GltfJson, named: Named) => readonly string[],
    pick = true,
  ): void => {
    let picked: string | undefined;
    void sheets
      .change(
        (box, where) => {
          const made = changed(glb, box.text, json => by(json, where));
          box.text = made.text;
          picked = made.keys[0];
        },
        () => (pick && picked !== undefined ? picked : ''),
      )
      .catch((error: unknown) => {
        sheets.host.problems.failed(sheets.item, why(error));
      });
  };
  /* the same of one part of the model, by what that is called now */
  const editPart = (
    sheets: Pick<Sheets<Box>, 'change' | 'host' | 'item'>,
    part: string,
    by: (json: GltfJson, key: string) => readonly string[],
  ): void => {
    edit(sheets, (json, where) => by(json, where.one(part)));
  };
  const three = (
    label: string,
    values: readonly number[],
    set: (values: [number, number, number]) => void,
    locked: boolean,
    unit?: string,
  ): PropRow[] =>
    ['X', 'Y', 'Z'].map((axis, index): PropRow => [
      `${label} ${axis}`,
      numbered(
        shown(values[index] ?? 0),
        value => {
          const number = typedNumber(value);
          if (number !== undefined) {
            const next: [number, number, number] = [values[0] ?? 0, values[1] ?? 0, values[2] ?? 0];
            next[index] = number;
            set(next);
          }
        },
        locked,
        unit ? { unit } : {},
      ),
    ]);
  const naming = (json: GltfJson, key: string, sheets: Sheets<Box>): PropRow => [
    'Name',
    typed(
      named(json, key)?.value.name ?? '',
      value => {
        editPart(sheets, key, (now, at) => rename(now, at, value.trim()));
      },
      sheets.locked,
    ),
  ];
  return { edit, naming, three, editPart };
}
