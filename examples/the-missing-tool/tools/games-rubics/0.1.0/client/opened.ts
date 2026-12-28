/* What the page of Rubics Cube solver offers beside its view: the turns in the Toolbox, and the color of a sticker in the
   Properties, by which a real cube is copied. */
import { nth } from '../../../../../core/platform/present';
import type { VNode } from 'preact';
import { choice, toolBy, type Shown, type Tool } from '../../../../../core/client/common/tool/kit';
import { emptyDocument, type ToolDocument } from '../document';
import { FACE_NAMES } from '../model/cube';
import { cubeNow, paint, reset, turnBy } from '../model/edits';
import { capital } from '../model/solver/first-layer';
import { COLOURS } from '../model/pieces';
import { FACES, letterOf, turnSaid } from '../model/turns';

const FACE_COLOURS: Readonly<Record<string, string>> = {
  U: 'muted',
  R: 'red',
  F: 'green',
  D: 'yellow',
  L: 'orange',
  B: 'blue',
};
const entry = (turn: string): { id: string; label: string; icon: string; colour: string } => ({
  id: turn,
  label: `${turn}  ${turnSaid(turn).split(',')[0]}`,
  icon: 'reset',
  colour: FACE_COLOURS[letterOf(turn)] ?? 'accent',
});
const stickerOf = (element: string): number | undefined => {
  const at = /^sticker-(\d+)$/.exec(element)?.[1];
  return at !== undefined && Number(at) < 54 ? Number(at) : undefined;
};

export const viewWith = ({ View }: { View: (shown: Shown<ToolDocument>) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<ToolDocument>({
      View,
      empty: emptyDocument,
      offers: [
        { title: 'Turn a Face', entries: FACES.map(entry) },
        { title: 'Turn a Middle Layer', entries: ['M', 'E', 'S'].map(entry) },
        { title: 'Turn the Whole Cube', entries: ['x', 'y', 'z'].map(entry) },
      ],
      add: (doc, { entry: turn }) => {
        turnBy(doc, [turn]);
        return '';
      },
      sheet: (doc, element, { change, locked }) => {
        const sticker = stickerOf(element);
        if (sticker === undefined) {
          return null;
        }
        const colour = nth(cubeNow(doc), sticker);
        const face = capital(nth(FACE_NAMES, Math.floor(sticker / 9)));
        return {
          icon: 'cube',
          title: `${capital(COLOURS[colour] ?? '')} sticker`,
          subtitle: `${face} face, row ${Math.floor((sticker % 9) / 3) + 1}, column ${(sticker % 3) + 1}`,
          groups: [
            [
              'Copy a Real Cube',
              [
                [
                  'Color',
                  choice(
                    colour,
                    Object.entries(COLOURS).map(([letter, name]) => [letter, capital(name)]),
                    to =>
                      void change(held => {
                        paint(held, sticker, to);
                      }),
                    locked,
                  ),
                ],
              ],
            ],
            !locked && [
              'Begin Again',
              [
                [
                  '',
                  {
                    action: 'Take a Solved Cube',
                    icon: 'reset',
                    run: () =>
                      void change(held => {
                        reset(held);
                      }, ''),
                  },
                ],
              ],
            ],
          ],
        };
      },
    }),
  );
