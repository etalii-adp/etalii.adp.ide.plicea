import {
  type Shown,
  choice,
  removes,
  typed,
  type DeepReadonly,
  toolBy,
  type Tool,
} from '../../../../core/client/common/tool/kit';
import type { VNode } from 'preact';
import type { Requirement, RequirementsDocument } from '../document';

/* the requirement a path names: the places from the top down, with dots between them */
export function requirementAt<T extends RequirementsDocument | DeepReadonly<RequirementsDocument>>(
  doc: T,
  path: string,
): (T extends RequirementsDocument ? Requirement : DeepReadonly<Requirement>) | undefined {
  let list: DeepReadonly<Requirement[]> | undefined = doc.requirements;
  let found: DeepReadonly<Requirement> | undefined;
  for (const place of path.split('.')) {
    found = list?.[Number(place)];
    list = found?.children;
  }
  return found as (T extends RequirementsDocument ? Requirement : DeepReadonly<Requirement>) | undefined;
}

const STATES = ['Draft', 'Approved', 'Implemented', 'Verified'];

const PRIORITIES = ['Must', 'Should', 'Could'];

/* the tool, drawn with the components of its template (view.tsx), which hands them in */
export const viewWith = ({ Requirements }: { Requirements: (props: Shown<RequirementsDocument>) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<RequirementsDocument>({
      View: Requirements,
      empty: () => ({ requirements: [] }),
      onto: 'the designer',
      offers: [
        {
          title: 'Requirements',
          entries: [
            { id: 'goal', label: 'Goal', icon: 'target', colour: 'blue' },
            { id: 'requirement', label: 'Requirement', icon: 'reqtree', colour: 'blue' },
          ],
        },
      ],
      /* a requirement goes under the one that is marked, or under the last goal; a goal goes to the end */
      add: (doc, { entry, picked }) => {
        const goals = doc.requirements;
        const path = picked && requirementAt(doc, picked) ? picked : goals.length ? String(goals.length - 1) : '';
        const under = path ? requirementAt(doc, path) : undefined;
        if (entry === 'goal' || !under)
          return String(goals.push({ id: `GOAL-${goals.length + 1}`, title: 'New goal', state: 'Draft' }) - 1);
        under.children ??= [];
        const number = under.children.length + 1;
        const id = /^GOAL-/.test(under.id) ? `REQ-${under.id.slice(5)}.${number}` : `${under.id}.${number}`;
        return `${path}.${under.children.push({ id, title: 'New requirement', state: 'Draft', priority: 'Should' }) - 1}`;
      },
      sheet: (doc, path, sheets) => {
        const requirement = requirementAt(doc, path);
        if (!requirement) return null;
        const { change, locked } = sheets;
        const places = path.split('.');
        const depth = places.length - 1;
        const set = (by: (requirement: Requirement) => void): void =>
          void change(doc => {
            const found = requirementAt(doc, path);
            if (found) by(found);
          });
        return {
          icon: 'reqtree',
          title: requirement.title,
          subtitle: `${requirement.id} · ${depth ? 'Requirement' : 'Goal'}`,
          groups: [
            [
              'Requirement',
              [
                ['Id', typed(requirement.id, id => set(found => void (found.id = id || found.id)), locked)],
                [
                  'Title',
                  typed(requirement.title, title => set(found => void (found.title = title || 'Requirement')), locked),
                ],
                [
                  'State',
                  choice(
                    requirement.state ?? 'Draft',
                    STATES,
                    state => set(found => void (found.state = state as Requirement['state'])),
                    locked,
                  ),
                ],
                [
                  'Priority',
                  choice(
                    requirement.priority ?? '',
                    [['', 'Not set'], ...PRIORITIES],
                    priority =>
                      set(found => void (found.priority = (priority || undefined) as Requirement['priority'])),
                    locked,
                  ),
                ],
                ['Under it', String(requirement.children?.length ?? 0)],
                ['In', sheets.item.name],
              ],
            ],
            [
              'Text',
              [
                [
                  'Text',
                  typed(
                    requirement.text ?? '',
                    text => set(found => void (found.text = text || undefined)),
                    locked,
                    true,
                  ),
                ],
              ],
            ],
            host.properties.leads(requirement.link, sheets, (doc, link) => {
              const found = requirementAt(doc, path);
              if (found) found.link = link;
            }),
            removes(
              depth ? 'requirement' : 'goal',
              () =>
                void change(doc => {
                  const list = depth ? requirementAt(doc, places.slice(0, -1).join('.'))?.children : doc.requirements;
                  list?.splice(Number(places[depth]), 1);
                }, ''),
              locked,
            ),
          ],
        };
      },
    }),
  );

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'table'] as const;

/* how a state and a priority show */
export const STATE = { Draft: 'wait', Approved: 'c-blue', Implemented: 'c-teal', Verified: 'ok' } as const;

export const PRIORITY = { Must: 'c-red', Should: 'c-orange', Could: 'c-muted' } as const;

/* every requirement with where it is: its path, and how deep */
type Row = { requirement: DeepReadonly<Requirement>; path: string; depth: number };

export const rowsOf = (list: DeepReadonly<Requirement[]>, under = '', depth = 0): Row[] =>
  list.flatMap((requirement, i) => {
    const path = under ? `${under}.${i}` : String(i);
    return [{ requirement, path, depth }, ...rowsOf(requirement.children ?? [], path, depth + 1)];
  });

/* what Requirements shows and what its events do, worked out before it is drawn */
export function useRequirements({ host, doc, picked, pick, named, open }: Shown<RequirementsDocument>) {
  const rows = rowsOf(doc?.requirements ?? []);
  return { host, picked, pick, named, open, rows };
}
