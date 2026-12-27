/* Everything that can be changed of a model, the same for a person and for the agent: elements are made, given measures,
   moved, turned and removed; storeys, types, materials, parameters and properties are kept. After each change the
   measures that follow a formula are worked out again, and the walls that meet at a corner are cut to fit. Lengths are
   metres and angles degrees. What cannot be done is thrown, in words. */
import {
  beamSolid,
  elementOf,
  elementsOf,
  fillingSolids,
  flatFrame,
  gableSolid,
  heightOf,
  hostOf,
  isFitted,
  isShown,
  openingBox,
  openingOf,
  openingsOf,
  stairSolid,
  storeyOf,
  storeysOf,
  uprightSolid,
  wallFrame,
  type Element,
  type WallFrame,
} from './elements';
import { modelOf, readModel, writeModel } from './file';
import {
  formulasOf,
  ELEVATION,
  FORMULAS,
  isParameterName,
  namesFor,
  namesIn,
  parametersOf,
  PARAMETERS,
  renamedIn,
  STOREY_HEIGHT,
  worked,
  writeFormula,
  writeParameter,
  type Parameter,
} from './formulas';
import type { Entity, Model } from './model';
import { propertySetsOf, removeProperty, setProperty, type Said } from './properties';
import { bodyOf, materialsOf, shapeOf, typeOf, type Look } from './shapes';
import { ref, word, type Ref, type Value } from './values';
import {
  add,
  areaOf,
  distinct,
  IDENTITY,
  less,
  placedAt,
  seenFrom,
  times,
  within,
  dot,
  type Placement,
  type Vec2,
  type Vec3,
} from './vectors';
import {
  frameOf,
  paint,
  paintMaterial,
  rooted,
  setAxisLine,
  setBody,
  setFrame,
  setLength,
  solidsOf,
  type Profile,
} from './write';

/** What an element can be made as, with the entity it becomes and how it is drawn. */
export const KINDS = {
  wall: { type: 'IfcWall', label: 'Wall', typed: 'IfcWallType' },
  door: { type: 'IfcDoor', label: 'Door', typed: 'IfcDoorType' },
  window: { type: 'IfcWindow', label: 'Window', typed: 'IfcWindowType' },
  slab: { type: 'IfcSlab', label: 'Slab', typed: 'IfcSlabType' },
  roof: { type: 'IfcRoof', label: 'Roof', typed: 'IfcRoofType' },
  column: { type: 'IfcColumn', label: 'Column', typed: 'IfcColumnType' },
  beam: { type: 'IfcBeam', label: 'Beam', typed: 'IfcBeamType' },
  stair: { type: 'IfcStair', label: 'Stair', typed: 'IfcStairType' },
  space: { type: 'IfcSpace', label: 'Room', typed: 'IfcSpaceType' },
  furniture: { type: 'IfcFurniture', label: 'Furniture', typed: 'IfcFurnitureType' },
  box: { type: 'IfcBuildingElementProxy', label: 'Box', typed: 'IfcBuildingElementProxyType' },
} as const;
export type KindName = keyof typeof KINDS;
export const KIND_NAMES = Object.keys(KINDS) as KindName[];

/** The measures a new element has where nothing else is said. */
export const DEFAULTS: Readonly<Record<KindName, Readonly<Record<string, number>>>> = {
  wall: { Thickness: 0.2, Height: 3 },
  door: { Width: 0.9, Height: 2.1, Sill: 0 },
  window: { Width: 1.2, Height: 1.2, Sill: 0.9 },
  slab: { Thickness: 0.2 },
  roof: { Length: 8, Span: 6, Rise: 2, Thickness: 0.2 },
  column: { Width: 0.3, Depth: 0.3, Height: 3 },
  beam: { Width: 0.2, Depth: 0.3, Level: 2.85 },
  stair: { Width: 1, Steps: 16, Riser: 0.1875, Tread: 0.27 },
  space: { Height: 2.7 },
  furniture: { Width: 1.6, Depth: 0.8, Height: 0.75 },
  box: { Width: 1, Depth: 1, Height: 1 },
};
/** The colours new elements are drawn in where no material says one. */
const LOOKS: Partial<Record<KindName, Look>> = {
  furniture: { colour: [0.72, 0.53, 0.34], clear: 0 },
};
const EPS = 1e-4;
const positive = new Set([
  'Length',
  'Thickness',
  'Height',
  'Width',
  'Depth',
  'Diameter',
  'Span',
  'Riser',
  'Tread',
  'Steps',
]);

export interface NewElement {
  readonly name?: string;
  readonly storey?: string;
  readonly of?: string;
  readonly dims?: Readonly<Record<string, number>>;
}

/** A change of a model, of one or several steps, that is written back as one. */
export class Edit {
  /* where walls began and ended that were changed: whatever wall meets them there is cut again */
  private readonly corners: Vec2[] = [];
  constructor(
    readonly model: Model,
    /** whether others change the file at the same time: relations are then made anew instead of made longer */
    private readonly shared = false,
  ) {}

  /* ---- finding ---- */

