/* Making elements: a wall, what fills an opening in it, an outline, a beam, and what stands at a place. */
import { EPS } from './edit-base';
import { EditKept } from './edit-kept';
import { storeysOf } from '../elements';
import { formulasOf, writeFormula } from '../shapes/formulas';
import { flatFrame, heightOf, storeyOf, wallFrame } from '../shapes/frames';
import { DEFAULTS, KINDS, type KindName } from '../schema/kinds';
import { gableSolid, stairSolid, uprightSolid } from '../shapes/made-shapes';
import type { Entity } from '../model';
import { frameOf, rooted, setFrame } from '../shapes/placing';
import { typeOf, type Look } from '../shapes/shapes';
import { ref, word, type Value } from '../schema/values';
import { areaOf, distinct, IDENTITY, type Placement, type Vec2 } from '../shapes/vectors';
import { setBody, type Profile } from '../write';

/** The colours new elements are drawn in where no material says one. */
const LOOKS: Partial<Record<KindName, Look>> = {
  furniture: { colour: [0.72, 0.53, 0.34], clear: 0 },
};
export interface NewElement {
  readonly name?: string;
  readonly storey?: string;
  readonly of?: string;
  readonly dims?: Readonly<Record<string, number>>;
}

export const isStanding = (kind: KindName): kind is 'column' | 'furniture' | 'box' | 'stair' | 'roof' =>
  ['column', 'furniture', 'box', 'stair', 'roof'].includes(kind);
/** The changes that make an element. */
export abstract class EditMaking extends EditKept {
  protected called(kind: KindName, name: string | undefined): string {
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
  protected make(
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
  protected typeName(kind: KindName): string {
    const { type } = KINDS[kind];
    /* IFC2x3 has no IfcFurniture that stands in a building */
    return this.model.schema.has(type) && this.model.schema.is(type, 'IfcProduct')
      ? this.model.schema.name === 'IFC2X3' && kind === 'furniture'
        ? 'IfcFurnishingElement'
        : type
      : 'IfcBuildingElementProxy';
  }
  protected dims(kind: KindName, given: NewElement): Record<string, number> {
    const wanted = { ...DEFAULTS[kind], ...given.dims };
    for (const [name, value] of Object.entries(wanted)) {
      this.checked(name, value);
    }
    return wanted;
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
  addBeam(start: Vec2, end: Vec2, given: NewElement = {}): string {
    const { Width = 0.2, Depth = 0.3, Level = 2.85 } = this.dims('beam', given);
    const storey = this.storey(given.storey);
    const made = this.make('beam', given, storey);
    this.putBeam(made, start, end, Width, Depth, heightOf(this.model, storey) + Level, storey);
    return made.id;
  }
  protected ring(corners: readonly Vec2[]): Vec2[] {
    const outer = distinct(corners);
    if (outer.length < 3 || Math.abs(areaOf(outer)) < 0.01) {
      throw new Error('An outline has three corners at least, and something between them.');
    }
    return areaOf(outer) < 0 ? outer.reverse() : outer;
  }
}
