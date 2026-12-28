/* The looks of a model: the colour a shape or a material is drawn with. */
import { contextOf } from '../context';
import type { Entity, Model } from '../model';
import type { Look } from './shapes';
import { ref, tidy, word, type Ref } from '../schema/values';

/** A new style of a surface, which says one colour and how much light it lets through. */
export function styleOf(model: Model, { colour, clear }: Look, name: string | null = null): Ref {
  const [red, green, blue] = colour.map(one => tidy(Math.round(one * 1000) / 1000));
  const style = model.create('IfcSurfaceStyle', {
    Name: name,
    Side: word('BOTH'),
    Styles: [
      model.create(clear && model.schema.name === 'IFC2X3' ? 'IfcSurfaceStyleRendering' : 'IfcSurfaceStyleShading', {
        SurfaceColour: model.create('IfcColourRgb', { Red: red, Green: green, Blue: blue }),
        Transparency: clear || null,
        ReflectanceMethod: word('NOTDEFINED'),
      }),
    ],
  });
  return model.schema.name === 'IFC2X3' ? model.create('IfcPresentationStyleAssignment', { Styles: [style] }) : style;
}
/** Gives an item of a shape a colour of its own, or takes it away. */
export function paint(model: Model, item: Entity, look: Look | undefined): void {
  for (const styled of model.usersOf(item.id, 'IfcStyledItem')) {
    if (model.one(styled, 'Item') === item) {
      const styles = model.many(styled, 'Styles').map(one => one.id);
      model.remove(styled.id);
      model.sweep(styles);
    }
  }
  if (look) {
    model.create('IfcStyledItem', { Item: ref(item.id), Styles: [styleOf(model, look)] });
  }
}
/** Gives a material a colour, which every element of it without a colour of its own is drawn in. */
export function paintMaterial(model: Model, material: Entity, look: Look): void {
  for (const one of model.usersOf(material.id, 'IfcMaterialDefinitionRepresentation')) {
    model.remove(one.id);
  }
  const context = contextOf(model, 'Body');
  model.create('IfcMaterialDefinitionRepresentation', {
    Representations: [
      model.create('IfcStyledRepresentation', {
        ContextOfItems: context,
        RepresentationIdentifier: 'Style',
        RepresentationType: 'Material',
        Items: [
          model.create('IfcStyledItem', { Styles: [styleOf(model, look, model.words(material, 'Name') || null)] }),
        ],
      }),
    ],
    RepresentedMaterial: ref(material.id),
  });
}
