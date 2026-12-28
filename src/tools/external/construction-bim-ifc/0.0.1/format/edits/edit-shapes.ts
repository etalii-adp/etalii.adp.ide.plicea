/* Changing the measures of an element: its shape is written anew from them, and what fills a wall stays in it. */
import { square } from '../shapes/corners';
import { EditBase, EPS, said } from './edit-base';
import { elementOf } from '../elements';
import { formulasOf, writeFormula } from '../shapes/formulas';
import { flatFrame, hostOf, isFitted, openingOf, openingsOf, wallFrame, type WallFrame } from '../shapes/frames';
import { beamSolid, fillingSolids, gableSolid, stairSolid, uprightSolid } from '../shapes/made-shapes';
import type { Entity } from '../model';
import { frameOf, setFrame } from '../shapes/placing';
import { typeOf } from '../shapes/shapes';
import {
  add,
  dot,
  IDENTITY,
  placedAt,
  seenFrom,
  times,
  within,
  type Placement,
  type Vec2,
  type Vec3,
} from '../shapes/vectors';
import { setAxisLine, setBody, setLength, solidsOf, type Profile } from '../write';

/** The changes of measures, with those they are built on. */
export abstract class EditShapes extends EditBase {
  /* makes a wall what a frame says, its openings kept where they are along it */
  protected putWall(wall: Entity, now: WallFrame, around?: Entity): void {
    const was = wallFrame(this.model, wall);
    const held = was
      ? openingsOf(this.model, wall).map(({ opening, filled }) => ({
          objects: [opening, ...filled].map(one => ({ one, at: this.relative(was.frame, frameOf(this.model, one)) })),
          fitted: filled.filter(one => isFitted(this.model, one)),
        }))
      : [];
    for (const one of [was, now]) {
      if (one) {
        this.corners.push(...this.endsOf(one));
      }
    }
    setFrame(this.model, wall, now.frame, around);
    setAxisLine(this.model, wall, now.length);
    setBody(this.model, wall, [uprightSolid({ is: 'corners', outer: square(now) }, now.height)]);
    for (const { objects, fitted } of held) {
      for (const { one, at } of objects) {
        setFrame(this.model, one, within(now.frame, at));
      }
      if (was && (Math.abs(was.from - now.from) > EPS || Math.abs(was.to - now.to) > EPS)) {
        for (const one of fitted) {
          const { dims } = elementOf(this.model, one);
          this.putFilling(one, {
            offset: dims.Offset ?? 0,
            width: dims.Width ?? 1,
            height: dims.Height ?? 1,
            sill: dims.Sill ?? 0,
          });
        }
      }
    }
  }
  protected relative(outer: Placement, at: Placement): Placement {
    const turned = (v: Vec3): Vec3 => [dot(v, outer.x), dot(v, outer.y), dot(v, outer.z)];
    return { x: turned(at.x), y: turned(at.y), z: turned(at.z), o: seenFrom(outer, at.o) };
  }
  protected endsOf({ frame, length }: WallFrame): Vec2[] {
    const end = placedAt(frame, [length, 0, 0]);
    return [
      [frame.o[0], frame.o[1]],
      [end[0], end[1]],
    ];
  }
  protected putFilling(object: Entity, to: { offset: number; width: number; height: number; sill: number }): void {
    const opening = openingOf(this.model, object);
    const host = hostOf(this.model, object);
    const around = host && wallFrame(this.model, host);
    if (!opening || !host || !around) {
      throw new Error(`${this.model.words(object, 'Name') || object.type} is in no wall that is known here.`);
    }
    if (to.offset < -EPS || to.offset + to.width > around.length + EPS) {
      throw new Error(
        `${this.model.words(object, 'Name') || object.type} does not fit in its wall: it would run from ${said(to.offset)} to ${said(to.offset + to.width)} m, and the wall is ${said(around.length)} m long.`,
      );
    }
    const thick = around.to - around.from;
    const middle = (around.from + around.to) / 2;
    const at: Placement = within(around.frame, { ...IDENTITY, o: [to.offset, 0, to.sill] });
    setFrame(this.model, opening, at, host);
    setBody(this.model, opening, [
      {
        profile: {
          is: 'corners',
          outer: [
            [0, around.from - 0.1],
            [to.width, around.from - 0.1],
            [to.width, around.to + 0.1],
            [0, around.to + 0.1],
          ],
        },
        at: IDENTITY,
        depth: to.height,
      },
    ]);
    setFrame(this.model, object, at, opening);
    setBody(this.model, object, fillingSolids(this.model.is(object, 'IfcDoor'), to.width, to.height, middle, thick));
    setLength(this.model, object, 'OverallWidth', to.width);
    setLength(this.model, object, 'OverallHeight', to.height);
  }
  protected putBeam(
    object: Entity,
    start: Vec2,
    end: Vec2,
    width: number,
    depth: number,
    level: number,
    around?: Entity,
  ): void {
    const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
    if (length < 0.01) {
      throw new Error('A beam is longer than a centimetre.');
    }
    const turn = (Math.atan2(end[1] - start[1], end[0] - start[0]) * 180) / Math.PI;
    setFrame(this.model, object, flatFrame([...start, level], turn), around);
    setBody(this.model, object, [beamSolid(length, width, depth)]);
  }
  /** Sets measures of an element, by their names. */
  setDims(id: string, to: Readonly<Record<string, number>>): void {
    const element = this.element(id);
    const entity = this.entity(id);
    for (const [name, value] of Object.entries(to)) {
      if (!element.sets.includes(name)) {
        throw new Error(
          `${element.name || element.type} has no measure ${name} that can be set: ${element.sets.join(', ') || 'none'} can.`,
        );
      }
      this.checked(name, value);
    }
    const now: Record<string, number> = { ...element.dims, ...to };
    const n = (name: string): number => now[name] ?? 0;
    const lift = (now.Base ?? 0) - (element.dims.Base ?? 0);
    const raised = (at: Placement): Placement => ({ ...at, o: add(at.o, [0, 0, lift]) });
    switch (element.made) {
      case 'wall': {
        const was = wallFrame(this.model, entity);
        if (was) {
          /* the line stays where it is within the thickness */
          const grown = n('Thickness') / (was.to - was.from);
          this.putWall(entity, {
            frame: raised(was.frame),
            length: n('Length'),
            from: was.from * grown,
            to: was.to * grown,
            height: n('Height'),
          });
        }
        return;
      }
      case 'filling':
        if (isFitted(this.model, entity)) {
          this.putFilling(entity, { offset: n('Offset'), width: n('Width'), height: n('Height'), sill: n('Sill') });
        } else {
          this.shiftFilling(entity, n('Offset') - (element.dims.Offset ?? 0), n('Sill') - (element.dims.Sill ?? 0));
        }
        return;
      case 'beam':
        if (element.start && element.end) {
          const grown = n('Length') / (element.dims.Length ?? 1);
          const end: Vec2 = [
            element.start[0] + (element.end[0] - element.start[0]) * grown,
            element.start[1] + (element.end[1] - element.start[1]) * grown,
          ];
          this.putBeam(
            entity,
            element.start,
            end,
            n('Width'),
            n('Depth'),
            element.at[2] + n('Level') - (element.dims.Level ?? 0),
          );
        }
        return;
      case 'gable':
        setFrame(this.model, entity, raised(frameOf(this.model, entity)));
        setBody(this.model, entity, [gableSolid(n('Length'), n('Span'), n('Rise'), n('Thickness'))]);
        return;
      case 'stair':
        setFrame(this.model, entity, raised(frameOf(this.model, entity)));
        setBody(this.model, entity, [stairSolid(n('Width'), n('Steps'), n('Riser'), n('Tread'))]);
        return;
      case 'post':
      case 'outline': {
        setFrame(this.model, entity, raised(frameOf(this.model, entity)));
        const [solid] = solidsOf(this.model, entity) ?? [];
        if (solid) {
          const height = now.Height ?? now.Thickness ?? solid.depth;
          const profile: Profile =
            element.made === 'outline'
              ? { is: 'corners', outer: solid.outer, holes: solid.holes }
              : now.Diameter === undefined
                ? { is: 'box', width: n('Width'), height: n('Depth') }
                : { is: 'round', diameter: now.Diameter };
          setBody(this.model, entity, [{ profile, at: solid.at, depth: height }]);
        }
        return;
      }
      default:
        setFrame(this.model, entity, raised(frameOf(this.model, entity)));
    }
  }
  /* moves a door or a window of another program along its wall, its shape left as it is */
  protected shiftFilling(object: Entity, along: number, up: number): void {
    const opening = openingOf(this.model, object);
    const host = hostOf(this.model, object);
    const around = host && wallFrame(this.model, host);
    if (opening && around) {
      const by = add(times(around.frame.x, along), [0, 0, up]);
      const targets = [opening, object].map(one => ({ one, at: frameOf(this.model, one) }));
      for (const { one, at } of targets) {
        setFrame(this.model, one, { ...at, o: add(at.o, by) });
      }
    }
  }
  /** Sets a measure: a number, or a formula that starts with =. A number ends the formula it had; nothing at all ends
      what the element says itself, so that it follows its type again. */
  setMeasure(id: string, name: string, to: number | string | undefined): void {
    const entity = this.entity(id);
    if (to === undefined) {
      writeFormula(this.model, entity, name, undefined);
      return;
    }
    if (typeof to === 'string') {
      const formula = this.formula(to);
      const element = this.element(id);
      if (!element.sets.includes(name)) {
        throw new Error(`${element.name || element.type} has no measure ${name} that can be set.`);
      }
      const value = this.workedFor(entity, formula);
      writeFormula(this.model, entity, name, formula);
      this.setDims(id, { [name]: value });
      return;
    }
    if (formulasOf(this.model, typeOf(this.model, entity)).has(name)) {
      /* the type has a formula for it: the element says its own value over it */
      writeFormula(this.model, entity, name, String(to));
    } else {
      writeFormula(this.model, entity, name, undefined);
    }
    this.setDims(id, { [name]: to });
  }
}
