/* What the template sync-count.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */

/* the icon and the colour of each way: behind is what there is to take in, ahead what there is to push */
export const SYNC_MARKS = {
  behind: { icon: 'update', colour: 'c-blue' },
  ahead: { icon: 'push', colour: 'c-green' },
} as const;

export type SyncWay = keyof typeof SYNC_MARKS;
