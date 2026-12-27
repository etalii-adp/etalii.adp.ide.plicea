/* An IFC file as text, whichever of its two forms it has: which that is follows from how the text starts, and not from
   the name of the file. */
import type { FileForm, Model } from './model';
import { isStep, lineCounter, readStep, stepSpan } from './step';
import { stepOf, writeStep } from './step-write';
import { isXml, readIfcXml, xmlLine } from './xml';
import { writeXml, xmlOf } from './xml-write';

export const formOf = (text: string): FileForm => (isXml(text) && !isStep(text) ? 'xml' : 'step');
export const readModel = (text: string): Model => (formOf(text) === 'xml' ? readIfcXml(text) : readStep(text));
export const writeModel = (model: Model): string => (model.form === 'xml' ? writeXml(model) : writeStep(model));

/* the last few texts that were read to be looked at, since a page, its Properties and its menus all read the same one */
const recent = new Map<string, Model>();
/** The model of a text, to be looked at and never changed. */
export function modelOf(text: string): Model {
  const known = recent.get(text);
  if (known) {
    recent.delete(text);
    recent.set(text, known);
    return known;
  }
  const model = readModel(text);
  recent.set(text, model);
  for (const old of recent.keys()) {
    if (recent.size <= 3) {
      break;
    }
    recent.delete(old);
  }
  return model;
}
/** The line an entity starts on in the text of its file. */
export function lineOfEntity(model: Model, id: string): number | undefined {
  if (model.form === 'xml') {
    return xmlLine(model, id);
  }
  const span = stepSpan(model, id);
  return span ? lineCounter(model.text)(span.start) : undefined;
}
/** The other form of a file: ifcXML of an .ifc file, and STEP of an .ifcXML file. */
export function otherForm(text: string, name: string, at?: string): { ending: '.ifc' | '.ifcxml'; text: string } {
  const model = modelOf(text);
  if (model.form === 'xml') {
    return { ending: '.ifc', text: stepOf(model, name, at) };
  }
  if (model.schema.name !== 'IFC4') {
    throw new Error(`Only a model of IFC4 is saved as ifcXML, and this one is of ${model.schema.name}.`);
  }
  return { ending: '.ifcxml', text: xmlOf(model, name, at) };
}
