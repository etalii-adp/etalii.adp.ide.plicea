/* The colors of the Rust files in the text editor: those of IntelliJ IDEA with its Rust support (library-color-schemes;
   the keys are those of its RsColor). What a name is told by what stands around it, as `fn` before it: what only a
   compiler knows of it is not. */
import {
  blockComment,
  colorsFor,
  lineComment,
  number,
  signs,
} from '../../../../libraries/library-color-schemes/0.0.1/client/public';
import { named } from '../tool';

const KEYWORDS =
  'as|async|await|break|const|continue|crate|dyn|else|enum|extern|false|fn|for|if|impl|in|let|loop|macro_rules|match|mod|move|mut|pub|ref|return|static|struct|super|trait|true|type|union|use|where|while|yield';
const PRIMITIVES = 'bool|char|str|u8|u16|u32|u64|u128|usize|i8|i16|i32|i64|i128|isize|f32|f64';

export const colors = colorsFor({
  name: named.name,
  elements: [
    ['org.rust.KEYWORD', 'Keywords//Keyword', 'DEFAULT_KEYWORD'],
    ['org.rust.KEYWORD_UNSAFE', 'Keywords//Unsafe', 'org.rust.KEYWORD'],
    ['org.rust.PRIMITIVE_TYPE', 'Types//Primitive', 'org.rust.KEYWORD'],
    ['org.rust.STRUCT', 'Types//Struct', 'DEFAULT_CLASS_NAME'],
    ['org.rust.ENUM', 'Types//Enum', 'DEFAULT_CLASS_NAME'],
    ['org.rust.TRAIT', 'Types//Trait', 'DEFAULT_INTERFACE_NAME'],
    ['org.rust.TYPE_ALIAS', 'Types//Type alias', 'DEFAULT_CLASS_NAME'],
    ['org.rust.TYPE_PARAMETER', 'Types//Type parameter', 'DEFAULT_IDENTIFIER'],
    ['org.rust.LIFETIME', 'Lifetime', 'DEFAULT_IDENTIFIER'],
    ['org.rust.MACRO', 'Macro', 'DEFAULT_IDENTIFIER'],
    ['org.rust.ATTRIBUTE', 'Attribute', 'DEFAULT_METADATA'],
    ['org.rust.MODULE', 'Module', 'DEFAULT_IDENTIFIER'],
    ['org.rust.FUNCTION', 'Functions//Function declaration', 'DEFAULT_FUNCTION_DECLARATION'],
    ['org.rust.METHOD', 'Functions//Method declaration', 'DEFAULT_INSTANCE_METHOD'],
    ['org.rust.FUNCTION_CALL', 'Functions//Function call', 'DEFAULT_FUNCTION_CALL'],
    ['org.rust.METHOD_CALL', 'Functions//Method call', 'DEFAULT_FUNCTION_CALL'],
    ['org.rust.ASSOC_FUNCTION_CALL', 'Functions//Associated function call', 'DEFAULT_STATIC_METHOD'],
    ['org.rust.SELF_PARAMETER', 'Self parameter', 'org.rust.KEYWORD'],
    ['org.rust.MUT_BINDING', 'Variables//Mutable binding', 'DEFAULT_IDENTIFIER'],
    ['org.rust.VARIABLE', 'Variables//Name', 'DEFAULT_IDENTIFIER'],
    ['org.rust.FIELD', 'Variables//Field', 'DEFAULT_INSTANCE_FIELD'],
    ['org.rust.CONSTANT', 'Variables//Constant', 'DEFAULT_CONSTANT'],
    ['org.rust.NUMBER', 'Literals//Number', 'DEFAULT_NUMBER'],
    ['org.rust.CHAR', 'Literals//Char', 'DEFAULT_STRING'],
    ['org.rust.STRING', 'Literals//String', 'DEFAULT_STRING'],
    ['org.rust.VALID_STRING_ESCAPE', 'Literals//Valid escape sequence', 'DEFAULT_VALID_STRING_ESCAPE'],
    ['org.rust.INVALID_STRING_ESCAPE', 'Literals//Invalid escape sequence', 'DEFAULT_INVALID_STRING_ESCAPE'],
    ['org.rust.FORMAT_PARAMETER', 'Literals//Format parameter', 'DEFAULT_VALID_STRING_ESCAPE'],
    ['org.rust.EOL_COMMENT', 'Comments//Line comment', 'DEFAULT_LINE_COMMENT'],
    ['org.rust.BLOCK_COMMENT', 'Comments//Block comment', 'DEFAULT_BLOCK_COMMENT'],
    ['org.rust.DOC_COMMENT', 'Docs//Comment', 'DEFAULT_DOC_COMMENT'],
    ['org.rust.DOC_HEADING', 'Docs//Heading', 'DEFAULT_DOC_COMMENT_TAG'],
    ['org.rust.DOC_CODE', 'Docs//Code', 'DEFAULT_DOC_MARKUP'],
    ['org.rust.DOC_LINK', 'Docs//Link', 'DEFAULT_DOC_COMMENT_TAG_VALUE'],
    ['org.rust.BRACES', 'Braces and Operators//Braces', 'DEFAULT_BRACES'],
    ['org.rust.BRACKETS', 'Braces and Operators//Brackets', 'DEFAULT_BRACKETS'],
    ['org.rust.PARENTHESES', 'Braces and Operators//Parentheses', 'DEFAULT_PARENTHS'],
    ['org.rust.COMMA', 'Braces and Operators//Comma', 'DEFAULT_COMMA'],
    ['org.rust.DOT', 'Braces and Operators//Dot', 'DEFAULT_DOT'],
    ['org.rust.SEMICOLON', 'Braces and Operators//Semicolon', 'DEFAULT_SEMICOLON'],
    ['org.rust.OPERATORS', 'Braces and Operators//Operator sign', 'DEFAULT_OPERATION_SIGN'],
    ['org.rust.Q_OPERATOR', 'Braces and Operators//? operator', 'org.rust.KEYWORD'],
  ],
  grammar: {
    start: {
      rules: [
        { match: /\/\/[/!]\s*#{1,6}\s.*/, as: 'org.rust.DOC_HEADING' },
        { match: /\/\/(?:\/(?!\/)|!)/, as: 'org.rust.DOC_COMMENT', to: 'doc' },
        lineComment('org.rust.EOL_COMMENT'),
        { match: /\/\*(?:\*(?![*/])|!)(?:[^*]|\*(?!\/))*(?:\*\/)?/, as: 'org.rust.DOC_COMMENT' },
        blockComment('org.rust.BLOCK_COMMENT'),
        { match: /#!?\[/, as: 'org.rust.ATTRIBUTE', to: 'attribute' },
        {
          match: /\bb?r"[^"]*"?|\bb?r#"(?:[^"]|"(?!#))*(?:"#)?|\bb?r##"(?:[^"]|"(?!##))*(?:"##)?/,
          as: 'org.rust.STRING',
        },
        {
          match:
            /(\b(?:e?print(?:ln)?|format|format_args|panic|todo|unimplemented|unreachable|write(?:ln)?|info|warn|error|debug|trace|bail|anyhow)!)(\()((?:[\w.&]+,\s*)?)(")/,
          as: ['org.rust.MACRO', 'org.rust.PARENTHESES', 'org.rust.VARIABLE', 'org.rust.STRING'],
          to: 'format',
        },
        { match: /\b[bc]?"/, as: 'org.rust.STRING', to: 'text' },
        { match: /"/, as: 'org.rust.STRING', to: 'text' },
        { match: /b?'(?:\\(?:x[\da-fA-F]{2}|u\{[\da-fA-F_]+\}|.)|[^\\'\n])'/, as: 'org.rust.CHAR' },
        { match: /'[A-Za-z_]\w*/, as: 'org.rust.LIFETIME' },
        number('org.rust.NUMBER'),
        {
          match: /(\bfn)(\s+)([A-Za-z_]\w*)(?=(?:<[^>(]*>)?\(\s*&?(?:'\w+\s+)?(?:mut\s+)?self\b)/,
          as: ['org.rust.KEYWORD', '', 'org.rust.METHOD'],
        },
        { match: /(\bfn)(\s+)([A-Za-z_]\w*)/, as: ['org.rust.KEYWORD', '', 'org.rust.FUNCTION'] },
        { match: /(\benum)(\s+)([A-Za-z_]\w*)/, as: ['org.rust.KEYWORD', '', 'org.rust.ENUM'] },
        { match: /(\btrait)(\s+)([A-Za-z_]\w*)/, as: ['org.rust.KEYWORD', '', 'org.rust.TRAIT'] },
        { match: /(\btype)(\s+)([A-Za-z_]\w*)/, as: ['org.rust.KEYWORD', '', 'org.rust.TYPE_ALIAS'] },
        { match: /(\bmod)(\s+)([A-Za-z_]\w*)/, as: ['org.rust.KEYWORD', '', 'org.rust.MODULE'] },
        {
          match: /(\blet)(\s+)(mut)(\s+)([A-Za-z_]\w*)/,
          as: ['org.rust.KEYWORD', '', 'org.rust.KEYWORD', '', 'org.rust.MUT_BINDING'],
        },
        {
          match: /(^[ \t]+)(pub(?:\([^)\n]*\))?)(\s+)([a-z_]\w*)(?=\s*:(?!:))/,
          as: ['', 'org.rust.KEYWORD', '', 'org.rust.FIELD'],
        },
        { match: /\b[A-Za-z_]\w*!(?!=)/, as: 'org.rust.MACRO' },
        { match: /(\.)([a-z_]\w*)(?=\s*(?:::<|\())/, as: ['org.rust.DOT', 'org.rust.METHOD_CALL'] },
        { match: /(\.)(await)\b/, as: ['org.rust.DOT', 'org.rust.KEYWORD'] },
        { match: /(\.)([a-z_]\w*|\d+)/, as: ['org.rust.DOT', 'org.rust.FIELD'] },
        {
          match: /(\b[A-Z]\w*)(::)([a-z_]\w*)(?=\s*\()/,
          as: ['org.rust.STRUCT', 'org.rust.OPERATORS', 'org.rust.ASSOC_FUNCTION_CALL'],
        },
        { match: /\b[A-Z]\b/, as: 'org.rust.TYPE_PARAMETER' },
        { match: /\b[A-Z][A-Z\d_]+\b/, as: 'org.rust.CONSTANT' },
        { match: /\b[A-Z]\w*/, as: 'org.rust.STRUCT' },
        { match: /\b[a-z_]\w*(?=\()/, words: { 'org.rust.KEYWORD': KEYWORDS }, as: 'org.rust.FUNCTION_CALL' },
        {
          match: /[a-z_]\w*/,
          words: {
            'org.rust.KEYWORD': KEYWORDS,
            'org.rust.KEYWORD_UNSAFE': 'unsafe',
            'org.rust.PRIMITIVE_TYPE': PRIMITIVES,
            'org.rust.SELF_PARAMETER': 'self',
          },
          as: 'org.rust.VARIABLE',
        },
        { match: /\?/, as: 'org.rust.Q_OPERATOR' },
        ...signs({
          braces: 'org.rust.BRACES',
          brackets: 'org.rust.BRACKETS',
          parentheses: 'org.rust.PARENTHESES',
          comma: 'org.rust.COMMA',
          dot: 'org.rust.DOT',
          semicolon: 'org.rust.SEMICOLON',
          operator: 'org.rust.OPERATORS',
        }),
      ],
    },
    doc: {
      rest: 'org.rust.DOC_COMMENT',
      rules: [
        { match: /`[^`\n]*`/, as: 'org.rust.DOC_CODE' },
        { match: /\[[^[\]\n]*\](?:\([^)\n]*\))?/, as: 'org.rust.DOC_LINK' },
        { match: /$/, back: true },
      ],
    },
    attribute: {
      rest: 'org.rust.ATTRIBUTE',
      rules: [
        { match: /"(?:[^"\\]|\\.)*"?/, as: 'org.rust.STRING' },
        { match: /\[/, as: 'org.rust.ATTRIBUTE', to: 'attribute' },
        { match: /\]/, as: 'org.rust.ATTRIBUTE', back: true },
      ],
    },
    text: {
      rest: 'org.rust.STRING',
      rules: [
        { match: /\\(?:[nrt0\\'"]|x[\da-fA-F]{2}|u\{[\da-fA-F_]{1,8}\}|\n)/, as: 'org.rust.VALID_STRING_ESCAPE' },
        { match: /\\./, as: 'org.rust.INVALID_STRING_ESCAPE' },
        { match: /"/, as: 'org.rust.STRING', back: true },
      ],
    },
    format: {
      rest: 'org.rust.STRING',
      rules: [
        { match: /\\(?:[nrt0\\'"]|x[\da-fA-F]{2}|u\{[\da-fA-F_]{1,8}\}|\n)/, as: 'org.rust.VALID_STRING_ESCAPE' },
        { match: /\\./, as: 'org.rust.INVALID_STRING_ESCAPE' },
        { match: /\{\{|\}\}/, as: 'org.rust.VALID_STRING_ESCAPE' },
        { match: /\{[^{}"\n]*\}/, as: 'org.rust.FORMAT_PARAMETER' },
        { match: /"/, as: 'org.rust.STRING', back: true },
      ],
    },
  },
  sample: `//! # Meters
/// Reads \`count\` meters, see [Meter].
#[derive(Debug)]
pub struct Meter<'a> {
    pub name: &'a str,
}

mod store;
type Readings = Vec<u32>;
const LIMIT: usize = 10;

/* what can be read */
pub trait Read<T> {
    fn read(&self) -> Option<T>;
}

pub enum State { On, Off }

fn total(readings: &[u32]) -> Result<u32, String> {
    let mut sum = 0; // so far
    for one in readings.iter() {
        sum += check(*one)?;
    }
    println!("{sum} kWh\\n of {}", LIMIT);
    let unit = String::from("k\\u{57}h \\q");
    let raw = unsafe { self.values[0].raw };
    Ok(sum + 'a' as u32)
}`,
});
