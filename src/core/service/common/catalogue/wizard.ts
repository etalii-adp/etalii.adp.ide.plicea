/* What the New Project wizard asks and what it makes of the answers: the sizes a solution comes in, the questions on
   technology and delivery, and the recipes. A recipe is a set of elements that belong together; the recipes a person
   keeps become the hierarchy of the new project, where they are composed further. What is of one tool, each tool says
   in its disk/wizard.ts (etalii.adp spec 110, FR-005): the options it is chosen by, the languages it names
   projects and files in, and its recipes. What is said here is no tool's: the sizes, the questions, the steps and the
   areas, with their order and icons. */
import type { Area, Field, Question, Recipe, Size, Tool } from './wizard-shapes';
import { made, startPlace, type ElementStart } from './made';
import { filled } from './templates';

export const sizes = (): Size[] => made().SIZES;
export const questions = (): Question[] => made().QUESTIONS;
export const areas = (): Area[] => made().AREAS;
export const recipes = (): Recipe[] => made().RECIPES;
export const fields = (): Field[] => made().FIELDS;
/** What an element of a recipe starts with, by where it is (startPlace), for what was chosen; the wizard is told none of
    it, since only a project that is made holds it. */
export function startOf(place: string, chosen: ReadonlySet<string>): ElementStart | undefined {
  const start = made().STARTS.get(place);
  return (
    start && {
      ...start,
      text: start.text === undefined ? undefined : filled(start.text, chosen, made().LANGUAGE_PARTS),
    }
  );
}
export { startPlace };
export const tools = (): Tool[] => made().TOOLS;
