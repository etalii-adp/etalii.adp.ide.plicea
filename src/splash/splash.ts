/* The start page: the point cloud, the names of its four pictures, and the way in. */
import { h } from 'preact';
import { $, draw } from '../common/dom';
import { pageReady } from '../common/nav';
import { startPage } from '../common/page';
import { makeCloud, type Rgb } from './cloud';
import { shapeDiagram, shapeHierarchy, shapeKnowledge, shapeText, type Stroke } from './shapes';
import { Ways } from './splash.tsx';

startPage();

const SEEN: [name: string, line: string, picture: Stroke[]][] = [
  ['Text', 'Written down, line by line.', shapeText()],
  ['Diagram', 'Drawn, as parts and the flows between them.', shapeDiagram()],
  ['Hierarchy', 'Organised, from the whole down to the detail.', shapeHierarchy()],
  ['Knowledge', 'Connected, so people and AI can reason over it.', shapeKnowledge()],
];

/* the cloud takes its colours from the theme, so it follows dark and light */
const rgbOf = (name: string): Rgb => {
  const h = getComputedStyle(document.documentElement).getPropertyValue(name).trim().replace('#', '');
  return h.length === 3
    ? [...h].map(character => parseInt(character + character, 16))
    : [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
};
const cloud = makeCloud(
  $<HTMLCanvasElement>('#cloud'),
  SEEN.map(way => way[2]),
  () => ({ views: ['--fg', '--blue', '--green', '--purple'].map(rgbOf), accent: rgbOf('--mark') }),
);

const pick = $('#sp-pick');
const line = $('#sp-line');
const ways = (shown: number): void =>
  draw(pick, h(Ways, { names: SEEN.map(way => way[0]), shown, choose: i => cloud.show(i, true) }));
ways(0);
cloud.onturn = i => {
  ways(i);
  line.classList.add('out');
  setTimeout(() => {
    line.textContent = SEEN[i][1];
    line.classList.remove('out');
  }, 260);
};
line.textContent = SEEN[0][1];
const turn = () => cloud.show((cloud.index + 1) % SEEN.length, true);
$('#cloud').onclick = turn;
addEventListener('keydown', event => {
  if (event.key === 'ArrowRight') turn();
  if (event.key === 'ArrowLeft') cloud.show((cloud.index + SEEN.length - 1) % SEEN.length, true);
});

pageReady();
