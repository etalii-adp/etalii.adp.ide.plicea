/* The menu of the page: what can be done with what is selected, what is added, and the file in its other form. */
import { KEYS, type MenuEntry } from '../../../../../core/client/portal/tool/kit';
import { elementIn, storeysOf } from '../format/elements';
import { modelOf, otherForm } from '../format/file';
import { addMaterial, addParameter, addStorey, addType } from './operations';
import { change, make, removeKeys, why, type Working } from './working';

export interface MenuAsks {
  readonly text: string;
  readonly keys: readonly string[];
  readonly working: Working;
  readonly look: () => void;
  readonly pickAll: () => void;
}
/* how far a copy is put from what it is of, in meters */
const BESIDE = 1;

/** Saves the file in its other form beside it: ifcXML of an .ifc file and STEP of an .ifcxml file. */
export function saveOther(text: string, { host, item }: Pick<Working, 'host' | 'item'>): void {
  void (async () => {
    try {
      const { ending, text: other } = otherForm(text, item.name);
      const name = `${item.name.replace(/[\\/:*?"<>|]/g, '_')}${ending}`;
      const path = await host.hierarchy.addFile(item, name, new TextEncoder().encode(other));
      if (path !== undefined) {
        host.shell.toast(`Saved as ${path}, beside this file`);
      }
    } catch (error) {
      host.problems.failed(item, why(error));
    }
  })();
}
/** Makes what is selected again, a meter further. */
export function duplicate(working: Working, keys: readonly string[]): void {
  make(working, edit => {
    const elements = keys.filter(key => elementIn(edit.model, key));
    return edit.copy(elements, BESIDE, -BESIDE);
  });
}
/** Takes away what is selected. */
export function remove(working: Working, keys: readonly string[]): void {
  make(working, edit => {
    removeKeys(edit, keys);
    return undefined;
  });
}

/** The entries of the menu for what some keys name. */
export function menuOf({ text, keys, working, look, pickAll }: MenuAsks): MenuEntry[] {
  const model = modelOf(text);
  const { locked } = working;
  const elements = keys.filter(key => elementIn(model, key));
  const storeys = storeysOf(model);
  const isXml = model.form === 'xml';
  return [
    ...(elements.length
      ? ([
          { label: 'Look at It', icon: 'target', action: look },
          {
            label: 'Duplicate',
            icon: 'copy',
            shortcut: KEYS.duplicate,
            disabled: locked,
            action: () => {
              duplicate(working, elements);
            },
          },
          {
            label: 'Copy to Storey',
            icon: 'layers',
            disabled: locked || !storeys.length,
            submenu: storeys.map(storey => ({
              label: storey.name || 'Storey',
              action: () => {
                make(working, edit => edit.copy(elements, 0, 0, storey.id));
              },
            })),
          },
          {
            label: 'Move to Storey',
            icon: 'layers',
            disabled: locked || !storeys.length,
            submenu: storeys.map(storey => ({
              label: storey.name || 'Storey',
              action: () => {
                change(working, edit => {
                  edit.toStorey(elements, storey.id);
                  return undefined;
                });
              },
            })),
          },
        ] satisfies MenuEntry[])
      : []),
    ...(keys.length
      ? ([
          {
            label: keys.length > 1 ? `Remove ${keys.length} Selected` : 'Remove',
            icon: 'x',
            shortcut: KEYS.remove,
            disabled: locked || keys.some(key => model.get(key)?.type === 'IfcProject'),
            action: () => {
              remove(working, keys);
            },
          },
          '-',
        ] satisfies MenuEntry[])
      : []),
    {
      label: 'Add',
      icon: 'plus',
      disabled: locked,
      submenu: [
        {
          label: 'Storey',
          icon: 'layers',
          action: () => {
            make(working, addStorey);
          },
        },
        {
          label: elements.length ? 'Type of What Is Selected' : 'Type',
          icon: 'copy',
          action: () => {
            make(working, edit => addType(edit, elements));
          },
        },
        {
          label: 'Material',
          icon: 'palette',
          action: () => {
            make(working, edit => addMaterial(edit, elements));
          },
        },
        {
          label: 'Parameter',
          icon: 'sigma',
          action: () => {
            make(working, addParameter);
          },
        },
      ],
    },
    { label: 'Select All', icon: 'select-all', shortcut: KEYS.selectAll, action: pickAll },
    '-',
    {
      label: isXml ? 'Save as IFC' : 'Save as ifcXML',
      icon: 'download',
      disabled: locked,
      action: () => {
        saveOther(text, working);
      },
    },
  ];
}
