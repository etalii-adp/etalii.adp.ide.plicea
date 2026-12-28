/* One page of a PDF document as it looks, with its marks. */
import {
  type OpenPdf,
  type PdfBox,
  type PdfPage,
  type PdfRange,
  boxesOf,
} from '../../../../libraries/library-pdf-reader/0.0.1/client/public';
import type { Collaborator, Item, ToolHost } from '../../../../../core/client/common/tool/kit';
import { type Placed, measured } from './use-file';
import type { VNode } from 'preact';
import { useSheet } from './use-chooser';
import { LinkIcon } from '../../../../ide/ide-links/0.0.1/client/public';
import { nth } from '../../../../../core/platform/present';

const placedAt = (box: PdfBox, scale: number): string =>
  `left:${(box.x * scale).toFixed(1)}px;top:${(box.y * scale).toFixed(1)}px;width:${(box.width * scale).toFixed(1)}px;height:${(box.height * scale).toFixed(1)}px`;

/* a page: what is printed on it, what is found and marked under its text, the text, which is selected as in any page,
   and the link icons over it */
export const Sheet = ({
  host,
  item,
  file,
  number,
  page,
  scale,
  placed,
  selected,
  linked,
  hovered,
  found,
  others,
}: {
  host: ToolHost;
  item: Item;
  file: OpenPdf;
  number: number;
  page: PdfPage | undefined;
  scale: number;
  placed: readonly Placed[];
  selected: readonly string[];
  linked: ReadonlySet<string>;
  hovered: PdfRange | undefined;
  found: ReadonlyArray<{ range: PdfRange; on: boolean }>;
  others: readonly Collaborator[];
}): VNode => {
  const { sheet, ink, near } = useSheet(file, number, scale);
  const size = nth(file.sizes, number - 1);
  return (
    <div
      class="pd-sheet"
      ref={sheet}
      data-page={number}
      data-scale={scale}
      style={`width:${(size.width * scale).toFixed(1)}px;height:${(size.height * scale).toFixed(1)}px`}
    >
      <div class="pd-ink" ref={ink} />
      <div class="pd-marks">
        {page && near
          ? found.map(({ range, on }) =>
              boxesOf(page, range, measured).map(box => (
                <i
                  key={`f${range.from}-${box.y}`}
                  class={'pd-found' + (on ? ' on' : '')}
                  style={placedAt(box, scale)}
                />
              )),
            )
          : ''}
        {page && hovered
          ? boxesOf(page, hovered, measured).map((box, at) => (
              <i key={`h${at}`} class="pd-hover" style={placedAt(box, scale)} />
            ))
          : ''}
        {placed.map(passage => (
          <Mark
            key={passage.id}
            passage={passage}
            scale={scale}
            on={selected.includes(passage.id)}
            who={others.find(one => one.selection.includes(passage.id))}
          />
        ))}
      </div>
      {page && near ? (
        <div class="pd-text">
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
      {placed.map(passage => {
        return linked.has(passage.id) ? (
          <span
            key={passage.id}
            class="pd-link"
            style={`left:${(passage.end.x * scale).toFixed(1)}px;top:${(passage.end.y * scale).toFixed(1)}px`}
          >
            <LinkIcon
              title={`${passage.name}: go to where it is linked`}
              go={from => {
                host.links.go(item, passage.id, from);
              }}
            />
          </span>
        ) : (
          ''
        );
      })}
    </div>
  );
};

/* a passage, shaded line by line; the element a link leads to is the room it takes on the page */
const Mark = ({
  passage,
  scale,
  on,
  who,
}: {
  passage: Placed;
  scale: number;
  on: boolean;
  who: Collaborator | undefined;
}): VNode => {
  const left = Math.min(...passage.boxes.map(box => box.x));
  const top = Math.min(...passage.boxes.map(box => box.y));
  const whole: PdfBox = {
    x: left,
    y: top,
    width: Math.max(...passage.boxes.map(box => box.x + box.width)) - left,
    height: Math.max(...passage.boxes.map(box => box.y + box.height)) - top,
  };
  return (
    <div
      class={'pd-mark' + (on ? ' on' : '')}
      data-el={passage.id}
      data-item={passage.id}
      style={placedAt(whole, scale) + (who ? `;outline:2px solid var(--${who.colour})` : '')}
    >
      {passage.boxes.map((box, at) => (
        <i key={at} style={placedAt({ ...box, x: box.x - left, y: box.y - top }, scale)} />
      ))}
    </div>
  );
};
