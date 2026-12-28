/* What one requirement on the surface looks like. */
import type { VNode } from 'preact';
import { type NodeViewProps, SLOT_ID, useNodeView, withSlot } from './use-node-view';
import { HierarchySurfaceBox } from '../boxes/box.tsx';
import { NoteList } from '../lists/note-list.tsx';
import { isLineId } from '../surface';
import { ColumnEdge } from '../columns/column-edge.tsx';
import { present } from '../../../../../../../core/platform/present';
import { AddControl } from '../boxes/add-control.tsx';
import { DROP_SLOT, type DropHint } from '../drag-entry';

/* A requirement or an item, with what is under it. */
export function NodeView(props: NodeViewProps): VNode {
  const {
    node,
    depth,
    rootLevel,
    columns,
    resizable,
    index,
    model,
    definition,
    selected,
    onToggle,
    onSelect,
    onFocus,
    onShowHidden,
    onDelete,
    editingOf,
    onAdd,
    drag,
    onToggleNotes,
    onGesture,
    readOnly,
    onReveal,
    collapsed,
    level,
    about,
    notes,
    notesOpen,
    entries,
    subLevels,
    showsSubLevels,
    hiddenLevels,
  } = useNodeView(props);
  const box = (
    <HierarchySurfaceBox
      node={node}
      definition={definition}
      optionLists={model.optionLists}
      collapsed={collapsed}
      selected={selected === node.id}
      notes={notes}
      notesOpen={notesOpen}
      onToggleNotes={() => {
        onToggleNotes(node.id);
      }}
      noteList={
        notesOpen && (
          // The list shows what the mark counts, and the resolved notes beside them.
          <NoteList
            notes={model.notes.filter(note => about.has(note.aboutId))}
            number={node.number}
            definition={definition}
            canEdit={!readOnly}
            onGesture={onGesture}
            nodeId={node.id}
            onClose={() => {
              onToggleNotes(node.id);
            }}
          />
        )
      }
      hiddenLevels={hiddenLevels}
      onToggle={() => {
        onToggle(node);
      }}
      onSelect={() => {
        onSelect(node.id);
      }}
      onFocus={
        level
          ? () => {
              onFocus(node.id);
            }
          : undefined
      }
      onShowHidden={
        level
          ? () => {
              onShowHidden(node.id);
            }
          : undefined
      }
      onDelete={
        onDelete === undefined || isLineId(node.id)
          ? undefined
          : () => {
              onDelete(node);
            }
      }
      editing={editingOf(node)}
      grip={drag?.grip(node)}
      dropHint={drag?.hint?.nodeId === node.id ? drag.hint.kind : undefined}
      nodeOf={id => index.byId.get(id)}
      onReveal={onReveal}
      nodes={model.nodes}
      onLabelGesture={readOnly ? undefined : onGesture}
    />
  );

  const dragging = drag?.hint?.dragged.id === node.id ? ' hs-dragging' : '';
  if (!level) {
    return <div class={`hs-entry${dragging}`}>{box}</div>;
  }

  const content = withSlot(
    collapsed ? [] : [...entries, ...(showsSubLevels ? subLevels : [])],
    drag?.hint ?? null,
    node.id,
  );
  const adds = onAdd === undefined || collapsed ? [] : [definition.operations.addEntry, definition.operations.addLevel];
  return (
    <div class={`hs-level${dragging}`}>
      <div
        class="hs-level-box"
        style={{
          flex: `0 0 ${columns.widthOf(rootLevel + depth)}px`,
          width: `${columns.widthOf(rootLevel + depth)}px`,
        }}
      >
        {box}
        {resizable && <ColumnEdge level={rootLevel + depth} columns={columns} />}
      </div>
      {content.length + adds.length > 0 && (
        <div class="hs-level-content" role="group">
          {content.map(child =>
            child.id === SLOT_ID ? (
              <DropSlot key={SLOT_ID} hint={present(present(drag, 'drag').hint, "present(drag, 'drag').hint")} />
            ) : (
              <NodeView key={child.id} {...props} node={child} depth={child.role === 'level' ? depth + 1 : depth} />
            ),
          )}
          {adds.length > 0 && <AddControl adds={adds} within={node.number} onAdd={what => onAdd?.(node.id, what)} />}
        </div>
      )}
    </div>
  );
}

/** The place a dragged node would stand once dropped: its number and title, where the drop puts it. */
export function DropSlot({ hint }: { hint: DropHint }): VNode {
  return (
    <div class={`${DROP_SLOT} hs-drop-slot-${hint.dragged.role}`} aria-hidden="true">
      <span class="hs-number">{hint.dragged.number}</span> <span class="hs-drop-slot-title">{hint.dragged.title}</span>
    </div>
  );
}
