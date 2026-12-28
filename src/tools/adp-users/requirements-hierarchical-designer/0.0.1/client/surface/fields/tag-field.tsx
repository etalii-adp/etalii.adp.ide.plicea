import type { VNode } from 'preact';
import { SearchList } from '../lists/search-list.tsx';
import { OptionTag } from './option-tag.tsx';
import { OptionsEditor } from './options-editor.tsx';
import { lowerAscii as lower } from './list-editing';
import { TAG_FIELD_LIST, type TagFieldProps, useTagField } from './tag-field';

/**
 * A label of many values below a box's title, as the Knowledge designer's selection property (FR-011, R9): the values
 * drawn as its rounded tags, and, opened, its searchable list, where a member is picked, picked again to take it off, or
 * created from text that names none, and from where the list itself is edited in the table's options editor, reused as
 * it is: each member renamed, recoloured, put in its place and deleted. Every change is one gesture, sent as it is made;
 * what the files then say is the page's next model.
 */
export function TagField(props: TagFieldProps): VNode {
  const { edit, node, options, open, onOpen, onClose, canEdit } = props;
  const { words, values, listAt, setListAt, ref, optionOf, carries, add, remove, column, raise, onKeyDown } =
    useTagField(props);
  return (
    <div ref={ref} class="hs-tag-field">
      {values.length > 0 &&
        (canEdit ? (
          // Pressing the values opens the list, and selects the box as any press on it does.
          <span
            class="hs-tag-values"
            role="button"
            tabIndex={0}
            aria-label={`${words.list} of ${node.number}: ${values.join(', ')}`}
            onClick={onOpen}
            onKeyDown={event => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                event.stopPropagation();
                onOpen();
              }
            }}
          >
            {values.map(value => (
              <OptionTag key={value} label={value} color={optionOf(value)?.colour ?? 'default'} />
            ))}
          </span>
        ) : (
          values.map(value => <OptionTag key={value} label={value} color={optionOf(value)?.colour ?? 'default'} />)
        ))}
      {open && (
        <div
          class={TAG_FIELD_LIST}
          role="dialog"
          aria-label={`${words.list} of ${node.number}`}
          onKeyDown={onKeyDown}
          onClick={event => {
            event.stopPropagation();
          }}
          onDblClick={event => event.stopPropagation()}
        >
          {values.length > 0 && (
            <div class="hs-tag-chosen">
              {values.map(value => (
                <span key={value} class="hs-tag-chosen-value">
                  <OptionTag label={value} color={optionOf(value)?.colour ?? 'default'} />
                  <button
                    type="button"
                    class="mdi mdi-close hs-tag-remove"
                    aria-label={`${words.remove} ${value}`}
                    title={words.remove}
                    onClick={() => remove(value)}
                  />
                </span>
              ))}
            </div>
          )}
          <SearchList
            label={`${words.add} to ${node.number}`}
            items={options.map(option => ({ id: option.id, label: option.name }))}
            selected={options.filter(carries).map(option => option.id)}
            placeholder="Search or create…"
            onPick={id => {
              const option = options.find(candidate => candidate.id === id);
              if (option !== undefined) {
                void (carries(option)
                  ? remove(values.find(value => lower(value) === lower(option.name)) ?? option.name)
                  : add(option.name));
              }
            }}
            onCreate={text => void add(text)}
            onClose={onClose}
          />
          <button
            type="button"
            class="hs-tag-edit-list"
            onClick={event => {
              // The editor takes the list's place. The field itself draws no box of its own to measure, and the editor is
              // laid out against the window, so the place is the list's on the screen.
              const rect = ref.current?.querySelector(`.${TAG_FIELD_LIST}`)?.getBoundingClientRect();
              setListAt({ x: rect?.left ?? event.clientX, y: rect?.top ?? event.clientY });
              onClose();
            }}
          >
            <span class="mdi mdi-pencil-outline" aria-hidden="true" />
            <span>Edit {words.list.toLowerCase()}</span>
          </button>
        </div>
      )}
      {listAt !== null && (
        <OptionsEditor
          column={column}
          position={listAt}
          raise={raise}
          onClose={() => {
            setListAt(null);
          }}
          addable={false}
          deleteQuestion={(option, uses) => edit.deletion.message(option.name, uses)}
        />
      )}
    </div>
  );
}
