/* What panel.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { Link, Participant } from '../../../../ide/ide-collaboration/0.0.1/client/public';
import { useState, useEffect } from 'preact/hooks';

/* what a time a link can be used for is called */
export const timeName = (minutes: number): string =>
  minutes < 60 ? `${minutes} minutes` : minutes === 60 ? '1 hour' : `${minutes / 60} hours`;

export const ACCESS_NAMES = { edit: 'Can edit', look: 'Can look' } as const;

/* the time a link can be used until, as a person reads it */
export const untilName = (link: Link, now: number): string =>
  link.ended || link.until <= now
    ? 'Can no longer be used to join'
    : `Can be used to join until ${new Date(link.until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

/* what the host does in a collaboration that runs (FR-023, FR-030 to FR-033) */
export interface HostControls {
  copy: (address: string) => void;
  setAccess: (id: string, access: 'edit' | 'look') => void;
  disconnect: (id: string) => void;
  endLink: (code: string) => void;
  addLink: (access: 'edit' | 'look', minutes: number) => void;
}

/* what Running is drawn with (useRunning) */
export interface DrawnRunning {
  addTime: number;
  setAddTime: Dispatch<StateUpdater<number>>;
  addAccess: 'edit' | 'look';
  setAddAccess: Dispatch<StateUpdater<'edit' | 'look'>>;
  now: number;
  all: readonly Participant[];
  links: () => ReadonlyArray<{ link: Link; address: string }>;
  times: readonly number[];
  controls: HostControls;
}

/* what Running shows and what its events do, worked out before it is drawn */
export function useRunning({
  watch,
  links,
  participants,
  times,
  minutes,
  controls,
}: {
  watch: (changed: () => void) => () => void;
  links: () => ReadonlyArray<{ link: Link; address: string }>;
  participants: () => readonly Participant[];
  times: readonly number[];
  minutes: number;
  controls: HostControls;
}): DrawnRunning {
  const [, again] = useState(0);
  useEffect(
    () =>
      watch(() => {
        again(times => times + 1);
      }),
    [],
  );
  /* what the next link is to be, as chosen; kept here so that a change of the collaboration does not undo it */
  const [addTime, setAddTime] = useState(minutes);
  const [addAccess, setAddAccess] = useState<'edit' | 'look'>('edit');
  const now = Date.now();
  const all = participants();
  return { addTime, setAddTime, addAccess, setAddAccess, now, all, links, times, controls };
}
