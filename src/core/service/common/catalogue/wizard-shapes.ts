/* What the catalogue of the wizard holds. */
import type { MessageInitShape } from '@bufbuild/protobuf';
import type {
  RecipeAreaSchema,
  RecipeElementSchema,
  RecipeSchema,
  SolutionSizeSchema,
  WizardFieldSchema,
  WizardQuestionSchema,
  WizardToolSchema,
} from '../../../storage/gen/adp/storage/v1/catalogue_pb';

export type Size = MessageInitShape<typeof SolutionSizeSchema>;
export type Question = MessageInitShape<typeof WizardQuestionSchema>;
export type Recipe = MessageInitShape<typeof RecipeSchema>;
export type Element = MessageInitShape<typeof RecipeElementSchema>;
export type Area = MessageInitShape<typeof RecipeAreaSchema>;
export type Field = MessageInitShape<typeof WizardFieldSchema>;
export type Tool = MessageInitShape<typeof WizardToolSchema>;

/* changes when anything in this file does */
export const WIZARD_VERSION = '2026.4-1';
