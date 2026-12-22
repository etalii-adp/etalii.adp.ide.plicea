/* The design patterns as figures: those of the Gang of Four, by their three families, and three every .NET solution
   knows. Each is a card with a drawing of how the pattern works over its name, and has its anchors where the parts of
   the drawing reach the edge of the card, so that an arrow says which role a type has: an observer is linked to one of
   the three ends of Observer, its subject to the other side. Every one has the four sides as well.

   A drawing is in the box above the name, 100 across and 72 down of the 100 by 100 of the card; the card is dropped at
   150 by 110, and what is round is described so that it is round at that size. */
import type { Form, Side } from '../../../../adp-users/knowledge-scribbles/0.0.1/public';
import type { Figure, FigureAnchor } from './definition';

const SIZE = { width: 150, height: 110 } as const;
/* how much more a length takes down than across, for the same length on the card as it is dropped */
const DOWN = SIZE.width / SIZE.height;

const box = (x: number, y: number, width: number, height: number, paint: 'fill' | 'line' | 'none' = 'fill'): Form => ({
  is: 'rect',
  x,
  y,
  width,
  height,
  round: 0.12,
  paint,
});
const dot = (cx: number, cy: number, r: number, paint: 'fill' | 'line' | 'none' = 'fill'): Form => ({
  is: 'ellipse',
  cx,
  cy,
  rx: r,
  ry: r * DOWN,
  paint,
});
const line = (x1: number, y1: number, x2: number, y2: number): Form => ({ is: 'line', x1, y1, x2, y2 });
const path = (d: string): Form => ({ is: 'path', d, paint: 'none' });
/* the head of an arrow at a place, turned the way the arrow goes */
function head(x: number, y: number, angle: number): Form {
  const at = (turn: number, far: number): number[] => [
    Math.round((x + far * Math.cos(angle + turn)) * 100) / 100,
    Math.round((y + far * Math.sin(angle + turn) * DOWN) * 100) / 100,
  ];
  return { is: 'polygon', points: [x, y, ...at(Math.PI - 0.45, 5), ...at(Math.PI + 0.45, 5)], paint: 'line' };
}
const arrow = (x1: number, y1: number, x2: number, y2: number): Form[] => [
  line(x1, y1, x2, y2),
  head(x2, y2, Math.atan2((y2 - y1) / DOWN, x2 - x1)),
];

/* an anchor at a place of the edge, in hundredths of the card */
const role = (id: string, leaves: Side, along: number, means: string): FigureAnchor => ({
  id,
  leaves,
  x: leaves === 'left' ? 0 : leaves === 'right' ? 1 : along / 100,
  y: leaves === 'top' ? 0 : leaves === 'bottom' ? 1 : along / 100,
  means,
});
/* the four sides, each with what an arrow there means where the pattern says so */
type Sides = Partial<Record<Side, string>>;
const sided = (means: Sides, others: readonly FigureAnchor[]): FigureAnchor[] => [
  ...(
    [
      ['top', 0.5, 0],
      ['right', 1, 0.5],
      ['bottom', 0.5, 1],
      ['left', 0, 0.5],
    ] as const
  ).map(([side, x, y]) => ({ id: side, x, y, leaves: side, ...(means[side] ? { means: means[side] } : {}) })),
  ...others,
];

const pattern =
  (family: string) =>
  (
    id: string,
    name: string,
    about: string,
    forms: readonly Form[],
    sides: Sides,
    roles: readonly FigureAnchor[] = [],
  ): Figure => ({
    id,
    name,
    about,
    group: 'pattern',
    family,
    ...SIZE,
    forms: [{ is: 'rect', x: 0, y: 0, width: 100, height: 100, round: 0.08 }, ...forms],
    anchors: sided(sides, roles),
    text: { x: 0.04, y: 0.74, width: 0.92, height: 0.24 },
  });

const creational = pattern('Creational');
const structural = pattern('Structural');
const behavioral = pattern('Behavioral');
const architectural = pattern('Architectural');

