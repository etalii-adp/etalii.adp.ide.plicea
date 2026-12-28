/* What an .adpt file opens in: its page, the tools the Toolbox offers it, and what the Properties say of a tool it is made
   with. */
import type { VNode } from 'preact';
import {
  type DeepReadonly,
  type PropSheet,
  removes,
  type Sheets,
  toolBy,
  type Tool,
  type ToolboxGroup,
  typed,
} from '../../../../../core/client/portal/tool/kit';
import { type BuilderDocument, emptyDocument, RANGE } from '../document';
import { removeNeed, setNeed } from '../format/edits';
import { type BuilderShown, groupOf } from './screens/page';
import { toolsKnown } from './use-builder';

const GROUPS = ['Libraries', 'Tools', 'IDE'] as const;
/** The tools it can be made with, as the Toolbox offers them. */
export const offered = (): ToolboxGroup[] =>
  GROUPS.map(title => ({
    title,
    ...(title === 'Libraries' ? {} : { folded: true }),
    entries: toolsKnown()
      .filter(one => groupOf(one) === title && one.faces.length)
      .map(one => ({ id: one.tool, label: one.tool, icon: 'puzzle', hint: one.about })),
  })).filter(one => one.entries.length);

/** What the Properties say of a tool it is made with. */
export function sheet(
  doc: DeepReadonly<BuilderDocument>,
  element: string,
  { change, locked }: Sheets<BuilderDocument>,
): PropSheet | null {
  const need = doc.needs.find(one => one.tool === element);
  if (!need) {
    return null;
  }
  const known = toolsKnown().find(one => one.tool === element);
  return {
    icon: 'puzzle',
    title: element,
    subtitle: known ? 'Tool it is made with' : 'Tool of this project',
    groups: [
      [
        'Versions',
        [
          [
            'That fit',
            {
              ...typed(
                need.range,
                range =>
                  void change(now => {
                    setNeed(now, element, { range: range || RANGE });
                  }),
                locked,
              ),
              hint: 'As >=0.0.1 <1.0.0, ^1.2.0 or 1.x',
            },
          ],
          [
            'Runs without it',
            {
              field: need.optional ? 'true' : '',
              tick: true,
              set: on =>
                void change(now => {
                  setNeed(now, element, { optional: !!on });
                }),
              lock: locked,
            },
          ],
        ],
      ],
      known && [
        'Plicea comes with',
        [
          ['Version', known.version],
          ['What it is for', known.about],
          ['Offers', known.faces.join(', ') || 'Nothing to other tools'],
        ],
      ],
      removes(
        'tool',
        () =>
          void change(now => {
            removeNeed(now, element);
          }, ''),
        locked,
      ),
    ],
  };
}

export const viewWith = ({ View }: { View: (shown: BuilderShown) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<BuilderDocument>({
      View,
      empty: emptyDocument,
      offers: offered,
      add: (doc, { entry }) => setNeed(doc, entry).tool,
      selection: {
        all: doc => doc.needs.map(one => one.tool),
        remove: (doc, elements) => {
          elements.forEach(tool => {
            removeNeed(doc, tool);
          });
        },
      },
      sheet,
    }),
  );
