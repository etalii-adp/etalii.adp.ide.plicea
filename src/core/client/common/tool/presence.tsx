/* What a tool draws of a collaboration (spec 102, FR-014, FR-016, FR-026 to FR-028, FR-038), holding no state: an
   avatar, the row of the participants at the bottom of a canvas with following, another's pointer with its name, and
   the frame of another's selection. The row is the same on every page that is shared, the canvas of a level as much as
   a drawing, a mind map or a causal loop diagram, and it lies over the document area: a tween between documents never
   moves or fades it (Peter, 2026-12-07). A colour of an avatar is a token of both themes (tokens.css), by its name. */
import type { VNode } from 'preact';
import type { Collaborator, Presence } from './contract';
import { FIGURE_ICONS } from './figures';
import { Steady } from './shared/shared.tsx';

/* the colour of an avatar, as CSS takes it */
export const avatarColour = (colour: string): string => `var(--${colour})`;

/* an avatar: its figure on a disc of its colour */
export const Figure = ({ figure, colour, size = 22 }: { figure: string; colour: string; size?: number }): VNode => (
  <span class="co-figure" data-figure={figure} style={`--av:${avatarColour(colour)};width:${size}px;height:${size}px`}>
    <svg
      class="i"
      viewBox="0 0 16 16"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: FIGURE_ICONS[figure] ?? '' }}
    />
  </span>
);

/* The row at the bottom left of a canvas: this page's avatar first, then the others'; a click on another's follows
   that one, a click on the one followed stops; who follows whom shows as a small avatar beside it. lift moves it up by
   so many pixels, over what the page shows at the bottom left itself. A page that cannot follow another's view, as the
   canvas of a level, gives no follow: its avatars only say who takes part. */
export const PresenceRow = ({
  presence,
  follow,
  lift = 0,
}: {
  presence: Presence;
  follow?: (id: string | null) => void;
  lift?: number;
}): VNode => {
  const all = [presence.me, ...presence.others];
  const byId = new Map(all.map(one => [one.id, one]));
  const followed = presence.following ? byId.get(presence.following.id) : undefined;
  const one = (who: Collaborator): VNode => {
    const leads = byId.get(who.follows ?? '');
    const about = `${who.name}${who.looks ? ', can look' : ''}${who.away ? ', away' : ''}`;
    const title = who.me
      ? `${who.name} (you)`
      : follow
        ? `${about}. ${followed?.id === who.id ? 'Click to stop following' : 'Click to follow'}`
        : about;
    return (
      <button
        type="button"
        class={`co-avatar${who.me ? ' me' : ''}${followed?.id === who.id ? ' followed' : ''}${who.away ? ' away' : ''}`}
        data-id={who.id}
        data-name={who.name}
        title={title}
        aria-label={title}
        disabled={who.me || !follow}
        onClick={() => follow?.(followed?.id === who.id ? null : who.id)}
      >
        <Figure figure={who.figure} colour={who.colour} />
        {leads ? (
          <span class="co-follows" title={`Follows ${leads.name}`}>
            <Figure figure={leads.figure} colour={leads.colour} size={12} />
          </span>
        ) : null}
      </button>
    );
  };
  return (
    <Steady>
      <div class="co-row" id="co-row" data-count={all.length} style={lift ? `bottom:${10 + lift}px` : undefined}>
        {all.map(one)}
        {followed ? (
          <span class="co-following" id="co-following">
            {`Following ${followed.name}`}
            <button type="button" class="co-stop" onClick={() => follow?.(null)}>
              Stop
            </button>
          </span>
        ) : null}
      </div>
    </Steady>
  );
};

/* Another's pointer on a plane that is zoomed by k: an arrow and the name, as large on the screen at every zoom. */
export const PointerMark = ({ who, k }: { who: Collaborator; k: number }): VNode | null =>
  who.pointer ? (
    <g
      class="co-pointer"
      data-id={who.id}
      transform={`translate(${who.pointer.x} ${who.pointer.y}) scale(${1 / k})`}
      style={`--av:${avatarColour(who.colour)}`}
    >
      <path d="M0 0l0 15 4-4 3 6 2-1-3-6 6 0z" />
      <text x="14" y="24">
        {who.name}
      </text>
    </g>
  ) : null;

/* The frame of what another has selected: a box of the plane, a little wider, with the name above it. */
export const SelectionFrame = ({
  who,
  box,
  k,
}: {
  who: Collaborator;
  box: { x: number; y: number; width: number; height: number };
  k: number;
}): VNode => {
  const gap = 4 / k;
  return (
    <g class="co-frame" data-id={who.id} style={`--av:${avatarColour(who.colour)}`}>
      <rect
        x={box.x - gap}
        y={box.y - gap}
        width={box.width + 2 * gap}
        height={box.height + 2 * gap}
        stroke-width={1.5 / k}
      />
      <text x={box.x - gap} y={box.y - 2 * gap} font-size={11 / k}>
        {who.name}
      </text>
    </g>
  );
};
