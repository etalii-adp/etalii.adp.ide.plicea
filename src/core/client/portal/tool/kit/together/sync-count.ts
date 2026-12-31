/* What the template sync-count.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */

/* the icon and the color of each way: behind is what there is to take in, ahead what there is to push */
export const SYNC_MARKS = {
  behind: { icon: 'update', color: 'c-blue' },
  ahead: { icon: 'push', color: 'c-green' },
} as const;

export type SyncWay = keyof typeof SYNC_MARKS;
