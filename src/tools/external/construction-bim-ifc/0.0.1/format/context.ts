/* The context a shape is written in: the one of the bodies, or the one of the axes. */
import type { Model } from './model';
import { isList, ref, type Ref } from './schema/values';

/** The context the shapes of a model are in: the one for bodies or axes where there is one, else the whole one. */
export function contextOf(model: Model, identifier: 'Body' | 'Axis'): Ref {
  const all = model.all('IfcGeometricRepresentationContext');
  const found =
    all.find(
      one =>
        one.type === 'IfcGeometricRepresentationSubContext' &&
        model.words(one, 'ContextIdentifier').toLowerCase() === identifier.toLowerCase(),
    ) ??
    all.find(
      one =>
        model.words(one, 'ContextType').toLowerCase() === 'model' &&
        one.type !== 'IfcGeometricRepresentationSubContext',
    ) ??
    all[0];
  if (found) {
    return ref(found.id);
  }
  const made = model.create('IfcGeometricRepresentationContext', {
    ContextType: 'Model',
    CoordinateSpaceDimension: 3,
    Precision: 1e-5,
    WorldCoordinateSystem: model.create('IfcAxis2Placement3D', {
      Location: model.create('IfcCartesianPoint', { Coordinates: [0, 0, 0] }),
    }),
  });
  const project = model.first('IfcProject');
  if (project) {
    const had = model.value(project, 'RepresentationContexts');
    model.set(project, 'RepresentationContexts', [...(isList(had) ? had : []), made]);
  }
  return made;
}
