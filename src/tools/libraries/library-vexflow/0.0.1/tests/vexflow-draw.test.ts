/* Drawing one system with VexFlow at an engraver's places (etalii.adp spec 120, FR-022, research R2): Bravura's own
   measures, notes at the x given, every note in a group that says its id and the place of its text, and every kind of
   sign of the drawn set drawn without an error. VexFlow draws into the small stand-in for a page's elements below. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { engraving, type SystemSign } from '../client/public';
import { present } from '../../../../../core/platform/present';
import { insideOf, standIn } from '../../../../../../test/support/stand-in';

class Node {
  readonly children: Node[] = [];
  readonly attributes = new Map<string, string>();
  readonly style: Record<string, string> = {};
  textContent = '';
  parentNode: Node | null = null;
  readonly tagName: string;

  constructor(tagName: string) {
    this.tagName = tagName;
  }
  setAttribute(name: string, value: unknown): void {
    this.attributes.set(name, String(value));
  }
  setAttributeNS(_space: string, name: string, value: unknown): void {
    this.setAttribute(name, value);
  }
  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }
  appendChild(child: Node): Node {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  insertBefore(child: Node): Node {
    return this.appendChild(child);
  }
  removeChild(child: Node): Node {
    this.children.splice(this.children.indexOf(child), 1);
    return child;
  }
  get firstChild(): Node | undefined {
    return this.children[0];
  }
  get childNodes(): Node[] {
    return this.children;
  }
  all(): Node[] {
    return [this, ...this.children.flatMap(child => child.all())];
  }
}
Object.assign(globalThis, {
  document: {
    createElementNS: (_space: string, name: string) => new Node(name),
    createElement: (name: string) => new Node(name),
  },
});

const at = (step: number, octave: number, accidental?: number) => ({ step, octave, accidental });

const piano: SystemSign = {
  width: 120,
  left: 4,
  groups: [{ kind: 'brace', from: 0, to: 1 }],
  staves: [
    {
      id: 'right',
      from: '1:1',
      y: 0,
      clef: 'treble',
      key: 2,
      time: '3/4',
      name: 'Piano',
      bars: [
        { x: 60, line: 'single' },
        { x: 120, line: 'end' },
      ],
      voices: [
        [
          {
            id: 'n1',
            from: '3:3',
            x: 20,
            pitches: [at(0, 1)],
            log: 3,
            dots: 0,
            dynamic: 'mf',
            lyrics: [{ text: 'Ah', hyphen: true }],
          },
          { id: 'n2', from: '3:6', x: 26, pitches: [at(1, 1, 0.5)], log: 3, dots: 0 },
          {
            id: 'n3',
            from: '3:10',
            x: 34,
            pitches: [at(2, 1), at(4, 1)],
            log: 2,
            dots: 1,
            articulations: [{ glyph: 'articStaccatoAbove', above: true }],
          },
          {
            id: 'n4',
            from: '3:20',
            x: 46,
            pitches: [at(4, 1)],
            log: 3,
            dots: 0,
            texts: [{ text: 'dolce', above: false, italic: true }],
          },
          { id: 'n5', from: '4:1', x: 66, pitches: [at(4, 1)], log: 2, dots: 0 },
          { id: 'n6', from: '4:4', x: 76, pitches: [at(3, 1)], log: 4, dots: 0 },
          { id: 'n7', from: '4:7', x: 80, pitches: [at(2, 1)], log: 4, dots: 0 },
          { id: 'n8', from: '4:10', x: 84, pitches: [at(1, 1)], log: 4, dots: 0 },
          { id: 'n9', from: '4:13', x: 96, pitches: [], log: 2, dots: 0, rest: true },
        ],
      ],
      spans: [
        { kind: 'beam', notes: ['n1', 'n2'] },
        { kind: 'slur', from: 'n1', to: 'n3' },
        { kind: 'tie', from: 'n4', to: 'n5' },
        { kind: 'tuplet', notes: ['n6', 'n7', 'n8'], actual: 3, normal: 2 },
        { kind: 'crescendo', from: 'n6', to: 'n8' },
      ],
    },
    {
      id: 'left',
      y: 10,
      clef: 'bass',
      key: 2,
      time: '3/4',
      bars: [
        { x: 60, line: 'single' },
        { x: 120, line: 'end' },
      ],
      changes: [{ x: 60, clef: 'treble' }],
      voices: [
        [{ id: 'r1', from: '6:3', x: 20, pitches: [], log: 0, dots: 0, rest: true, barRest: { bars: 2, width: 40 } }],
      ],
    },
  ],
};

test("Bravura's signs are measured by its own metadata", async () => {
  const { bravura } = await engraving();
  assert.equal(bravura.width('noteheadBlack'), 1.18);
  assert.deepEqual(bravura.box('gClef'), { x: 0, y: -2.632, width: 2.684, height: 4.392 + 2.632 });
  assert.deepEqual(bravura.anchor('noteheadBlack', 'stemUpSE'), [1.18, 0.168]);
  assert.equal(bravura.defaults.staffLineThickness, 0.13);
  assert.equal(
    bravura.nameOf(present(bravura.charOf('accidentalSharp'), "bravura.charOf('accidentalSharp')")),
    'accidentalSharp',
  );
});

test('a system is drawn with its notes at the places given, each in a group naming its id and its text', async () => {
  const { draw } = await engraving();
  const target = new Node('div');
  const drawn = draw(standIn<HTMLDivElement>(target), piano);
  const groups = insideOf<Node>(drawn.element)
    .all()
    .filter(node => node.getAttribute('data-sign'));
  const signs = new Map(groups.map(node => [node.getAttribute('data-sign'), node.getAttribute('data-from')]));
  for (const id of ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8', 'n9', 'r1', 'right', 'left']) {
    assert.ok(signs.has(id), `${id} is drawn in a group of its own`);
  }
  assert.equal(signs.get('n3'), '3:10');
  assert.equal(signs.get('r1'), '6:3');
  for (const id of ['n1', 'n5', 'n9']) {
    const sign = present(
      present(
        present(piano.staves[0], 'piano.staves[0]').voices[0],
        "present(piano.staves[0], 'piano.staves[0]').voices[0]",
      ).find(note => note.id === id),
      "present(present(piano.staves[0], 'piano.staves[0]').voice...",
    );
    const box = present(drawn.boxes.get(id), 'drawn.boxes.get(id)');
    assert.ok(Math.abs(box.x - sign.x) < 1.5, `${id} is drawn at ${box.x}, given ${sign.x}`);
  }
  /* a note's box stands on its staff: c'' on a treble staff is a space below the top line */
  const c = present(drawn.boxes.get('n1'), "drawn.boxes.get('n1')");
  assert.ok(c.y < 2 && c.y + c.height > 1, `c'' stands from ${c.y} to ${c.y + c.height}`);
  assert.equal(drawn.top, 8);
});
