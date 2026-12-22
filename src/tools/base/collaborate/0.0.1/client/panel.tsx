/* The templates of the Collaborate panel (spec 102, FR-002, FR-003): what the host fills in before a collaboration
   starts, and the collaboration that runs: its links, each with "Copy link", until when and its access, and the
   participants with their avatars. */
import type { VNode } from 'preact';
import { type Link, MAX_NAME, type Participant } from '../../../../ide/ide-collaboration/0.0.1/client/public';
import { Figure } from '../../../../../core/client/common/tool/kit';
import { timeName, ACCESS_NAMES, untilName, type HostControls, useRunning } from './panel-shared';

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
    <label htmlFor="co-n">Your name, as the others see it</label>
    <input class="in" id="co-n" value={name} maxLength={MAX_NAME} autocomplete="off" spellcheck={false} />
    <label htmlFor="co-t">The link can be used to join for</label>
    <select class="in" id="co-t" value={String(minutes)}>
      {times.map(time => (
        <option value={String(time)}>{timeName(time)}</option>
      ))}
    </select>
    <label htmlFor="co-a">People who join</label>
    <select class="in" id="co-a" value="edit">
      <option value="edit">{ACCESS_NAMES.edit}</option>
      <option value="look">{ACCESS_NAMES.look}</option>
    </select>
  </>
);

/* A collaboration that runs, as the host sees it: drawn again whenever it changes. Each link can be copied and ended,
   another added with its own time and access; each guest's access is changed here, and a guest disconnected. */
export const Running = (props: {
  watch: (changed: () => void) => () => void;
  links: () => ReadonlyArray<{ link: Link; address: string }>;
  participants: () => readonly Participant[];
  times: readonly number[];
  minutes: number;
  controls: HostControls;
}): VNode => {
  const { addTime, setAddTime, addAccess, setAddAccess, now, all, links, times, controls } = useRunning(props);

  return (
    <div class="co-running" id="co-running">
      {links().map(({ link, address }) => (
        <div class="co-link" data-code={link.code}>
          <input class="in mono co-address" readOnly value={address} aria-label="Link" />
          <button
            class="btn"
            type="button"
            onClick={() => {
              controls.copy(address);
            }}
          >
            Copy link
          </button>
          <div class="co-about">
            {`${ACCESS_NAMES[link.access]}. ${untilName(link, now)}.`}
            {link.ended || link.until <= now ? null : (
              <button
                class="lnk co-end"
                type="button"
                onClick={() => {
                  controls.endLink(link.code);
                }}
              >
                End link
              </button>
            )}
          </div>
        </div>
      ))}
      <div class="co-add" id="co-add">
        <select
          class="in"
          id="co-add-t"
          value={String(addTime)}
          aria-label="The new link can be used to join for"
          onChange={event => {
            setAddTime(Number((event.currentTarget as HTMLSelectElement).value));
          }}
        >
          {times.map(time => (
            <option value={String(time)}>{timeName(time)}</option>
          ))}
        </select>
        <select
          class="in"
          id="co-add-a"
          value={addAccess}
          aria-label="People who join by the new link"
          onChange={event => {
            setAddAccess((event.currentTarget as HTMLSelectElement).value === 'look' ? 'look' : 'edit');
          }}
        >
          <option value="edit">{ACCESS_NAMES.edit}</option>
          <option value="look">{ACCESS_NAMES.look}</option>
        </select>
        <button
          class="btn"
          type="button"
          id="co-add-link"
          onClick={() => {
            controls.addLink(addAccess, addTime);
          }}
        >
          Add link
        </button>
      </div>
      <div class="co-heading">{all.length === 1 ? 'Only you so far' : `${all.length} people`}</div>
      <ul class="co-people" id="co-people">
        {all.map(one => (
          <li class="co-person" data-id={one.id}>
            <Figure figure={one.avatar.figure} colour={one.avatar.colour} />
            <span class="co-name">{one.name}</span>
            {one.access === 'host' ? (
              <span class="co-access">Host</span>
            ) : (
              <>
                <select
                  class="in co-set-access"
                  value={one.access}
                  aria-label={`What ${one.name} may do`}
                  onChange={event => {
                    controls.setAccess(
                      one.id,
                      (event.currentTarget as HTMLSelectElement).value === 'look' ? 'look' : 'edit',
                    );
                  }}
                >
                  <option value="edit">{ACCESS_NAMES.edit}</option>
                  <option value="look">{ACCESS_NAMES.look}</option>
                </select>
                {one.state === 'away' ? <span class="co-access">Away</span> : null}
                <button
                  class="lnk co-disconnect"
                  type="button"
                  onClick={() => {
                    controls.disconnect(one.id);
                  }}
                >
                  Disconnect
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
};
