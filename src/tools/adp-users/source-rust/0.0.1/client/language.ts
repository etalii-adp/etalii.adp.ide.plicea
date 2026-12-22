/* The language of a Rust file. */
import type { Language } from '../../../../../core/platform/client/language';

export const language: Language = {
  endings: ['.rs'],
  words:
    'use|mod|pub|crate|super|self|Self|fn|let|mut|const|static|struct|enum|union|trait|impl|type|where|for|in|if|else|match|while|loop|return|break|continue|async|await|move|ref|dyn|unsafe|extern|as|true|false|bool|char|str|String|u8|u16|u32|u64|u128|usize|i8|i16|i32|i64|i128|isize|f32|f64|Option|Result|Some|None|Ok|Err|Vec|Box',
  comment: /^(.*?)(?<!\S)(\/\/.*)$/,
};
