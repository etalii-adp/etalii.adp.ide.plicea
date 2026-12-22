/* An OWL ontology's file, as the code editor highlights it: Turtle, with its directives and keywords, and its comments
   after a # that starts a line or follows a space, as a # inside an IRI (<…#Pump>) does not. */
import type { Language } from '../../../../../core/platform/client/language';

export const language: Language = {
  endings: ['.ttl'],
  words: 'prefix|base|PREFIX|BASE|true|false',
  comment: /^(.*?)(?<!\S)(#.*)$/,
};
