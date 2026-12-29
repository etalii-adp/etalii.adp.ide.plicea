/* What a PDF document looks like: the pages of its PDF file one under the other, as they are printed, with the passages that
   are marked shaded on them. A link icon at the end of a passage says that it is linked, and goes to where. The row of
   the breadcrumbs says which page is in sight and finds words; the bar at the bottom right zooms.

   With Select, a drag selects text and a click a passage; with Sentence or Paragraph the one under the pointer shows,
   and a click marks it. A right click offers to link or mark the sentence, the paragraph or the text that is selected.
   A document that shows no PDF file yet asks for one: of the project, or from the computer. While the document is shared
   with others, what they selected is framed in their colours; a guest, whose page has no PDF file, sees what is marked
   as a list. Everything this draws is worked out in opened.ts. */
import {
  type Item,
  LevelHead,
  PresenceRow,
  type Shown,
  Side,
  type ToolHost,
  ZoomBar,
  keyScope,
  type Together,
} from '../../../../../core/client/portal/tool/kit';
import type { PdfDocument } from '../document';
import { GAP, LEAST, MOST, STEP, viewWith } from './opened';
import type { VNode } from 'preact';
import { usePdf } from './use-pdf';
import { ItemLabel, useLinkedKeys } from '../../../../ide/ide-links/0.0.1/client/public';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { Sheet } from './sheet.tsx';
import { useChooser } from './use-chooser';

export const PdfView = (props: Shown<PdfDocument> & { together?: Together }): VNode => {
  const { host, item, locked } = props;
  const shown = usePdf(props);
  const { file, pages, placed, room, scale, zoom, zoomTo, inSight, selected, found, foundAt, shared } = shown;
  const linked = useLinkedKeys(host, item);
  if (shown.choosing && !locked) {
    return (
      <div class="tool">
        <LevelHead up={shown.up} />
        <Chooser host={host} item={item} set={shown.setPdf} leave={shown.leaveChoosing} />
      </div>
    );
  }
  if (!file) {
    return (
      <div class="tool">
        <LevelHead up={shown.up} />
        {shown.failed || shown.choosing ? (
          <Unshown {...{ host, item, shown }} />
        ) : (
          <div class="hint">Opening the PDF file</div>
        )}
      </div>
    );
  }
  return (
    <div class="tool pd" ref={keyScope(shown.keys)}>
      <Side>
        <span class="pd-bar whole">
          <button
            class="ib"
            title="The page before"
            disabled={inSight <= 1}
            onClick={() => {
              shown.goToPage(inSight - 1);
            }}
          >
            {ico('left')}
          </button>
          <span class="pd-page-is">
            Page {inSight} of {file.sizes.length}
          </span>
          <button
            class="ib"
            title="The page after"
            disabled={inSight >= file.sizes.length}
            onClick={() => {
              shown.goToPage(inSight + 1);
            }}
          >
            {ico('right')}
          </button>
          <span class="pd-count" aria-live="polite">
            {shown.words.trim() ? (found.length ? `${foundAt + 1} of ${found.length}` : 'Not found') : ''}
          </span>
          <input
            class="in pd-find"
            type="search"
            ref={shown.findBox}
            placeholder="Search"
            aria-label="Search"
            value={shown.words}
            onInput={event => {
              shown.look(event.currentTarget.value);
            }}
            onKeyDown={event => {
              if (event.key === 'Enter') {
                event.preventDefault();
                shown.goToFound(foundAt + (event.shiftKey ? -1 : 1));
              }
            }}
          />
        </span>
      </Side>
      <div
        class={'pd-room' + (shown.marking ? ' marking' : '')}
        ref={room}
        role="document"
        aria-label={item.name}
        tabIndex={-1}
        onScroll={shown.scrolled}
        onClick={shown.clicked}
        onContextMenu={shown.menu}
        onPointerMove={shown.moved}
        onPointerLeave={shown.left}
        onCopy={shown.copied}
      >
        <LevelHead up={shown.up} />
        <div class="pd-sheets" style={`gap:${GAP}px;padding:${GAP}px`}>
          {file.sizes.map((_, at) => (
            <Sheet
              key={at}
              host={host}
              item={item}
              file={file}
              number={at + 1}
              page={pages[at]}
              scale={scale}
              placed={placed.filter(one => one.page === at + 1)}
              selected={selected}
              linked={linked}
              hovered={shown.hovered?.page === at + 1 ? shown.hovered.range : undefined}
              found={found.flatMap((one, place) =>
                one.page === at + 1 ? [{ range: one, on: place === foundAt }] : [],
              )}
              others={shared?.others ?? []}
            />
          ))}
        </div>
      </div>
      <ZoomBar
        id="pd-zoom"
        says={`${Math.round(zoom * 100)}%`}
        out={
          zoom > LEAST
            ? () => {
                zoomTo(zoom / STEP);
              }
            : undefined
        }
        into={
          zoom < MOST
            ? () => {
                zoomTo(zoom * STEP);
              }
            : undefined
        }
        fit={() => {
          zoomTo(null);
        }}
        fits="Fit the width of the pages"
      />
      {shared ? <PresenceRow presence={shared} follow={shown.follow} /> : ''}
    </div>
  );
};