export const PATTERNS: readonly Figure[] = [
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
  /* a request that is handed on until one takes it */
  behavioral(
    'chain-of-responsibility',
    'Chain of Responsibility',
    'Hands a request on along a row of handlers until one takes it.',
    [
      ...arrow(3, 36, 13, 36),
      dot(21, 36, 7),
      ...arrow(28, 36, 42, 36),
      dot(50, 36, 7),
      ...arrow(57, 36, 71, 36),
      dot(79, 36, 7, 'line'),
      line(86, 36, 97, 36),
    ],
    { left: 'Request', right: 'Next handler', top: 'Handler' },
    [
      role('handler-1', 'bottom', 20, 'The first handler'),
      role('handler-2', 'bottom', 35, 'The second handler'),
      role('handler-3', 'bottom', 80, 'The last handler'),
    ],
  ),
  /* a button that carries what is to be done to who does it */
  behavioral(
    'command',
    'Command',
    'Makes a request an object, which can be kept, queued and undone.',
    [
      ...arrow(4, 36, 24, 36),
      box(26, 14, 44, 44),
      { is: 'polygon', points: [40, 24, 60, 36, 40, 48], paint: 'line' },
      ...arrow(70, 36, 92, 36),
    ],
    { left: 'Invoker', right: 'Receiver', top: 'Command', bottom: 'Concrete commands' },
  ),
  /* the tree of an expression: an operator over its two operands */
  behavioral(
    'interpreter',
    'Interpreter',
    'Reads sentences of a small language by a tree of their grammar.',
    [
      line(50, 18, 28, 48),
      line(50, 18, 72, 48),
      dot(50, 18, 9),
      line(46, 18, 54, 18),
      line(50, 12.5, 50, 23.5),
      box(18, 46, 20, 18),
      path('M 25 51 L 31 59 M 31 51 L 25 59'),
      box(62, 46, 20, 18),
      path('M 69 51 L 72 55 L 75 51 M 72 55 L 72 59'),
    ],
    { left: 'Context', right: 'Client', top: 'Expression' },
    [
      role('terminal', 'bottom', 28, 'Terminal expressions'),
      role('nonterminal', 'bottom', 72, 'Nonterminal expressions'),
    ],
  ),
  /* a row, and what hops along it */
  behavioral(
    'iterator',
    'Iterator',
    'Goes along the elements of a collection without showing how it keeps them.',
    [
      ...[8, 30, 52, 74].map((x, at) => box(x, 40, 18, 22, at === 1 ? 'line' : 'fill')),
      path('M 17 34 Q 28 8 38 32'),
      head(39, 35, 1.2),
      path('M 40 34 Q 51 8 60 32'),
      head(61, 35, 1.2),
    ],
    { left: 'Aggregate', right: 'Elements', top: 'Iterator' },
  ),
  /* one in the middle all others speak through */
  behavioral(
    'mediator',
    'Mediator',
    'Lets objects work together through one in the middle, so that none knows another.',
    [
      line(50, 36, 20, 16),
      line(50, 36, 80, 16),
      line(50, 36, 20, 57),
      line(50, 36, 80, 57),
      dot(50, 36, 10, 'line'),
      dot(20, 16, 6),
      dot(80, 16, 6),
      dot(20, 57, 6),
      dot(80, 57, 6),
    ],
    { top: 'Mediator' },
    [
      role('colleague-1', 'left', 16, 'A colleague'),
      role('colleague-2', 'right', 16, 'A colleague'),
      role('colleague-3', 'left', 68, 'A colleague'),
      role('colleague-4', 'right', 68, 'A colleague'),
    ],
  ),
  /* a state that is put away, and the way back to it */
  behavioral(
    'memento',
    'Memento',
    'Keeps the state of an object outside it, to bring it back later.',
    [
      box(10, 22, 26, 30),
      box(62, 14, 28, 46),
      line(62, 26, 90, 26),
      line(68, 36, 84, 36),
      line(68, 46, 84, 46),
      path('M 36 28 Q 49 14 59 26'),
      head(61, 29, 0.8),
      path('M 62 50 Q 49 64 39 50'),
      head(37, 47, 3.9),
    ],
    { left: 'Originator', right: 'Caretaker', top: 'Memento' },
  ),
  /* one that changes, and the three that hear of it */
  behavioral(
    'observer',
    'Observer',
    'Tells everyone who asked for it when an object changes.',
    [
      dot(22, 38, 11, 'line'),
      path('M 36 26 Q 42 38 36 50'),
      ...arrow(42, 32, 74, 17),
      ...arrow(44, 38, 74, 38),
      ...arrow(42, 44, 74, 60),
      dot(82, 15, 5.5),
      dot(82, 38, 5.5),
      dot(82, 61, 5.5),
    ],
    { left: 'Subject', top: 'Observer interface' },
    [
      role('observer-1', 'right', 15, 'An observer'),
      role('observer-2', 'right', 38, 'An observer'),
      role('observer-3', 'right', 61, 'An observer'),
    ],
  ),
  /* the states one goes through, one of them now */
  behavioral(
    'state',
    'State',
    'Lets an object do something else when its state is another.',
    [
      dot(50, 16, 7, 'line'),
      dot(24, 54, 7),
      dot(76, 54, 7),
      path('M 58 18 Q 73 24 76 42'),
      head(76.5, 45, 1.5),
      ...arrow(68, 56, 33, 56),
      path('M 24 44 Q 27 24 40 18'),
      head(43, 17, -0.3),
    ],
    { left: 'Context', top: 'State' },
    [
      role('state-1', 'bottom', 24, 'A concrete state'),
      role('state-2', 'bottom', 76, 'A concrete state'),
      role('state-3', 'right', 24, 'A concrete state'),
    ],
  ),
  /* one place, and three ways to fill it */
  behavioral(
    'strategy',
    'Strategy',
    'Makes several ways to do one thing interchangeable.',
    [
      box(8, 22, 26, 32),
      dot(34, 38, 3.5, 'line'),
      line(37, 38, 60, 38),
      path('M 48 38 L 48 16 L 60 16 M 48 38 L 48 60 L 60 60'),
      box(62, 9, 26, 14),
      box(62, 31, 26, 14, 'line'),
      box(62, 53, 26, 14),
    ],
    { left: 'Context', top: 'Strategy interface' },
    [
      role('strategy-1', 'right', 16, 'A strategy'),
      role('strategy-2', 'right', 38, 'A strategy'),
      role('strategy-3', 'right', 60, 'A strategy'),
    ],
  ),
  /* steps that are given, and one that is left open */
  behavioral(
    'template-method',
    'Template Method',
    'Fixes the steps of an algorithm, and leaves some of them to subclasses.',
    [
      box(26, 6, 48, 13, 'line'),
      ...arrow(50, 19, 50, 28),
      box(26, 28, 48, 13, 'none'),
      line(33, 34.5, 39, 34.5),
      line(47, 34.5, 53, 34.5),
      line(61, 34.5, 67, 34.5),
      ...arrow(50, 41, 50, 50),
      box(26, 50, 48, 13, 'line'),
    ],
    { top: 'Abstract class', bottom: 'Concrete classes', left: 'Client', right: 'Open step' },
  ),
  /* one that comes by at each of different things */
  behavioral(
    'visitor',
    'Visitor',
    'Adds an operation to a set of classes without changing them.',
    [
      dot(12, 22, 6, 'line'),
      path('M 19 22 Q 28 16 31 32'),
      head(31.5, 36, 1.5),
      path('M 36 38 Q 48 10 56 32'),
      head(57, 36, 1.3),
      path('M 61 38 Q 74 10 82 32'),
      head(83, 36, 1.3),
      box(24, 42, 15, 20),
      dot(57, 52, 7.5),
      { is: 'polygon', points: [83, 40, 93, 63, 73, 63] },
    ],
    { left: 'Visitor', top: 'Concrete visitors', right: 'Object structure' },
    [role('element-1', 'bottom', 24, 'An element'), role('element-2', 'bottom', 75, 'An element')],
  ),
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
