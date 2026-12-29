/* The file of a calendar, as the code editor highlights it: Markdown, which is prose. */
import type { Language } from '../../../../../core/platform/client/language';

export const language: Language = { endings: ['.xcl'], comment: /^(.*?)(<!--.*-->)$/, words: '', prose: true };
