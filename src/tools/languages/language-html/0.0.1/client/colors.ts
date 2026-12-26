/* The colors of the HTML files in the text editor: those of IntelliJ IDEA (library-color-schemes). What is in a script or
   a style is of another language, and shows as text. */
import { colorsFor } from '../../../../libraries/library-color-schemes/0.0.1/client/public';
import { named } from '../tool';

/* what is between the name of a tag and its end */
const WITHIN = [
  { match: /&(?:#\d+|#x[\da-fA-F]+|\w+);/, as: 'HTML_ENTITY_REFERENCE' },
  { match: /(=\s*)("[^"]*"?|'[^']*'?|[^\s"'>]+)/, as: ['HTML_TAG', 'HTML_ATTRIBUTE_VALUE'] },
  { match: /[^\s"'<>/=]+/, as: 'HTML_ATTRIBUTE_NAME' },
] as const;
const COMMENT = { match: /<!--(?:[^-]|-(?!->))*(?:-->)?/, as: 'HTML_COMMENT' } as const;

export const colors = colorsFor({
  name: named.name,
  elements: [
    ['HTML_TAG', 'Tag', 'DEFAULT_TAG'],
    ['HTML_TAG_NAME', 'Tag name', 'DEFAULT_KEYWORD'],
    ['HTML_CUSTOM_TAG_NAME', 'Custom tag name', 'HTML_TAG_NAME'],
    ['HTML_ATTRIBUTE_NAME', 'Attribute name', 'DEFAULT_ATTRIBUTE'],
    ['HTML_ATTRIBUTE_VALUE', 'Attribute value', 'DEFAULT_STRING'],
    ['HTML_ENTITY_REFERENCE', 'Entity reference', 'DEFAULT_ENTITY'],
    ['HTML_COMMENT', 'Comment', 'DEFAULT_LINE_COMMENT'],
    ['HTML_CODE', 'Code', 'TEXT'],
  ],
  grammar: {
    start: {
      rest: 'HTML_CODE',
      rules: [
        COMMENT,
        { match: /<!\w[^>]*>?/, as: 'HTML_TAG' },
        { match: /(<)([sS][cC][rR][iI][pP][tT])(?=[\s/>])/, as: ['HTML_TAG', 'HTML_TAG_NAME'], to: 'script' },
        { match: /(<)([sS][tT][yY][lL][eE])(?=[\s/>])/, as: ['HTML_TAG', 'HTML_TAG_NAME'], to: 'style' },
        { match: /(<\/?)([A-Za-z][\w.:]*-[\w.:-]*)/, as: ['HTML_TAG', 'HTML_CUSTOM_TAG_NAME'], to: 'tag' },
        { match: /(<\/?)([A-Za-z][\w.:]*)/, as: ['HTML_TAG', 'HTML_TAG_NAME'], to: 'tag' },
        { match: /&(?:#\d+|#x[\da-fA-F]+|\w+);/, as: 'HTML_ENTITY_REFERENCE' },
      ],
    },
    tag: { rest: 'HTML_TAG', rules: [{ match: /\/?>/, as: 'HTML_TAG', back: true }, ...WITHIN] },
    script: {
      rest: 'HTML_TAG',
      rules: [{ match: />(?:[^<]|<(?!\/[sS][cC][rR][iI][pP][tT]\b))*/, as: 'HTML_CODE', back: true }, ...WITHIN],
    },
    style: {
      rest: 'HTML_TAG',
      rules: [{ match: />(?:[^<]|<(?!\/[sS][tT][yY][lL][eE]\b))*/, as: 'HTML_CODE', back: true }, ...WITHIN],
    },
  },
  sample: `<!DOCTYPE html>
<!-- the readings of today -->
<section class="meters" id='today'>
  <h1>Readings &amp; costs</h1>
  <meter-list unit="kWh"></meter-list>
  <img src="meter.svg" alt="A meter">
</section>`,
});
