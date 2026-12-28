/* What the Properties show of an image beside what they show of every item, while it is open: how large it is, and how its
   colours are changed, each a change of the picture file that Undo takes back. */
import { choice, slid, type Item, type PropGroup, type ToolHost } from '../../../../../core/client/portal/tool/kit';
import { EFFECTS, type Adjusted, type Effect } from '../document';
import { EFFECT_LABELS, turnedSize } from '../format/operations';
import { sessionNow } from './sessions';

export const properties = (item: Item, host: ToolHost): PropGroup | false => {
  const session = sessionNow(item);
  const worked = session?.worked;
  if (!session || !worked) {
    return false;
  }
  const { doc, from } = worked;
  const locked = !!(session.fixed ?? host.hierarchy.lockedWhy(item) ?? host.hierarchy.unwritable(item));
  const { width, height } = doc.crop ?? turnedSize(from.info, doc.turn);
  const adjusted = (name: keyof Adjusted) =>
    slid(
      doc.adjust[name],
      -100,
      100,
      1,
      value => {
        session.change(
          to => {
            to.adjust[name] = value;
          },
          'Adjust image',
          name,
        );
      },
      locked,
    );
  return [
    'Image',
    [
      ['Size', `${width} × ${height} pixels`],
      ['Brightness', adjusted('brightness')],
      ['Contrast', adjusted('contrast')],
      ['Saturation', adjusted('saturation')],
      [
        'Effect',
        choice(
          doc.effect,
          EFFECTS.map(effect => [effect, EFFECT_LABELS[effect]] as const),
          effect => {
            session.change(to => {
              to.effect = effect as Effect;
            }, 'Adjust image');
          },
          locked,
        ),
      ],
    ],
  ];
};
