/* What a new organization structure starts with: a small organization that shows what the tool is for, which a person
   makes their own: its units under the organization, a position and the people of a team, and a logical unit across
   them with its members. */
import type { OrgDocument } from '../document';
import { withShortGuids } from '../../../../../core/platform/ids';

/* the names below stand for ids: each document made from it gets a ShortGuid for each (src/core/platform/ids.ts) */
export const newExampleFile = (name: string): OrgDocument =>
  withShortGuids<OrgDocument>(
    {
      units: [
        { id: 'org', name, type: 'organization', lead: 'Managing director' },
        { id: 'product', name: 'Product', type: 'department', parent: 'org' },
        { id: 'operations', name: 'Operations', type: 'department', parent: 'org' },
        { id: 'platform', name: 'Platform team', type: 'team', parent: 'product' },
        { id: 'lead', name: 'Team lead', type: 'position', parent: 'platform' },
        { id: 'one', name: 'First engineer', type: 'person', parent: 'lead', role: 'Engineer' },
        { id: 'two', name: 'Second engineer', type: 'person', parent: 'lead', role: 'Engineer' },
        { id: 'support', name: 'Support', type: 'team', parent: 'operations' },
        {
          id: 'guild',
          name: 'Quality guild',
          type: 'committee',
          about: 'Agrees on how quality is kept, across the teams',
        },
      ],
      lines: [
        { id: 'l1', from: 'one', to: 'guild', type: 'member' },
        { id: 'l2', from: 'support', to: 'guild', type: 'member' },
        { id: 'l3', from: 'support', to: 'platform', type: 'works-with' },
      ],
    },
    ['org', 'product', 'operations', 'platform', 'lead', 'one', 'two', 'support', 'guild', 'l1', 'l2', 'l3'],
  );

/* What a new one starts with where the agent adds it, to fill it itself: the organization itself, of its name, and nothing in it. */
export const newEmptyFile = (name: string): OrgDocument =>
  withShortGuids<OrgDocument>({ units: [{ id: 'org', name, type: 'organization' }], lines: [] }, ['org']);
