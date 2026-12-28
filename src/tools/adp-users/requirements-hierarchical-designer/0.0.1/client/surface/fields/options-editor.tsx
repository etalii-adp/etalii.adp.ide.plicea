import { Dropdown } from '../../../../../../../core/client/portal/tool/kit';
import type { VNode } from 'preact';
import { createPortal } from 'preact';
import { OPTION_COLORS } from './option-tag';
import { OptionTag } from './option-tag.tsx';
import {
  PANEL_MARGIN,
  type OptionsEditorProps,
  useOptionsEditor,
  type OptionLineProps,
  tableDeleteQuestion,
  useOptionLine,
} from './options-editor';

/**
 * A column's options, edited: each renamed, recoloured, moved up or down and deleted, and a new
 * one added. Every change is one gesture, raised as it is made; the panel shows the options the
 * model has, so it shows what was accepted and nothing it only hoped for.
 *
 * <b>A name is committed when its field is left or Enter is pressed</b>, not on every key: a
 * rename is an edit of the file, and one per letter would be a write per letter.
 */
export function OptionsEditor(props: OptionsEditorProps): VNode {
  const { column, position, raise, addable = true, deleteQuestion = tableDeleteQuestion } = props;
  const { panelRef, adding, setAdding, listRef, moving, drag, shiftOf, add } = useOptionsEditor(props);
  // Drawn at the document's top, as a menu is: inside its header it is painted in the header's
  // layer, under the rows that scroll past and the frozen cells beside it.
  return createPortal(
    // Under its header - and inside the window when the header is scrolled out of it to the left.
    <div
      ref={panelRef}
      class="table-options-editor hs-tokens"
      role="dialog"
      aria-label={`Options of ${column.name}`}
      style={{ left: `${Math.max(PANEL_MARGIN, position.x)}px`, top: `${position.y}px` }}
    >
      <ul class="table-options-list" ref={listRef}>
        {column.options.map((option, index) => (
          <OptionLine
            key={option.id}
            column={column}
            option={option}
            index={index}
            count={column.options.length}
            raise={raise}
            handle={drag.press(option)}
            deleteQuestion={deleteQuestion}
            style={shiftOf(index)}
            dragging={moving?.from === index}
          />
        ))}
      </ul>
      {addable && (
        <div class="table-options-add">
          <input
            type="text"
            aria-label="New option"
            placeholder="Add an option…"
            value={adding}
            onInput={event => {
              setAdding(event.currentTarget.value);
            }}
            onKeyDown={event => {
              if (event.key === 'Enter') {
                event.preventDefault();
                add();
              }
            }}
          />
          <button
            type="button"
            class="dialog-button dialog-button-primary table-options-add-button"
            disabled={adding.trim() === ''}
            onClick={add}
          >
            Add
          </button>
        </div>
      )}
    </div>,
    document.body,
  );
}

function OptionLine(props: OptionLineProps) {
  const { column, option, index, count, raise, handle, deleteQuestion, style, dragging } = props;
  const { name, setName, rename, move, uses, asking, setAsking, remove } = useOptionLine(props);
  return (
    <li
      class={`table-options-line${dragging ? ' table-options-dragging' : ''}`}
      data-option-id={option.id}
      style={style}
    >
      <span
        class="mdi mdi-drag-vertical table-sort-handle"
        role="img"
        aria-label={`Move option ${option.name}`}
        {...handle}
      />
      <OptionTag label={option.name} color={option.color} />
      <input
        type="text"
        aria-label={`Name of ${option.name}`}
        value={name}
        onInput={event => {
          setName(event.currentTarget.value);
        }}
        onBlur={rename}
        onKeyDown={event => {
          if (event.key === 'Enter') {
            event.preventDefault();
            rename();
          }
        }}
      />
      <Dropdown
        aria-label={`Colour of ${option.name}`}
        value={(OPTION_COLORS as readonly string[]).includes(option.color) ? option.color : 'default'}
        onInput={event => {
          raise({
            kind: 'recolourOption',
            columnId: column.id,
            targetId: option.id,
            settings: { colour: event.currentTarget.value },
          });
        }}
      >
        {OPTION_COLORS.map(color => (
          <option key={color} value={color}>
            {color.charAt(0).toUpperCase() + color.slice(1)}
          </option>
        ))}
      </Dropdown>
      <button
        type="button"
        class="table-options-button"
        aria-label={`Move ${option.name} up`}
        disabled={index === 0}
        onClick={() => {
          move(index - 1);
        }}
      >
        <span class="mdi mdi-chevron-up" aria-hidden="true" />
      </button>
      <button
        type="button"
        class="table-options-button"
        aria-label={`Move ${option.name} down`}
        disabled={index === count - 1}
        onClick={() => {
          move(index + 1);
        }}
      >
        <span class="mdi mdi-chevron-down" aria-hidden="true" />
      </button>
      <button
        type="button"
        class="table-options-button"
        aria-label={`Delete ${option.name}`}
        onClick={() => {
          uses > 0 ? setAsking(true) : remove();
        }}
      >
        <span class="mdi mdi-trash-can-outline" aria-hidden="true" />
      </button>
      {asking && (
        // An option some rows have is not deleted on one press: its author is told how many first.
        <div class="table-options-ask" role="alertdialog" aria-label={`Delete ${option.name}?`}>
          <span>{deleteQuestion(option, uses)}</span>
          <button type="button" class="dialog-button dialog-button-danger table-options-add-button" onClick={remove}>
            Delete
          </button>
          <button
            type="button"
            class="dialog-button dialog-button-neutral table-options-add-button"
            onClick={() => {
              setAsking(false);
            }}
          >
            Keep
          </button>
        </div>
      )}
    </li>
  );
}
