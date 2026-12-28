/* What the diagram of a mind map looks like and what a person does on it: the central topic in the middle, half of its
   branches to the right and half to the left, each in a colour of its own or the one a person gave it. A node is
   marked by a click and walked to with the arrow keys; the keys of the other ADP hosts add, rename, delete, fold and
   move it (Insert or Tab a branch under it, Enter one after it, F2 renames, Delete takes it away, Space folds or
   unfolds, Ctrl+Up and Ctrl+Down move it among its siblings, Ctrl and the arrow away from the central topic moves it
   under the sibling before it, and Ctrl and the arrow towards it out from under its node), and so does its context
   menu, whose Move To lists every node it can go under. A node is dragged up or down among its siblings, which move
   aside while it is dragged, or onto another node, which it goes under, with everything under it, once let go. While the mind map is shared with others (spec 102),
   their pointers and the nodes they marked show on it, with the row of who takes part at the bottom, and a click on one
   of them follows where that one looks. */
import { h, type VNode } from 'preact';
import type { MindMapDocument } from '../document';
import { colourCss, NOTE_COLOURS, toggleFold } from './operations';
import {
  StickyNotes,
  Leads,
  LevelHead,
  Nothing,
  PointerMark,
  PresenceRow,
  SelectionFrame,
  Surface,
  curve,
  curveLeft,
  onPlane,
  keyScope,
  type Shown,
} from '../../../../../core/client/portal/tool/kit';
import { ItemLabel } from '../../../../ide/ide-links/0.0.1/client/public';
import { viewWith, cutShort, centred } from './opened';
import type { Together } from './laid-out';
import { useMindMap } from './use-mind-map';

