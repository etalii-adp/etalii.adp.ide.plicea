/* What a structural formula looks like: its molecules as skeletal formulas on a plane, a bond a line (two for a double
   bond, three for a triple one, a dashed second line for an aromatic one, a filled triangle for a wedge and strokes for
   a hash), an atom other than carbon its element in its colour with the hydrogens it carries, its isotope and its
   charge, and under each molecule its title and its formula with its molar mass. What is selected is marked in the
   accent's colour, a molecule selected as a whole is framed, and an atom that has too many bonds or no element is
   ringed in red. While a bond is drawn from an atom, it is drawn dashed to where it will go.

   While the formula is shared with others (spec 102), their pointers and what they selected show on it, with the row
   of who takes part at the bottom. Everything this draws is worked out in opened.ts (useStructuralFormula) and
   geometry.ts. */
import type { VNode } from 'preact';
import {
  keyScope,
  LevelHead,
  PointerMark,
  PresenceRow,
  SelectionFrame,
  Surface,
} from '../../../../../core/client/common/tool/kit';
import { toolboxGroups } from './toolbox.tsx';
import { useStructuralFormula } from './use-structural-formula';
import { viewWith, type FormulaShown } from './opened';

export const StructuralFormula = (props: FormulaShown): VNode => {
  const { item, locked, up, pick } = props;
  const f = useStructuralFormula(props);
  if (f.stop === 0) {
    return <div class="tool cml"></div>;
  }
  const { drawn, selecting, band, others, shared } = f;
  return (
    <div
      class="tool cml"
      ref={keyScope(f.keys)}
      onPointerEnter={() => {
        f.held.over(true);
      }}
      onPointerLeave={() => {
        f.held.over(false);
      }}
    >
      <div class="tbody" onPointerDown={f.unfollow} onPointerUp={f.looked} onWheel={f.looked}>
        <LevelHead up={up} />
        <Surface
          of={item.id}
          unpick={() => {
            pick('');
          }}
          band={
            locked
              ? undefined
              : (elements, adds) => {
                  selecting.band(elements, adds);
                }
          }
          menu={f.menu}
        >
          <div
            class={
              'dg cml-plane' +
              (f.relating ? ' relating' : '') +
              (f.erasing ? ' erasing' : '') +
              (f.moving ? ' cml-moving' : '')
            }
            ref={f.plane}
            style={`width:${drawn.width}px;height:${drawn.height}px`}
            onPointerDown={f.clicked}
            onPointerMove={f.pointed}
            onPointerLeave={f.away}
          >
            <svg width={drawn.width} height={drawn.height}>
              {f.framed.map(one => (
                <rect
                  key={'f' + one.key}
                  class="cml-frame"
                  x={one.box.x}
                  y={one.box.y}
                  width={one.box.width}
                  height={one.box.height}
                  rx="6"
                />
              ))}
              {drawn.bonds.map(bond =>
                selecting.on(bond.key) ? (
                  <line
                    key={'s' + bond.key}
                    class="cml-picked"
                    x1={bond.hit.x1}
                    y1={bond.hit.y1}
                    x2={bond.hit.x2}
                    y2={bond.hit.y2}
                  />
                ) : null,
              )}
              {drawn.atoms.map(atom =>
                selecting.on(atom.key) ? (
                  <circle key={'s' + atom.key} class="cml-picked-atom" cx={atom.x} cy={atom.y} r="11" />
                ) : null,
              )}
              {drawn.bonds.map(bond => (
                <g key={bond.key} class="cml-bond">
                  {bond.lines.map((line, i) => (
                    <line
                      key={i}
                      class={line.dashed ? 'dashed' : undefined}
                      x1={line.x1}
                      y1={line.y1}
                      x2={line.x2}
                      y2={line.y2}
                    />
                  ))}
                  {bond.wedge ? <polygon points={bond.wedge} /> : null}
                </g>
              ))}
              {drawn.atoms.map(atom => (
                <g key={atom.key} class="cml-atom">
                  {atom.problem ? <circle class="cml-problem" cx={atom.x} cy={atom.y} r="12" /> : null}
                  {atom.parts.length ? (
                    <text x={atom.x0} y={atom.y + 5} style={`fill:${atom.colour}`}>
                      {atom.parts.map((part, i) => (
                        <tspan key={i} class={'cml-' + part.size} dy={part.dy}>
                          {part.text}
                        </tspan>
                      ))}
                    </text>
                  ) : null}
                </g>
              ))}
              {drawn.molecules.map(one => (
                <g key={one.key} class="cml-caption">
                  {one.title ? (
                    <text class="cml-title" x={one.x} y={one.y} text-anchor="middle">
                      {one.title}
                    </text>
                  ) : null}
                  <text class="cml-formula" x={one.x} y={one.y + (one.title ? 16 : 0)} text-anchor="middle">
                    {one.formula}
                  </text>
                </g>
              ))}
              {band ? <line class="cml-band" x1={band.from.x} y1={band.from.y} x2={band.to.x} y2={band.to.y} /> : null}
              {/* what the pointer selects by: a wider line along each bond and a circle on each atom, which do not show */}
              {drawn.bonds.map(bond => (
                <line
                  key={'h' + bond.key}
                  class="cml-hit"
                  data-el={bond.key}
                  x1={bond.hit.x1}
                  y1={bond.hit.y1}
                  x2={bond.hit.x2}
                  y2={bond.hit.y2}
                  onPointerDown={f.press(bond.key)}
                  onPointerEnter={() => {
                    f.over(bond.key);
                  }}
                  onPointerLeave={() => {
                    f.over(null);
                  }}
                  onDblClick={() => {
                    f.whole(bond.key);
                  }}
                />
              ))}
              {drawn.atoms.map(atom => (
                <circle
                  key={'h' + atom.key}
                  class="cml-hit"
                  data-el={atom.key}
                  data-atom={atom.key}
                  cx={atom.x}
                  cy={atom.y}
                  r="10"
                  onPointerDown={f.press(atom.key)}
                  onPointerEnter={() => {
                    f.over(atom.key);
                  }}
                  onPointerLeave={() => {
                    f.over(null);
                  }}
                  onDblClick={() => {
                    f.whole(atom.key);
                  }}
                >
                  <title>{atom.problem ?? `${atom.atom.element} ${atom.atom.id}`}</title>
                </circle>
              ))}
              {drawn.molecules.map(one => (
                <rect
                  key={'h' + one.key}
                  class="cml-hit"
                  data-el={one.key}
                  data-unbanded=""
                  x={one.x - 60}
                  y={one.y - 12}
                  width="120"
                  height={one.title ? 32 : 16}
                  onPointerDown={f.press(one.key)}
                />
              ))}
            </svg>
            {f.empty ? (
              <div class="cml-hint">
                Choose an atom, a bond, a ring or a molecule in the Toolbox and click here, or ask the agent to draw a
                molecule by its name or SMILES.
              </div>
            ) : null}
            {shared ? (
              <svg class="cml-others" id="co-others">
                {others.map(who => {
                  const box = who.selection.map(f.boxOf).find(found => found);
                  return box ? <SelectionFrame who={who} box={box} k={1} /> : null;
                })}
                {others.map(who => (
                  <PointerMark who={who} k={1} />
                ))}
              </svg>
            ) : null}
          </div>
        </Surface>
        {shared ? <PresenceRow presence={shared} follow={f.follow} /> : null}
      </div>
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ StructuralFormula, toolboxGroups });
