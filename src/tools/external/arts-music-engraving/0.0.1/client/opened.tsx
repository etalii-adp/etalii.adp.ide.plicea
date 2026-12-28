/* What the Music engraving designer looks like (etalii.adp spec 120, FR-018, FR-019, FR-024, FR-026, FR-017): the pages
   of one book of the score, engraved on its paper, one page at a time, two side by side or all of them one under the
   other. The bar above them chooses the book and the way the pages show and says which page is in sight; the bar at the
   bottom right zooms, and Fit shows a whole page, or the width of the pages where they show one under the other. A page
   is drawn the first time it comes near the sight, and only again where the score changed. What the score holds and
   the designer keeps without drawing is named above the pages, hatched. A click on a note, chord or rest marks it. */
import type { VNode } from 'preact';
import { Dropdown, keyScope, Side, ZoomBar, type Shown } from '../../../../../core/client/portal/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { UNIT, type Engraving } from '../../../../libraries/library-vexflow/0.0.1/client/public';
import type { Engraved } from './engrave/engrave';
import { play, stop } from './sound/play';
import { bookName, includersOf, isPart } from './shared';
import { viewWith, MODES, type Look, GAP, LEAST, MOST, STEP, markAs } from './opened';
import { across, zoomOf, zoomed, useMusicPages } from './opened/use-music-pages';
import { usePages, usePageIndicator } from './opened/use-pages';

export const MusicPages = (props: Shown<{ text: string }> & { look: Look; keep: (look: Look) => void }): VNode => {
  const presented = useMusicPages(props);
  if (presented.stop === 0) {
    return <div class="tool me" />;
  }
  if (presented.stop === 1) {
    const { failed } = presented;
    return <div class="tool me me-note">The engraver could not be loaded: {failed}</div>;
  }
  const {
    host,
    item,
    doc,
    picked,
    pick,
    look,
    keep,
    engraver,
    sounding,
    setSounding,
    room,
    roomSize,
    read,
    books,
    bookIndex,
    engraved,
    gaps,
    froms,
    follow,
    menu,
    keys,
  } = presented;

  return (
    <div class="tool me" tabIndex={-1} ref={keyScope(keys)}>
      <Side>
        <span class="me-bar whole">
          {books.length > 1 ? (
            <Dropdown
              class="me-book"
              title="The book of the score that shows"
              value={String(bookIndex)}
              onChange={event => {
                keep({ ...look, book: Number(event.currentTarget.value), page: 0 });
              }}
            >
              {books.map((book, index) => (
                <option key={book.id} value={String(index)}>
                  {bookName(book)}
                </option>
              ))}
            </Dropdown>
          ) : null}
          <button
            class={`ib me-play${sounding ? ' on' : ''}`}
            data-play={sounding ? 'stop' : 'play'}
            title={sounding ? 'Stop' : froms.length ? 'Play from the selected note' : 'Play'}
            disabled={!books[bookIndex]}
            onClick={() => {
              if (sounding) {
                stop();
              } else if (books[bookIndex]) {
                play(
                  books[bookIndex],
                  froms,
                  () => {
                    setSounding(false);
                  },
                  heard => {
                    follow(heard);
                  },
                );
                setSounding(true);
              }
            }}
          >
            {ico(sounding ? 'stop' : 'play')}
          </button>
          {MODES.map(([mode, title, icon]) => (
            <button
              key={mode}
              class={`ib${look.mode === mode ? ' on' : ''}`}
              data-mode={mode}
              title={title}
              onClick={() => {
                keep({ ...look, mode });
              }}
            >
              {ico(icon)}
            </button>
          ))}
          <PageIndicator engraved={engraved} look={look} keep={keep} room={room} />
        </span>
      </Side>
      {gaps.length ? (
        <div class="me-gaps" title="These are kept in the file as they are, and not drawn">
          Not drawn: {gaps.join(', ')}
        </div>
      ) : null}
      {read.waiting ? <div class="me-note">Reading the files the score includes</div> : null}
      {isPart(item, doc.text) ? <PartOf names={includersOf(host, item)} /> : null}
      <div class="me-room" ref={room}>
        {engraved && engraver ? (
          <Pages
            engraved={engraved}
            engraver={engraver}
            look={look}
            keep={keep}
            room={roomSize}
            picked={picked}
            pick={pick}
            menu={menu}
          />
        ) : engraver && !books.length ? (
          <div class="me-note">This file holds no music to engrave.</div>
        ) : null}
      </div>
      {engraved ? (
        <ZoomBar
          id="me-zoom"
          says={`${Math.round(zoomOf(look, engraved, roomSize) * 100)}%`}
          out={
            zoomOf(look, engraved, roomSize) > LEAST
              ? () => {
                  keep({ ...look, zoom: zoomed(look, engraved, roomSize, 1 / STEP) });
                }
              : undefined
          }
          into={
            zoomOf(look, engraved, roomSize) < MOST
              ? () => {
                  keep({ ...look, zoom: zoomed(look, engraved, roomSize, STEP) });
                }
              : undefined
          }
          fit={() => {
            keep({ ...look, zoom: null });
          }}
          fits={look.mode === 'continuous' ? 'Fit the width of the pages' : 'Fit the page'}
        />
      ) : null}
    </div>
  );
};

