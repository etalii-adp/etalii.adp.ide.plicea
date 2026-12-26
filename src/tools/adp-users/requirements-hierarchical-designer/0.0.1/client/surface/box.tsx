import type { VNode } from 'preact';
import { useRef } from 'preact/hooks';
import { OptionTag } from './option-tag.tsx';
import { ClassificationPicker } from './classification-picker.tsx';
import { CollapseToggle } from './collapse-toggle.tsx';
import { DELETE_ICON, FOCUS_ICON, HIDDEN_LEVELS_ICON } from './definition';
import { EntryTextField } from './entry-text-field.tsx';
import { valuesOf } from './list-editing';
import { TagField } from './tag-field.tsx';
import { NoteIcon } from './note-icon.tsx';
import { BOX_SPACING, headerWidth, ICON_SIZE, iconsLayoutOf, useBoxWidth } from './icons-layout';
import { ReferenceText } from './reference-box.tsx';
import { useExtras } from './extras';
import { type HierarchySurfaceBoxProps, lookOf, colourOf, useHierarchySurfaceBox } from './box';
import { present } from '../../../../../../core/platform/present';

/**
 * One node's own box: the collapse control, the number beside the title, the tags below the title and the description
 * under them (FR-009, FR-010), and at its top right the icon of its notes, which opens their list (FR-015, FR-016). A
 * label the definition lets the page change is a field there, opened from its values or the control in the header
 * (FR-011). A level's box also offers focus, and the mark of the levels the page does not show (FR-008, R10). What
 * stands to its right is the page's.
 *
 * The box's controls are one list with the icon of the notes first, so it stays in sight whatever else is offered. When
 * the whole first line fits beside them they stand in a row at its end, from right to left; otherwise in a column at
 * the box's right, from the top down, as high as the title, the tags and the description together, which stand to its
 * left and never under it. The title wraps under the grip and the collapse control, and the tags and the description
 * start at the box's left, twice the space from its border that the controls are from its right.
 *
 * A box that can be deleted keeps a place for its delete at its bottom right, beside the description, which the
 * selected box fills: selecting a box changes its size nothing. A description opened for typing stands where its text
 * stood and takes the height the box has left below the tags.
 */
