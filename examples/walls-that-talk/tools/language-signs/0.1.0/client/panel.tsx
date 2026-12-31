/* What stands beside the diagram: which sign a box could hold, a word that is made of the signs that are picked, or the
   words a new sentence is written with. */
import type { VNode } from 'preact';
import { useState } from 'preact/hooks';
import { Dropdown } from '../../../../../core/client/portal/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { addPiece, movePiece, remove } from '../model/edits';
import { CLASSES } from '../model/kinds';
import { spell } from '../model/write';
import { Glyph } from './glyph.tsx';
import type { Signs } from './use-signs';

const RUNS = [
  ['right', 'From left to right'],
  ['left', 'From right to left'],
  ['right down', 'Down, from the left'],
  ['left down', 'Down, from the right'],
] as const;
/* which sign it is: what it looks like the most, and the whole set for a sign it does not look like */
const Which = ({ signs }: { signs: Signs }): VNode | null => {
  const { mark, guesses, doc, board, locked } = signs;
  const [sought, seek] = useState('');
  if (!mark) {
    return null;
  }
  const words = sought.trim().toLowerCase();
  const found = words
    ? doc.signs.filter(one => `${one.code} ${one.name} ${one.says ?? ''}`.toLowerCase().includes(words)).slice(0, 12)
    : [];
  const Row = ({ id, says, like }: { id: string; says: string; like?: number }): VNode | null => {
    const sign = doc.signs.find(one => one.id === id);
    return (
      sign ? (
        <button
          type="button"
          class={'language-signs-row' + (mark.sign === id ? ' on' : '')}
          disabled={locked}
          title={`It is ${sign.code} ${sign.name}`}
          onClick={() => {
            seek('');
            signs.name(mark.id, id);
          }}
        >
          <Glyph sign={sign} mirrored={board?.mirrored ?? false} />
          <span>
            <b>{sign.says || sign.name}</b> {sign.code} {sign.says ? sign.name : ''}
            <small>{says}</small>
            {like === undefined ? null : <meter min={0} max={1} value={like} />}
          </span>
          {mark.sign === id && mark.sure ? ico('check') : null}
        </button>
      ) : null
    );
  };
  return (
    <section>
      <h3>Which sign is this?</h3>
      {mark.sign && !guesses.some(one => one.sign === mark.sign) ? (
        <Row id={mark.sign} says={mark.sure ? 'A person said so' : 'A guess'} />
      ) : null}
      {guesses.map(one => (
        <Row
          key={one.sign}
          id={one.sign}
          like={one.like}
          says={`${Math.round(one.like * 100)}% alike${one.found ? ', as one you named' : ''}`}
        />
      ))}
      {guesses.length ? null : <p>It looks like no sign of the set.</p>}
      <label class="language-signs-seek">
        {ico('search')}
        <input
          class="in"
          placeholder="Another sign of the set"
          aria-label="Search the signs"
          value={sought}
          onInput={event => {
            seek(event.currentTarget.value);
          }}
        />
      </label>
      {found.map(one => (
        <Row key={one.id} id={one.id} says={one.kind} />
      ))}
      <button type="button" class="btn" disabled={locked} onClick={signs.signFrom}>
        Make a New Sign of It
      </button>
    </section>
  );
}; // prettier-ignore
const MakeWord = ({ signs }: { signs: Signs }): VNode => {
  const { marks, doc, board } = signs;
  const own = marks.flatMap(one => doc.signs.filter(sign => sign.id === one.sign));
  const read = board?.reading.signs.filter(one => marks.some(mark => mark.id === one.mark)) ?? [];
  const [says, setSays] = useState(read.map(one => one.says).join(''));
  const [means, setMeans] = useState('');
  const [kind, setKind] = useState('name');
  const kinds = [...new Set([...CLASSES, ...doc.rules.flatMap(one => one.classes ?? [])])];
  return (
    <section>
      <h3>These {marks.length} signs are a word</h3>
      <div class="language-signs-spelled">
        {own.map((sign, index) => (
          <Glyph key={index} sign={sign} mirrored={board?.mirrored ?? false} />
        ))}
      </div>
      <label>
        Says
        <input
          class="in"
          value={says}
          onInput={event => {
            setSays(event.currentTarget.value);
          }}
        />
      </label>
      <label>
        Means
        <input
          class="in"
          value={means}
          onInput={event => {
            setMeans(event.currentTarget.value);
          }}
        />
      </label>
      <label>
        Kind of word
        <Dropdown
          value={kind}
          onChange={event => {
            setKind(event.currentTarget.value);
          }}
        >
          {kinds.map(one => (
            <option key={one} value={one}>
              {one}
            </option>
          ))}
        </Dropdown>
      </label>
      <button
        type="button"
        class="btn pri"
        disabled={signs.locked || !means.trim() || !says.trim()}
        onClick={() => {
          signs.makeWord(says.trim(), means.trim(), kind);
        }}
      >
        Add Word
      </button>
    </section>
  );
};
const Compose = ({ signs }: { signs: Signs }): VNode | null => {
  const { doc, text, change, locked, board, ids, pick } = signs;
  const [name, setName] = useState('');
  if (!text) {
    return null;
  }
  const add = (piece: { word?: string; name?: string; sign?: string }): void => {
    void change(now => {
      addPiece(now, text.id, piece);
    });
  };
  const spelled = name.trim() ? spell(doc, name) : undefined;
  const kinds = [...new Set(doc.words.map(one => one.class))];
  const silent = doc.signs.filter(one => one.kind === 'silent');
  return (
    <>
      <section>
        <h3>The sentence</h3>
        {(text.pieces ?? []).map((piece, at) => {
          const word = doc.words.find(one => one.id === piece.word);
          const sign = doc.signs.find(one => one.id === piece.sign);
          return (
            <div
              key={piece.id}
              class={'language-signs-piece' + (ids.includes(piece.id) ? ' on' : '')}
              onClick={() => {
                pick(piece.id);
              }}
            >
              <span>
                <b>{word?.means ?? piece.name ?? sign?.name}</b>
                <small>{word ? word.class : piece.name ? 'name, by its sounds' : 'silent sign'}</small>
              </span>
              <button type="button" class="ib" title="Earlier" disabled={locked || at === 0} onClick={() => void change(now => { movePiece(now, piece.id, -1); })}>{ico('up')}</button>
              <button type="button" class="ib" title="Later" disabled={locked || at === (text.pieces?.length ?? 0) - 1} onClick={() => void change(now => { movePiece(now, piece.id, 1); })}>{ico('down')}</button>
              <button type="button" class="ib" title="Take It Out" disabled={locked} onClick={() => void change(now => { remove(now, [piece.id]); }, '')}>{ico('x')}</button>
            </div>
          );
        })}
        {board?.reading.misordered ? (
          <button type="button" class="btn pri" disabled={locked} onClick={signs.order}>
            Put in Order
          </button>
        ) : null}
      </section>
      <section>
        <h3>Spell a name</h3>
        <form
          class="language-signs-name"
          onSubmit={event => {
            event.preventDefault();
            if (name.trim() && !spelled?.missing.length) {
              add({ name: name.trim() });
              setName('');
            }
          }}
        >
          <input
            class="in"
            placeholder="A name, as it sounds"
            aria-label="A name, as it sounds"
            value={name}
            disabled={locked}
            onInput={event => {
              setName(event.currentTarget.value);
            }}
          />
          <button type="submit" class="btn" disabled={locked || !name.trim() || Boolean(spelled?.missing.length)}>
            Add
          </button>
        </form>
        {spelled ? (
          <div class="language-signs-spelled">
            {spelled.signs.map((id, index) => (
              <Glyph key={index} sign={doc.signs.find(one => one.id === id)} mirrored={board?.mirrored ?? false} />
            ))}
          </div>
        ) : null}
        {spelled?.missing.length ? <p class="wrong">No sign says “{spelled.missing.join('” or “')}”.</p> : null}
      </section>
      {kinds.map(kind => (
        <section key={kind}>
          <h3>{kind}</h3>
          {doc.words
            .filter(one => one.class === kind)
            .map(word => (
              <button
                type="button"
                key={word.id}
                class="language-signs-chip"
                disabled={locked}
                title={`Add ${word.means}`}
                onClick={() => {
                  add({ word: word.id });
                }}
              >
                {word.means} <i>{word.says}</i>
              </button>
            ))}
        </section>
      ))}
      {silent.length ? (
        <section>
          <h3>silent sign</h3>
          {silent.map(sign => (
            <button
              type="button"
              key={sign.id}
              class="language-signs-chip"
              disabled={locked}
              title={sign.note}
              onClick={() => {
                add({ sign: sign.id });
              }}
            >
              <Glyph sign={sign} mirrored={board?.mirrored ?? false} /> {sign.name}
            </button>
          ))}
        </section>
      ) : null}
    </>
  );
}; // prettier-ignore
const About = ({ signs }: { signs: Signs }): VNode | null => {
  const { text, doc, board, locked, note, picture } = signs;
  if (!text || !board) {
    return null;
  }
  const marks = text.marks ?? [];
  const open = marks.filter(one => !one.sign).length;
  const guessed = marks.filter(one => one.sign && !one.sure).length;
  return (
    <>
      <section>
        <h3>The picture</h3>
        <button type="button" class="btn pri" disabled={locked || !picture} onClick={signs.find}>
          Find the Signs
        </button>
        <label>
          Its lines run
          <Dropdown
            value={`${text.runs ?? doc.runs}${text.down ? ' down' : ''}`}
            disabled={locked}
            onChange={event => {
              signs.runs(event.currentTarget.value);
            }}
          >
            {RUNS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Dropdown>
        </label>
        <p>
          {marks.length} signs: {marks.length - open - guessed} named, {guessed} guessed, {open} open
        </p>
        {note ? <p class="language-signs-found">{note}</p> : null}
      </section>
      <section>
        <h3>Rules at work</h3>
        {board.reading.rules.map(({ rule }) => (
          <button
            type="button"
            key={rule.id}
            class="language-signs-rule-row"
            onClick={() => {
              signs.pick(rule.id);
            }}
          >
            {ico('flow')}
            <span>
              <b>{rule.name}</b>
              <small>{rule.about}</small>
            </span>
          </button>
        ))}
        {board.reading.rules.length ? null : <p>None yet.</p>}
      </section>
      {text.credit ? <p class="credit">{text.credit}</p> : null}
    </>
  );
};
export const Panel = ({ signs }: { signs: Signs }): VNode => (
  <aside class="language-signs-panel">
    {signs.text?.pieces ? (
      <Compose signs={signs} />
    ) : signs.mark ? (
      <Which key={signs.mark.id} signs={signs} />
    ) : signs.marks.length > 1 ? (
      <MakeWord key={signs.ids.join()} signs={signs} />
    ) : (
      <About signs={signs} />
    )}
  </aside>
);
