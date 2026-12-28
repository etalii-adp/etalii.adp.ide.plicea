/* Changing where elements are: moved, turned, reshaped, copied, removed, and put on another storey. */
import { EditMaking, isStanding, type NewElement } from './edit-making';
import { elementOf, elementsOf, type Element } from '../elements';
import { ELEVATION, formulasOf, writeFormula } from '../shapes/formulas';
import { flatFrame, heightOf, openingOf, openingsOf, storeyOf, wallFrame } from '../shapes/frames';
import { kindOf } from '../schema/kinds';
import type { Entity } from '../model';
import { frameOf, setFrame } from '../shapes/placing';
import { shapeOf } from '../shapes/shapes';
import { add, less, seenFrom, type Vec2, type Vec3 } from '../shapes/vectors';
import { setBody, setLength, solidsOf } from '../write';

/** The changes of places and storeys. */
export abstract class EditPlaces extends EditMaking {
  /** Moves elements; a door or a window goes along its wall as far as the wall is long. */
  move(ids: readonly string[], dx: number, dy: number, dz = 0): void {
    const moving = new Set(ids);
    for (const id of ids) {
      const element = this.element(id);
      const entity = this.entity(id);
      if (element.made === 'filling') {
        const around = element.host === undefined ? undefined : wallFrame(this.model, this.entity(element.host));
        if (!around || (element.host !== undefined && moving.has(element.host))) {
          continue;
        }
        const width = element.dims.Width ?? 0;
        const along = dx * around.frame.x[0] + dy * around.frame.x[1];
        const to = Math.max(0, Math.min(around.length - width, (element.dims.Offset ?? 0) + along));
        this.setDims(id, { Offset: to, ...(dz ? { Sill: (element.dims.Sill ?? 0) + dz } : {}) });
        continue;
      }
      if (element.host !== undefined && moving.has(element.host)) {
        continue;
      }
      const at = frameOf(this.model, entity);
      if (element.made === 'wall') {
        const was = wallFrame(this.model, entity);
        if (was) {
          this.putWall(entity, { ...was, frame: { ...was.frame, o: add(was.frame.o, [dx, dy, dz]) } });
        }
      } else {
        setFrame(this.model, entity, { ...at, o: add(at.o, [dx, dy, dz]) });
      }
    }
  }
  /** Puts an element at a place, by its origin. */
  place(id: string, to: Vec2): void {
    const { at } = this.element(id);
    this.move([id], to[0] - at[0], to[1] - at[1]);
  }
  /** Turns an element around its origin so that it looks a way, in degrees against the clock from the x axis. */
  turnTo(id: string, degrees: number): void {
    const element = this.element(id);
    const entity = this.entity(id);
    if (element.made === 'filling') {
      throw new Error('A door or a window stands as its wall does: turn the wall.');
    }
    const by = ((degrees - element.turn) * Math.PI) / 180;
    const [c, s] = [Math.cos(by), Math.sin(by)];
    const spun = (v: Vec3): Vec3 => [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]];
    if (element.made === 'wall') {
      const was = wallFrame(this.model, entity);
      if (was) {
        this.putWall(entity, {
          ...was,
          frame: { x: spun(was.frame.x), y: spun(was.frame.y), z: was.frame.z, o: was.frame.o },
        });
      }
      return;
    }
    const at = frameOf(this.model, entity);
    const middle = element.at;
    setFrame(this.model, entity, {
      x: spun(at.x),
      y: spun(at.y),
      z: spun(at.z),
      o: add(middle, spun(less(at.o, middle))),
    });
  }
  /** Gives a wall or a beam another line. */
  setLine(id: string, start: Vec2, end: Vec2): void {
    const element = this.element(id);
    const entity = this.entity(id);
    if (element.made === 'beam') {
      const { Width = 0.2, Depth = 0.3 } = element.dims;
      this.putBeam(entity, start, end, Width, Depth, element.at[2]);
      return;
    }
    const was = wallFrame(this.model, entity);
    if (element.made !== 'wall' || !was) {
      throw new Error(`${element.name || element.type} has no line to set: walls and beams have.`);
    }
    const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
    if (length < 0.01) {
      throw new Error('A wall is longer than a centimetre.');
    }
    const turn = (Math.atan2(end[1] - start[1], end[0] - start[0]) * 180) / Math.PI;
    this.putWall(entity, { ...was, frame: flatFrame([...start, was.frame.o[2]], turn), length });
  }
  /** Gives a slab, a flat roof or a room other corners. */
  setOutline(id: string, corners: readonly Vec2[]): void {
    const element = this.element(id);
    const entity = this.entity(id);
    const [solid] = solidsOf(this.model, entity) ?? [];
    if (element.made !== 'outline' || !solid) {
      throw new Error(`${element.name || element.type} has no outline to set: slabs, flat roofs and rooms have.`);
    }
    const at = frameOf(this.model, entity);
    const outer = this.ring(corners).map(([x, y]): Vec2 => {
      const p = seenFrom(solid.at, seenFrom(at, [x, y, at.o[2] + solid.at.o[2]]));
      return [p[0], p[1]];
    });
    setBody(this.model, entity, [
      { profile: { is: 'corners', outer, holes: solid.holes }, at: solid.at, depth: solid.depth },
    ]);
  }
  /** Makes elements again a distance further; a wall with its doors and windows. Answers what was made. */
  copy(ids: readonly string[], dx: number, dy: number, storey?: string): string[] {
    const copying = new Set(ids);
    return ids.flatMap(id => {
      const one = this.element(id);
      if (one.host !== undefined && copying.has(one.host)) {
        return [];
      }
      return [this.copyOf(one, dx, dy, storey)];
    });
  }
  protected copyOf(one: Element, dx: number, dy: number, storey?: string): string {
    const kind = kindOf(one);
    const moved = ([x, y]: Vec2): Vec2 => [x + dx, y + dy];
    const { Offset, ...sized } = one.dims;
    const on = storey ?? one.storey;
    const given: NewElement = {
      dims: sized,
      ...(on ? { storey: on } : {}),
      ...(one.of ? { of: one.of } : {}),
    };
    let made: string | undefined;
    if (one.made === 'wall' && one.start && one.end) {
      made = this.addWall(moved(one.start), moved(one.end), given);
      const host = made;
      for (const { filled } of openingsOf(this.model, this.entity(one.id))) {
        for (const each of filled) {
          const inner = elementOf(this.model, each);
          const innerKind = kindOf(inner);
          if (inner.made === 'filling' && (innerKind === 'door' || innerKind === 'window')) {
            this.follow(
              inner,
              this.addFilling(innerKind, host, 0, { dims: inner.dims, ...(inner.of ? { of: inner.of } : {}) }),
            );
          }
        }
      }
    } else if (one.made === 'filling' && one.host !== undefined && (kind === 'door' || kind === 'window')) {
      const width = one.dims.Width ?? 1;
      const around = wallFrame(this.model, this.entity(one.host));
      const beside = (Offset ?? 0) + width + 0.3;
      const at = around && beside + width > around.length ? Math.max(0, (Offset ?? 0) - width - 0.3) : beside;
      made = this.addFilling(kind, one.host, at + width / 2, { ...given, dims: { ...sized, Offset: at } });
    } else if (one.made === 'beam' && one.start && one.end) {
      made = this.addBeam(moved(one.start), moved(one.end), given);
    } else if (one.made === 'outline' && one.outline && (kind === 'slab' || kind === 'space' || kind === 'roof')) {
      made = this.addOutline(kind, one.outline.map(moved), given);
    } else if ((one.made === 'post' || one.made === 'gable' || one.made === 'stair') && kind && isStanding(kind)) {
      made = this.addAt(kind, moved([one.at[0], one.at[1]]), one.turn, given);
    }
    if (made === undefined) {
      throw new Error(`${one.name || one.type} has a shape that cannot be copied here.`);
    }
    this.follow(one, made);
    return made;
  }
  /* a name like the one it was copied from, with the next number that is free */
  protected nameLike(name: string): string {
    const taken = new Set(elementsOf(this.model).map(one => one.name));
    const base = name.replace(/ \d+$/, '');
    let number = 2;
    while (taken.has(`${base} ${number}`)) {
      number++;
    }
    return `${base} ${number}`;
  }
  /* gives a copy the name, the formulas, the material and the colour of what it was copied from */
  protected follow(from: Element, id: string): void {
    if (from.name) {
      this.rename(id, this.nameLike(from.name));
    }
    for (const [measure, formula] of formulasOf(this.model, this.entity(from.id))) {
      writeFormula(this.model, this.entity(id), measure, formula);
    }
    const [material] = this.model
      .usersOf(from.id, 'IfcRelAssociatesMaterial')
      .flatMap(one => this.model.one(one, 'RelatingMaterial') ?? []);
    if (material?.type === 'IfcMaterial') {
      this.assignMaterial([id], material.id);
    }
    const [said, had] = [from.id, id].map(
      one => shapeOf(this.model, this.entity(one)).parts.find(part => part.look)?.look,
    );
    if (said && from.made !== 'filling' && JSON.stringify(said) !== JSON.stringify(had)) {
      this.colour(id, said);
    }
  }
  /** Removes elements: a wall with its openings and what fills them, a door or a window with its opening. */
  remove(ids: readonly string[]): void {
    for (const id of ids) {
      const entity = this.model.get(id);
      if (!entity) {
        continue;
      }
      if (this.model.is(entity, 'IfcBuildingStorey')) {
        this.removeStorey(id);
        continue;
      }
      const around = this.model.is(entity, 'IfcWall') ? wallFrame(this.model, entity) : undefined;
      if (around) {
        this.corners.push(...this.endsOf(around));
      }
      const opening = openingOf(this.model, entity);
      const inside = openingsOf(this.model, entity).flatMap(one => [...one.filled, one.opening]);
      const parts = this.model
        .usersOf(id, 'IfcRelAggregates')
        .filter(one => this.model.one(one, 'RelatingObject') === entity)
        .flatMap(one => this.model.many(one, 'RelatedObjects'));
      for (const one of [...inside, ...parts, entity, ...(opening ? [opening] : [])]) {
        this.gone(one.id);
      }
    }
  }
  /** Lifts a storey with all that stands on it: to a number, or to a formula over the parameters, which starts with =. */
  setElevation(id: string, to: number | string): void {
    const storey = this.storey(id);
    if (typeof to === 'string') {
      const formula = this.formula(to);
      this.lift(storey, this.workedFor(storey, formula));
      writeFormula(this.model, storey, ELEVATION, formula);
    } else {
      writeFormula(this.model, storey, ELEVATION, undefined);
      this.lift(storey, to);
    }
  }
  protected lift(storey: Entity, elevation: number): void {
    this.checked(ELEVATION, elevation);
    const frame = frameOf(this.model, storey);
    setFrame(this.model, storey, { ...frame, o: [frame.o[0], frame.o[1], elevation] });
    setLength(this.model, storey, ELEVATION, elevation);
  }
  /** Puts elements on another storey, as high above it as they were above their own. */
  toStorey(ids: readonly string[], storey: string): void {
    const to = this.storey(storey);
    for (const id of ids) {
      const element = this.element(id);
      const entity = this.entity(id);
      if (element.storey === storey || element.host !== undefined) {
        continue;
      }
      const lift =
        heightOf(this.model, to) - heightOf(this.model, element.storey ? this.entity(element.storey) : undefined);
      this.outOf(entity);
      this.contain(to, id);
      this.move([id], 0, 0, lift);
      for (const { filled } of openingsOf(this.model, entity)) {
        for (const one of filled) {
          this.outOf(one);
          this.contain(to, one.id);
        }
      }
    }
  }
  /** Removes a storey with everything that stands on it. */
  removeStorey(id: string): void {
    const storey = this.storey(id);
    const held = [...this.model.all('IfcElement'), ...this.model.all('IfcSpace')].filter(
      one => storeyOf(this.model, one) === storey,
    );
    this.remove(held.map(one => one.id));
    this.gone(id);
  }
}