/* a document whose PDF file this page cannot show, as a guest's: what is marked in it, each passage as it is written */
const Unshown = ({ host, item, shown }: { host: ToolHost; item: Item; shown: ReturnType<typeof usePdf> }): VNode => (
  <div class="pd-unshown">
    <p>
      The PDF file is not shown here. {shown.refused ? `${shown.refused} ` : ''}
      {shown.passages.length ? 'These passages of it are marked:' : 'No passage of it is marked.'}
    </p>
    {shown.passages.map(passage => (
      <blockquote key={passage.id} class="pd-quote" data-item={passage.id} data-el={passage.id}>
        <strong>
          <ItemLabel host={host} item={item} linkKey={passage.id} name={passage.name} />
        </strong>
        <span>{passage.quote}</span>
        <small>Page {passage.page}</small>
      </blockquote>
    ))}
    {shown.leaveChoosing && !shown.shared ? <Chooser host={host} item={item} set={shown.setPdf} /> : ''}
  </div>
);

/* asks which PDF file the document shows: one of the project, or one from the computer, chosen or dropped here */
const Chooser = ({
  host,
  item,
  set,
  leave,
}: {
  host: ToolHost;
  item: Item;
  set: (path: string) => void;
  leave?: (() => void) | undefined;
}): VNode => {
  const { files, busy, over, add, dragged, away, dropped } = useChooser(host, item, set);
  return (
    <div class={'pd-choose' + (over ? ' over' : '')} onDragOver={dragged} onDragLeave={away} onDrop={dropped}>
      <div class="pd-choose-in">
        <h2>Choose a PDF file</h2>
        <p>Add one from this computer, or drop it here. It is copied into the folder of this document.</p>
        <label class={'btn pri pd-add' + (busy ? ' busy' : '')}>
          {busy ? 'Adding the PDF file' : 'Add From This Computer'}
          <input
            type="file"
            accept=".pdf,application/pdf"
            disabled={busy}
            onChange={event => void add(event.currentTarget.files?.[0])}
          />
        </label>
        {files?.length ? (
          <>
            <p>Or show one the project has already:</p>
            <ul class="pd-files">
              {files.map(path => (
                <li key={path}>
                  <button
                    class="btn"
                    title={path}
                    onClick={() => {
                      set(path);
                    }}
                  >
                    {ico('pdf')}
                    <span>{path}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          ''
        )}
        {leave ? (
          <button class="btn" onClick={leave}>
            Cancel
          </button>
        ) : (
          ''
        )}
      </div>
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ PdfView });
