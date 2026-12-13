/* How many commits a branch has to take in and to push, as the title bar's Update Project and Push buttons draw it:
   the diagonal arrow of each, blue to take in and green to push, coloured where there are any. One definition, so
   that the title bar and the Git tool window cannot come to draw it in two ways. */
import type { VNode } from 'preact';
import { ico } from '../../../../../tools/ide/ide-symbols/client/icon.tsx';

/* the icon and the colour of each way: behind is what there is to take in, ahead what there is to push */
export const SYNC_MARKS = {
  behind: { icon: 'update', colour: 'c-blue' },
  ahead: { icon: 'push', colour: 'c-green' },
} as const;
export type SyncWay = keyof typeof SYNC_MARKS;

/* the icon of a way and the count beside it, which is left out where there is nothing */
export const SyncCount = ({ way, count }: { way: SyncWay; count: number }): VNode => (
  <>
    {ico(SYNC_MARKS[way].icon, count ? SYNC_MARKS[way].colour : '')}
    <b>{count || ''}</b>
  </>
);
