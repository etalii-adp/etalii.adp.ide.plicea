/* The patterns of making objects and of putting them together. */
import type { Figure } from '../../definition';
import { arrow, box, creational, dot, head, line, path, role, structural } from './pattern-shapes';

export const creationalOnes: readonly Figure[] = [
  /* one factory, and two families of the same two products */
  creational(
    'abstract-factory',
    'Abstract Factory',
    'Makes families of products that belong together, without naming their classes.',
    [
      box(8, 27, 24, 20),
      ...arrow(32, 32, 52, 20),
      ...arrow(32, 42, 52, 54),
      box(56, 12, 12, 16),
      dot(84, 20, 6),
      box(56, 46, 12, 16, 'line'),
      dot(84, 54, 6, 'line'),
    ],
    { left: 'Client', top: 'Abstract factory' },
    [
      role('family-1', 'right', 20, 'Products of the first family'),
      role('family-2', 'right', 68, 'Products of the second family'),
    ],
  ),
  /* a director that has the parts put on each other */
  creational(
    'builder',
    'Builder',
    'Makes a complex object step by step, so that the same steps can make different ones.',
    [
      dot(16, 36, 7),
      ...arrow(24, 36, 44, 36),
      box(50, 48, 40, 14),
      box(50, 31, 40, 14),
      box(50, 14, 19, 14),
      line(74, 21, 86, 21),
      line(80, 13, 80, 29),
    ],
    { left: 'Director', top: 'Builder', right: 'Product' },
  ),
  /* a creator whose method makes what a subclass decides */
  creational(
    'factory-method',
    'Factory Method',
    'Leaves it to a subclass which class of object a method makes.',
    [
      box(10, 14, 34, 44),
      line(10, 28, 44, 28),
      line(16, 38, 32, 38),
      dot(37, 48, 3, 'line'),
      ...arrow(41, 48, 64, 48),
      box(68, 36, 22, 24),
    ],
    { left: 'Creator', right: 'Product', top: 'Base creator', bottom: 'Concrete creators' },
  ),
  /* the same thing twice, the second made from the first */
  creational(
    'prototype',
    'Prototype',
    'Makes a new object by copying one that is there.',
    [
      box(12, 18, 28, 36),
      dot(26, 36, 6, 'line'),
      ...arrow(42, 36, 58, 36),
      box(60, 18, 28, 36, 'none'),
      dot(74, 36, 6, 'none'),
    ],
    { left: 'Prototype', right: 'Clones', top: 'Client' },
  ),
  /* the one instance, which holds and hands out itself */
  creational(
    'singleton',
    'Singleton',
    'Has one instance only, which everyone reaches at one place.',
    [
      dot(50, 40, 19),
      dot(50, 40, 12, 'none'),
      line(50, 32, 50, 48),
      line(46, 36, 50, 32),
      path('M 62 20 C 80 2 92 30 72 34'),
      head(70, 35, 2.8),
    ],
    { left: 'Client', right: 'Client', top: 'Instance' },
  ),
];

