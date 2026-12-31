/* What the page of Sign by Sign offers beside its view: the ways to work and what can be added in the Toolbox, and in
   the Properties what is known of the sign, the word, the rule, the box or the text that is picked. */
import type { VNode } from 'preact';
import type { PropSheet, ToolboxGroup } from '../../../../../core/client/contract/types';
import type { Sheets } from '../../../../../core/client/contract/host-shell';
import {
  choice,
  type Choice,
  type DeepReadonly,
  removes,
  selectEntry,
  type Shown,
  type Tool,
  toolBy,
  typed,
} from '../../../../../core/client/portal/tool/kit';
import type { Rule, Sign, ToolDocument, Word } from '../document';
import {
  addRule,
  addSign,
  addText,
  addWord,
  markIn,
  nameMark,
  newText,
  pieceIn,
  remove,
  setPiece,
  setRule,
  setSign,
  setText,
  setWord,
  whole,
} from '../model/edits';
import { CLASSES, isRuleKind, isSignKind, RULE_KINDS, SIGN_KINDS } from '../model/kinds';
import { NEW_PICTURE } from '../model/pictures';
import { readText } from '../model/read';
import { BOX_WAY } from './use-signs';

const offers: readonly ToolboxGroup[] = [
  {
    title: 'Signs',
    entries: SIGN_KINDS.map(one => ({
      id: `sign:${one.kind}`,
      label: one.name,
      colour: one.colour,
      square: true,
      hint: one.about,
    })),
  },
  {
    title: 'Rules',
    entries: RULE_KINDS.map(one => ({ id: `rule:${one.is}`, label: one.name, icon: 'flow', colour: 'teal', hint: one.about })), // prettier-ignore
  },
  {
    title: 'Words and Texts',
    entries: [
      { id: 'word', label: 'Word', icon: 'book', colour: 'green', hint: 'A word of the list, with the signs it has.' },
      { id: 'picture', label: 'Picture to read', icon: 'image', colour: 'amber', hint: 'A picture from this computer or of the project.' },
      { id: 'sentence', label: 'New sentence', icon: 'pen', colour: 'purple', hint: 'A sentence to write with the signs.' },
    ],
  },
]; // prettier-ignore
const ways: readonly ToolboxGroup[] = [
  {
    title: 'Tools',
    entries: [
      selectEntry('Click a sign to pick it, with Shift for more than one. Drag its box, or the corner of it.'),
      {
        id: BOX_WAY,
        label: 'Box a Sign',
        icon: 'crop',
        colour: 'amber',
        key: 'B',
        hint: 'Drag a box around a sign in the picture.',
      },
    ],
  },
];
const classesOf = (doc: ToolDocument, own: string): string[] => [
  ...new Set([own, ...CLASSES, ...doc.words.map(one => one.class), ...doc.rules.flatMap(one => one.classes ?? [])]),
].filter(Boolean); // prettier-ignore
const signChoices = (doc: ToolDocument): Choice[] => doc.signs.map(one => [one.id, `${one.code} ${one.name}`]);

