/* How the page changes a model: every change, made on the plan, in the 3D view, in the Properties, the Toolbox or a
   menu, runs through here as one step of Undo, and what cannot be done is said in the Problems. */
import { pickedOf, type Item, type ToolHost } from '../../../../../core/client/portal/tool/kit';
import { edited, type Edit } from '../format/edits/edits';

/** The document as the page has it: the text of the file. */
export interface Box {
  text: string;
}
/** What a change is made with. */
export interface Working {
  readonly host: ToolHost;
  readonly item: Item;
  readonly change: (by: (box: Box) => void, pick?: string | (() => string)) => Promise<void>;
  readonly locked: boolean;
}
/** What an edit made, to be selected once it is done. */
export type Made = string | readonly string[];

export const why = (error: unknown): string => (error instanceof Error ? error.message : String(error));
/* the key of a parameter, which has no id of its own among what is selected */
const PARAMETER = 'parameter:';
export const parameterKey = (name: string): string => PARAMETER + name;
export const parameterOf = (key: string): string | undefined =>
  key.startsWith(PARAMETER) ? key.slice(PARAMETER.length) : undefined;

/** Changes a text; where the document is shared, what is made gets ids that another's at the same moment do not get. */
export const changedText = (
  { host, item }: Pick<Working, 'host' | 'item'>,
  text: string,
  does: (edit: Edit) => Made | undefined,
): { text: string; made: Made | undefined } =>
  edited(text, does, host.collaboration.presence(item) ? Math.random() : undefined);

/** Makes a change; what was selected stays so. */
export function change(working: Working, does: (edit: Edit) => Made | undefined): void {
  void working
    .change(box => {
      box.text = changedText(working, box.text, does).text;
    })
    .catch((error: unknown) => {
      working.host.problems.failed(working.item, why(error));
    });
}
/** Makes a change and selects what it made: nothing, where it answers nothing. */
export function make(working: Working, does: (edit: Edit) => Made | undefined): void {
  let picks = '';
  void working
    .change(
      box => {
        const { text, made } = changedText(working, box.text, does);
        box.text = text;
        picks = typeof made === 'string' ? made : pickedOf(made ?? []);
      },
      () => picks,
    )
    .catch((error: unknown) => {
      working.host.problems.failed(working.item, why(error));
    });
}

/** Takes away whatever keys name: elements, storeys, types, materials and parameters. */
export function removeKeys(edit: Edit, keys: readonly string[]): void {
  const { model } = edit;
  for (const key of keys) {
    const parameter = parameterOf(key);
    const entity = model.get(key);
    if (parameter !== undefined) {
      edit.removeParameter(parameter);
    } else if (entity?.type === 'IfcProject') {
      throw new Error('The project is the whole file, and stays.');
    } else if (entity?.type === 'IfcMaterial') {
      edit.removeMaterial(key);
    } else if (entity && model.is(entity, 'IfcTypeObject')) {
      edit.removeType(key);
    } else {
      edit.remove([key]);
    }
  }
}
