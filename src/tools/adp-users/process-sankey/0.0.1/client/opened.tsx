/* What a Sankey diagram looks like: each node a bar as tall as what passes through it, in its color, with its name,
   its value and its note beside it (before the bar in the first column, after it elsewhere), and each flow a band as
   thick as what it carries, from the right side of the bar it leaves to the left side of the bar it reaches, in its own
   color or that of one of its ends, and see-through so that bands that cross both show.

   A click selects a node or a flow, Shift or Ctrl adds it, a frame drawn on the empty diagram selects the nodes it
   touches, and a node dragged up or down its column takes another place there, the line across the column showing
   where. With the way Relation a drag from one node to another draws a flow. F2 or a double click renames a node in
   place, Enter adds a node after it, Up and Down walk its column and with Ctrl move it there, Left and Right walk along
   its flows, + and - step a flow's value, and Delete, the Edit menu's, takes what is selected away. A right click opens
   the menu of a node, of a flow, or of the diagram. What is wrong is listed in the Problems window and marked on what
   it is about.

   While the diagram is shared with others (spec 102), their pointers and what they marked show on it, with the row of
   who takes part at the bottom, and a click on one of them follows where that one looks. Everything this draws is
   worked out in opened.ts (useSankey). */
import type { VNode } from 'preact';
import type { SankeyDocument } from '../document';
import {
  Leads,
  LevelHead,
  Notes,
  Nothing,
  PresenceRow,
  Surface,
  type Shown,
  keyScope,
  type Together,
  NameField,
  Others,
} from '../../../../../core/client/portal/tool/kit';
import { ItemLabel } from '../../../../ide/ide-links/0.0.1/client/public';
import { GEOMETRY } from '../format/arranging/geometry';
import { bandLook, lookOf } from './look-of';
import { useSankey } from './use-sankey';
import { viewWith } from './opened';
import { nth, present } from '../../../../../core/platform/present';

export const SankeyDiagram = (props: Shown<SankeyDocument> & { together?: Together }): VNode => {
  const { host, item, doc, named, open, locked, up } = props;
  const diagram = useSankey(props);
  const { laid, selecting, findingOf, renaming, dragging, shared } = diagram;
  if (!doc || !(doc.nodes.length + (doc.notes?.length ?? 0)) || !laid) {
    return (
      <div
        class="sankey-empty"
        style="display:contents"
        onContextMenu={event => {
          event.preventDefault();
          host.shell.menu(diagram.everything(), event.clientX, event.clientY);
        }}
      >
        <Nothing says="This Sankey diagram has no nodes yet. The Toolbox adds one, and so does a right click here.">
          <LevelHead up={up} />
        </Nothing>
      </div>
    );
  }
  /* the field a name is typed in, in place of a node's name */
  const field = (element: string, label: string): VNode => (
    <NameField naming={diagram} element={element} name={label} typed={diagram.typedIn} look="sankey-edit" />
  );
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
            class={'dg sankey' + (diagram.relating ? ' relating' : '') + (dragging ? ' sankey-moving' : '')}
            ref={diagram.plane}
            style={`width:${laid.width}px;height:${laid.height}px`}
            onPointerMove={diagram.pointed}
            onPointerLeave={diagram.away}
            onPointerDownCapture={diagram.clearRefused}
          >
            <svg>
              {laid.bands.map(band => {
                const look = bandLook(doc, band.at);
                const on = selecting.on(`f.${band.at}`);
                const finding = findingOf.get(`f.${band.at}`);
                return (
                  <path
                    key={band.id}
                    class={'sankey-band' + (on ? ' on' : '') + (finding ? ' sankey-warning' : '')}
                    style={`fill:${look.paint}`}
                    data-link={`f.${band.at}`}
                    d={band.d}
                    onPointerDown={selecting.press(`f.${band.at}`)}
                  >
                    <title>{finding?.message ?? look.tooltip}</title>
                  </path>
                );
              })}
              {diagram.band ? <path class="band" d={diagram.band} /> : ''}
              {dragging ? (
                <path
                  class="sankey-slot"
                  d={`M${(present(laid.byNode.get(dragging.at), 'laid.byNode.get(dragging.at)').x - 12).toFixed(1)} ${dragging.slot.toFixed(1)}h${GEOMETRY.width + 24}`}
                />
              ) : (
                ''
              )}
            </svg>
            {laid.bars.map(bar => {
              const i = bar.at;
              const node = nth(doc.nodes, i);
              const look = lookOf(doc, bar);
              const finding = findingOf.get(`n.${i}`);
              const moved = dragging?.at === i;
              return (
                <div
                  key={node.id}
                  class={
                    'kx sankey-node sk-' +
                    look.side +
                    (finding ? ' sankey-warning' : '') +
                    (moved ? ' sankey-dragged' : '')
                  }
                  title={finding?.message ?? look.tooltip}
                  data-node={i}
                  data-item={node.id}
                  style={`left:${bar.x.toFixed(1)}px;top:${(bar.y + (moved ? dragging.dy : 0)).toFixed(1)}px;width:${GEOMETRY.width}px;height:${bar.height}px;color:${look.paint}`}
                  onPointerDown={diagram.pressNode(i)}
                >
                  <button
                    class={'sankey-bar' + (selecting.on(`n.${i}`) ? ' on' : '')}
                    data-el={`n.${i}`}
                    aria-label={look.name}
                    onDblClick={() => {
                      if (!locked) {
                        diagram.rename(`n.${i}`);
                      }
                    }}
                  />
                  <div
                    class="sankey-label"
                    onDblClick={() => {
                      if (!locked) {
                        diagram.rename(`n.${i}`);
                      }
                    }}
                  >
                    {renaming === `n.${i}` ? (
                      field(`n.${i}`, node.name)
                    ) : (
                      <span class="sankey-name">
                        <ItemLabel host={host} item={item} linkKey={node.id} name={look.name} />
                      </span>
                    )}
                    <span class="sankey-value">{look.value}</span>
                    {look.note ? <span class="sankey-note">{look.note}</span> : ''}
                    <Leads host={host} to={named(node.link)} open={open} short />
                  </div>
                </div>
              );
            })}
            {diagram.refused ? <div class="sankey-refused">{diagram.refused}</div> : ''}
            <Notes />
            <Others shared={shared} boxOf={diagram.boxOf} />
          </div>
        </Surface>
        {shared ? <PresenceRow presence={shared} follow={diagram.follow} /> : null}
      </div>
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ SankeyDiagram });
