/* Builds the catalogue of the wizard from what the tools say of themselves. */
import { once } from '../../loader/set';
import { offersMade } from './made/made-offers';
import { recipesMade } from './made/made-recipes';
export { type ElementStart, startPlace } from './made/made-shared';

/* What the wizard offers, made of the user portal's tools the first time it is asked for, never while the module loads
   (modularity analysis F5). */
export const made = once(() => {
  const madeOffers = offersMade();
  const { QUESTIONS, LANGUAGE_PARTS, SIZES } = madeOffers;
  const { AREAS, RECIPES, FIELDS, TOOLS, STARTS } = recipesMade(madeOffers);
  return { SIZES, QUESTIONS, AREAS, RECIPES, FIELDS, TOOLS, STARTS, LANGUAGE_PARTS };
});