  entity(id: string): Entity {
    const found = this.model.get(id);
    if (!found) {
      throw new Error(`Nothing in the model has the id ${id}.`);
    }
    return found;
  }
  element(id: string): Element {
    const entity = this.entity(id);
    if (!isShown(this.model, entity)) {
      throw new Error(`${id} is ${entity.type}, which is no element of the building.`);
    }
    return elementOf(this.model, entity);
  }
  project(): Entity {
    const found = this.model.first('IfcProject');
    if (!found) {
      throw new Error('The file has no IfcProject, so nothing can be added to it.');
    }
    return found;
  }
  /** The storey that is named, or the lowest one, which is made with its building where there is none. */
  storey(id?: string): Entity {
    if (id) {
      const found = this.entity(id);
      if (!this.model.is(found, 'IfcSpatialStructureElement')) {
        throw new Error(`${id} is no storey.`);
      }
      return found;
    }
    const [lowest] = storeysOf(this.model);
    return this.entity(lowest?.id ?? this.addStorey('Ground floor', 0));
  }
  private around(type: 'IfcSite' | 'IfcBuilding', name: string, over: Entity): Entity {
    const had = this.model.first(type);
    if (had) {
      return had;
    }
    const made = this.entity(rooted(this.model, type, { Name: name, CompositionType: word('ELEMENT') }).ref);
    setFrame(this.model, made, frameOf(this.model, over), over);
    this.aggregate(over, made.id);
    return made;
  }
  /* says that something is a part of something else */
  private aggregate(whole: Entity, part: string): void {
    const had = this.model
      .usersOf(whole.id, 'IfcRelAggregates')
      .find(one => this.model.one(one, 'RelatingObject') === whole);
    if (had && !this.shared) {
      this.model.set(had, 'RelatedObjects', [
        ...this.model.many(had, 'RelatedObjects').map(one => ref(one.id)),
        ref(part),
      ]);
    } else {
      rooted(this.model, 'IfcRelAggregates', { RelatingObject: ref(whole.id), RelatedObjects: [ref(part)] });
    }
  }
  private contain(storey: Entity, id: string): void {
    const object = this.entity(id);
    if (this.model.is(object, 'IfcSpace')) {
      this.aggregate(storey, id);
      return;
    }
    const had = this.model
      .usersOf(storey.id, 'IfcRelContainedInSpatialStructure')
      .find(one => this.model.one(one, 'RelatingStructure') === storey);
    if (had && !this.shared) {
      this.model.set(had, 'RelatedElements', [
        ...this.model.many(had, 'RelatedElements').map(one => ref(one.id)),
        ref(id),
      ]);
    } else {
      rooted(this.model, 'IfcRelContainedInSpatialStructure', {
        RelatedElements: [ref(id)],
        RelatingStructure: ref(storey.id),
      });
    }
  }

  /* ---- making elements ---- */

  private called(kind: KindName, name: string | undefined): string {
    if (name?.trim()) {
      return name.trim();
    }
    const { type, label } = KINDS[kind];
    const had = new Set(this.model.all(type).map(one => this.model.words(one, 'Name')));
    let at = had.size + 1;
    while (had.has(`${label} ${at}`)) {
      at++;
    }
    return `${label} ${at}`;
  }
  private make(
    kind: KindName,
    given: NewElement,
    storey: Entity | undefined,
    more: Readonly<Record<string, Value>> = {},
  ): Entity {
    const made = rooted(this.model, this.typeName(kind), {
      Name: this.called(kind, given.name),
      /* what IFC2x3 wants said of some elements, and later versions have no attribute for */
      ...(kind === 'space'
        ? {
            CompositionType: word('ELEMENT'),
            InteriorOrExteriorSpace: word('INTERNAL'),
            PredefinedType: word('INTERNAL'),
          }
        : {}),
      ...(kind === 'roof' ? { ShapeType: word('GABLE_ROOF'), PredefinedType: word('GABLE_ROOF') } : {}),
      ...(kind === 'stair'
        ? { ShapeType: word('STRAIGHT_RUN_STAIR'), PredefinedType: word('STRAIGHT_RUN_STAIR') }
        : {}),
      ...more,
    });
    if (storey) {
      this.contain(storey, made.ref);
    }
    if (given.of) {
      this.assignType([made.ref], given.of);
    }
    const entity = this.entity(made.ref);
    /* a measure it is given that is another than its type has, it says itself */
    const says = formulasOf(this.model, typeOf(this.model, entity));
    for (const [name, value] of Object.entries(given.dims ?? {})) {
      const formula = says.get(name);
      if (formula !== undefined && Math.abs(this.workedFor(entity, formula) - value) > EPS) {
        writeFormula(this.model, entity, name, String(value));
      }
    }
    return entity;
  }
  private typeName(kind: KindName): string {
    const { type } = KINDS[kind];
    /* IFC2x3 has no IfcFurniture that stands in a building */
    return this.model.schema.has(type) && this.model.schema.is(type, 'IfcProduct')
      ? this.model.schema.name === 'IFC2X3' && kind === 'furniture'
        ? 'IfcFurnishingElement'
        : type
      : 'IfcBuildingElementProxy';
  }
  private dims(kind: KindName, given: NewElement): Record<string, number> {
    const wanted = { ...DEFAULTS[kind], ...given.dims };
    for (const [name, value] of Object.entries(wanted)) {
      this.checked(name, value);
    }
    return wanted;
  }
  private checked(measure: string, value: number): void {
    if (!Number.isFinite(value) || Math.abs(value) > 1e5) {
      throw new Error(`${measure} is no length a building has: ${value}.`);
    }
    if (positive.has(measure) && value < 0.001) {
      throw new Error(`${measure} has to be more than zero, and would be ${value}.`);
    }
    if (measure === 'Steps' && (!Number.isInteger(value) || value > 200)) {
      throw new Error(`Steps is a whole number up to 200, and would be ${value}.`);
    }
  }

