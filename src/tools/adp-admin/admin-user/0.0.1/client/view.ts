import { type VNode, h } from 'preact';
import { factsOf, stateOf, when } from './facts';
import { draw, type Tool } from '../../../../../core/client/common/tool/kit';

/* the tool, drawn with the components of its template (view.tsx), which hands them in */
export const viewWith =
  ({ UserForm }: { UserForm: (props: { sections: readonly Section[] }) => VNode }): Tool =>
  (area, item, host) => {
    const facts = factsOf(host, item);
    const account: Section = [
      'Account',
      [
        ['Name', item.name, 'au-name'],
        ['Email', facts?.email ?? '', 'au-email'],
        ['ID', item.id, 'au-id'],
        ['State', stateOf(facts?.state, facts?.canSignIn ?? true), 'au-state'],
      ],
    ];
    const signIns: Section = [
      'Sign-ins',
      [
        ['Made', when(facts?.created ?? ''), 'au-made'],
        ['Last sign-in', when(facts?.lastSignIn ?? '') || 'Never', 'au-seen'],
        ['Open sign-ins', String(facts?.openSignIns ?? 0), 'au-open'],
      ],
    ];
    const settings: Section = [
      'Settings',
      Object.entries(facts?.settings ?? {})
        .sort(([one], [other]) => one.localeCompare(other))
        .map(([name, value]) => [name, value]),
    ];
    draw(area, h(UserForm, { key: item.id, sections: [account, signIns, settings] }));
  };

/* the way it shows beside the text of its .adp and the table of its workspaces: the one it opens in */
export const shows = ['form'] as const;

/* a section of the form: what it is called, and its lines, each a label and what it says */
export type Section = readonly [
  title: string,
  lines: ReadonlyArray<readonly [label: string, says: string, id?: string]>,
];