/* "Page 3 of 18", and the buttons that turn to the page before and after */
const PageIndicator = (props: {
  engraved: Engraved | undefined;
  look: Look;
  keep: (look: Look) => void;
  room: { current: HTMLDivElement | null };
}): VNode | null => {
  const shown = usePageIndicator(props);
  if (shown.stop === 0) {
    return null;
  }
  const { count, page, step, go } = shown;

  return (
    <span class="me-pages">
      <button
        class="ib"
        title="The page before"
        disabled={page <= 0}
        onClick={() => {
          go(page - step);
        }}
      >
        {ico('left')}
      </button>
      <span class="me-page-is">
        Page {page + 1} of {count}
      </span>
      <button
        class="ib"
        title="The page after"
        disabled={page + step > count - 1}
        onClick={() => {
          go(page + step);
        }}
      >
        {ico('right')}
      </button>
    </span>
  );
};

/* the pages of the book that show, each drawn when it first comes near the sight */
const Pages = (props: {
  engraved: Engraved;
  engraver: Engraving;
  look: Look;
  keep: (look: Look) => void;
  room: { width: number; height: number };
  picked: string;
  pick: (element: string) => void;
  menu: (x: number, y: number, under: string | undefined) => void;
}): VNode => {
  const { sheet, space, shown, holder, frame, hovered, pressed, width, height, look } = usePages(props);

  return (
    <div
      class={`me-pages-of me-${look.mode}`}
      ref={holder}
      style={`gap:${GAP}px;padding:${GAP}px;grid-template-columns:repeat(${across(look.mode)}, ${width}px)`}
      onPointerDown={pressed}
      onPointerMove={hovered}
      onPointerLeave={() => {
        if (holder.current) {
          markAs(holder.current, 'me-hover', []);
        }
      }}
    >
      {frame ? (
        <div
          class="me-frame"
          style={`left:${frame.x}px;top:${frame.y}px;width:${frame.width}px;height:${frame.height}px`}
        />
      ) : null}
      {shown.map(index => (
        <div
          key={`${look.book}-${index}`}
          class="me-sheet"
          data-page={String(index)}
          style={`width:${width}px;height:${height}px`}
        >
          <div
            class="me-ink"
            style={`width:${sheet.width * UNIT}px;height:${sheet.height * UNIT}px;transform:scale(${space / UNIT})`}
          />
        </div>
      ))}
    </div>
  );
};

/* what a file of parts says above its music: that each staff is the music of a variable, and which scores include it */
const PartOf = ({ names }: { names: readonly string[] }): VNode => (
  <div class="me-note me-part">
    Each staff is the music of a variable of this file.{' '}
    {names.length ? `Included by ${names.join(', ')}.` : 'No score of this level includes it.'}
  </div>
);

/* the tool, drawn with this template */
export const view = viewWith({ MusicPages });
