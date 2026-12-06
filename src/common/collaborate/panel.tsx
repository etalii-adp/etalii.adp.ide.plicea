/* The templates of the Collaborate panel (spec 102, FR-002, FR-003): what the host fills in before a collaboration
   starts, and the collaboration that runs: its links, each with "Copy link", until when and its access, and the
   participants with their avatars. */
import type { VNode } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { Link } from '../../storage/collaborate/host';
import { MAX_NAME, type Participant } from '../../storage/collaborate/protocol';
import { Figure } from '../tool/presence.tsx';

/* what a time a link can be used for is called */
export const timeName = (minutes: number): string =>
  minutes < 60 ? `${minutes} minutes` : minutes === 60 ? '1 hour' : `${minutes / 60} hours`;
export const ACCESS_NAMES = { edit: 'Can edit', look: 'Can look' } as const;

/* what is asked before a collaboration starts: the name the others see, and the first link's time and access */
export const StartForm = ({
  name,
  times,
  minutes,
}: {
  name: string;
  times: readonly number[];
  minutes: number;
}): VNode => (
  <>
    <p>Anyone with the link can join this drawing while it is open here, and nothing else of the project.</p>
    <label for="co-n">Your name, as the others see it</label>
    <input class="in" id="co-n" value={name} maxLength={MAX_NAME} autocomplete="off" spellcheck={false} />
    <label for="co-t">The link can be used to join for</label>
    <select class="in" id="co-t" value={String(minutes)}>
      {times.map(time => (
        <option value={String(time)}>{timeName(time)}</option>
      ))}
    </select>
    <label for="co-a">People who join</label>
    <select class="in" id="co-a" value="edit">
      <option value="edit">{ACCESS_NAMES.edit}</option>
      <option value="look">{ACCESS_NAMES.look}</option>
    </select>
  </>
);

/* the time a link can be used until, as a person reads it */
const untilName = (link: Link, now: number): string =>
  link.ended || link.until <= now
    ? 'Can no longer be used to join'
    : `Can be used to join until ${new Date(link.until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

/* A collaboration that runs, as the host sees it: drawn again whenever it changes. */
export const Running = ({
  watch,
  links,
  participants,
  copy,
}: {
  watch: (changed: () => void) => () => void;
  links: () => readonly { link: Link; address: string }[];
  participants: () => readonly Participant[];
  copy: (address: string) => void;
}): VNode => {
  const [, again] = useState(0);
  useEffect(() => watch(() => again(times => times + 1)), []);
  const now = Date.now();
  const all = participants();
  return (
    <div class="co-running" id="co-running">
      {links().map(({ link, address }) => (
        <div class="co-link" data-code={link.code}>
          <input class="in mono co-address" readOnly value={address} aria-label="Link" />
          <button class="btn" type="button" onClick={() => copy(address)}>
            Copy link
          </button>
          <div class="co-about">{`${ACCESS_NAMES[link.access]}. ${untilName(link, now)}.`}</div>
        </div>
      ))}
      <div class="co-heading">{all.length === 1 ? 'Only you so far' : `${all.length} people`}</div>
      <ul class="co-people" id="co-people">
        {all.map(one => (
          <li class="co-person" data-id={one.id}>
            <Figure figure={one.avatar.figure} colour={one.avatar.colour} />
            <span class="co-name">{one.name}</span>
            <span class="co-access">
              {one.access === 'host' ? 'Host' : ACCESS_NAMES[one.access]}
              {one.state === 'away' ? ', away' : ''}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};
