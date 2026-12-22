/* A website bookmark's file, as the code editor highlights it: an Internet Shortcut, whose sections and keys are an INI
   file's, with its comments after a semicolon. */
import type { Language } from '../../../../../core/platform/client/language';

export const language: Language = {
  endings: ['.url'],
  words: '',
  comment: /^([^;]*)(;.*)$/,
  keys: true,
};
