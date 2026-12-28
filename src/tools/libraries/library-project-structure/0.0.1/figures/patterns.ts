/* The design patterns as figures: those of the Gang of Four, by their three families, and three every solution
   knows. Each is a card with a drawing of how the pattern works over its name, and has its anchors where the parts of
   the drawing reach the edge of the card, so that an arrow says which role a type has: an observer is linked to one of
   the three ends of Observer, its subject to the other side. Every one has the four sides as well.

   A drawing is in the box above the name, 100 across and 72 down of the 100 by 100 of the card; the card is dropped at
   150 by 110, and what is round is described so that it is round at that size. */
import type { Figure } from '../definition';
import { architectural, arrow, box, head, line, role } from './patterns/pattern-shapes';
import { creationalOnes, structuralOnes } from './patterns/creational-and-structural';
import { behavioralOnes } from './patterns/behavioral';

const architecturalOnes: readonly Figure[] = [
  /* one that brings a part to who needs it, from outside */
  architectural(
    'dependency-injection',
    'Dependency Injection',
    'Hands an object what it needs from outside, so that it makes none of it itself.',
    [box(56, 14, 34, 46), box(64, 27, 18, 20, 'none'), box(12, 27, 18, 20, 'line'), ...arrow(32, 37, 62, 37)],
    { left: 'Service', right: 'Client', top: 'Container' },
    [role('interface', 'bottom', 24, 'The interface of the service')],
  ),
  /* a store, and the list one sees of it */
  architectural(
    'repository',
    'Repository',
    'Shows what is stored as a collection, whatever it is stored in.',
    [
      ...arrow(3, 37, 14, 37),
      box(16, 14, 30, 46),
      line(22, 26, 40, 26),
      line(22, 37, 40, 37),
      line(22, 48, 40, 48),
      line(46, 37, 62, 37),
      {
        is: 'path',
        d: 'M 62 20 L 62 54 C 62 59 90 59 90 54 L 90 20 C 90 15 62 15 62 20 Z',
        paint: 'line',
      },
    ],
    { left: 'Client', right: 'Data source', top: 'Repository interface', bottom: 'Entities' },
  ),
  /* the view, what it is bound to, and the model behind that */
  architectural(
    'mvvm',
    'Model View ViewModel',
    'Keeps what is shown apart from what it is about, bound through a view model.',
    [
      box(6, 20, 22, 34),
      line(6, 28, 28, 28),
      box(39, 20, 22, 34, 'line'),
      box(72, 20, 22, 34),
      line(28, 32, 38, 32),
      line(38, 42, 28, 42),
      head(38, 32, 0),
      head(29, 42, Math.PI),
      line(61, 37, 71, 37),
      head(71, 37, 0),
    ],
    { left: 'View', right: 'Model', top: 'View model' },
  ),
];

export const PATTERNS: readonly Figure[] = [
  ...creationalOnes,
  ...structuralOnes,
  ...behavioralOnes,
  ...architecturalOnes,
];
