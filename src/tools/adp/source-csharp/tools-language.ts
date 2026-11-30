/* The language of a C# file. */
import type { Language } from '../../language';

export const language: Language = {
  endings: ['.cs'],
  words:
    'using|namespace|public|private|internal|sealed|static|readonly|class|record|interface|async|await|var|new|return|if|else|foreach|for|in|is|not|null|true|false|throw|get|set|string|int|decimal|bool|void',
  comment: /^(|.*?\s)(\/\/.*)$/,
  called: { cs: 'C#' },
};
