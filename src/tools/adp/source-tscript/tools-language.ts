/* The language of a TypeScript file, and of the JavaScript beside it. */
import type { Language } from '../../language';

export const language: Language = {
  endings: ['.ts', '.tsx', '.js'],
  words:
    'import|export|from|default|const|let|var|function|return|if|else|for|of|in|while|new|throw|try|catch|finally|async|await|type|interface|extends|implements|class|declare|satisfies|as|typeof|void|null|undefined|true|false|string|number|boolean',
  comment: /^(|.*?\s)(\/\/.*)$/,
  called: { ts: 'TypeScript', tsx: 'TypeScript JSX', js: 'JavaScript' },
};
