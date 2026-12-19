/* What a new requirement document starts with: the template of the designer's binding (etalii.adp
   definitions/designers/hierarchical-requirement.fbl, new.template), as the standalone IDE writes it, with CRLF: the
   envelope, the mark line that names the last numbers given, the title, the legend that tells an agent how the file is
   written, a starting structure of five top items with their first requirements, and the empty assessments. Like every
   starter of a text it has no final line ending: the file that is made of it gets one. */
/* the envelope on line 1, which says what the file is (format/body.ts has the same, and reads it) */
export const ENVELOPE = '<!-- ded: 0.2 designer: etalii/hierarchical-requirement -->';

const EOL = '\r\n';

/* the legend: how the file is read and written, for the people and agents who open it as text */
const LEGEND: readonly string[] = [
  '## How to read this file',
  '',
  'This file holds the requirements of one subject, kept by people and agents together. Leave its first two lines as they are.',
  '',
  '- Under `Requirements` each bullet is an item (`ITEM-`), a part of the subject, or a requirement (`REQ-`), which states one requirement. An item holds requirements and further items, indented under it. A requirement stands in an item and holds nothing.',
  '- A number is never changed and never used again. Add an entry with `ITEM-NEW` or `REQ-NEW` in place of a number: the designer numbers it.',
  '- Lines indented under a bullet that are not bullets describe it. A description holds no bullets.',
  "- A bullet's first line ends with its tags (`#name`), and a requirement's with one category (`category:name`) and one state (`state:name`) after them. A name has no spaces. A title does not end in a word that starts with `#`, `category:` or `state:`.",
  '- The categories are functional, non-functional and technical, and the states proposed, accepted, rejected and done; others can be added.',
  '- Refer to an entry by its number in square brackets: `[REQ-0001]`.',
  '- Under `Assessments` each bullet is a question, remark, warning or idea about one entry, named by its number: `- [ ] Question REQ-0001: text`. Write `[x]` to resolve one. Lines indented under it are its detail.',
  '',
  '```markdown',
  '- ITEM-NEW Checkout #core',
  '  What a customer does between the basket and the receipt.',
  '  - REQ-NEW An order is confirmed by e-mail. #mail category:functional state:proposed',
  '    Sent once the payment of [REQ-0001] succeeds.',
  '',
  '- [ ] Question REQ-0001: Which payment methods count?',
  '- [x] Idea ITEM-0001: Offer a guest checkout.',
  '```',
  '',
];

/* the structure a new document starts with: the parts most subjects have, each with a first requirement */
const STRUCTURE: readonly string[] = [
  '- ITEM-0001 User interface',
  '  - REQ-0001 Every page can be used on a phone, a tablet and a desktop screen.',
  '  - REQ-0002 Every action can be taken with the keyboard alone.',
  '  - ITEM-0002 Accessibility',
  '    - REQ-0003 Text and controls meet WCAG 2.2 at level AA.',
  '- ITEM-0003 Integration',
  '  - REQ-0004 Every external service is reached through one documented interface.',
  '- ITEM-0004 Backend',
  '  - REQ-0005 Every request is answered within two seconds.',
  '  - REQ-0006 A failed request is logged with what is needed to repeat it.',
  '  - ITEM-0005 Security',
  '    - REQ-0007 A user signs in before seeing or changing their own data.',
  '- ITEM-0006 Data',
  '  - REQ-0008 Personal data is kept no longer than it is needed.',
  '- ITEM-0007 Processes',
  '  - REQ-0009 A release can be rolled back within one hour.',
];

/* The hierarchy is read under the first heading Requirements and the assessments under the first heading Assessments,
   at any level and in any case: a document that is named as one of them is titled so that its title is not taken for
   that heading. */
const titleOf = (name: string): string =>
  /^(requirements|assessments)$/i.test(name.trim()) ? `${name.trim()} document` : name;

const written = (mark: string, name: string, entries: readonly string[]): string =>
  [
    ENVELOPE,
    mark,
    `# ${titleOf(name)}`,
    '',
    ...LEGEND,
    '## Requirements',
    '',
    ...entries,
    ...(entries.length ? [''] : []),
    '## Assessments',
  ].join(EOL);

export const newExampleFile = (name: string): string => written('<!-- last: ITEM-0007 REQ-0009 -->', name, STRUCTURE);

/* what a new one starts with where the agent adds it, to fill it itself: the legend, and no entry */
export const newEmptyFile = (name: string): string => written('<!-- last: ITEM-0000 REQ-0000 -->', name, []);
