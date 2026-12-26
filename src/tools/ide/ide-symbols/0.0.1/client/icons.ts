/* The icon set, 16px strokes. The shapes of an icon are kept as the text an SVG has, which is how the icon library of
   the storage delivers its icons too; icons.tsx draws an icon from that text. */
import { circle } from '../../../../../core/storage/text';

/* a page that needs more icons adds them with addIcons */
export const ICONS: Record<string, string> = {
  folder: '<path d="M1.5 3.5h4.5l1.5 2h7v7.5h-13z"/>',
  /* the icons of the menus' commands that no part draws otherwise (menu-icons.ts) */
  trash: '<path d="M2.500 4h11M6 4V2.500h4V4M4 4l.700 9.500h6.600L12 4M6.500 6.500v5M9.500 6.500v5"/>',
  copy: '<path d="M5.500 5.500h8v8h-8zM10.500 5.500v-3h-8v8h3"/>',
  cut: circle(4.5, 12, 2) + circle(11.5, 12, 2) + '<path d="M5.700 10.400L12 1.500M10.300 10.400L4 1.500"/>',
  'select-all': '<path d="M2.500 2.500h11v11h-11z" stroke-dasharray="2 1.500"/><path d="M5.500 8l2 2 3.500-4"/>',
  /* the one in front is drawn whole, the one behind it dashed */
  'to-front': '<path d="M5.500 5.500h8v8h-8z"/><path d="M5.500 10.500h-3v-8h8v3" stroke-dasharray="1.500 1.500"/>',
  'to-back': '<path d="M5.500 5.500h8v8h-8z" stroke-dasharray="1.500 1.500"/><path d="M5.500 10.500h-3v-8h8v3"/>',
  /* a plus and a minus either side of a slash: the polarity of a link */
  polarity: '<path d="M2.500 5h4M4.500 3v4M9.500 11h4M12.500 3.500l-9 9"/>',
  move: '<path d="M8 1.500v13M1.500 8h13M6 3.500l2-2 2 2M6 12.500l2 2 2-2M3.500 6l-2 2 2 2M12.500 6l2 2-2 2"/>',
  undo: '<path d="M3 6.500h7a3.500 3.500 0 010 7H7M3 6.500l3-3M3 6.500l3 3"/>',
  redo: '<path d="M13 6.500H6a3.500 3.500 0 000 7h3M13 6.500l-3-3M13 6.500l-3 3"/>',
  'sign-out': '<path d="M6.500 2.500h-4v11h4M10 5l3 3-3 3M13 8H6"/>',
  keyboard: '<path d="M1.500 4h13v8h-13zM4 6.500h.01M6.500 6.500h.01M9.500 6.500h.01M12 6.500h.01M4.500 9.500h7"/>',
  merge:
    circle(4.5, 3, 1.5) +
    circle(4.5, 13, 1.5) +
    circle(11.5, 13, 1.5) +
    '<path d="M4.500 4.500v7M4.500 6c0 4 7 3 7 5.500"/>',
  rebase:
    circle(4.5, 3, 1.5) +
    circle(11.5, 8, 1.5) +
    circle(11.5, 13, 1.5) +
    '<path d="M4.500 4.500V14M11.500 9.500v2M6 3c4 0 5.500 1.500 5.500 3.500"/>',
  cherry: circle(5, 11.5, 2.5) + circle(11, 11.5, 2.5) + '<path d="M5 9c0-3 2-5.500 5-7M11 9c0-3-1-5-1-7"/>',
  reset: '<path d="M3 8a5 5 0 105-5H5.500M5.500 3l2-2M5.500 3l2 2"/>',
  'full-screen': '<path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4"/>',
  left: '<path d="M13 8H3M7 4L3 8l4 4"/>',
  right: '<path d="M3 8h10M9 4l4 4-4 4"/>',
  help: circle(8, 8, 6.2) + '<path d="M6 6.200a2 2 0 113 1.700c-.700.400-1 .800-1 1.600M8 11.500h.01"/>',
  rollback: '<path d="M2.5 6h7.5a3.5 3.5 0 010 7H6M2.5 6l3-3M2.5 6l3 3"/>',
  file: '<path d="M4 1.5h5l3 3v10H4zM9 1.5v3h3"/>',
  cube: '<path d="M8 1.5l5.5 3v7L8 14.5l-5.5-3v-7zM2.5 4.5L8 7.5l5.5-3M8 7.5v7"/>',
  inbox: '<path d="M2 9l2-6h8l2 6v4H2zM2 9h3.5l1 2h3l1-2H14"/>',
  graph:
    '<path d="M5 5l2.3 5.2M11 5l-2.3 5.2M5.8 3.5h4.4"/>' +
    circle(4, 3.5, 1.8) +
    circle(12, 3.5, 1.8) +
    circle(8, 12, 1.8),
  sparkle: '<path d="M8 1.5l1.6 4.9 4.9 1.6-4.9 1.6L8 14.5 6.4 9.6 1.5 8l4.9-1.6z"/>',
  chart: '<path d="M2 14h12M4 11.5V8M8 11.5V3M12 11.5V6"/>',
  globe: circle(8, 8, 6.5) + '<path d="M1.5 8h13M8 1.5c-3 3.5-3 9.5 0 13M8 1.5c3 3.5 3 9.5 0 13"/>',
  puzzle: '<path d="M2.5 5h3a1.6 1.6 0 113 0h3v3a1.6 1.6 0 110 3v2.5h-9z"/>',
  rocket:
    '<path d="M9 2c3 0 5 2 5 5l-5.5 5-3.500-3.500zM5 8.500l-3 .5 2.500-2.500M7.500 11l-.5 3 2.500-2.500M2.500 13.500l1.500-1.500"/>' +
    circle(10.3, 5.7, 1),
  shield: '<path d="M8 1.500l5.500 2v4c0 3.500-2.500 6-5.500 7-3-1-5.500-3.500-5.500-7v-4zM5.500 8l2 2 3.500-4"/>',
  book: '<path d="M3 2.500h9.500v11H4a1 1 0 01-1-1zM3 11.500h9.500M6 5.500h4"/>',
  plug: '<path d="M6 1.500v3M10 1.500v3M4 4.500h8v3a4 4 0 01-8 0zM8 11.500v3"/>',
  flow: '<path d="M1.500 2.500h4.500v3.500H1.500zM10 10h4.500v3.500H10zM6 4.250h2.500v7.500H10"/>',
  braces:
    '<path d="M6 2c-2 0-2 1-2 2.500S4 7.500 2.500 8C4 8.500 4 9.500 4 11.500S4 14 6 14M10 2c2 0 2 1 2 2.500s0 3 1.500 3.500c-1.500.5-1.500 1.500-1.500 3.500s0 2.500-2 2.500"/>',
  list: '<path d="M2.500 4h1M6 4h8M2.500 8h1M6 8h8M2.500 12h1M6 12h8"/>',
  chip: '<path d="M4.500 4.500h7v7h-7zM6.500 1.500v3M9.500 1.500v3M6.500 11.500v3M9.500 11.500v3M1.500 6.500h3M1.500 9.500h3M11.500 6.500h3M11.500 9.500h3"/>',
  chat: '<path d="M2 3h12v8H7l-3 3v-3H2z"/>',
  bot: '<path d="M3 6h10v7H3zM8 3.800V6M6 9.500h.01M10 9.500h.01"/>' + circle(8, 2.8, 1),
  beaker: '<path d="M6 1.500h4M6.500 1.500v4L3 13.500h10L9.500 5.500v-4M5 10h6"/>',
  notebook: '<path d="M4 1.500h9v13H4zM2.500 4.500h3M2.500 8h3M2.500 11.500h3"/>',
  window: '<path d="M1.500 3h13v10h-13zM1.500 6h13M3.500 4.500h.01M5.500 4.500h.01"/>',
  palette:
    '<path d="M8 1.500a6.500 6.500 0 100 13c1 0 1.500-.6 1.500-1.300 0-1.200 1-1.700 2-1.700h1c1 0 2-1 2-3 0-4-3-7-6.500-7zM5 8h.01M6.500 5h.01M10 5h.01"/>',
  server: '<path d="M2 2.500h12V7H2zM2 9h12v4.500H2zM4.500 4.800h.01M4.500 11.300h.01"/>',
  check: '<path d="M2.500 8.500L6 12l7.500-8"/>',
  clipboard: '<path d="M4 3h8v11H4zM6 1.500h4v3H6zM6 8h4M6 11h4"/>',
  doc: '<path d="M4 1.500h5l3 3v10H4zM6 8h4M6 11h4"/>',
  code: '<path d="M5.500 4.500L2 8l3.500 3.500M10.500 4.500L14 8l-3.500 3.500"/>',
  branch:
    '<path d="M4.500 5v6M4.500 11c0-3.500 7-1.500 7-5"/>' +
    circle(4.5, 3.5, 1.5) +
    circle(4.5, 12.5, 1.5) +
    circle(11.5, 4.5, 1.5),
  link: '<path d="M6.500 9.500l3-3M7 4.500L8.500 3A2.500 2.500 0 0112 6.500L10.500 8M9 11.500L7.500 13A2.500 2.500 0 014 9.500L5.500 8"/>',
  unlink:
    '<path d="M7 4.500L8.500 3A2.500 2.500 0 0112 6.500L10.500 8M9 11.500L7.500 13A2.500 2.500 0 014 9.500L5.500 8M2 2l2 2M12 12l2 2M2.500 6h1.500M6 2.500V4"/>',
  eye: '<path d="M1.500 8S4 3.500 8 3.500 14.500 8 14.500 8 12 12.500 8 12.500 1.500 8 1.500 8z"/>' + circle(8, 8, 2),
  search: circle(7, 7, 4.5) + '<path d="M10.500 10.500l4 4"/>',
  gear:
    circle(8, 8, 1.7) +
    circle(8, 8, 4.4) +
    '<path d="M8 1.500v2M8 12.500v2M1.500 8h2M12.500 8h2M3.400 3.400l1.400 1.400M11.200 11.200l1.400 1.400M3.400 12.600l1.400-1.400M11.200 4.800l1.400-1.400"/>',
  more: '<path d="M8 3.500h.01M8 8h.01M8 12.500h.01" stroke-width="2"/>',
  /* two columns of dots: what is dragged by it moves (the handle of a cell of a notebook) */
  grip: '<path d="M6 3.500h.01M10 3.500h.01M6 8h.01M10 8h.01M6 12.500h.01M10 12.500h.01" stroke-width="2"/>',
  minus: '<path d="M3.500 8h9"/>',
  chev: '<path d="M6 3.500L10.500 8 6 12.500"/>',
  plus: '<path d="M8 3v10M3 8h10"/>',
  x: '<path d="M4 4l8 8M12 4l-8 8"/>',
  commit: circle(8, 8, 3) + '<path d="M1.500 8H5M11 8h3.500"/>',
  props:
    '<path d="M2 4.500h6.500M12 4.500h2M2 11.500h2M7.500 11.500H14"/>' +
    circle(10.3, 4.5, 1.6) +
    circle(5.7, 11.5, 1.6),
  warning: '<path d="M8 2l6.500 11.500h-13zM8 6.500V10M8 12h.01"/>',
  error: circle(8, 8, 6.2) + '<path d="M8 4.500v4M8 11h.01"/>',
  info: circle(8, 8, 6.2) + '<path d="M8 7.500v4M8 5h.01"/>',
  down: '<path d="M8 2.500v10M4 9l4 4 4-4"/>',
  up: '<path d="M8 13.500v-10M4 7l4-4 4 4"/>',
  /* the Enter key, as its key shows it: an arrow that goes down and then to the left */
  enter: '<path d="M12.500 2.500V8a1.500 1.500 0 0 1-1.500 1.500H3.500M6.500 6.500l-3 3 3 3"/>',
  /* a relation between two items of a canvas: two boxes and an arrow from one to the other */
  relation: '<path d="M1.500 2.500h5v4h-5zM9.500 9.500h5v4h-5zM4 6.500v4.500h4M6.500 9.500L8 11l-1.500 1.500"/>',
  cursor: '<path d="M3.500 2l9 5-4 1.200-1.500 4.300z"/>',
  /* the six places of a tool window, as the menu that moves one shows them: the window, with the place filled */
  'place-left-top':
    '<rect x="1.5" y="2.5" width="13" height="11" rx="1"/><rect x="3" y="4" width="3" height="4" fill="currentColor" stroke="none"/>',
  'place-left-bottom':
    '<rect x="1.5" y="2.5" width="13" height="11" rx="1"/><rect x="3" y="8" width="3" height="4" fill="currentColor" stroke="none"/>',
  'place-bottom-left':
    '<rect x="1.5" y="2.5" width="13" height="11" rx="1"/><rect x="3" y="10" width="5" height="2" fill="currentColor" stroke="none"/>',
  'place-bottom-right':
    '<rect x="1.5" y="2.5" width="13" height="11" rx="1"/><rect x="8" y="10" width="5" height="2" fill="currentColor" stroke="none"/>',
  'place-right-top':
    '<rect x="1.5" y="2.5" width="13" height="11" rx="1"/><rect x="10" y="4" width="3" height="4" fill="currentColor" stroke="none"/>',
  'place-right-bottom':
    '<rect x="1.5" y="2.5" width="13" height="11" rx="1"/><rect x="10" y="8" width="3" height="4" fill="currentColor" stroke="none"/>',
  /* the document area, where a tool window can show as a document: the window, with its middle filled */
  'place-document':
    '<rect x="1.5" y="2.5" width="13" height="11" rx="1"/><rect x="5" y="4" width="6" height="8" fill="currentColor" stroke="none"/>',
  /* "Update Project" and "Push" as a JetBrains IDE draws them: an arrow that comes in from the upper right, and one
     that goes out to it */
  update: '<path d="M12 4l-7.500 7.500M4.500 6v5.500H10"/>',
  push: '<path d="M4 12l7.500-7.500M6 4.500h5.500V10"/>',
  /* Save As: an arrow down onto a line, what is taken to the computer */
  download: '<path d="M8 2v8.500M4.500 7L8 10.500 11.500 7M2.500 13.500h11"/>',
  /* the small arrow of what opens a list under itself */
  dropdown: '<path d="M5 6.500l3 3 3-3"/>',
  fetch: '<path d="M3 7.500a5 5 0 019-2.500M12.500 2.500V5.500h-3M13 8.500a5 5 0 01-9 2.500M3.500 13.500v-3h3"/>',
  play: '<path d="M4.500 2.500l8 5.500-8 5.500z" fill="currentColor"/>',
  /* the square that stops what plays */
  stop: '<path d="M4 4h8v8H4z" fill="currentColor"/>',
  pause: '<path d="M4.500 3h2.500v10H4.500zM9 3h2.500v10H9z" fill="currentColor"/>',
  canvas: '<path d="M2 2h5v5H2zM9 9h5v5H9zM9 2h5v3H9zM2 10h5v4H2z"/>',
  edit: '<path d="M3 13l.5-3L11 2.500l2.500 2.500L6 12.500zM9.500 4l2.500 2.500"/>',
  target: circle(8, 8, 5.5) + circle(8, 8, 1.2),
  collapse: '<path d="M4 6l4-3.500L12 6M4 10l4 3.500 4-3.500"/>',
  /* every row of a tree opened, and every row closed, as a JetBrains IDE draws the two */
  shelve: '<path d="M2.500 10v3.500h11V10M8 2v7.500M5 6.500l3 3 3-3"/>',
  unshelve: '<path d="M2.500 10v3.500h11V10M8 9.500V2M5 5l3-3 3 3"/>',
  unfold: '<path d="M4 6l4-3.500L12 6M4 10l4 3.500 4-3.500"/>',
  fold: '<path d="M4 2.500L8 6l4-3.500M4 13.500L8 10l4 3.500"/>',
  motion: '<path d="M1.500 5h4M1.500 8h2.500M1.500 11h4"/><rect x="8" y="4.500" width="6" height="7" rx="1.300"/>',
  menu: '<path d="M2 4h12M2 8h12M2 12h12"/>',
  filter: '<path d="M2 3h12l-4.500 5.500V13l-3-1.500V8.500z"/>',
  tagi: '<path d="M2 2h6l6 6-6 6-6-6zM5 5h.01"/>',
  clock: circle(8, 8, 6.2) + '<path d="M8 4.500V8l2.500 1.500"/>',
  user: circle(8, 5.5, 2.8) + '<path d="M2.500 14c.5-3 2.500-4.500 5.500-4.500s5 1.500 5.500 4.500"/>',
  people:
    circle(6, 5.5, 2.4) +
    circle(11.5, 6, 2) +
    '<path d="M1.5 13.5c.4-2.6 2-4 4.5-4s4.1 1.4 4.5 4M10.5 9.6c2.2-.3 3.7.9 4 3.4"/>',
  lock: '<path d="M4 7h8v6.500H4zM5.500 7V5a2.500 2.500 0 015 0v2"/>',
  note: '<path d="M2.500 2.500h11v7l-4 4h-7zM13.500 9.500h-4v4M5 6h6M5 9h2.500"/>',
  /* two beamed notes, the family Arts (the Music Engraving Designer, etalii.adp spec 120) */
  music: '<path d="M6 12.500V3.500l7.500-2V11M6 6.500l7.500-2"/>' + circle(4.5, 12.5, 1.5) + circle(12, 11, 1.5),
  /* a ring of six atoms with a bond hanging from it, as a structural formula draws benzene with a group on it */
  molecule:
    '<path d="M7 4.500l3.500 2v4L7 12.500l-3.500-2v-4zM5 9.800V7.200M9 9.800V7.200M10.500 6.500l3-1.800V1.500"/>',
  /* a capital sigma, the sum: the family Science, the MathML Math Notation Designer (etalii.adp spec 121) */
  sigma: '<path d="M12 3.500V2.500H4l4.500 5.500L4 13.500h8v-1"/>',
  /* a bug, what Debug starts a program to find, and a hammer, what Build does: the run configurations of the title bar
     and the .NET tools */
  bug: '<path d="M5 6.500a3 3 0 016 0V10a3 3 0 01-6 0zM5 5L3.500 3.500M11 5l1.500-1.500M5 8H2M14 8h-3M5 11l-2 1.500M11 11l2 1.500M8 6.500V13"/>',
  hammer: '<path d="M9 2.500l4.500 4.500-2 2L7 4.500zM8.500 6L2.500 12l1.500 1.500L10 7.500"/>',
  /* a ribbon bookmark, the Website bookmark */
  bookmark: '<path d="M4 1.500h8v13L8 11l-4 3.500z"/>',
  /* a page with a folded corner and a marked line, the PDF document */
  pdf: '<path d="M3.500 1.500h6l3.500 3.500v9.500H3.500zM9.500 1.500V5H13M5.500 12h5.500M5.500 7.300h5.500v2H5.500z"/>',
  /* a framed picture of hills and a sun, the Image */
  image: '<path d="M2 3h12v10H2zM2 11l3.500-3.500 3 3 2-2L14 12M10.500 6.500a.8.8 0 100-1.600.8.8 0 000 1.600z"/>',
  /* turning a picture a quarter to the left and to the right, mirroring it across and up and down, and cropping it */
  'turn-left': '<path d="M3 2.500v3.500h3.500M3.300 6A5.500 5.500 0 112.600 9.500"/>',
  'turn-right': '<path d="M13 2.500v3.500H9.500M12.700 6A5.500 5.500 0 1013.400 9.500"/>',
  mirror: '<path d="M8 2v12M6 4.500L2 12h4zM10 4.500l4 7.500h-4z"/>',
  'mirror-down': '<path d="M2 8h12M4.500 6L12 2v4zM4.500 10l7.500 4v-4z"/>',
  crop: '<path d="M4.500 1.500v10h10M1.500 4.500h10v10"/>',
  /* the outlines drawn on a picture */
  'shape-box': '<path d="M2.500 4h11v8h-11z"/>',
  'shape-oval': '<path d="M8 3.500c3.300 0 6 2 6 4.500s-2.700 4.500-6 4.500S2 10.500 2 8s2.700-4.500 6-4.500z"/>',
  'shape-arrow': '<path d="M3 13L13 3M7 3h6v6"/>',
  /* a circling arrow: load again, the Website bookmark's Reload */
  reload: '<path d="M13 8a5 5 0 11-1.500-3.600M13 2v3h-3"/>',
  /* a box with an arrow leaving it at its top right: open outside Plicea, the Website bookmark's Open in Browser */
  external: '<path d="M7 3H3v10h10V9M9.500 2.500h4v4M13.500 2.500L7.500 8.500"/>',
  /* the Console tool window, and what it does with an output: keep its tab, break long lines, go to the last one, and
     show it in a pane of its own at the right */
  terminal: '<path d="M1.500 2.500h13v11h-13zM4 6l2.500 2L4 10M8 10.500h4"/>',
  pin: '<path d="M5.500 2h5M6.500 2v4.500L4 9.500h8L9.500 6.500V2M8 9.500V14"/>',
  wrap: '<path d="M2 3.500h12M2 8h9.500a2.250 2.250 0 010 4.500H8M9.700 10.500l-2 2 2 2M2 12.500h3"/>',
  'scroll-end': '<path d="M8 2v8.500M4.500 7L8 10.500 11.500 7M2.500 13.500h11"/>',
  split: '<path d="M1.500 3h13v10h-13zM8 3v10M10 8h3M11.500 6.500L13 8l-1.500 1.500"/>',
  toolbox: '<path d="M1.500 5.500h13v8h-13zM5.500 5.500v-3h5v3M1.500 9h13M8 8v2"/>',
  checkbox: '<path d="M2.500 2.500h11v11h-11zM5 8l2.200 2.200L11 5.800"/>',
  indent: '<path d="M2 3.500h12M7 6.500h7M7 9.500h7M2 12.500h12M2 6.300l2.500 1.700L2 9.700"/>',
  diff: '<path d="M2.500 5.500h9M9 3l2.500 2.500L9 8M13.500 10.500h-9M7 8l-2.500 2.500L7 13"/>',
  /* the ways a document shows that had no icon: a grid, fields under each other, a page with a ruler, and two lines
     that become one */
  table: '<path d="M2 3h12v10H2zM2 6.500h12M2 9.750h12M6 3v10M10 3v10"/>',
  form: '<path d="M2 3h4M2 8h4M2 13h4M8 1.500h6v3H8zM8 6.500h6v3H8zM8 11.500h6v3H8z"/>',
  designer:
    '<path d="M4.500 4.500h10v10h-10zM1.500 1.500h13M1.500 1.500v13M4.500 1.500v1.500M8 1.500v1.500M11.500 1.500v1.500M1.500 4.500h1.500M1.500 8h1.500M1.500 11.500h1.500M7 7.500h5M7 10h3"/>',
  resolve: '<path d="M2 3.500h3.500l2.500 4.500 2.500-4.500H14M8 8v5.500M5.500 11l2.500 2.500 2.500-2.500"/>',
  outdent: '<path d="M2 3.500h12M7 6.500h7M7 9.500h7M2 12.500h12M4.500 6.300L2 8l2.500 1.700"/>',
  /* what a drawing is drawn with */
  pen: '<path d="M8 1.500l3 5.500-1.500 5h-3L5 7zM8 7v2.500M5.500 14.500h5"/>',
  pencil: '<path d="M3 13l.5-3L11 2.500l2.500 2.500L6 12.500zM9.500 4l2.500 2.500M3.500 10l2.500 2.500"/>',
  /* a way to put something right, as the bulb of a JetBrains IDE */
  bulb: '<path d="M5.500 10.500a4.500 4.500 0 115 0V12h-5zM6 14h4"/>',
  marker: '<path d="M10 1.500l4.500 4.500-6 6H5l-1.500 1.500-1-1L4 11V7.500zM7 4.500L11.500 9"/>',
  highlighter: '<path d="M10.500 1.500l4 4-5.500 5.500-4-4zM5 7l-1.500 3.500 2 2L9 11M2 14.500h12"/>',
  /* the two erasers: one that takes a stroke, and one that takes what is under its circle */
  eraser: '<path d="M9 2.500l4.500 4.500-5.500 5.500H4.500l-2-2zM5.500 6l4.500 4.500M8 12.500h5.500"/>',
  'eraser-area':
    '<path d="M8 2.500a5.500 5.500 0 015.500 5.500M13 10.500a5.500 5.500 0 01-2.500 2.400M8 13.500a5.500 5.500 0 01-5.500-5.500M3 5.500a5.500 5.500 0 012.500-2.400M6 10l4-4"/>',
  /* a label and a memo of a drawing */
  'text-label': '<path d="M3.500 5V3h9v2M8 3v10M6 13h4"/>',
  'text-memo': '<path d="M2.500 3h11v10h-11zM5 6h6M5 8.500h6M5 11h3.500"/>',
  /* the four routes of a connection line */
  'line-straight': '<path d="M2.500 13.500l11-11M9.500 2.500h4v4"/>',
  'line-curve': '<path d="M2.500 13.500C2.500 6 13.500 10 13.500 2.500"/>',
  'line-angled': '<path d="M2.500 13.500H8V2.500h5.500"/>',
  'line-rounded': '<path d="M2.500 13.500H6a2 2 0 002-2v-7a2 2 0 012-2h3.500"/>',
};

export const addIcons = (more: Record<string, string>): void => {
  Object.assign(ICONS, more);
};
