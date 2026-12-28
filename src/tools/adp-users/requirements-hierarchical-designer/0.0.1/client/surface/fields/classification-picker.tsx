import type { VNode } from 'preact';
import { SearchList } from '../lists/search-list.tsx';
import { OptionTag } from './option-tag.tsx';
import { OptionsEditor } from './options-editor.tsx';
import { listColumn, listRaise, lowerAscii } from './list-editing';
import { PICKER_LIST, type ClassificationPickerProps, useClassificationPicker } from './classification-picker';

/**
 * A label of one value, a requirement's category or state (FR-030, FR-031), as the Knowledge designer's selection
 * property of one: the value drawn as its rounded tag in its member's colour, or, while it has none, the way to give
 * one, shown on the hovered or selected box. Pressed, it opens the label's searchable list, where a member is picked or
 * the value cleared, and from where the list is edited in the table's options editor, a new member added there too.
 * Every change is one gesture; what the file then says is the page's next model.
 */
export function ClassificationPicker(props: ClassificationPickerProps): VNode | null {
  const { label, pick, node, options, nodes, canEdit, onGesture } = props;
  const { operations, params, words, value, member, open, setOpen, editorAt, setEditorAt, ref } =
    useClassificationPicker(props);
  if (!canEdit) {
    return value === undefined ? null : <OptionTag label={value} color={member?.colour ?? 'default'} />;
  }

  const set = (name: string) => {
    setOpen(false);
    if (value === undefined || lowerAscii(value) !== lowerAscii(name)) {
      onGesture(operations.set, node.id, { [params.value]: name });
    }
  };

  return (
    <span ref={ref} class="hs-pick">
      <span
        class={value === undefined ? 'hs-pick-value hs-pick-empty' : 'hs-pick-value'}
        role="button"
        tabIndex={0}
        aria-label={
          value === undefined ? `${words.value} of ${node.number}: none` : `${words.value} of ${node.number}: ${value}`
        }
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={event => {
          event.stopPropagation();
          setOpen(current => !current);
        }}
        onKeyDown={event => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            event.stopPropagation();
            setOpen(true);
          }
        }}
      >
        {value === undefined ? (
          <>
            <span class="mdi mdi-plus" aria-hidden="true" />
            {words.value}
          </>
        ) : (
          <OptionTag label={value} color={member?.colour ?? 'default'} />
        )}
      </span>
      {open && (
        <div
          class={PICKER_LIST}
          role="dialog"
          aria-label={`${words.value} of ${node.number}`}
          onKeyDown={event => {
            event.stopPropagation();
          }}
          onClick={event => {
            event.stopPropagation();
          }}
          onDblClick={event => event.stopPropagation()}
        >
          <SearchList
            label={`${words.value} of ${node.number}`}
            items={options.map(option => ({ id: option.id, label: option.name }))}
            selected={member === undefined ? [] : [member.id]}
            placeholder="Search…"
            onPick={id => {
              const option = options.find(candidate => candidate.id === id);
              if (option !== undefined) {
                set(option.name);
              }
            }}
            onClose={() => {
              setOpen(false);
            }}
          />
          {value !== undefined && (
            <button
              type="button"
              class="hs-pick-clear"
              onClick={() => {
                setOpen(false);
                onGesture(operations.clear, node.id, {});
              }}
            >
              <span class="mdi mdi-close" aria-hidden="true" />
              <span>{words.clear}</span>
            </button>
          )}
          <button
            type="button"
            class="hs-tag-edit-list"
            onClick={() => {
              // The editor takes the list's place, measured on the screen, since it is laid out against the window.
              const rect = ref.current?.querySelector(`.${PICKER_LIST}`)?.getBoundingClientRect();
              setEditorAt({ x: rect?.left ?? 0, y: rect?.top ?? 0 });
              setOpen(false);
            }}
          >
            <span class="mdi mdi-pencil-outline" aria-hidden="true" />
            <span>Edit {words.list.toLowerCase()}</span>
          </button>
        </div>
      )}
      {editorAt !== null && (
        <OptionsEditor
          column={listColumn(label, words.list, options, nodes)}
          position={editorAt}
          raise={listRaise({ ...operations, params }, options, onGesture)}
          onClose={() => {
            setEditorAt(null);
          }}
          deleteQuestion={(option, uses) => pick.deletion.message(option.name, uses)}
        />
      )}
    </span>
  );
}