type Of = Sheets<ToolDocument>;
function signSheet(sign: Sign, doc: ToolDocument, { change, locked }: Of): PropSheet {
  const { id } = sign;
  const put = (key: 'code' | 'name' | 'says' | 'also' | 'note', long = false) =>
    typed(
      sign[key] ?? '',
      value => {
        if (value.trim() || (key !== 'code' && key !== 'name')) {
          void change(now => {
            setSign(now, id, { [key]: value.trim() });
          });
        }
      },
      locked,
      long,
    );
  const kind = SIGN_KINDS.find(one => one.kind === sign.kind);
  const seen = doc.texts.flatMap(one => one.marks ?? []).filter(one => one.sign === id && one.sure).length;
  return {
    icon: 'eye',
    colour: kind?.colour,
    title: `${sign.code} ${sign.name}`,
    subtitle: `${kind?.name ?? 'Sign'}, found ${seen} times`,
    groups: [
      [
        'Sign',
        [
          ['Code', put('code')],
          ['Name', put('name')],
          [
            'Does',
            choice(
              sign.kind,
              SIGN_KINDS.map(one => [one.kind, one.name]),
              to => {
                if (isSignKind(to)) {
                  void change(now => {
                    setSign(now, id, { kind: to });
                  });
                }
              },
              locked,
            ),
          ],
          ['Says', put('says')],
          ['In a foreign name', put('also')],
          ['Note', put('note', true)],
        ],
      ],
      removes(
        'Sign',
        () =>
          void change(now => {
            remove(now, [id]);
          }, ''),
        locked,
      ),
    ],
  };
}
function wordSheet(word: Word, doc: ToolDocument, { change, locked }: Of): PropSheet {
  const { id } = word;
  const named = new Map(doc.signs.map(one => [one.id, one]));
  const put = (key: 'says' | 'means' | 'source') =>
    typed(
      word[key] ?? '',
      value => {
        if (value.trim() || key === 'source') {
          void change(now => {
            setWord(now, id, { [key]: value.trim() });
          });
        }
      },
      locked,
      key === 'source',
    );
  return {
    icon: 'book',
    colour: 'green',
    title: word.means,
    subtitle: `Word, ${word.class}`,
    groups: [
      [
        'Word',
        [
          ['Says', put('says')],
          ['Means', put('means')],
          [
            'Kind of word',
            choice(
              word.class,
              classesOf(doc, word.class),
              to => {
                void change(now => {
                  setWord(now, id, { class: to });
                });
              },
              locked,
            ),
          ],
          ['Source', put('source')],
        ],
      ],
      [
        'Its Signs',
        [
          ...word.signs.map((sign, at): [string, ReturnType<typeof choice>] => [
            String(at + 1),
            choice(
              sign,
              [...signChoices(doc), ['', 'No sign here']],
              to => {
                void change(now => {
                  setWord(now, id, {
                    signs: word.signs.flatMap((one, index) => (index !== at ? [one] : to ? [to] : [])),
                  });
                });
              },
              locked,
            ),
          ]),
          [
            'One more',
            choice(
              '',
              [['', 'Choose a sign'], ...signChoices(doc)],
              to => {
                if (named.has(to)) {
                  void change(now => {
                    setWord(now, id, { signs: [...word.signs, to] });
                  });
                }
              },
              locked,
            ),
          ],
        ],
      ],
      removes(
        'Word',
        () =>
          void change(now => {
            remove(now, [id]);
          }, ''),
        locked,
      ),
    ],
  };
}
function ruleSheet(rule: Rule, { change, locked }: Of): PropSheet {
  const { id } = rule;
  const put = (key: 'name' | 'about' | 'source' | 'means' | 'from' | 'to', long = false) =>
    typed(
      rule[key] ?? '',
      value => {
        if (value.trim() || key !== 'name') {
          void change(now => {
            setRule(now, id, { [key]: value.trim() });
          });
        }
      },
      locked,
      long,
    );
  const words = (value: string): string[] => value.split(/[,+]/).map(one => one.trim()).filter(Boolean); // prettier-ignore
  return {
    icon: 'flow',
    colour: 'teal',
    title: rule.name,
    subtitle: `Rule, ${RULE_KINDS.find(one => one.is === rule.is)?.name ?? ''}`,
    groups: [
      [
        'Rule',
        [
          ['Name', put('name')],
          [
            'Is',
            choice(
              rule.is,
              RULE_KINDS.map(one => [one.is, one.name]),
              to => {
                if (isRuleKind(to)) {
                  void change(now => {
                    setRule(now, id, { is: to });
                  });
                }
              },
              locked,
            ),
          ],
          ['About', put('about', true)],
          ['Source', put('source', true)],
        ],
      ],
      rule.is === 'order' && [
        'The Words',
        [
          [
            'Written as',
            typed(
              (rule.classes ?? []).join(' + '),
              value => {
                void change(now => {
                  const classes = words(value);
                  const reads = classes.length === rule.reads?.length ? rule.reads : classes.map((_, at) => at + 1);
                  setRule(now, id, { classes, reads });
                });
              },
              locked,
            ),
          ],
          [
            'Read in the order',
            typed(
              (rule.reads ?? []).join(', '),
              value => {
                void change(now => {
                  setRule(now, id, { reads: words(value).map(Number).filter(one => one > 0) }); // prettier-ignore
                });
              },
              locked,
            ),
          ],
          ['Means together', put('means')],
        ],
      ],
      rule.is === 'swap' && ['The Sounds', [['No sign for', put('from')], ['Written with', put('to')]]], // prettier-ignore
      removes(
        'Rule',
        () =>
          void change(now => {
            remove(now, [id]);
          }, ''),
        locked,
      ),
    ],
  };
}
function sheetOf(held: DeepReadonly<ToolDocument>, element: string, sheets: Of): PropSheet | null {
  const doc = whole(held);
  const { change, locked } = sheets;
  const sign = doc.signs.find(one => one.id === element);
  if (sign) {
    return signSheet(sign, doc, sheets);
  }
  const word = doc.words.find(one => one.id === element);
  if (word) {
    return wordSheet(word, doc, sheets);
  }
  const rule = doc.rules.find(one => one.id === element);
  if (rule) {
    return ruleSheet(rule, sheets);
  }
  const own = markIn(doc, element);
  if (own) {
    const is = doc.signs.find(one => one.id === own.mark.sign);
    const [x, y, wide, high] = own.mark.at;
    const read = readText(doc, own.text).signs;
    const at = read.findIndex(one => one.mark === element);
    return {
      icon: 'crop',
      colour: 'amber',
      title: is ? `${is.code} ${is.name}` : 'A sign without a name',
      subtitle: `Sign ${at + 1} of ${read.length} in ${own.text.name}`,
      groups: [
        [
          'In the Picture',
          [
            [
              'Is',
              choice(
                own.mark.sign ?? '',
                [['', 'Not named yet'], ...signChoices(doc)],
                to => {
                  if (to) {
                    void change(now => {
                      nameMark(now, element, to);
                    });
                  }
                },
                locked,
              ),
            ],
            ['Named by', own.mark.sure ? 'A person' : own.mark.sign ? 'A guess of the tool' : 'Nobody yet'],
            ['Says here', read[at]?.says || (read[at]?.used === 'echo' ? 'Nothing, it is an echo' : 'Nothing')],
            ['Box', `${wide} by ${high}, at ${x}, ${y}`],
          ],
        ],
        removes(
          'Box',
          () =>
            void change(now => {
              remove(now, [element]);
            }, ''),
          locked,
        ),
      ],
    };
  }
  const piece = pieceIn(doc, element);
  if (piece) {
    return {
      icon: 'pen',
      colour: 'purple',
      title: piece.piece.name ?? doc.words.find(one => one.id === piece.piece.word)?.means ?? 'Sign',
      subtitle: `Part of ${piece.text.name}`,
      groups: [
        piece.piece.name !== undefined && [
          'Name',
          [
            [
              'Spells',
              typed(
                piece.piece.name,
                name => {
                  if (name.trim()) {
                    void change(now => {
                      setPiece(now, element, { name: name.trim() });
                    });
                  }
                },
                locked,
              ),
            ],
          ],
        ],
        removes(
          'Part',
          () =>
            void change(now => {
              remove(now, [element]);
            }, ''),
          locked,
        ),
      ],
    };
  }
  const text = doc.texts.find(one => one.id === element);
  if (text) {
    const put = (key: 'name' | 'picture' | 'known' | 'credit', long = false) =>
      typed(
        text[key] ?? '',
        value => {
          if (value.trim() || key !== 'name') {
            void change(now => {
              setText(now, element, { [key]: value.trim() });
            });
          }
        },
        locked,
        long,
      );
    return {
      icon: text.pieces ? 'pen' : 'image',
      colour: text.pieces ? 'purple' : 'amber',
      title: text.name,
      subtitle: text.pieces ? 'A sentence that is written here' : 'A picture that is read',
      groups: [
        [
          'Text',
          [
            ['Name', put('name')],
            ...(text.pieces ? [] : [['Picture', put('picture')] as [string, ReturnType<typeof typed>]]),
            ['Known to say', put('known', true)],
            ['Credit', put('credit', true)],
          ],
        ],
        removes(
          'Text',
          () =>
            void change(now => {
              remove(now, [element]);
            }, ''),
          locked,
        ),
      ],
    };
  }
  return null;
}

