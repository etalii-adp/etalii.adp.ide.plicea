/* What the diagram of an ontology model looks like: the entity types, with the relations between them. */
import type { VNode } from 'preact';
import { ico } from '../../../common/icons.tsx';
import type { Item, Point, Relation } from '../../../ide/types';
import { Arrow, ToolBar } from '../../../ide/tools/shared.tsx';

/* how wide the box of an entity type is, and the margin around the diagram */
export const BOX = { width: 170, margin: 24 } as const;
const { width: boxWidth, margin } = BOX;
/* how high the box of an entity type is: its name, and a line for each attribute */
export const heightOf = (entity: Item): number => 38 + (entity.attributes?.length ?? 0) * 19;

/* the line of a relation, from the side of one box to the side of the other, with its label in the middle */
const Line = ({ relation: [from, to, label], at }: { relation: Relation; at: (entity: Item) => Point }): VNode => {
  const fromX = margin + at(from).x;
  const fromY = margin + at(from).y;
  const toX = margin + at(to).x;
  const toY = margin + at(to).y;
  const dx = toX - fromX;
  const dy = toY - fromY;
  let start: [number, number];
  let end: [number, number];
  if (Math.abs(dx) > Math.abs(dy)) {
    start = [fromX + (dx > 0 ? boxWidth : 0), fromY + heightOf(from) / 2];
    end = [toX + (dx > 0 ? -2 : boxWidth + 2), toY + heightOf(to) / 2];
  } else {
    start = [fromX + boxWidth / 2, fromY + (dy > 0 ? heightOf(from) : 0)];
    end = [toX + boxWidth / 2, toY + (dy > 0 ? -2 : heightOf(to) + 2)];
  }
  return (
    <>
      <line marker-end="url(#ar)" x1={start[0]} y1={start[1]} x2={end[0]} y2={end[1]} />
      <text x={(start[0] + end[0]) / 2} y={(start[1] + end[1]) / 2 - 5} text-anchor="middle">
        {label}
      </text>
    </>
  );
};

/* at says where an entity type stands; marked is the one that is marked, by its id; pick gets the one that was clicked,
   and open the one that was clicked twice */
export const Ontology = ({
  item,
  entities,
  relations,
  at,
  marked,
  pick,
  open,
}: {
  item: Item;
  entities: readonly Item[];
  relations: readonly Relation[];
  at: (entity: Item) => Point;
  marked: string | null;
  pick: (entity: Item) => void;
  open: (entity: Item) => void;
}): VNode => {
  const width = margin * 2 + boxWidth + Math.max(0, ...entities.map(entity => at(entity).x));
  const h = margin * 2 + Math.max(0, ...entities.map(entity => at(entity).y + heightOf(entity)));
  return (
    <div class="tool">
      <ToolBar item={item}>
        <span>{`${entities.length} entity types, ${relations.length} relations`}</span>
        {entities.length ? (
          <span class="hide-s">{`· Double-click an entity type to edit its attributes${entities.some(entity => entity.definedIn) ? '; dashed ones come from another model' : ''}`}</span>
        ) : (
          ''
        )}
      </ToolBar>
      <div class="tbody">
        <div class="surf" style="display:flex">
          {entities.length ? (
            <div class="dg" style={`width:${width}px;height:${h}px;flex:none`}>
              <svg>
                <Arrow />
                {relations.map(relation => (
                  <Line relation={relation} at={at} />
                ))}
              </svg>
              {entities.map(entity => (
                <button
                  key={entity.id}
                  class={'en' + (entity.definedIn ? ' ext' : '') + (marked === entity.id ? ' on' : '')}
                  data-id={entity.id}
                  style={`left:${margin + at(entity).x}px;top:${margin + at(entity).y}px;height:${heightOf(entity)}px`}
                  onClick={() => pick(entity)}
                  onDblClick={() => open(entity)}
                >
                  <b>
                    {ico(entity.icon || 'shapes', 'c-purple')}
                    {entity.name}
                  </b>
                  {(entity.attributes || []).map(attr => (
                    <i>{attr}</i>
                  ))}
                </button>
              ))}
            </div>
          ) : (
            <div class="hint">{`No entity types yet. Right-click ${item.name} in the Explorer and choose New, or drag one from the Toolbox.`}</div>
          )}
        </div>
      </div>
    </div>
  );
};
