/* What an agent behavior model looks like: a behavior tree from the top down, as the standalone IDE draws it. Each node
   shows its keyword in small capitals over its label, in the shape and colour of its kind: composites green
   superellipses, wrappers yellow hexagons, a Check a blue pill, a Do a grey box, an Ask the user a teal parallelogram
   and a Delegate a teal diode. An item the Markdown gave no keyword is drawn dashed. Each parent is joined to its
   children by lines at right angles, with an arrow at the child.

   A click selects a node, Shift or Ctrl adds it, and a frame drawn on the empty diagram selects what it touches. A node
   dragged carries everything beneath it: its row follows it up and down, and the siblings it passes step aside to show
   where it lands. With the way Relation a line drawn from a node to another moves the second under the first. F2 or a
   double click renames in place, the arrows walk the tree, Alt+Shift with Left or Right moves a node among its
   siblings, and Delete takes what is selected away. A right click opens the menu of a node or of the diagram. What is
   wrong is listed in the Problems window and marked on its node.

   While the diagram is shared with others (spec 102), their pointers and what they marked show on it, with the row of
   who takes part at the bottom. Everything this draws is worked out in opened.ts (useAbm). */
import type { VNode } from 'preact';
import {
  Arrow,
  LevelHead,
  Nothing,
  PointerMark,
  PresenceRow,
  SelectionFrame,
  Surface,
  keyScope,
} from '../../../../../core/client/portal/tool/kit';
import { ItemLabel } from '../../../../ide/ide-links/0.0.1/client/public';
import { keywordOfNode } from '../format/body';
import { NODE } from '../format/layout';
import { colourOf, elementOf } from './opened';
import { spokenOf } from './spoken-of';
import { useAbm } from './use-abm';
import { viewWith, type AbmShown } from './drawn-abm';
import { shapeOf } from './geometry';

/* the field the notes of a node are typed in, in the dialog Edit Notes opens */
const NotesField = ({ value }: { value: string }): VNode => (
  <>
    <label htmlFor="abm-notes">Notes</label>
    <textarea class="in abm-notes" id="abm-notes" rows={8} value={value} />
  </>
);

export const AbmDiagram = (props: AbmShown): VNode => {
  const { host, item, locked, up } = props;
  const diagram = useAbm(props, NotesField);
  const { behavior, laid, selecting, findingOf, renaming, dragging, others, shared } = diagram;
  if (!behavior.nodes.length) {
    return (
      <div
        class="abm-empty"
        style="display:contents"
        onContextMenu={event => {
          event.preventDefault();
          host.shell.menu(diagram.everything(), event.clientX, event.clientY);
        }}
      >
        <Nothing says="This behavior model has no tree yet. The Toolbox adds its first node, and so does a right click here.">
          <LevelHead up={up} />
        </Nothing>
      </div>
    );
  }
  return (
    <div
      class="tool"
      ref={keyScope(diagram.keys)}
      onPointerEnter={() => {
        diagram.held.over(true);
      }}
      onPointerLeave={() => {
        diagram.held.over(false);
      }}
    >
      <div
        class="tbody"
        role="presentation"
        onPointerDown={diagram.unfollow}
        onPointerUp={diagram.looked}
        onWheel={diagram.looked}
        onClick={diagram.looked}
      >
        <LevelHead up={up} />
        <Surface
          of={item.id}
          unpick={() => {
            props.pick('');
          }}
          band={
            locked
              ? undefined
              : (elements, adds) => {
                  selecting.band(elements, adds);
                }
          }
          menu={diagram.menu}
        >
          <div
            class={'dg abm-diagram' + (diagram.relating ? ' relating' : '') + (dragging ? ' abm-moving' : '')}
            ref={diagram.plane}
            style={`width:${laid.width}px;height:${laid.height}px`}
            onPointerMove={diagram.pointed}
            onPointerLeave={diagram.away}
            onPointerDownCapture={diagram.clearRefused}
          >
            <svg>
              <Arrow />
              {laid.joints.map(joint => (
                <path key={'j' + diagram.drawnAs(joint.child)} class="abm-joint" marker-end="url(#ar)" d={joint.d} />
              ))}
              {diagram.band ? <path class="band" marker-end="url(#ar-on)" d={diagram.band} /> : ''}
            </svg>
            {laid.boxes.map(box => {
              const node = box.node;
              const element = elementOf(node.id);
              const finding = findingOf.get(node.id);
              const on = selecting.on(element);
              return (
                <div
                  key={diagram.drawnAs(node.id)}
                  class={
                    'kx abm-node abm-' +
                    node.kind +
                    (node.keyword ? '' : ' abm-implicit') +
                    (finding ? ` abm-${finding.severity}` : '') +
                    (dragging?.id === node.id ? ' abm-dragged' : '')
                  }
                  title={finding?.message ?? (node.notes || undefined)}
                  data-node={node.id}
                  data-item={behavior.links.get(node.id) ?? `@${node.id}`}
                  style={`left:${box.x.toFixed(1)}px;top:${box.y.toFixed(1)}px;width:${NODE.width}px;height:${NODE.height}px;color:var(--${colourOf(node.kind)})`}
                  onPointerDown={diagram.pressNode(node.id)}
                >
                  <svg class="abm-shape" viewBox={`0 0 ${NODE.width} ${NODE.height}`} aria-hidden="true">
                    <path class={'abm-outline' + (on ? ' on' : '')} d={shapeOf(node.kind, NODE.width, NODE.height)} />
                  </svg>
                  {renaming === element ? (
                    <input
                      class="abm-edit"
                      /* the label it starts with, not a value it is held to: the diagram is drawn again whenever
                         another person changes something */
                      defaultValue={node.label}
                      aria-label="Label"
                      onPointerDown={event => {
                        event.stopPropagation();
                      }}
                      onKeyDown={event => {
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          event.stopPropagation();
                          diagram.typedIn(element, event.currentTarget.value);
                        } else if (event.key === 'Escape') {
                          event.preventDefault();
                          event.stopPropagation();
                          diagram.stopTyping();
                        } else {
                          event.stopPropagation();
                        }
                      }}
                      onBlur={event => {
                        if (diagram.renamingNow.current === element) {
                          diagram.typedIn(element, event.currentTarget.value);
                        }
                      }}
                    />
                  ) : (
                    <button
                      class={'kn abm-card' + (on ? ' on' : '')}
                      data-el={element}
                      aria-label={spokenOf(node)}
                      onDblClick={() => {
                        if (!locked) {
                          diagram.rename(element);
                        }
                      }}
                    >
                      <span class="abm-keyword">{keywordOfNode(node)}</span>
                      <span class="abm-label">
                        <ItemLabel
                          host={host}
                          item={item}
                          linkKey={behavior.links.get(node.id) ?? `@${node.id}`}
                          name={node.label}
                        />
                      </span>
                      {node.notes ? <span class="abm-notes-mark" aria-hidden="true" /> : null}
                    </button>
                  )}
                </div>
              );
            })}
            {diagram.refused ? <div class="abm-refused">{diagram.refused}</div> : ''}
            {shared ? (
              <svg class="abm-others" id="co-others">
                {others.map(who => {
                  const box = who.selection.map(diagram.boxOf).find(found => found);
                  return box ? <SelectionFrame who={who} box={box} k={1} /> : null;
                })}
                {others.map(who => (
                  <PointerMark who={who} k={1} />
                ))}
              </svg>
            ) : null}
          </div>
        </Surface>
        {shared ? <PresenceRow presence={shared} follow={diagram.follow} /> : null}
      </div>
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ AbmDiagram });