export const structuralOnes: readonly Figure[] = [
  /* a round plug, a square socket and what fits both */
  structural(
    'adapter',
    'Adapter',
    'Gives a class the interface its client expects.',
    [
      { is: 'polygon', points: [8, 16, 30, 16, 30, 28, 38, 28, 38, 44, 30, 44, 30, 56, 8, 56] },
      {
        is: 'path',
        d: 'M 42 16 L 64 16 L 64 26 A 7 10 0 0 0 64 46 L 64 56 L 42 56 L 42 46 L 50 46 L 50 26 L 42 26 Z',
        paint: 'line',
      },
      { is: 'path', d: 'M 74 16 L 92 16 L 92 56 L 74 56 L 74 46 A 7 10 0 0 1 74 26 Z' },
    ],
    { left: 'Target', right: 'Adaptee', top: 'Client', bottom: 'Adapter' },
  ),
  /* two sides that change apart, and the bridge between them */
  structural(
    'bridge',
    'Bridge',
    'Keeps an abstraction and its implementation apart, so that each can change alone.',
    [
      box(8, 20, 18, 40),
      box(74, 20, 18, 40),
      line(26, 30, 74, 30),
      path('M 26 52 Q 50 22 74 52'),
      line(38, 30, 38, 41),
      line(50, 30, 50, 37),
      line(62, 30, 62, 41),
    ],
    { left: 'Abstraction', right: 'Implementation' },
    [
      role('refined-abstraction', 'left', 80, 'Refined abstractions'),
      role('concrete-implementation', 'right', 80, 'Concrete implementations'),
    ],
  ),
  /* a tree of which a branch is used as a leaf is */
  structural(
    'composite',
    'Composite',
    'Makes a tree of objects in which one object and a group of them are used alike.',
    [
      line(50, 20, 24, 34),
      line(50, 20, 74, 34),
      line(74, 42, 60, 54),
      line(74, 42, 88, 54),
      box(41, 8, 18, 14),
      dot(24, 39, 5.5),
      box(65, 31, 18, 14),
      dot(60, 59, 5.5),
      dot(88, 59, 5.5),
    ],
    { top: 'Component', left: 'Leaf', right: 'Composite', bottom: 'Children' },
  ),
  /* one box in the next, each with something more */
  structural(
    'decorator',
    'Decorator',
    'Adds to what an object does by wrapping it in others with the same interface.',
    [box(16, 8, 68, 58), box(26, 17, 48, 40), box(37, 27, 26, 20, 'line')],
    { left: 'Client', top: 'Component', right: 'Decorators', bottom: 'Wrapped component' },
  ),
  /* one front, and all that is behind it */
  structural(
    'facade',
    'Facade',
    'Gives a whole subsystem one simple face.',
    [
      { is: 'polygon', points: [22, 20, 34, 8, 46, 20] },
      { is: 'rect', x: 24, y: 20, width: 20, height: 44 },
      { is: 'rect', x: 31, y: 48, width: 6, height: 16, paint: 'line' },
      line(44, 36, 62, 18),
      line(44, 40, 76, 38),
      line(44, 44, 62, 58),
      box(62, 10, 14, 14),
      box(78, 31, 14, 14),
      box(62, 51, 14, 14),
      ...arrow(6, 40, 21, 40),
    ],
    { left: 'Client', top: 'Facade' },
    [
      role('subsystem-1', 'right', 17, 'A class of the subsystem'),
      role('subsystem-2', 'right', 38, 'A class of the subsystem'),
      role('subsystem-3', 'right', 62, 'A class of the subsystem'),
    ],
  ),
  /* many that are each little, and the one they share */
  structural(
    'flyweight',
    'Flyweight',
    'Shares what many objects have in common, so that each of them stays small.',
    [
      ...[14, 28, 42, 56].flatMap(y => [line(20, y + 1, 64, 36), dot(16, y + 1, 3.5)]),
      ...[21, 35, 49].flatMap(y => [line(34, y + 1, 64, 36), dot(32, y + 1, 3.5)]),
      dot(74, 36, 13, 'line'),
    ],
    { left: 'Contexts', right: 'Shared state', top: 'Factory' },
  ),
  /* one that stands before the real one, and looks like it */
  structural(
    'proxy',
    'Proxy',
    'Stands in for an object and decides about access to it.',
    [
      ...arrow(4, 36, 22, 36),
      box(24, 16, 24, 40, 'none'),
      line(30, 16, 24, 26),
      line(40, 16, 24, 42),
      line(48, 20, 26, 56),
      line(48, 36, 36, 56),
      ...arrow(48, 36, 64, 36),
      box(66, 16, 24, 40, 'line'),
    ],
    { left: 'Client', right: 'Real subject', top: 'Subject', bottom: 'Proxy' },
  ),
];
