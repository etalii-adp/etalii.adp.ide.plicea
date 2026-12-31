/* The diagram of a text: the picture or the new sentence, its signs as they are read, the words they make and what it
   means, each tied to what it comes from. Where everything stands is worked out in board.ts. */
import type { VNode } from 'preact';
import { Surface } from '../../../../../core/client/portal/tool/kit';
import type { Box } from '../document';
import { plain, type Read } from '../model/read';
import type { Place } from './board';
import { Glyph } from './glyph.tsx';
import { BOX_WAY, type Signs } from './use-signs';

const at = ({ x, y, wide, high }: Place): Record<string, string> => ({
  left: `${x}px`,
  top: `${y}px`,
  width: `${wide}px`,
  height: `${high}px`,
});
const BADGES: Readonly<Record<Read['used'], string>> = {
  said: '',
  echo: 'echo',
  silent: 'silent',
  divides: 'ends a word',
  frames: 'name ring',
  open: 'which sign?',
};

/* the box around a sign in the picture, with its place in the order they are read */
const Boxes = ({ signs }: { signs: Signs }): VNode | null => {
  const { text, board, moving, ids, doc } = signs;
  if (!text || !board) {
    return null;
  }
  const { scale } = board;
  const placed = ([x, y, wide, high]: Box): Record<string, string> =>
    at({ x: x * scale, y: y * scale, wide: wide * scale, high: high * scale });
  return (
    <>
      {(text.marks ?? []).map((mark, index) => {
        const sign = doc.signs.find(one => one.id === mark.sign);
        const box = moving?.id === mark.id ? moving.at : mark.at;
        return (
          <button
            type="button"
            key={mark.id}
            data-el={mark.id}
            class={
              'language-signs-box' +
              (ids.includes(mark.id) ? ' on' : '') +
              (mark.sure ? '' : sign ? ' guess' : ' open') +
              (sign?.kind === 'frame' ? ' frame' : '')
            }
            style={placed(box)}
            title={sign ? `${sign.code} ${sign.name}` : 'Which sign is this?'}
            onPointerDown={signs.pressMark(mark.id, false)}
          >
            <b>{index + 1}</b>
            {ids.length === 1 && ids[0] === mark.id && !signs.locked ? (
              <i onPointerDown={signs.pressMark(mark.id, true)} />
            ) : null}
          </button>
        );
      })}
      {moving?.id === '' ? <span class="language-signs-box draws" style={placed(moving.at)} /> : null}
    </>
  );
};
const Picture = ({ signs }: { signs: Signs }): VNode | null => {
  const { board, text, seen, picture, way } = signs;
  if (!board || !text) {
    return null;
  }
  if (text.pieces) {
    const { laid, scale, picture: place, mirrored } = board;
    return (
      <div class="language-signs-stone" style={at(place)}>
        <svg viewBox={`0 0 ${place.wide / scale} ${place.high / scale}`} role="img" aria-label={text.name}>
          {laid.map(one => (
            <path
              key={one.mark}
              d={one.sign.shape}
              transform={`translate(${mirrored ? one.x + one.wide : one.x} ${one.y})${mirrored ? ' scale(-1 1)' : ''}`}
            />
          ))}
        </svg>
        {laid.length ? null : <p>Pick words at the right, or type a name. It is written here.</p>}
      </div>
    );
  }
  return (
    <div
      class={'language-signs-picture' + (way === BOX_WAY ? ' boxes' : '')}
      style={at(board.picture)}
      onPointerDown={signs.drawBox}
    >
      {picture ? (
        <img src={picture.url} alt={text.name} draggable={false} />
      ) : (
        <p>{seen === 'gone' || !text.picture ? 'Say in the Properties which picture this is.' : 'The picture is coming.'}</p>
      )}
      <Boxes signs={signs} />
    </div>
  );
};

