/* The start page: the point cloud, the three stages of its story, and the way in. */
import { h } from 'preact';
import { $, $$, draw } from '../portal/dom';
import { pageReady } from '../portal/nav';
import { startPage } from '../portal/page';
import { pictureCloud } from '../portal/pictures/pictures';
import { Ways } from './splash.tsx';

/* a stage: its button, its line, and what is told while its picture shows (pictures.ts, in the same order) */
const STAGES: Array<[name: string, line: string, story: string]> = [
  [
    'Chaos',
    'Huge, scattered, and growing faster than anyone can read.',
    'A solution’s knowledge lives in many places at once: documents and wikis, diagrams and tickets, spreadsheets, repositories, and the memories of the people who built it. Each tool keeps its own copy in its own format, each team guards its own silo, and every new system adds another. Nobody sees the whole, so every question starts with a search and ends with a guess.',
  ],
  [
    'Structure',
    'One model, consistent everywhere.',
    'Plicea gathers all of it into one hierarchy that everyone works in. Requirements, designs, decisions, code and knowledge each have their place, described in the same consistent form, and a change is made once and seen everywhere it matters. People read it through the views that suit their question; agents and software read the very same structure as text.',
  ],
  [
    'Insight',
    'See what was hidden, and where it can go.',
    'With the context unfolded, connections appear that no single tool could show: what depends on what, what is missing, and what the next change will touch. Teams stop reconstructing the past and start deciding about the future, with people and AI reasoning over the same picture. Plicea turns the solution you have into a clear view of where it can go next.',
  ],
];
/* a stage stays long enough to read what is told with it */
const HOLD = 9000;

/* each stage's line and story, all in the page and only the current one shown */
const texts = (box: HTMLElement, at: 1 | 2): HTMLElement[] =>
  STAGES.map(stage => {
    const p = document.createElement('p');
    p.textContent = stage[at];
    box.append(p);
    return p;
  });

function start(): void {
  startPage();
  const cloud = pictureCloud($<HTMLCanvasElement>('#cloud'), HOLD);

  const pick = $('#sp-pick');
  const lines = texts($('#sp-line'), 1);
  const stories = texts($('#sp-story'), 2);
  const ways = (shown: number): void => {
    draw(
      pick,
      h(Ways, {
        names: STAGES.map(stage => stage[0]),
        shown,
        choose: i => {
          cloud.show(i, true);
        },
      }),
    );
  };
  const tell = (i: number): void => {
    ways(i);
    for (const list of [lines, stories]) {
      list.forEach((p, j) => p.classList.toggle('shown', i === j));
    }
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

  const turn = () => {
    cloud.show((cloud.index + 1) % STAGES.length, true);
  };
  $('#cloud').onclick = turn;
  addEventListener('keydown', event => {
    if (event.key === 'ArrowRight') {
      turn();
    }
    if (event.key === 'ArrowLeft') {
      cloud.show((cloud.index + STAGES.length - 1) % STAGES.length, true);
    }
  });

  pageReady();
}

start();
