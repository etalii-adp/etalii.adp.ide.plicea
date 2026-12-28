/* The patterns of how objects work together. */
import type { Figure } from '../../definition';
import { arrow, behavioral, box, dot, head, line, path, role } from './pattern-shapes';

export const behavioralOnes: readonly Figure[] = [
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
];