const Cards = ({ signs }: { signs: Signs }): VNode | null => {
  const { board, text, ids, pick } = signs;
  if (!board || !text) {
    return null;
  }
  return (
    <>
      {board.reading.signs.map((one, index) => {
        const [place, mark] = [board.cards[index], text.marks?.[index]];
        const guess = Boolean(text.marks && one.sign && !mark?.sure);
        const chosen = ids.includes(one.mark) || ids.includes(one.mark.split(':')[0] ?? '');
        return place ? (
          <button
            type="button"
            key={one.mark}
            class={
              `language-signs-card ${one.used}` +
              (board.down ? ' down' : '') +
              (chosen ? ' on' : '') +
              (guess ? ' guess' : '')
            }
            style={at(place)}
            title={one.sign ? `${one.sign.code} ${one.sign.name}` : 'Which sign is this?'}
            onPointerDown={event => {
              event.stopPropagation();
            }}
            onClick={() => {
              pick(text.pieces ? (one.mark.split(':')[0] ?? '') : one.mark);
            }}
          >
            <small>{index + 1}</small>
            <Glyph sign={one.sign} mirrored={board.mirrored} />
            <span class="language-signs-code">{one.sign?.code ?? ''}</span>
            <b>{one.says || (one.used === 'said' ? '…' : '–')}</b>
            {BADGES[one.used] ? <em>{BADGES[one.used]}</em> : guess ? <em class="ask">a guess</em> : null}
          </button>
        ) : null;
      })}
    </>
  );
};
const Words = ({ signs }: { signs: Signs }): VNode | null => {
  const { board, pick, text } = signs;
  return board ? (
    (
      <>
        {board.reading.words.map((word, index) => {
          const place = board.words[index];
          return place ? (
            <button
              type="button"
              key={`${word.from}:${word.word?.id ?? ''}`}
              class={'language-signs-word' + (word.word || word.means ? '' : ' unknown')}
              style={at(place)}
              onPointerDown={event => {
                event.stopPropagation();
              }}
              onClick={() => {
                pick(word.word?.id ?? board.reading.signs.slice(word.from, word.to).map(one => one.mark).join(' '));
              }}
            >
              <i>{word.says}</i>
              <b>{word.means || (text?.pieces ? '' : 'Who or what is this?')}</b>
              <small>{word.class}</small>
            </button>
          ) : null;
        })}
      </>
    )
  ) : null;
}; // prettier-ignore
const Means = ({ signs }: { signs: Signs }): VNode | null => {
  const { board, text, pick } = signs;
  if (!board || !text) {
    return null;
  }
  const { reading } = board;
  const order = reading.rules.find(one => one.rule.is === 'order')?.rule;
  const same = text.known !== undefined && plain(text.known) === plain(reading.means);
  return (
    <button
      type="button"
      class={'language-signs-means' + (reading.misordered ? ' wrong' : '')}
      style={at(board.means)}
      onPointerDown={event => {
        event.stopPropagation();
      }}
      onClick={() => {
        pick(text.id);
      }}
    >
      {order ? <small class="rule">Rule: {order.name}</small> : null}
      {reading.misordered ? <small class="rule">Not in the order of: {reading.misordered.name}</small> : null}
      <i>{reading.says}</i>
      <b>{reading.means || 'Nothing is read yet'}</b>
      {text.known ? (
        <small class={same ? 'same' : ''}>{same ? 'As the source says' : `The source says: ${text.known}`}</small>
      ) : null}
    </button>
  );
};

export const Diagram = ({ signs }: { signs: Signs }): VNode | null => {
  const { board, text, item, pick, ids, locked } = signs;
  if (!board || !text) {
    return <p class="language-signs-nothing">Add a picture or a new sentence from the Toolbox.</p>;
  }
  return (
    <Surface
      of={`${item.id}/${text.id}`}
      whole
      unpick={() => {
        pick('');
      }}
      band={
        locked || text.pieces
          ? undefined
          : (elements, adds) => {
              pick([...(adds ? ids : []), ...elements].join(' '));
            }
      }
    >
      <div
        class={'dg language-signs-board' + (board.down ? ' down' : '')}
        style={{ width: `${board.wide}px`, height: `${board.high}px` }}
      >
        <Picture signs={signs} />
        <svg class="language-signs-links" width={board.wide} height={board.high}>
          {board.links.map(link => (
            <path
              key={link.key}
              d={link.path}
              class={link.kind + (link.far ? ' far' : '') + (link.of && ids.includes(link.of) ? ' on' : '')}
            />
          ))}
        </svg>
        <Cards signs={signs} />
        <Words signs={signs} />
        <Means signs={signs} />
      </div>
    </Surface>
  );
}; // prettier-ignore
