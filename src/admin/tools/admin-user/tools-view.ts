/* Designer: a user as a form (spec 101, FR-026): its name, email, id and state, when it was made and last signed in,
   how many of its sign-ins are open, and the settings it keeps. Nothing of it authenticates. */
import { h } from 'preact';
import { draw } from '../../../common/dom';
import type { Tool } from '../../../common/ide/tools/shared';
import { factsOf, stateOf, when } from './tools-facts';
import { UserForm, type Section } from './tools-view.tsx';

export const view: Tool = (area, item) => {
  const facts = factsOf(item);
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
