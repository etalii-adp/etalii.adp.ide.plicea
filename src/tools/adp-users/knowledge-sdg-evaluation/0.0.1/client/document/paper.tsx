/* What the Document view looks like: the document as it reads, or the pages of a PDF file as they are printed, with the
   passages marked in the colour of what they do. Beside each passage stand its name and its verdicts; at the left the
   sections with how much of them is marked, and at the right edge where along the document the passages are. Words that
   are selected are marked as a passage with the button that comes up under them, or from the context menu. */
import type { VNode } from 'preact';
import { StatusNote, ZoomBar } from '../../../../../../core/client/portal/tool/kit';
import { ItemLabel } from '../../../../../ide/ide-links/0.0.1/client/public';
import { ico } from '../../../../../ide/ide-symbols/0.0.1/client/public';
import type { PdfPage } from '../../../../../libraries/library-pdf-reader/0.0.1/client/public';
import type { Block } from '../../format/reading/source';
import { sumOf, verdictsOf } from '../../format/weighing';
import { NO_FILE, type Passage, TAGS, downTo, flat, measured, notesOn, placedAt, piecesOf, toneOf } from './paper';
import { LEAST, MOST, NOTES, type PaperState, STEP, useInk, usePaper } from './use-paper';
import { Chip, Share } from '../signs';
import type { SdgDrawn } from '../opened';

/* a passage beside the document: its name, and what it does */
const Note = ({ of, passage, style }: { of: SdgDrawn; passage: Passage; style?: string }): VNode => {
  const { shown, state, linked } = of;
  const element = `p:${passage.id}`;
  const verdicts = state.at.byPassage.get(passage.id) ?? [];
  return (
    <div
      class={`sdg-note${state.selecting.on(element) ? ' on' : ''}`}
      style={style}
      onClick={() => {
        shown.pick(element);
      }}
    >
      <span title={passage.name}>
        {linked.has(passage.id) ? (
          <ItemLabel host={shown.host} item={shown.item} linkKey={passage.id} name={passage.name} />
        ) : (
          passage.name
        )}
      </span>
      <div>
        {verdicts.length ? (
          verdicts.map(one => (
            <Chip
              key={one.id}
              verdict={one}
              on={state.selecting.on(`v:${one.id}`)}
              pick={() => {
                shown.pick(`v:${one.id}`);
              }}
            />
          ))
        ) : (
          <em>no verdict yet</em>
        )}
      </div>
    </div>
  );
};

const Paragraph = ({ of, paper, block, at }: { of: SdgDrawn; paper: PaperState; block: Block; at: number }): VNode => {
  const { shown, state } = of;
  const Tag = TAGS[block.kind];
  const starts = paper.marks.filter(one => one.place.block === at);
  return (
    <div class="sdg-block" data-block={at}>
      <Tag class={block.kind === 'li' ? 'li' : undefined}>
        {piecesOf(block, paper.marks).map(piece => {
          const [id] = piece.passages;
          return id === undefined ? (
            <span key={piece.from} data-from={piece.from}>
              {piece.text}
            </span>
          ) : (
            <mark
              key={piece.from}
              data-from={piece.from}
              data-el={`p:${id}`}
              class={`t-${toneOf(id, state.at)}${piece.passages.some(one => state.selecting.on(`p:${one}`)) ? ' on' : ''}`}
              onClick={() => {
                if (getSelection()?.isCollapsed !== false) {
                  shown.pick(`p:${id}`);
                }
              }}
            >
              {piece.text}
            </mark>
          );
        })}
      </Tag>
      <aside>
        {starts.map(one => (
          <Note key={one.id} of={of} passage={one.passage} />
        ))}
      </aside>
    </div>
  );
};

