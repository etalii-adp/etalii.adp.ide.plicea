/* LilyPond, as the code editor highlights it: the words that open its blocks and contexts, and its comments. */
import type { Language } from '../../../../../core/platform/client/language';

export const language: Language = {
  endings: ['.ly', '.ily'],
  words:
    'version|include|header|paper|layout|midi|score|book|bookpart|new|context|with|relative|fixed|transpose|repeat|alternative|times|tuplet|clef|key|time|tempo|partial|bar|markup|lyricmode|addlyrics|lyricsto|set|override|revert|once',
  comment: /^([^%]*)(%.*)$/,
};
