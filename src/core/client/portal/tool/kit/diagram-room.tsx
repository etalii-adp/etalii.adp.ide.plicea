/* The room a diagram is drawn in: its surface with the plane on it, the keys it hears, and what the others who share
   it do, with the row of who takes part at the bottom. A diagram hands in what it draws on the plane. */
import type { ComponentChildren, VNode } from 'preact';
import { type PlaneBox, Others } from './together/shared-plane.tsx';
import type { Diagram, DiagramFinding } from './diagram';
import { type KeyScope, keyScope } from '../../keys';
import { Notes } from './notes/notes.tsx';
import { PresenceRow } from '../presence.tsx';
import type { Shown } from '../parts';
import type { Point } from '../../../contract/types';
import { LevelHead, Surface } from './surface.tsx';
import type { Together } from './together/together';

export const DiagramRoom = <T, F extends DiagramFinding>({
  shown,
  diagram,
  controls,
  boxOf,
  counted,
  look,
  style,
  ruled = false,
  above,
  under,
  children,
}: {
  shown: Pick<Shown<T>, 'item' | 'pick' | 'locked' | 'up'> & { readonly together?: Together | undefined };
  diagram: Diagram<T, F>;
  controls: { readonly keys: KeyScope; readonly menu: (event: MouseEvent) => void };
  /* where what the document knows by an id shows */
  boxOf: (id: string) => PlaneBox | undefined;
  /* how the places of its notes are counted on the plane, where that is not from its top left corner */
  counted?: { readonly origin: Point; readonly wide: number };
  /* the class and the size of the plane */
  look: string;
  style: string;
  /* whether what is under it is a ruler that keeps its place at the bottom */
  ruled?: boolean;
  /* what is over the surface, as a legend, and under the plane, as a ruler */
  above?: ComponentChildren;
  under?: ComponentChildren;
  children: ComponentChildren;
}): VNode => {
  const { item, pick, locked, up, together } = shown;
  const { shared } = diagram;
  return (
    <div
      class="tool"
      ref={keyScope(controls.keys)}
      onPointerEnter={() => {
        diagram.held.over(true);
      }}
      onPointerLeave={() => {
        diagram.held.over(false);
      }}
    >
      {above}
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
            pick('');
          }}
          ruled={ruled}
          band={locked ? undefined : diagram.selecting.band}
          menu={controls.menu}
        >
          <div
            class={`dg ${look}`}
            ref={diagram.plane}
            style={style}
            onPointerMove={diagram.pointed}
            onPointerLeave={diagram.away}
          >
            {children}
            <Notes {...counted} />
            <Others shared={shared} boxOf={boxOf} />
          </div>
          {under}
        </Surface>
        {shared ? <PresenceRow presence={shared} follow={id => together?.follow(id)} /> : null}
      </div>
    </div>
  );
};
