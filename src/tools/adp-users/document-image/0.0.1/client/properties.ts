/* What the Properties show of an image beside what they show of every item: the picture file it shows, by its path from
   the folder the image is in, and how its colours are changed, each written into the document as one command that Undo
   takes back. */
import {
  choice,
  slid,
  typed,
  type Item,
  type PropGroup,
  type ToolHost,
} from '../../../../../core/client/common/tool/kit';
import { EFFECTS, untouched, type Adjusted, type Effect, type ImageDocument } from '../document';
import { EFFECT_LABELS } from './operations';

export const properties = (item: Item, host: ToolHost): PropGroup | false => {
  const doc = host.hierarchy.doc<ImageDocument>(item);
  if (!doc?.adjust || !Array.isArray(doc.marks)) {
    return false;
  }
  const locked = !!(host.hierarchy.lockedWhy(item) ?? host.hierarchy.unwritable(item));
  const edit = (change: (to: ImageDocument) => void): void => {
    void host.shell.edit<ImageDocument>(item, untouched(), change);
  };
  const adjusted = (name: keyof Adjusted) =>
    slid(
      doc.adjust[name],
      -100,
      100,
      1,
      value => {
        edit(to => {
          to.adjust[name] = value;
        });
      },
      locked,
    );
  return [
    'Image',
    [
      [
        'Picture file',
        {
          ...typed(
            doc.image,
            image => {
              edit(to => {
                to.image = image.trim().replace(/\\/g, '/');
              });
            },
            locked,
          ),
          hint: 'Site plan.png',
        },
      ],
      ['Brightness', adjusted('brightness')],
      ['Contrast', adjusted('contrast')],
      ['Saturation', adjusted('saturation')],
      [
        'Effect',
        choice(
          doc.effect,
          EFFECTS.map(effect => [effect, EFFECT_LABELS[effect]] as const),
          effect => {
            edit(to => {
              to.effect = effect as Effect;
            });
          },
          locked,
        ),
      ],
    ],
  ];
};
