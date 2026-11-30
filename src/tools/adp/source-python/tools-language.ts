/* The language of a Python file. */
import type { Language } from '../../language';

export const language: Language = {
  endings: ['.py'],
  words:
    'import|from|def|class|return|if|elif|else|for|while|in|is|not|and|or|with|as|yield|assert|raise|try|except|pass|None|True|False',
  comment: /^(|.*?\s)(#.*)$/,
  called: { py: 'Python' },
};