  addWall(start: Vec2, end: Vec2, given: NewElement = {}): string {
    const { Thickness = 0.2, Height = 3, Base = 0 } = this.dims('wall', given);
    const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
    if (length < 0.01) {
      throw new Error('A wall is longer than a centimetre: its start and its end are the same place.');
    }
    const storey = this.storey(given.storey);
    const wall = this.make('wall', given, storey);
    const turn = (Math.atan2(end[1] - start[1], end[0] - start[0]) * 180) / Math.PI;
    this.putWall(
      wall,
      {
        frame: flatFrame([...start, heightOf(this.model, storey) + Base], turn),
        length,
        from: -Thickness / 2,
        to: Thickness / 2,
        height: Height,
      },
      storey,
    );
    return wall.id;
  }
  /** Puts a door or a window in a wall, its middle so far from the start of the wall. */
  addFilling(kind: 'door' | 'window', host: string, middle: number, given: NewElement = {}): string {
    const wall = this.entity(host);
    const around = wallFrame(this.model, wall);
    if (!this.model.is(wall, 'IfcWall') || !around) {
      throw new Error(`A ${kind} goes into a wall whose thickness and height are known, and ${host} is none.`);
    }
    const { Width = 1, Height = 1, Sill = 0, ...rest } = this.dims(kind, given);
    const at = rest.Offset ?? Math.max(0, Math.min(around.length - Width, middle - Width / 2));
    const opening = rooted(this.model, 'IfcOpeningElement', { Name: 'Opening', PredefinedType: word('OPENING') });
    rooted(this.model, 'IfcRelVoidsElement', { RelatingBuildingElement: ref(host), RelatedOpeningElement: opening });
    const storey = storeyOf(this.model, wall);
    const made = this.make(kind, given, storey, { OverallHeight: null, OverallWidth: null });
    rooted(this.model, 'IfcRelFillsElement', { RelatingOpeningElement: opening, RelatedBuildingElement: ref(made.id) });
    this.putFilling(made, { offset: at, width: Width, height: Height, sill: Sill });
    return made.id;
  }
  /** Makes something with an outline: a slab, a flat roof, a room. */
  addOutline(kind: 'slab' | 'roof' | 'space', corners: readonly Vec2[], given: NewElement = {}): string {
    const outer = this.ring(corners);
    const dims = this.dims(kind, given);
    const storey = this.storey(given.storey);
    const height = (kind === 'space' ? dims.Height : dims.Thickness) ?? 0.2;
    /* a slab carries its storey: its top is the floor */
    const base = dims.Base ?? (kind === 'slab' ? -height : 0);
    const made = this.make(
      kind,
      given,
      storey,
      kind === 'roof' ? { PredefinedType: word('FLAT_ROOF'), ShapeType: word('FLAT_ROOF') } : {},
    );
    const frame = frameOf(this.model, storey);
    const at: Placement = { ...IDENTITY, o: [frame.o[0], frame.o[1], heightOf(this.model, storey) + base] };
    setFrame(this.model, made, at, storey);
    const local = outer.map(([x, y]): Vec2 => [x - at.o[0], y - at.o[1]]);
    setBody(this.model, made, [uprightSolid({ is: 'corners', outer: local }, height)]);
    return made.id;
  }
  /** Makes something that stands at a place: a column, furniture, a box, a stair or a roof of two slopes. */
  addAt(
    kind: 'column' | 'furniture' | 'box' | 'stair' | 'roof',
    place: Vec2,
    turn = 0,
    given: NewElement = {},
  ): string {
    const dims = this.dims(kind, given);
    const storey = this.storey(given.storey);
    /* a roof sits on the walls of its storey */
    const over = kind === 'roof' ? (storeysOf(this.model).find(one => one.id === storey.id)?.height ?? 3) : 0;
    const made = this.make(kind, given, storey);
    setFrame(this.model, made, flatFrame([...place, heightOf(this.model, storey) + (dims.Base ?? over)], turn), storey);
    if (kind === 'roof') {
      setBody(this.model, made, [gableSolid(dims.Length ?? 8, dims.Span ?? 6, dims.Rise ?? 2, dims.Thickness ?? 0.2)]);
    } else if (kind === 'stair') {
      setBody(this.model, made, [
        stairSolid(dims.Width ?? 1, dims.Steps ?? 16, dims.Riser ?? 0.18, dims.Tread ?? 0.27),
      ]);
    } else {
      const profile: Profile =
        given.dims?.Diameter === undefined
          ? { is: 'box', width: dims.Width ?? 1, height: dims.Depth ?? 1 }
          : { is: 'round', diameter: given.dims.Diameter };
      const look = LOOKS[kind];
      setBody(this.model, made, [{ ...uprightSolid(profile, dims.Height ?? 1), ...(look ? { look } : {}) }]);
    }
    return made.id;
  }
  addBeam(start: Vec2, end: Vec2, given: NewElement = {}): string {
    const { Width = 0.2, Depth = 0.3, Level = 2.85 } = this.dims('beam', given);
    const storey = this.storey(given.storey);
    const made = this.make('beam', given, storey);
    this.putBeam(made, start, end, Width, Depth, heightOf(this.model, storey) + Level, storey);
    return made.id;
  }
  private ring(corners: readonly Vec2[]): Vec2[] {
    const outer = distinct(corners);
    if (outer.length < 3 || Math.abs(areaOf(outer)) < 0.01) {
      throw new Error('An outline has three corners at least, and something between them.');
    }
    return areaOf(outer) < 0 ? outer.reverse() : outer;
  }