export const MindMap = (props: Shown<MindMapDocument> & { together?: Together }): VNode => {
  const shown = useMindMap(props);
  if (shown.stop === 0) {
    const { up } = shown;
    return (
      <Nothing says="This mind map has no central topic yet.">
        <LevelHead up={up} />
      </Nothing>
    );
  }
  const {
    host,
    item,
    picked,
    pick,
    named,
    open,
    up,
    locked,
    together,
    shared,
    dragging,
    renaming,
    rename,
    renamingNow,
    focusing,
    plane,
    notes,
    looked,
    linked,
    moving,
    onto,
    nodes,
    placedNotes,
    width,
    height,
    others,
    boxOf,
    run,
    typed,
    actions,
    everything,
    keys,
    press,
  } = shown;

  return (
    <div class="tool" ref={keyScope(keys)}>
      <div
        class="tbody"
        role="presentation"
        onPointerDown={event => {
          /* a page that moves its surface itself follows no one */
          if (shared?.following && !(event.target as Element).closest('.kx,.km-fold,.co-row')) {
            together?.follow(null);
          }
        }}
        onPointerUp={looked}
        onWheel={looked}
        onClick={looked}
      >
        <LevelHead up={up} />
        <Surface
          of={item.id}
          unpick={() => {
            pick('');
          }}
          opens={centred}
          menu={event => {
            if ((event.target as Element).closest('.kx,.km-fold,.nheld')) {
              return;
            }
            const at = plane.current && onPlane(plane.current, { x: event.clientX, y: event.clientY });
            host.shell.menu(everything(at), event.clientX, event.clientY);
          }}
        >
          <div
            class={'dg km-mind' + (dragging ? ' km-moving' : '')}
            ref={plane}
            style={`width:${width}px;height:${height}px`}
            onPointerMove={event => {
              if (shared) {
                together?.report({ pointer: onPlane(event.currentTarget, { x: event.clientX, y: event.clientY }) });
              }
            }}
            onPointerLeave={() => {
              if (shared) {
                together?.report({ pointer: null });
              }
            }}
          >
            <svg>
              {nodes.map(({ from, side, x, y, width: nodeWidth, colour, path, height }) =>
                from ? (
                  <path
                    key={path}
                    style={`color:${colourCss(colour)}`}
                    d={
                      side > 0
                        ? curve(
                            from.side ? from.x + from.width : from.x + from.width / 2,
                            from.y + from.height / 2,
                            x,
                            y + height / 2,
                          )
                        : curveLeft(
                            from.side ? from.x : from.x + from.width / 2,
                            from.y + from.height / 2,
                            x + nodeWidth,
                            y + height / 2,
                          )
                    }
                  />
                ) : (
                  ''
                ),
              )}
            </svg>
            {nodes.map(({ path, node: one, x, y, width: nodeWidth, colour, side, height, mode }) => (
              <div
                /* by its id, so that a field that is typed in stays where another's change gives its node another path */
                key={one.id ?? path}
                data-item={one.id}
                class={
                  'kx' +
                  (side ? '' : ' root') +
                  (path === moving ? ' km-dragged' : '') +
                  (path === onto ? ' km-onto' : '')
                }
                style={
                  `left:${x}px;top:${y}px;width:${nodeWidth}px;height:${height}px` +
                  (side ? `;color:${colourCss(colour)}` : '')
                }
              >
                {renaming === path ? (
                  h(mode === 'multiline' || one.text.includes('\n') ? 'textarea' : 'input', {
                    class: 'km-edit',
                    /* the text it starts with, not a value it is held to: the map is drawn again whenever another
                       person moves or changes something, and a value would put back the text being typed over */
                    defaultValue: one.text,
                    'aria-label': 'Text',
                    /* Enter keeps what was typed; in a node of several lines Shift+Enter starts another line */
                    onKeyDown: (event: KeyboardEvent) => {
                      const field = event.currentTarget as HTMLInputElement | HTMLTextAreaElement;
                      if (event.key === 'Enter' && !(event.shiftKey && field instanceof HTMLTextAreaElement)) {
                        event.preventDefault();
                        event.stopPropagation();
                        typed(path, field.value);
                      } else if (event.key === 'Escape') {
                        event.preventDefault();
                        event.stopPropagation();
                        focusing.current = true;
                        renamingNow.current = null;
                        rename(null);
                      }
                    },
                    onBlur: (event: FocusEvent) => {
                      const field = event.currentTarget as HTMLInputElement | HTMLTextAreaElement;
                      if (renamingNow.current === path) {
                        typed(path, field.value);
                      }
                    },
                  })
                ) : (
                  <button
                    class={'kn' + (picked === path ? ' on' : '')}
                    data-el={path}
                    data-mode={mode}
                    /* what a compact node cuts short shows where the pointer rests on it */
                    title={one.note ?? (mode === 'compact' && cutShort(one, side, linked) ? one.text : undefined)}
                    onClick={() => {
                      pick(path);
                    }}
                    onDblClick={() => {
                      if (!locked) {
                        rename(path);
                      }
                    }}
                    onPointerDown={event => {
                      press(event, path);
                    }}
                    onContextMenu={event => {
                      event.preventDefault();
                      pick(path);
                      host.shell.menu(actions(path), event.clientX, event.clientY);
                    }}
                  >
                    <ItemLabel host={host} item={item} linkKey={one.id} name={one.text} />
                  </button>
                )}
                <Leads host={host} to={named(one.link)} open={open} short />
              </div>
            ))}
            {nodes.map(({ path, node: one, x, y, width: nodeWidth, colour, side, hidden, height }) =>
              side && one.children?.length ? (
                <button
                  key={'f' + (one.id ?? path)}
                  class={'km-fold' + (hidden ? ' folded' : '')}
                  data-fold={path}
                  title={hidden ? `Expand (${hidden} hidden)` : 'Collapse'}
                  aria-label={hidden ? 'Expand' : 'Collapse'}
                  disabled={locked}
                  style={`left:${side > 0 ? x + nodeWidth + 3 : x - 19}px;top:${y + height / 2 - 8}px;color:${colourCss(colour)}`}
                  onClick={() => {
                    run(d => toggleFold(d, path));
                  }}
                >
                  {hidden ? String(hidden) : '−'}
                </button>
              ) : (
                ''
              ),
            )}
            <StickyNotes notes={placedNotes} of={notes} colours={NOTE_COLOURS} />
            {shared ? (
              <svg class="km-others" id="co-others">
                {others.map(who => {
                  const box = who.selection.map(boxOf).find(found => found);
                  return box ? <SelectionFrame who={who} box={box} k={1} /> : null;
                })}
                {others.map(who => (
                  <PointerMark who={who} k={1} />
                ))}
              </svg>
            ) : null}
          </div>
        </Surface>
        {shared ? <PresenceRow presence={shared} follow={id => together?.follow(id)} /> : null}
      </div>
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ MindMap });
