/* What the canvas of the structure of a project looks like. */
import {
  Arrow,
  ArrowEnds,
  type DeepReadonly,
  LevelHead,
  PointerMark,
  PresenceRow,
  SelectionFrame,
  type Shown,
  StickyNotes,
  Surface,
  keyScope,
  onPlane,
} from '../../../../../core/client/portal/tool/kit';
import type { FigureElement, StructureDocument, TypeElement } from '../document';
import type { Together } from './opened';
import type { StructureLanguage } from '../language';
import type { VNode } from 'preact';
import { useStructure } from './use-structure';
import { anchorsOf } from './layout';
import { NOTE_COLOURS, calledOf, drawnAs } from '../operations';
import { shortName } from '../source';
import { ItemLabel } from '../../../../ide/ide-links/0.0.1/client/public';
import { Badge, Formed, Members } from './members.tsx';
import { nth } from '../../../../../core/platform/present';

export const Structure = (
  props: Shown<StructureDocument> & { together: Together; language: StructureLanguage },
): VNode => {
  const s = useStructure(props);
  const { language, host, item, doc, locked, shared, together, laid, selecting, renaming, band } = s;
  const { boxes, curves } = laid;

  /* the field a label is typed in, over a figure or the middle of an arrow */
  const field = (id: string, label: string): VNode => (
    <input
      class="ns-edit"
      defaultValue={label}
      aria-label="Label"
      onPointerDown={event => {
        event.stopPropagation();
      }}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === 'Enter') {
          event.preventDefault();
          s.labelTyped(id, event.currentTarget.value);
        } else if (event.key === 'Escape') {
          event.preventDefault();
          s.renamingNow.current = null;
          s.rename(null);
        }
      }}
      onBlur={event => {
        if (s.renamingNow.current === id) {
          s.labelTyped(id, event.currentTarget.value);
        }
      }}
    />
  );
  /* the anchors of an element, over it: an arrow starts at one and arrives at one */
  const anchors = (one: DeepReadonly<StructureDocument['elements'][number]>): VNode | '' =>
    locked ? (
      ''
    ) : (
      <>
        {anchorsOf(one).map(anchor => (
          <span
            key={anchor.id}
            class="ns-anchor"
            data-anchor={`${one.id}:${anchor.id}`}
            title={anchor.means ?? 'Drag to another element to link them'}
            style={`left:${(anchor.x * 100).toFixed(2)}%;top:${(anchor.y * 100).toFixed(2)}%`}
            onPointerDown={event => {
              s.connect(event, { id: one.id, anchor: anchor.id });
            }}
          />
        ))}
      </>
    );
  const drawn = (one: DeepReadonly<TypeElement | FigureElement>): VNode => {
    const box = boxes.get(one.id) ?? { x: 0, y: 0, width: one.width, height: one.height };
    const figure = drawnAs(one);
    const type = one.is === 'type' ? s.types.of(one.type, one.file) : undefined;
    const finding = s.findingOf.get(one.id);
    const on = selecting.on(one.id);
    const holds = one.is === 'type' && figure.holds;
    const name = one.is === 'type' ? (type?.name ?? shortName(one.type)) : one.label;
    const label = <ItemLabel host={host} item={item} linkKey={one.id} name={name} />;
    return (
      <div
        key={one.id}
        class={
          `ns-el ns-g-${figure.group}` +
          (one.is === 'type' ? ` ns-f-${type?.form ?? one.form}` : '') +
          (on ? ' on' : '') +
          (finding ? ' km-warning' : '')
        }
        data-el={one.id}
        data-move={one.id}
        data-node={one.id}
        data-item={one.id}
        title={finding ?? (one.is === 'type' ? `${one.type}\n${type?.file ?? one.file}` : calledOf(one))}
        style={`left:${box.x}px;top:${box.y}px;width:${box.width}px;height:${box.height}px`}
        onPointerDown={s.startOn(one.id)}
        onDblClick={() => {
          s.open(one.id);
        }}
      >
        <svg class="ns-figure" aria-hidden="true">
          {figure.forms.map(form => (
            <Formed form={form} width={box.width} height={box.height} />
          ))}
        </svg>
        {holds ? (
          <Members one={one} figure={figure} type={type}>
            {label}
          </Members>
        ) : (
          <span
            class="ns-text"
            style={`left:${figure.text.x * 100}%;top:${figure.text.y * 100}%;width:${figure.text.width * 100}%;height:${figure.text.height * 100}%`}
          >
            {renaming === one.id ? field(one.id, name) : label}
            {one.is === 'type' ? <Badge form={type?.form ?? one.form} /> : ''}
          </span>
        )}
        {anchors(one)}
        {on && !locked && selecting.ids.length === 1 ? (
          <span
            class="nrz"
            title="Drag to resize"
            onPointerDown={event => {
              s.resize(event, one.id);
            }}
          />
        ) : (
          ''
        )}
      </div>
    );
  };
  const notes = doc.elements.flatMap(one => {
    const box = one.is === 'note' ? boxes.get(one.id) : undefined;
    return one.is === 'note' && box ? [{ note: one, ...box }] : [];
  });
  const selected = selecting.ids.length === 1 ? curves.get(nth(selecting.ids, 0)) : undefined;
  const empty = !doc.elements.length;
  return (
    <div
      class="tool"
      ref={keyScope(s.keys)}
      onPointerEnter={() => {
        s.held.over(true);
      }}
      onPointerLeave={() => {
        s.held.over(false);
      }}
    >
      <div
        class="tbody"
        role="presentation"
        onPointerDown={event => {
          /* a page that moves its surface itself follows no one */
          if (shared?.following && !(event.target as Element).closest('.ns-el,.note,.co-row')) {
            together.follow(null);
          }
        }}
        onPointerUp={s.looked}
        onWheel={s.looked}
        onClick={s.looked}
      >
        <LevelHead up={s.up} />
        <Surface
          of={item.id}
          whole
          unpick={() => {
            s.pick('');
          }}
          band={
            locked
              ? undefined
              : (elements, adds) => {
                  selecting.band(elements, adds);
                }
          }
          menu={event => {
            const at = (event.target as Element).closest('[data-el],[data-link]');
            const id = at?.getAttribute('data-el') ?? at?.getAttribute('data-link') ?? undefined;
            if (id && !selecting.on(id)) {
              s.pick(id);
            }
            host.shell.menu(
              id ? s.actions(id) : s.everything(s.placeOf(event.clientX, event.clientY)),
              event.clientX,
              event.clientY,
            );
          }}
        >
          <div
            class={'dg ns' + (s.relating ? ' relating' : '') + (band ? ' linking' : '')}
            ref={s.plane}
            style={`width:${empty ? 480 : laid.width}px;height:${empty ? 240 : laid.height}px`}
            onPointerMove={event => {
              if (shared) {
                together.report({ pointer: onPlane(event.currentTarget, { x: event.clientX, y: event.clientY }) });
              }
            }}
            onPointerLeave={() => {
              if (shared) {
                together.report({ pointer: null });
              }
            }}
          >
            {empty ? (
              <p class="ns-empty">
                {s.types.coming
                  ? `Reading the ${language.name} files of this folder.`
                  : s.types.types.length
                    ? `Drag a ${language.name} type, a shape or a design pattern from the Toolbox onto this canvas.`
                    : `No ${language.name} types were found at or below this folder. Shapes, design patterns and notes are in the Toolbox.`}
              </p>
            ) : (
              ''
            )}
            <svg>
              <Arrow />
              {doc.relations.map(arrow => {
                const curve = curves.get(arrow.id);
                if (!curve || band?.of === arrow.id) {
                  return '';
                }
                const on = selecting.on(arrow.id);
                return (
                  <path
                    key={arrow.id}
                    class={'ns-arrow' + (on ? ' on' : '') + (s.findingOf.has(arrow.id) ? ' km-warning' : '')}
                    marker-end={on ? 'url(#ar-on)' : 'url(#ar)'}
                    d={curve.d}
                  />
                );
              })}
              {doc.relations.map(arrow => {
                const curve = curves.get(arrow.id);
                return curve && arrow.label && renaming !== arrow.id && band?.of !== arrow.id ? (
                  <text
                    key={'t' + arrow.id}
                    x={curve.middle.x.toFixed(1)}
                    y={(curve.middle.y - 6).toFixed(1)}
                    text-anchor="middle"
                  >
                    {arrow.label}
                  </text>
                ) : (
                  ''
                );
              })}
              {/* what the pointer selects an arrow by: a wider line along it that does not show */}
              {doc.relations.map(arrow => {
                const curve = curves.get(arrow.id);
                return curve ? (
                  <path
                    key={'h' + arrow.id}
                    class="hit"
                    data-link={arrow.id}
                    d={curve.d}
                    onPointerDown={selecting.press(arrow.id)}
                    onDblClick={() => {
                      s.open(arrow.id);
                    }}
                  >
                    <title>{s.findingOf.get(arrow.id) ?? arrow.label ?? 'Relation'}</title>
                  </path>
                ) : (
                  ''
                );
              })}
            </svg>
            {doc.elements.map(one => (one.is === 'note' ? '' : drawn(one)))}
            <StickyNotes notes={notes} of={s.notes} colours={NOTE_COLOURS} />
            {/* a note is drawn as on every canvas, and its anchors over it */}
            {notes.map(({ note, x, y, width, height }) => (
              <div
                key={'a' + note.id}
                class={'ns-over' + (selecting.on(note.id) ? ' on' : '')}
                style={`left:${x}px;top:${y}px;width:${width}px;height:${height}px`}
              >
                {anchors(note)}
              </div>
            ))}
            {selected && !locked && !band ? (
              <div
                class="ns-ends"
                onPointerDown={event => {
                  s.pressEnd(event, nth(selecting.ids, 0));
                }}
              >
                <ArrowEnds ends={[selected.start, selected.end]} />
              </div>
            ) : (
              ''
            )}
            {doc.relations.map(arrow => {
              const curve = curves.get(arrow.id);
              return curve && renaming === arrow.id ? (
                <div
                  key={'e' + arrow.id}
                  class="ns-label"
                  style={`left:${(curve.middle.x - 70).toFixed(1)}px;top:${(curve.middle.y - 22).toFixed(1)}px`}
                >
                  {field(arrow.id, arrow.label ?? '')}
                </div>
              ) : (
                ''
              );
            })}
            {band ? (
              <svg class="ns-band">
                <path class="band" marker-end="url(#ar-on)" d={band.d} />
              </svg>
            ) : (
              ''
            )}
            {shared ? (
              <svg class="km-others" id="co-others">
                {shared.others.map(who => {
                  const box = who.selection.map(s.boxOf).find(found => found);
                  return box ? <SelectionFrame who={who} box={box} k={1} /> : null;
                })}
                {shared.others.map(who => (
                  <PointerMark who={who} k={1} />
                ))}
              </svg>
            ) : null}
          </div>
        </Surface>
        {shared ? (
          <PresenceRow
            presence={shared}
            follow={id => {
              together.follow(id);
            }}
          />
        ) : null}
      </div>
    </div>
  );
};
