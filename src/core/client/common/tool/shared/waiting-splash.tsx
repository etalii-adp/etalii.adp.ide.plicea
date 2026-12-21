/* The waiting splash: Plicea's one way of saying that everything waits on a piece of work that takes a while (Peter,
   2026-12-21), as Reload of Settings > Tools does while the program builds the tools of a clone again. It covers the
   whole window with a veil, shows the infinity spark large in its dark blue with a thin white border in the middle,
   as the document area shows it while a project opens (skeleton.tsx), and the mouse shows the wait cursor over it.
   label is what a screen reader says is being waited on. Its style is base.css (.waiting-splash). It is placed in the
   body, wherever it is written, because a dialog around it would otherwise hold a fixed element to its own box. */
import { createPortal, type VNode } from 'preact';
import { InfinitySpark } from './infinity-spark.tsx';

export const WaitingSplash = ({ label }: { label: string }): VNode =>
  createPortal(
    <div class="waiting-splash" aria-busy="true" role="status">
      <InfinitySpark class="waiting-splash-spark" size={128} edge="#ffffff" label={label} />
    </div>,
    document.body,
  );
