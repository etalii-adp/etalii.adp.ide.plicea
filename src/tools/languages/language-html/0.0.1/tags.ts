/* The tags of an HTML text that do not match (etalii.adp spec 126, story 5): a tag that closes nothing, and an element
   that is opened and never closed although HTML asks for its closing tag. It reads the tags in the order they are
   written, as the reader of HTML found them, and knows the elements that have no closing tag and those whose closing
   tag may be left out. */

/** A tag as it is written: the name of its element in small letters, where the name is, and whether it opens or
    closes. A tag that closes itself (`<br />`) is none. */
export interface TagRead {
  readonly name: string;
  readonly from: number;
  readonly to: number;
  readonly is: 'opens' | 'closes';
}
/** What is wrong at a tag: 1 an error, 2 a warning. */
export interface TagFinding {
  readonly from: number;
  readonly to: number;
  readonly severity: 1 | 2;
  readonly message: string;
  readonly code: 'tag';
}

/* the elements that hold nothing and have no closing tag */
const EMPTY = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);
/* the elements whose closing tag HTML lets a writer leave out */
const MAY_STAY_OPEN = new Set([
  'html',
  'head',
  'body',
  'p',
  'li',
  'dt',
  'dd',
  'tr',
  'td',
  'th',
  'thead',
  'tbody',
  'tfoot',
  'colgroup',
  'caption',
  'option',
  'optgroup',
  'rb',
  'rt',
  'rp',
]);

/** What is wrong with the tags of a text, in the order of the text. */
export function unmatched(tags: readonly TagRead[]): TagFinding[] {
  const found: TagFinding[] = [];
  const open: TagRead[] = [];
  const unclosed = (tag: TagRead, before?: TagRead): void => {
    if (!MAY_STAY_OPEN.has(tag.name)) {
      found.push({
        from: tag.from,
        to: tag.to,
        severity: 2,
        message: before
          ? `<${tag.name}> is not closed before </${before.name}>.`
          : `<${tag.name}> is opened here and never closed.`,
        code: 'tag',
      });
    }
  };
  for (const tag of tags) {
    if (tag.is === 'opens') {
      if (!EMPTY.has(tag.name)) {
        open.push(tag);
      }
      continue;
    }
    const at = open.map(one => one.name).lastIndexOf(tag.name);
    if (at < 0) {
      found.push({
        from: tag.from,
        to: tag.to,
        severity: 1,
        message: EMPTY.has(tag.name)
          ? `<${tag.name}> has no closing tag.`
          : `</${tag.name}> closes no element that is open.`,
        code: 'tag',
      });
      continue;
    }
    for (const left of open.splice(at).slice(1)) {
      unclosed(left, tag);
    }
  }
  for (const left of open) {
    unclosed(left);
  }
  return found.sort((a, b) => a.from - b.from);
}