/* a page of a PDF file with what is marked under its letters, its text over it to be selected, and the notes beside it */
const Sheet = ({ of, paper, page }: { of: SdgDrawn; paper: PaperState; page: PdfPage }): VNode => {
  const { shown, state } = of;
  const file = state.reading.file;
  const { scale } = paper;
  const { sheet, ink, near } = useInk(file ?? NO_FILE, page.number, scale);
  const notes = notesOn(page, paper.marks, scale, state.at);
  return (
    <div class="sdg-sheet">
      <div
        class="sdg-print"
        ref={sheet}
        data-page={page.number}
        style={`width:${(page.width * scale).toFixed(1)}px;height:${(page.height * scale).toFixed(1)}px`}
      >
        <div class="sdg-ink" ref={ink} />
        <div class="sdg-marks">
          {notes.map(({ passage, boxes }) =>
            boxes.map((box, i) => (
              <i
                key={`${passage.id}-${i}`}
                data-el={i ? undefined : `p:${passage.id}`}
                class={`t-${toneOf(passage.id, state.at)}${state.selecting.on(`p:${passage.id}`) ? ' on' : ''}`}
                style={placedAt(box, scale)}
              />
            )),
          )}
        </div>
        {near ? (
          <div
            class="sdg-letters"
            onClick={event => {
              const box = event.currentTarget.getBoundingClientRect();
              const [x, y] = [(event.clientX - box.left) / scale, (event.clientY - box.top) / scale];
              const on = notes.find(({ boxes }) =>
                boxes.some(one => x >= one.x && x <= one.x + one.width && y >= one.y && y <= one.y + one.height),
              );
              if (getSelection()?.isCollapsed !== false) {
                shown.pick(on ? `p:${on.passage.id}` : '');
              }
            }}
          >
            {page.pieces.map(piece => (
              <span
                key={piece.from}
                data-from={piece.from}
                style={`left:${(piece.x * scale).toFixed(2)}px;top:${((piece.base - piece.size * 0.92) * scale).toFixed(2)}px;font-size:${(piece.size * scale).toFixed(2)}px;transform:scaleX(${((piece.width * 20) / (measured(piece.text) * piece.size || 1)).toFixed(4)})`}
              >
                {piece.text}
              </span>
            ))}
          </div>
        ) : (
          ''
        )}
      </div>
      <aside style={`width:${NOTES}px`}>
        {notes.map(({ passage, top }) => (
          <Note key={passage.id} of={of} passage={passage} style={`position:absolute;top:${top.toFixed(0)}px`} />
        ))}
      </aside>
    </div>
  );
};

export const Paper = ({ of }: { of: SdgDrawn }): VNode => {
  const { state, doc } = of;
  const { source, file } = state.reading;
  const paper = usePaper(of);
  const sections = flat(state.sections.root);
  if (!source) {
    return <div class="hint">Opening the document</div>;
  }
  const { zoom, zoomTo, chosen } = paper;
  return (
    <div class="sdg-reading">
      <StatusNote>
        {file ? `${file.sizes.length} pages, ` : ''}
        {doc.passages.length} passages marked
      </StatusNote>
      {sections.length > 2 ? (
        <nav class="sdg-outline" aria-label="Sections">
          {sections.map(one => (
            <button
              key={one.id}
              type="button"
              class={one.depth === 1 ? 'first' : ''}
              style={`padding-left:${10 + (one.depth - 1) * 14}px`}
              title={one.name}
              onClick={() => {
                paper.goTo(one.block);
              }}
            >
              <span>{one.name}</span>
              <small>{one.all.length || ''}</small>
              <Share sum={sumOf(verdictsOf(one.all, state.at))} />
            </button>
          ))}
        </nav>
      ) : (
        ''
      )}
      <div
        class={`sdg-paper${file ? ' print' : ''}`}
        ref={paper.room}
        role="document"
        aria-label={doc.document}
        tabIndex={-1}
        onPointerUp={paper.letGo}
        onContextMenu={paper.menu}
      >
        {file ? (
          source.pages.map(page => <Sheet key={page.number} of={of} paper={paper} page={page} />)
        ) : (
          <article data-page={1}>
            {source.blocks.map((block, at) => (
              <Paragraph key={at} of={of} paper={paper} block={block} at={at} />
            ))}
          </article>
        )}
        {chosen ? (
          <button
            type="button"
            class="btn pri sdg-mark"
            style={`left:${Math.max(8, chosen.x).toFixed(0)}px;top:${chosen.y.toFixed(0)}px`}
            onPointerDown={event => {
              event.preventDefault();
            }}
            onPointerUp={event => {
              event.stopPropagation();
            }}
            onClick={() => {
              paper.mark(chosen.stretch);
            }}
          >
            {ico('quote')} Mark as Passage
          </button>
        ) : (
          ''
        )}
      </div>
      <div class="sdg-strip" aria-hidden="true">
        {paper.marks.map(({ id, place }) => (
          <i
            key={id}
            class={`t-${toneOf(id, state.at)}`}
            style={`top:${downTo(source, place).toFixed(2)}%`}
            onClick={() => {
              state.seek(`p:${id}`);
            }}
          />
        ))}
      </div>
      {file ? (
        <ZoomBar
          id="sdg-zoom"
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
          clear={{ right: 14, bottom: 0 }}
        />
      ) : (
        ''
      )}
    </div>
  );
};