  /* ---- writing shapes ---- */

  /* makes a wall what a frame says, its openings kept where they are along it */
  private putWall(wall: Entity, now: WallFrame, around?: Entity): void {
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
  private relative(outer: Placement, at: Placement): Placement {
    const turned = (v: Vec3): Vec3 => [dot(v, outer.x), dot(v, outer.y), dot(v, outer.z)];
    return { x: turned(at.x), y: turned(at.y), z: turned(at.z), o: seenFrom(outer, at.o) };
  }
  private endsOf({ frame, length }: WallFrame): Vec2[] {
    const end = placedAt(frame, [length, 0, 0]);
    return [
      [frame.o[0], frame.o[1]],
      [end[0], end[1]],
    ];
  }
  private putFilling(object: Entity, to: { offset: number; width: number; height: number; sill: number }): void {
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
  private putBeam(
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

  /* ---- measures ---- */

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
  private shiftFilling(object: Entity, along: number, up: number): void {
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
  private formula(said: string): string {
    const formula = said.trim().replace(/^=/, '').trim();
    if (!formula) {
      throw new Error('A formula says something after its =.');
    }
    return formula;
  }
  private storeyHeight(entity: Entity): number | undefined {
    const storey = storeyOf(this.model, entity);
    return storeysOf(this.model).find(one => one.id === storey?.id)?.height;
  }
  private workedFor(entity: Entity, formula: string): number {
    try {
      return worked(formula, namesFor(parametersOf(this.model), this.storeyHeight(entity)));
    } catch (error) {
      throw new Error(`The formula ${formula} cannot be worked out: ${why(error)}.`, { cause: error });
    }
  }

  /* ---- places ---- */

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
  private copyOf(one: Element, dx: number, dy: number, storey?: string): string {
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
  private nameLike(name: string): string {
    const taken = new Set(elementsOf(this.model).map(one => one.name));
    const base = name.replace(/ \d+$/, '');
    let number = 2;
    while (taken.has(`${base} ${number}`)) {
      number++;
    }
    return `${base} ${number}`;
  }
  /* gives a copy the name, the formulas, the material and the colour of what it was copied from */
  private follow(from: Element, id: string): void {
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
  private gone(id: string): void {
    const sets = this.model
      .usersOf(id, 'IfcRelDefinesByProperties')
      .flatMap(one => this.model.many(one, 'RelatingPropertyDefinition'))
      .map(one => one.id);
    this.model.remove(id);
    this.model.sweep(sets);
  }
  rename(id: string, name: string): void {
    this.model.set(this.entity(id), 'Name', name.trim() || null);
  }
  describe(id: string, description: string): void {
    this.model.set(this.entity(id), 'Description', description.trim() || null);
  }

  /* ---- storeys ---- */

  addStorey(name: string, elevation: number): string {
    const project = this.project();
    const site = this.around('IfcSite', 'Site', project);
    const building = this.around('IfcBuilding', 'Building', site);
    const made = this.entity(
      rooted(this.model, 'IfcBuildingStorey', { Name: name.trim() || 'Storey', CompositionType: word('ELEMENT') }).ref,
    );
    const frame = frameOf(this.model, building);
    setFrame(this.model, made, { ...frame, o: [frame.o[0], frame.o[1], elevation] }, building);
    setLength(this.model, made, ELEVATION, elevation);
    this.aggregate(building, made.id);
    return made.id;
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
  private lift(storey: Entity, elevation: number): void {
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
  private outOf(entity: Entity): void {
    for (const [kind, attribute] of [
      ['IfcRelContainedInSpatialStructure', 'RelatedElements'],
      ['IfcRelAggregates', 'RelatedObjects'],
    ] as const) {
      for (const relation of this.model.usersOf(entity.id, kind)) {
        this.leave(relation, attribute, entity);
      }
    }
  }
  /* takes an entity out of the list of a relation, and the relation away with the last */
  private leave(relation: Entity, attribute: string, entity: Entity): void {
    const listed = this.model.many(relation, attribute);
    if (!listed.includes(entity)) {
      return;
    }
    const rest = listed.filter(one => one !== entity);
    if (rest.length) {
      this.model.set(
        relation,
        attribute,
        rest.map(one => ref(one.id)),
      );
    } else {
      this.model.remove(relation.id);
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

  /* ---- types ---- */

  addType(kind: KindName, name: string): string {
    const type = KINDS[kind].typed;
    if (
      !this.model.schema.has(type) ||
      (this.model.schema.name === 'IFC2X3' && (kind === 'door' || kind === 'window'))
    ) {
      throw new Error(`${this.model.schema.name} has no ${type}.`);
    }
    if (!name.trim()) {
      throw new Error('A type has a name.');
    }
    const made = rooted(this.model, type, {
      Name: name.trim(),
      PredefinedType: word('NOTDEFINED'),
      OperationType: word('NOTDEFINED'),
      PartitioningType: word('NOTDEFINED'),
      AssemblyPlace: word('NOTDEFINED'),
    });
    rooted(this.model, 'IfcRelDeclares', { RelatingContext: ref(this.project().id), RelatedDefinitions: [made] });
    return made.ref;
  }
  type(id: string): Entity {
    const found = this.entity(id);
    if (!this.model.is(found, 'IfcTypeObject')) {
      throw new Error(`${id} is no type.`);
    }
    return found;
  }
  /** Makes elements occurrences of a type, or of none. */
  assignType(ids: readonly string[], type: string | undefined): void {
    const to = type === undefined ? undefined : this.type(type);
    for (const id of ids) {
      const entity = this.entity(id);
      if (to && !fitsType(entity.type, to.type)) {
        throw new Error(`${entity.type} cannot be of the type ${this.model.words(to, 'Name')}, which is ${to.type}.`);
      }
      for (const relation of this.model.usersOf(id, 'IfcRelDefinesByType')) {
        this.leave(relation, 'RelatedObjects', entity);
      }
    }
    if (!to || !ids.length) {
      return;
    }
    const had = this.model
      .usersOf(to.id, 'IfcRelDefinesByType')
      .find(one => this.model.one(one, 'RelatingType') === to);
    if (had && !this.shared) {
      this.model.set(had, 'RelatedObjects', [
        ...this.model.many(had, 'RelatedObjects').map(one => ref(one.id)),
        ...ids.map(ref),
      ]);
    } else {
      rooted(this.model, 'IfcRelDefinesByType', { RelatedObjects: ids.map(ref), RelatingType: ref(to.id) });
    }
  }
  /** Sets a measure every occurrence of a type has, as a number or a formula, or takes it away. */
  setTypeMeasure(id: string, measure: string, to: number | string | undefined): void {
    const type = this.type(id);
    const kind = KIND_NAMES.find(one => KINDS[one].typed === type.type);
    const known = kind ? measuresOf(kind) : [];
    if (!known.includes(measure)) {
      throw new Error(
        `${this.model.words(type, 'Name')} has no measure ${measure}: ${known.join(', ') || 'none'} are there.`,
      );
    }
    if (to === undefined) {
      writeFormula(this.model, type, measure, undefined);
      return;
    }
    const formula = typeof to === 'number' ? String(to) : this.formula(to);
    if (typeof to === 'number') {
      this.checked(measure, to);
    }
    if (!namesIn(formula).includes(STOREY_HEIGHT)) {
      this.checked(measure, this.workedFor(type, formula));
    }
    writeFormula(this.model, type, measure, formula);
  }
  removeType(id: string): void {
    this.gone(this.type(id).id);
  }

  /* ---- parameters ---- */

  setParameter(name: string, to: { value?: number; formula?: string; length?: boolean }): void {
    const project = this.project();
    const had = parametersOf(this.model).find(one => one.name === name);
    if (!had && !isParameterName(name)) {
      throw new Error(
        `"${name}" is no name a formula can use: letters, digits and _, starting with a letter, and no function or ${STOREY_HEIGHT}.`,
      );
    }
    const length = to.length ?? had?.length ?? true;
    const formula = to.formula === undefined ? undefined : this.formula(to.formula);
    const value = to.value ?? had?.value ?? 0;
    if (!Number.isFinite(value)) {
      throw new Error(`${name} is a number.`);
    }
    writeParameter(this.model, project, { name, value, length, ...(formula === undefined ? {} : { formula }) });
    if (formula !== undefined) {
      const now = parametersOf(this.model).find(one => one.name === name);
      if (now?.error) {
        throw new Error(`The formula ${formula} cannot be worked out: ${now.error}.`);
      }
    }
  }
  /** Gives a parameter another name, in every formula that uses it too. */
  renameParameter(from: string, to: string): void {
    const project = this.project();
    const all = parametersOf(this.model);
    const one = all.find(other => other.name === from);
    if (!one) {
      throw new Error(`There is no parameter ${from}.`);
    }
    if (from === to) {
      return;
    }
    if (!isParameterName(to) || all.some(other => other.name === to)) {
      throw new Error(`A parameter cannot be called "${to}": the name is taken, or is none a formula can use.`);
    }
    removeProperty(this.model, project, PARAMETERS, from);
    const { error: _error, ...kept } = one;
    writeParameter(this.model, project, { ...kept, name: to });
    for (const other of all) {
      if (other.formula !== undefined && namesIn(other.formula).includes(from)) {
        const { error: _was, ...rest } = other;
        writeParameter(this.model, project, {
          ...rest,
          formula: renamedIn(other.formula, from, to),
          ...(other === one ? { name: to } : {}),
        });
      }
    }
    for (const { object, measure, formula } of this.bound()) {
      if (namesIn(formula).includes(from)) {
        writeFormula(this.model, object, measure, renamedIn(formula, from, to));
      }
    }
  }
  removeParameter(name: string): void {
    const uses = [
      ...parametersOf(this.model)
        .filter(one => one.formula !== undefined && namesIn(one.formula).includes(name))
        .map(one => one.name),
      ...this.bound()
        .filter(one => namesIn(one.formula).includes(name))
        .map(one => this.model.words(one.object, 'Name') || one.object.id),
    ];
    if (uses.length) {
      throw new Error(`${name} is used by ${[...new Set(uses)].slice(0, 5).join(', ')}: change their formulas first.`);
    }
    if (!removeProperty(this.model, this.project(), PARAMETERS, name)) {
      throw new Error(`There is no parameter ${name}.`);
    }
  }
  /* every measure that follows a formula, with the element or the type that says it */
  private bound(): Array<{ object: Entity; measure: string; formula: string }> {
    const found: Array<{ object: Entity; measure: string; formula: string }> = [];
    for (const set of this.model.all('IfcPropertySet')) {
      if (this.model.words(set, 'Name') !== FORMULAS) {
        continue;
      }
      const objects = this.model
        .usersOf(set.id)
        .flatMap(user =>
          this.model.is(user, 'IfcTypeObject')
            ? [user]
            : this.model.is(user, 'IfcRelDefinesByProperties')
              ? this.model.many(user, 'RelatedObjects')
              : [],
        );
      for (const object of objects) {
        for (const property of propertySetsOf(this.model, object).find(one => one.id === set.id)?.properties ?? []) {
          found.push({ object, measure: property.name, formula: String(property.value ?? '') });
        }
      }
    }
    return found;
  }

  /* ---- properties and materials ---- */

  setProperty(id: string, set: string, name: string, value: Said): void {
    if (!set.trim() || !name.trim()) {
      throw new Error('A property has a name, and so has its set.');
    }
    if (set === FORMULAS || set === PARAMETERS) {
      throw new Error(`${set} is kept by its own functions: set a measure or a parameter instead.`);
    }
    setProperty(this.model, this.entity(id), set.trim(), name.trim(), value);
  }
  removeProperty(id: string, set: string, name: string): void {
    if (!removeProperty(this.model, this.entity(id), set, name)) {
      throw new Error(`There is no property ${name} in a set ${set} of ${id}.`);
    }
  }
  addMaterial(name: string, look: Look | undefined): string {
    if (!name.trim()) {
      throw new Error('A material has a name.');
    }
    const made = this.model.create('IfcMaterial', { Name: name.trim() });
    if (look) {
      paintMaterial(this.model, this.entity(made.ref), look);
    }
    return made.ref;
  }
  material(id: string): Entity {
    const found = this.entity(id);
    if (found.type !== 'IfcMaterial') {
      throw new Error(`${id} is no material.`);
    }
    return found;
  }
  colourMaterial(id: string, look: Look): void {
    paintMaterial(this.model, this.material(id), look);
  }
  /** Says what elements or types are made of, or that nothing is said of it. */
  assignMaterial(ids: readonly string[], material: string | undefined): void {
    const to = material === undefined ? undefined : this.material(material);
    for (const id of ids) {
      const entity = this.entity(id);
      for (const relation of this.model.usersOf(id, 'IfcRelAssociatesMaterial')) {
        this.leave(relation, 'RelatedObjects', entity);
      }
    }
    if (!to || !ids.length) {
      return;
    }
    const had = this.model
      .usersOf(to.id, 'IfcRelAssociatesMaterial')
      .find(one => this.model.one(one, 'RelatingMaterial') === to);
    if (had && !this.shared) {
      this.model.set(had, 'RelatedObjects', [
        ...this.model.many(had, 'RelatedObjects').map(one => ref(one.id)),
        ...ids.map(ref),
      ]);
    } else {
      rooted(this.model, 'IfcRelAssociatesMaterial', { RelatedObjects: ids.map(ref), RelatingMaterial: ref(to.id) });
    }
  }
  removeMaterial(id: string): void {
    for (const one of this.model.usersOf(this.material(id).id, 'IfcMaterialDefinitionRepresentation')) {
      this.model.remove(one.id);
    }
    this.model.remove(id);
  }
  /** Gives an element a colour of its own, over the one of its material, or takes it away. */
  colour(id: string, look: Look | undefined): void {
    const entity = this.entity(id);
    const items = this.model.many(bodyOf(this.model, entity), 'Items');
    if (!items.length) {
      throw new Error(`${this.model.words(entity, 'Name') || entity.type} has no shape to colour.`);
    }
    for (const item of items) {
      paint(this.model, item, look);
    }
  }

  /* ---- after a change ---- */

  /** Works out every measure that follows a formula, and cuts the walls that meet. */
  finish(): void {
    this.follows();
    this.join();
  }
  private follows(): void {
    const project = this.model.first('IfcProject');
    const parameters = parametersOf(this.model);
    if (project) {
      for (const one of parameters) {
        if (one.formula !== undefined && !one.error) {
          writeParameter(this.model, project, one);
        }
      }
    }
    const bound = this.bound();
    /* the storeys first: how high a storey is may be what the measures of what stands on it follow */
    for (const { object, measure, formula } of bound) {
      if (measure === ELEVATION && this.model.is(object, 'IfcBuildingStorey')) {
        this.liftTo(object, formula, parameters);
      }
    }
    const wanted = new Map<string, Map<string, string>>();
    const say = (id: string, measure: string, formula: string, over: boolean): void => {
      const had = wanted.get(id) ?? new Map<string, string>();
      if (over || !had.has(measure)) {
        had.set(measure, formula);
      }
      wanted.set(id, had);
    };
    for (const { object, measure, formula } of bound) {
      if (this.model.is(object, 'IfcTypeObject')) {
        for (const relation of this.model.usersOf(object.id, 'IfcRelDefinesByType')) {
          for (const one of this.model.many(relation, 'RelatedObjects')) {
            say(one.id, measure, formula, false);
          }
        }
      } else {
        say(object.id, measure, formula, true);
      }
    }
    for (const [id, measures] of wanted) {
      this.followsOf(id, measures, parameters);
    }
  }
  private liftTo(storey: Entity, formula: string, parameters: readonly Parameter[]): void {
    const was = storeysOf(this.model).find(one => one.id === storey.id)?.elevation;
    try {
      const value = worked(formula, namesFor(parameters, undefined));
      if (was !== undefined && Math.abs(was - value) > 1e-6) {
        this.lift(storey, value);
      }
    } catch {
      /* it stays where it is, and the Problems say why (findings.ts) */
    }
  }
  private followsOf(id: string, measures: ReadonlyMap<string, string>, parameters: readonly Parameter[]): void {
    const entity = this.model.get(id);
    if (!entity || !isShown(this.model, entity)) {
      return;
    }
    const element = elementOf(this.model, entity);
    const names = namesFor(parameters, this.storeyHeight(entity));
    const to: Record<string, number> = {};
    for (const [measure, formula] of measures) {
      try {
        const value = worked(formula, names);
        const was = element.dims[measure];
        if (was !== undefined && element.sets.includes(measure) && Math.abs(was - value) > 1e-6) {
          this.checked(measure, value);
          to[measure] = value;
        }
      } catch {
        /* a formula that cannot be worked out leaves its measure as it is, and the Problems say so (findings.ts) */
      }
    }
    if (Object.keys(to).length) {
      this.setDims(id, to);
    }
  }
  /* cuts the ends of the walls that meet where a wall was changed, so that two that meet at a corner fill it */
  private join(): void {
    if (!this.corners.length) {
      return;
    }
    const all = this.model.all('IfcWall').flatMap(entity => {
      const at = wallFrame(this.model, entity);
      return at ? [{ entity, at, ends: this.endsOf(at) }] : [];
    });
    const near = (a: Vec2 | undefined, b: Vec2 | undefined): boolean =>
      !!a && !!b && Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-3;
    for (const { entity, at, ends } of all) {
      if (!ends.some(end => this.corners.some(corner => near(end, corner)))) {
        continue;
      }
      const [solid] = solidsOf(this.model, entity) ?? [];
      if (!solid || solid.outer.length !== 4) {
        continue;
      }
      const outline = square(at);
      ends.forEach((end, which) => {
        const others = all.flatMap(other =>
          other.entity === entity || Math.abs(other.at.frame.o[2] - at.frame.o[2]) > 0.5
            ? []
            : other.ends.flatMap((one, theirs) => (near(one, end) ? [{ at: other.at, which: theirs }] : [])),
        );
        const [other, more] = others;
        const cut = other && !more ? mitred(at, which, other.at, other.which) : undefined;
        if (cut) {
          /* the corners of an outline: from at the start, from at the end, to at the end, to at the start */
          outline[which === 0 ? 0 : 1] = [cut.from, at.from];
          outline[which === 0 ? 3 : 2] = [cut.to, at.to];
        }
      });
      setBody(this.model, entity, [
        {
          profile: { is: 'corners', outer: this.local(solid.at, at, entity, outline) },
          at: solid.at,
          depth: solid.depth,
        },
      ]);
    }
  }
  /* corners in the frame of a wall, as its solid sees them */
  private local(solid: Placement, at: WallFrame, entity: Entity, outline: readonly Vec2[]): Vec2[] {
    const own = frameOf(this.model, entity);
    return outline.map(([x, y]) => {
      const p = seenFrom(solid, seenFrom(own, placedAt(at.frame, [x, y, 0])));
      return [p[0], p[1]];
    });
  }
}

const square = ({ length, from, to }: WallFrame): Vec2[] => [
  [0, from],
  [length, from],
  [length, to],
  [0, to],
];
/* how far along its line each side of a wall ends where it meets another wall at a corner; nothing where the two run on
   in one line, or meet so sharply that the corner would be a spike */
function mitred(
  one: WallFrame,
  which: number,
  other: WallFrame,
  theirs: number,
): { from: number; to: number } | undefined {
  const out = (at: WallFrame, end: number): Vec2 =>
    end === 0 ? [at.frame.x[0], at.frame.x[1]] : [-at.frame.x[0], -at.frame.x[1]];
  const [u, v] = [out(one, which), out(other, theirs)];
  const bend = u[0] * v[1] - u[1] * v[0];
  if (Math.abs(bend) < 0.17) {
    return undefined;
  }
  /* a side of the other wall, by which side of the way out of the corner it is on: a point on it and its way */
  const side = (at: WallFrame, end: number, left: boolean): Vec3 => {
    const y = (end === 0) === left ? at.to : at.from;
    return placedAt(at.frame, [end === 0 ? 0 : at.length, y, 0]);
  };
  const meets = (y: number, left: boolean): number | undefined => {
    /* the left of the one meets the right of the other */
    const p = seenFrom(one.frame, side(other, theirs, !left));
    const way = [v[0] * one.frame.x[0] + v[1] * one.frame.x[1], v[0] * one.frame.y[0] + v[1] * one.frame.y[1]] as const;
    return Math.abs(way[1]) < 1e-6 ? undefined : p[0] + (way[0] * (y - p[1])) / way[1];
  };
  /* seen out of the start of a wall its left is where y is high; seen out of its end, where y is low */
  const from = meets(one.from, which !== 0);
  const to = meets(one.to, which === 0);
  const most = 6 * Math.max(one.to - one.from, other.to - other.from);
  const end = which === 0 ? 0 : one.length;
  const other0 = which === 0 ? one.length : 0;
  return from === undefined ||
    to === undefined ||
    Math.abs(from - end) > most ||
    Math.abs(to - end) > most ||
    Math.abs(from - other0) < 0.01 ||
    Math.abs(to - other0) < 0.01 ||
    (which === 0 ? Math.max(from, to) >= one.length : Math.min(from, to) <= 0)
    ? undefined
    : { from, to };
}
const isStanding = (kind: KindName): kind is 'column' | 'furniture' | 'box' | 'stair' | 'roof' =>
  ['column', 'furniture', 'box', 'stair', 'roof'].includes(kind);
/** The kind an element would be made as here; nothing for an entity the tool makes none of. */
export function kindOf(element: Pick<Element, 'type'>): KindName | undefined {
  const type =
    element.type === 'IfcWallStandardCase'
      ? 'IfcWall'
      : element.type === 'IfcFurnishingElement'
        ? 'IfcFurniture'
        : element.type.replace(/StandardCase$/, '');
  return KIND_NAMES.find(one => KINDS[one].type === type);
}
/** The measures the elements of a kind have, which a type can set for all of its occurrences. */
export const measuresOf = (kind: KindName): string[] =>
  kind === 'roof' ? ['Length', 'Span', 'Rise', 'Thickness'] : Object.keys(DEFAULTS[kind]);
/** Whether an element can be an occurrence of a type: a wall of a type of walls. */
export const fitsType = (element: string, type: string): boolean =>
  element.replace(/StandardCase$/, '').replace('FurnishingElement', 'Furniture') ===
  type.replace(/(?:Type|Style)$/, '');
const why = (error: unknown): string => (error instanceof Error ? error.message : String(error));
const said = (metres: number): string => String(Math.round(metres * 1000) / 1000);

export interface Edited<T> {
  readonly text: string;
  readonly made: T;
}
/** Changes the text of a file. spread: where others change it too, the ids of what is made start further on, so that
    two people who add at the same moment do not give the same ones. */
export function edited<T>(text: string, does: (edit: Edit) => T, spread?: number): Edited<T> {
  const model = readModel(text);
  if (!model.entities.size) {
    throw new Error(model.faults[0]?.message ?? 'The file holds no model.');
  }
  if (spread !== undefined) {
    model.startAt(model.last() + 1 + Math.floor(spread * 1_000_000));
  }
  const edit = new Edit(model, spread !== undefined);
  const made = does(edit);
  edit.finish();
  return { text: writeModel(model), made };
}
export { modelOf, openingBox, materialsOf, type Ref };