export function HierarchySurfaceBox(props: HierarchySurfaceBoxProps): VNode {
  const {
    node,
    definition,
    optionLists,
    collapsed,
    selected,
    notes,
    notesOpen,
    onToggleNotes,
    noteList,
    hiddenLevels,
    onToggle,
    onSelect,
    onFocus,
    onShowHidden,
    onDelete,
    editing,
    grip,
    dropHint,
    nodeOf,
    onReveal,
    nodes,
    onLabelGesture,
    fieldOpen,
    setFieldOpen,
    field,
    fieldEdit,
    labels,
    text,
  } = useHierarchySurfaceBox(props);
  const extras = useExtras();
  const held = extras.held?.(node);
  const fieldOf = (attribute: 'title' | 'description') =>
    editing !== undefined && text !== null && text.attribute === attribute ? (
      <EntryTextField
        text={text.text}
        multiline={attribute === 'description'}
        label={text.label}
        onChange={editing.change}
        onCommit={editing.commit}
        onCancel={editing.cancel}
        references={attribute === 'description' ? editing.references : undefined}
      />
    ) : null;
  const descriptionField = fieldOf('description');
  const shown = labels.filter(label => label.pick === undefined);
  const tags = shown.flatMap(label =>
    valuesOf(node, label.label).map(value => ({ label: label.label, value, look: lookOf(label) })),
  );
  // A label of one value the page changes is its picker: its value, or on the selected box the way to give one.
  const picks = labels.filter(
    label =>
      label.pick !== undefined &&
      (valuesOf(node, label.label).length > 0 || (selected && onLabelGesture !== undefined)),
  );

  const canAddTag = field !== undefined && fieldEdit !== undefined && onLabelGesture !== undefined;
  // The place of adding a description is kept on every box that could offer it, so selecting one moves nothing.
  const offersDescription = !collapsed && node.description === '' && editing !== undefined;
  const icons = [
    notes !== null || editing !== undefined,
    hiddenLevels > 0 && onShowHidden !== undefined,
    onFocus !== undefined,
    canAddTag,
    offersDescription,
  ].filter(Boolean).length;
  const deletable = onDelete !== undefined;
  const boxRef = useRef<HTMLDivElement>(null);
  const width = useBoxWidth(boxRef);
  const layout = iconsLayoutOf(
    width,
    headerWidth({ grip: grip !== undefined, number: node.number, title: node.title }),
    icons,
  );
  // The column at the right: the controls when they stand in a column, and the place of the delete.
  const side = layout === 'column' ? icons > 0 || deletable : deletable;
  // A row of controls stands over the end of the first line, which keeps clear of it.
  const headerEnd =
    layout === 'row' ? Math.max(0, BOX_SPACING + icons * ICON_SIZE - (side ? ICON_SIZE + BOX_SPACING : 0)) : 0;

  return (
    <div
      ref={boxRef}
      class={`hs-box hs-icons-${layout}${side ? '' : ' hs-no-side'}${grip === undefined ? '' : ' hs-draggable'}${selected ? ' hs-selected on' : ''}${collapsed ? ' hs-collapsed' : ''}${dropHint === undefined ? '' : ` hs-drop-${dropHint}`}`}
      data-node-id={node.id}
      data-el={node.id}
      data-item={node.link || undefined}
      style={held ? { outline: `2px solid ${held}`, outlineOffset: '-2px' } : undefined}
      aria-selected={selected}
      role="treeitem"
      tabIndex={-1}
      aria-expanded={!collapsed}
      onClick={onSelect}
    >
      <span class="hs-box-side">
        <span class="hs-box-icons">
          <NoteIcon
            mark={notes}
            number={node.number}
            addLabel={definition.notes.words.add}
            canAdd={editing !== undefined}
            open={notesOpen}
            onToggle={onToggleNotes}
          />
          {hiddenLevels > 0 && onShowHidden !== undefined && (
            <button
              type="button"
              class="hs-hidden-levels"
              aria-label={`${hiddenLevels} more ${hiddenLevels === 1 ? 'level' : 'levels'}: show the levels of ${node.number} ${node.title}`}
              title={`${hiddenLevels} more ${hiddenLevels === 1 ? 'level' : 'levels'}`}
              onClick={event => {
                event.stopPropagation();
                onShowHidden();
              }}
            >
              <span class={`mdi ${HIDDEN_LEVELS_ICON}`} aria-hidden="true" />
            </button>
          )}
          {onFocus !== undefined && (
            <button
              type="button"
              class="hs-focus"
              aria-label={`Focus on ${node.number} ${node.title}`}
              title="Focus on this item"
              onClick={event => {
                event.stopPropagation();
                onFocus();
              }}
            >
              <span class={`mdi ${FOCUS_ICON}`} aria-hidden="true" />
            </button>
          )}
          {canAddTag && (
            // Shown under the pointer or on the selected box, and kept in its place otherwise: it moves nothing a click aims at.
            <button
              type="button"
              class="mdi mdi-tag-plus-outline hs-tag-add"
              aria-label={`${fieldEdit.words.add} to ${node.number}`}
              title={fieldEdit.words.add}
              onClick={event => {
                event.stopPropagation();
                onSelect();
                setFieldOpen(true);
              }}
            />
          )}
          {selected && offersDescription && editing.field === null && (
            // Last of the controls, on the selected box: showing it moves the title and the tags nothing.
            <button
              type="button"
              class="mdi mdi-text-box-plus-outline hs-add-description"
              aria-label="Add a description"
              title="Add a description"
              onClick={event => {
                event.stopPropagation();
                editing.open('description');
              }}
            />
          )}
        </span>
        {onDelete !== undefined && (
          <span class="hs-delete-place">
            {selected && (
              <button
                type="button"
                class={`mdi ${DELETE_ICON} hs-delete`}
                aria-label={`Delete ${node.number} ${node.title}`}
                title="Delete"
                onClick={event => {
                  event.stopPropagation();
                  onDelete();
                }}
              />
            )}
          </span>
        )}
      </span>
      <div class="hs-box-content">
        <div
          class={`hs-box-header${text !== null && text.attribute === 'title' ? ' hs-box-header-typing' : ''}`}
          style={headerEnd > 0 ? { paddingInlineEnd: `${headerEnd}px` } : undefined}
        >
          {grip !== undefined && (
            <span class="mdi mdi-drag-vertical hs-grip" title={`Drag ${node.number}`} aria-hidden="true" {...grip} />
          )}
          <CollapseToggle collapsed={collapsed} title={`${node.number} ${node.title}`} onToggle={onToggle} />
          <span class="hs-number">{node.number}</span>
          {fieldOf('title') ?? (
            <span
              class="hs-title"
              onDblClick={
                editing === undefined
                  ? undefined
                  : () => {
                      editing.open('title');
                    }
              }
            >
              {node.title}
            </span>
          )}
          {extras.mark?.(node)}
        </div>
        {(tags.length > 0 ||
          picks.length > 0 ||
          (field !== undefined && (valuesOf(node, field.label).length > 0 || fieldOpen))) && (
          <div class="hs-tags">
            {field !== undefined && fieldEdit !== undefined && (
              <span class={lookOf(field)}>
                <TagField
                  label={field.label}
                  edit={fieldEdit}
                  node={node}
                  options={optionLists.find(list => list.label === field.label)?.options ?? []}
                  nodes={nodes}
                  open={fieldOpen && onLabelGesture !== undefined}
                  onOpen={() => {
                    setFieldOpen(true);
                  }}
                  onClose={() => {
                    setFieldOpen(false);
                  }}
                  canEdit={onLabelGesture !== undefined}
                  onGesture={onLabelGesture ?? (() => '')}
                />
              </span>
            )}
            {tags.map(tag => (
              <span key={`${tag.label}:${tag.value}`} class={tag.look}>
                <OptionTag label={tag.value} color={colourOf(optionLists, tag.label, tag.value)} />
              </span>
            ))}
            {picks.map(label => (
              <span key={label.label} class={lookOf(label)}>
                <ClassificationPicker
                  label={label.label}
                  pick={present(label.pick, 'label.pick')}
                  node={node}
                  options={optionLists.find(list => list.label === label.label)?.options ?? []}
                  nodes={nodes}
                  canEdit={onLabelGesture !== undefined}
                  onGesture={onLabelGesture ?? (() => '')}
                />
              </span>
            ))}
          </div>
        )}
        {!collapsed &&
          (descriptionField !== null ? (
            <div class="hs-description-field">{descriptionField}</div>
          ) : (
            node.description !== '' && (
              <p
                class="hs-description"
                onDblClick={
                  editing === undefined
                    ? undefined
                    : () => {
                        editing.open('description');
                      }
                }
              >
                <ReferenceText
                  text={node.description}
                  references={node.references}
                  nodeOf={nodeOf}
                  onReveal={onReveal}
                />
              </p>
            )
          ))}
        {noteList}
      </div>
    </div>
  );
}
