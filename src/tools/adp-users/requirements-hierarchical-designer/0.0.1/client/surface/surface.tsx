import type { VNode } from 'preact';
import { ConflictBar } from './conflict-bar.tsx';
import { AddControl } from './add-control.tsx';
import { ConfirmDelete } from './confirm-delete.tsx';
import { EntryTextField } from './entry-text-field.tsx';
import { DROP_SLOT, type DropHint } from './drag-entry';
import { FindingList } from './finding-list.tsx';
import { HierarchySurfaceBox } from './box.tsx';
import { HierarchySurfaceTrail } from './trail.tsx';
import { ColumnEdge } from './column-edge.tsx';
import { After, keyScope, Side, StatusNote } from '../../../../../../core/client/common/tool/kit';
import { FilterBar } from './filter-bar.tsx';
import { SortMenu } from './sort-menu.tsx';
import { queryText, sortOf, withSort } from './filter-query';
import { NoteList } from './note-list.tsx';
import {
  type HierarchySurfaceProps,
  isLineId,
  useHierarchySurface,
  type NodeViewProps,
  useNodeView,
  SLOT_ID,
  withSlot,
} from './surface';
import { present } from '../../../../../../core/platform/present';

/**
 * A designer document of the hierarchy kind as one page that scrolls from top to bottom, with no tree beside it
 * (DESL section 7.7, FR-006): each item a box with its requirements and then its sub-items to its right, as high as
 * what stands to its right, neighbouring boxes sharing their borders (FR-007). As many levels as fit the page's width
 * are shown; an item whose deeper levels do not fit carries a mark, and any item can be made the left edge of the page,
 * with a trail leading back (FR-008). Focus is this component's own state and is never sent.
 *
 * A title or description is typed in place; that text is the one thing on the page that can be unsaved (R11). When
 * another program changes the file while a field is open, the page is shown as the file now is around it, and a bar
 * offers to drop the text or keep it; kept, committing it is a new edit of the file as it is now (FR-023).
 *
 * A node is added by the control at the end of every level and of the page, or by a key on a selected node, with no
 * dialog: the page opens the new node's title for typing (FR-012). A node is dragged by its grip, with everything in
 * it (FR-013), and deleted with Delete, asking first when anything concerns it (FR-014). The icon at a box's top right
 * opens the list of its notes, one box's at a time, where they are added, changed, resolved and removed (FR-015, FR-016).
 * `#` in a description refers to another node, which stands there as a box; selecting the box shows its target, changing
 * focus and expanding what hides it, and writes nothing but the collapse the registration keeps (FR-017, FR-018). A
 * label's values are picked, created and taken off in a field below the title, and its list is edited from there (FR-011);
 * a label of one value is picked from its list, edited from there too. The bar above the page narrows it by a query
 * and sorts the entries within each level, writing nothing, and stores the query under a name (FR-019, FR-020, FR-048).
 * A finding stays listed whatever the query hides, and selecting it, as a reference box, shows its node, taking out of
 * the query the words that hide it (FR-021).
 *
 * It knows no designer type: which type is a level, which an entry, which labels they carry, which icon a note shows
 * and which operation each gesture sends are the definition's.
 */