/* what was taken from the Toolbox, added to the document */
function put(doc: ToolDocument, entry: string): string {
  const [what = '', kind = ''] = entry.split(':');
  if (what === 'sign' && isSignKind(kind)) {
    const many = doc.signs.filter(one => one.code.startsWith('New ')).length;
    return addSign(doc, { code: `New ${many + 1}`, name: 'New sign', kind }).id;
  }
  if (what === 'rule' && isRuleKind(kind)) {
    const { name, about } = RULE_KINDS.find(one => one.is === kind) ?? { name: 'New rule', about: '' };
    return addRule(doc, {
      name,
      is: kind,
      about,
      ...(kind === 'order' ? { classes: ['quality', 'name'], reads: [1, 2], means: '{2} is {1}' } : {}),
    }).id;
  }
  if (what === 'word') {
    return addWord(doc, { signs: [], says: '…', means: 'New word', class: 'thing' }).id;
  }
  if (what === 'picture') {
    return addText(doc, { name: NEW_PICTURE, runs: doc.runs, marks: [] }).id;
  }
  return addText(doc, newText(doc.runs)).id;
}
export const viewWith = ({ View }: { View: (shown: Shown<ToolDocument>) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<ToolDocument>({
      View,
      empty: () => whole(null),
      onto: 'the signs',
      ways,
      offers,
      search: 'Search signs and rules',
      add: (doc, { entry }) => put(doc, entry),
      selection: {
        all: doc => whole(doc).texts.flatMap(one => one.marks?.map(mark => mark.id) ?? []),
        remove: (doc, elements) => {
          remove(doc, elements);
        },
      },
      sheet: sheetOf,
    }),
  );
