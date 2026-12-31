/* Everything that can be changed of a model, the same for a person and for the agent: elements are made, given measures,
   moved, turned and removed; storeys, types, materials, parameters and properties are kept. After each change the
   measures that follow a formula are worked out again, and the walls that meet at a corner are cut to fit. Lengths are
   meters and angles degrees. What cannot be done is thrown, in words. */
import { mitred, square } from '../shapes/corners';
import { EditPlaces } from './edit-places';
import { elementOf, isShown, storeysOf } from '../elements';
import { readModel, writeModel } from '../file';
import { ELEVATION, namesFor, parametersOf, worked, writeParameter, type Parameter } from '../shapes/formulas';
import { wallFrame, type WallFrame } from '../shapes/frames';
import type { Entity } from '../model';
import { frameOf } from '../shapes/placing';
import { placedAt, seenFrom, type Placement, type Vec2 } from '../shapes/vectors';
import { setBody, solidsOf } from '../write';
import { ignored } from '../../../../../../core/log';

/** A change of a model, of one or several steps, that is written back as one. */
export class Edit extends EditPlaces {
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
    } catch (error) {
      /* it stays where it is, and the Problems say why (findings.ts) */ ignored('construction-bim-ifc/edits')(error);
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
      } catch (error) {
        /* a formula that cannot be worked out leaves its measure as it is, and the Problems say so (findings.ts) */ ignored(
          'construction-bim-ifc/edits',
        )(error);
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
      if (solid?.outer.length !== 4) {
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
