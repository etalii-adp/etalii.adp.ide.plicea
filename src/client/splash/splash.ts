/* The start page: the point cloud, the three stages of its story, and the way in. */
import { h } from 'preact';
import { $, $$, draw } from '../common/dom';
import { pageReady } from '../common/nav';
import { startPage } from '../common/page';
import { makeCloud, type Rgb } from './cloud';
import { shapeHandshake, shapeSilos, shapeStructure, type Stroke } from './shapes';
import { Ways } from './splash.tsx';

startPage();

/* a stage: its button, the colour of its picture, the picture, its line, and what is told while it shows */
const STAGES: [name: string, colour: string, picture: Stroke[], line: string, story: string][] = [
  [
    'Chaos',
    '--muted',
    shapeSilos(),
    'Huge, scattered, and growing faster than anyone can read.',
    'A solution’s knowledge lives in many places at once: documents and wikis, diagrams and tickets, spreadsheets, repositories, and the memories of the people who built it. Each tool keeps its own copy in its own format, each team guards its own silo, and every new system adds another. Nobody sees the whole, so every question starts with a search and ends with a guess.',
  ],
  [
    'Structure',
    '--blue',
    shapeStructure(),
    'One model, consistent everywhere.',
    'Plicea gathers all of it into one hierarchy that everyone works in. Requirements, designs, decisions, code and knowledge each have their place, described in the same consistent form, and a change is made once and seen everywhere it matters. People read it through the views that suit their question; agents and software read the very same structure as text.',
  ],
  [
    'Insight',
    '--green',
    shapeHandshake(),
    'See what was hidden, and where it can go.',
    'With the context unfolded, connections appear that no single tool could show: what depends on what, what is missing, and what the next change will touch. Teams stop reconstructing the past and start deciding about the future, with people and AI reasoning over the same picture. Plicea turns the solution you have into a clear view of where it can go next.',
  ],
];
/* a stage stays long enough to read what is told with it */
const HOLD = 9000;

/* the cloud takes its colours from the theme, so it follows dark and light */
const rgbOf = (name: string): Rgb => {
  const h = getComputedStyle(document.documentElement).getPropertyValue(name).trim().replace('#', '');
  return h.length === 3
    ? [...h].map(character => parseInt(character + character, 16))
    : [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
};
const cloud = makeCloud(
  $<HTMLCanvasElement>('#cloud'),
  STAGES.map(stage => stage[2]),
  () => ({ views: STAGES.map(stage => rgbOf(stage[1])), accent: rgbOf('--blue') }),
  HOLD,
);

const pick = $('#sp-pick');
/* each stage's line and story, all in the page and only the current one shown */
const texts = (box: HTMLElement, at: 3 | 4): HTMLElement[] =>
  STAGES.map(stage => {
    const p = document.createElement('p');
    p.textContent = stage[at];
    box.append(p);
    return p;
  });
const lines = texts($('#sp-line'), 3);
const stories = texts($('#sp-story'), 4);
const ways = (shown: number): void =>
  draw(pick, h(Ways, { names: STAGES.map(stage => stage[0]), shown, choose: i => cloud.show(i, true) }));
const tell = (i: number): void => {
  ways(i);
  for (const list of [lines, stories]) list.forEach((p, j) => p.classList.toggle('shown', i === j));
};
tell(0);
cloud.onturn = tell;

/* one bar per stage: full for the stages that were shown, filling for the one in front */
const bars = $$<HTMLElement>('#sp-bars i');
const fill = (): void => {
  bars.forEach((bar, i) => {
    bar.style.transform = `scaleX(${i < cloud.index ? 1 : i === cloud.index ? cloud.progress : 0})`;
  });
  requestAnimationFrame(fill);
};
requestAnimationFrame(fill);

const turn = () => cloud.show((cloud.index + 1) % STAGES.length, true);
$('#cloud').onclick = turn;
addEventListener('keydown', event => {
  if (event.key === 'ArrowRight') turn();
  if (event.key === 'ArrowLeft') cloud.show((cloud.index + STAGES.length - 1) % STAGES.length, true);
});

pageReady();