export function HierarchySurface(props: HierarchySurfaceProps): VNode {
  const { model, definition, onGesture, pendingEdits = 0 } = props;
  const {
    index,
    setFocus,
    selected,
    field,
    setField,
    conflict,
    setConflict,
    deleting,
    setDeleting,
    openNotes,
    setOpenNotes,
    query,
    setQuery,
    words,
    narrowing,
    pageRef,
    candidates,
    focused,
    rootLevel,
    columns,
    fit,
    readOnly,
    inside,
    showHidden,
    closeField,
    commitField,
    editingOf,
    isCollapsed,
    toggle,
    select,
    reveal,
    addTo,
    drag,
    remove,
    keys,
    roots,
    entries,
    filters,
    sortKeys,
    trail,
    panel,
    setPanel,
    togglePanel,
  } = useHierarchySurface(props);
  const sort = sortOf(words);
  const narrows = queryText(withSort(words, '')).trim();
  const shown = entries.filter(narrowing.shows).length;
  return (
    <div class="hs-surface" aria-busy={pendingEdits > 0} ref={keyScope(keys)}>
      {/* the trail goes on after the breadcrumbs of the document, in their row */}
      <After>
        <HierarchySurfaceTrail path={trail} focused={inside ? null : focused} onFocus={setFocus} />
      </After>
      {/* what narrows and sorts the page is two buttons at the right of that row, each with a panel under it */}
      {filters !== undefined && (
        <Side>
          <span class="hs-header-tools whole">
            <button
              type="button"
              class={`btn hs-header-button${narrows !== '' ? ' hs-applied' : ''}`}
              aria-haspopup="dialog"
              aria-label="Filter"
              aria-expanded={panel?.kind === 'filter'}
              title={narrows === '' ? 'Filter' : `Filter: ${narrows}`}
              onClick={event => {
                togglePanel('filter', event.currentTarget);
              }}
            >
              <span class="mdi mdi-filter-variant" aria-hidden="true" />
              {narrows !== '' && <span class="hs-header-value">{narrows}</span>}
            </button>
            <button
              type="button"
              class={`btn hs-header-button${sort !== '' ? ' hs-applied' : ''}`}
              aria-haspopup="listbox"
              aria-label="Sort"
              aria-expanded={panel?.kind === 'sort'}
              title={sort === '' ? 'Sort' : `Sorted by ${sortKeys.find(key => key.key === sort)?.label ?? sort}`}
              onClick={event => {
                togglePanel('sort', event.currentTarget);
              }}
            >
              <span class="mdi mdi-sort" aria-hidden="true" />
              {sort !== '' && (sortKeys.find(key => key.key === sort)?.label ?? sort)}
            </button>
          </span>
        </Side>
      )}
      {/* how many requirements show is said in the status bar */}
      {filters !== undefined && (
        <StatusNote>
          {shown === entries.length
            ? `${entries.length} ${filters.entries}`
            : `${shown} of ${entries.length} ${filters.entries}`}
        </StatusNote>
      )}
      {conflict && field !== null && (
        <ConflictBar
          onShowFile={closeField}
          onKeepText={() => {
            setConflict(false);
          }}
        />
      )}
      {field !== null && !index.byId.has(field.nodeId) && (
        // The file no longer has the node the field is open on, so its box is gone; the text is kept here instead,
        // and committing it is for the file to refuse (R10).
        <div class="hs-orphan-field">
          <EntryTextField
            text={field.text}
            multiline={field.attribute === 'description'}
            label={field.label}
            onChange={text => {
              setField(current => (current === null ? null : { ...current, text }));
            }}
            onCommit={commitField}
            onCancel={closeField}
            references={field.attribute === 'description' ? candidates : undefined}
          />
        </div>
      )}
      {readOnly && (
        <p class="hs-read-only" role="status">
          <span class="mdi mdi-lock-outline" aria-hidden="true" /> {model.readOnlyReason}
        </p>
      )}
      {filters !== undefined && panel !== null && (
        <div
          class="hs-panel hs-tokens"
          role={panel.kind === 'filter' ? 'dialog' : undefined}
          aria-label={panel.kind === 'filter' ? 'Filter' : undefined}
          style={{ top: `${panel.top}px`, right: `${panel.right}px` }}
        >
          {panel.kind === 'filter' ? (
            <FilterBar
              text={query}
              onChange={setQuery}
              sortKeys={sortKeys}
              stored={model.filters}
              filters={filters}
              canEdit={!readOnly}
              onGesture={onGesture}
              labels={definition.labels}
              optionLists={model.optionLists}
            />
          ) : (
            <SortMenu
              keys={sortKeys}
              value={sort}
              onChange={key => {
                setQuery(queryText(withSort(words, key)));
                setPanel(null);
              }}
            />
          )}
        </div>
      )}
      <FindingList findings={model.findings} onSelect={reveal} />
      <div class="hs-page" ref={pageRef} role="tree" aria-label={model.title} tabIndex={0}>
        {withSlot(roots, focused === '' ? drag.hint : null, '').map(node =>
          node.id === SLOT_ID ? (
            <DropSlot key={SLOT_ID} hint={present(drag.hint, 'drag.hint')} />
          ) : (
            <NodeView
              key={node.id}
              node={node}
              depth={0}
              rootLevel={rootLevel}
              columns={columns}
              resizable={!readOnly && definition.widths !== undefined}
              fit={fit}
              index={index}
              model={model}
              definition={definition}
              selected={selected}
              isCollapsed={isCollapsed}
              onToggle={toggle}
              onSelect={select}
              onFocus={setFocus}
              onShowHidden={showHidden}
              onDelete={
                readOnly
                  ? undefined
                  : target => {
                      remove(target, true);
                    }
              }
              editingOf={editingOf}
              onAdd={readOnly ? undefined : addTo}
              drag={readOnly ? undefined : drag}
              openNotes={openNotes}
              onToggleNotes={id => {
                setOpenNotes(current => (current === id ? '' : id));
              }}
              onGesture={onGesture}
              readOnly={readOnly}
              onReveal={reveal}
              narrowing={narrowing}
            />
          ),
        )}
        {!readOnly && focused === '' && (
          <AddControl
            adds={[definition.operations.addTopLevel]}
            within=""
            onAdd={what => {
              addTo('', what);
            }}
          />
        )}
      </div>
      <ConfirmDelete
        question={deleting?.question ?? ''}
        onConfirm={() => {
          if (deleting !== null) {
            onGesture(definition.operations.delete, deleting.nodeId, {});
          }
          setDeleting(null);
        }}
        onCancel={() => {
          setDeleting(null);
        }}
      />
    </div>
  );
}

function NodeView(props: NodeViewProps) {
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
function DropSlot({ hint }: { hint: DropHint }) {
  return (
    <div class={`${DROP_SLOT} hs-drop-slot-${hint.dragged.role}`} aria-hidden="true">
      <span class="hs-number">{hint.dragged.number}</span> <span class="hs-drop-slot-title">{hint.dragged.title}</span>
    </div>
  );
}
