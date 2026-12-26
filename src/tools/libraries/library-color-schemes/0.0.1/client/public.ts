/* What the language tools take of the color schemes on the pages: what a language's texts look like in the text editor,
   and the setting its schemes are managed by, both made of what the tool says of its elements. */
import type { ToolSetting } from '../../../../../core/client/common/tool/kit';
import type { ToolLook } from '../../../../../core/platform/client/language';
import { COLORS, lookFor, type LanguageColors } from '../language';
import { colorsOf } from './colors.tsx';

export type { ColorElement, LanguageColors } from '../language';

/* what is made of what a tool says of its language, which it is given back with */
export interface LanguageLook {
  readonly language: LanguageColors;
  readonly look: ToolLook;
  readonly setting: ToolSetting;
}

/** How the texts of a language are colored, and the setting that says with which scheme. */
export function colorsFor(language: LanguageColors): LanguageLook {
  return {
    language,
    look: lookFor(language),
    setting: {
      key: COLORS,
      label: 'Color scheme',
      about:
        'The colors of these files in the text editor, by the color schemes of IntelliJ IDEA: its default ones unless you choose another, one for the light theme and one for the dark theme. Change how an element looks, copy a scheme to make one of your own, and import or export a scheme as an .icls file, the format of IntelliJ IDEA. A file you import can hold the colors of many languages: those of this language are taken.',
      kind: 'drawn',
      draws: colorsOf(language),
      whileOff: true,
      fallback: '',
    },
  };
}
export { blockComment, jsonColors, lineComment, number, signs, yamlColors } from '../rules';
