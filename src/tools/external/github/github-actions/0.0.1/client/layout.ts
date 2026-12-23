/* Where everything of a workflow stands on its canvas. Nothing of it is kept in the file, which is GitHub's: the card
   of what starts the workflow is at the left, and each job is a card in the column after the last of the jobs it waits
   for, so that what runs at the same time stands under each other and time goes to the right. A card has a head and a
   row for each of its events or steps. Nothing here draws. */
import type { Point } from '../../../../../../core/client/common/tool/kit';
import type { Job, Workflow } from '../format/workflow';

/* the room around the cards, the measures of a card, and the room between two */
export const MARGIN = 40;
export const CARD = { width: 268, head: 48, row: 28, foot: 30, across: 92, down: 26 } as const;

export interface Card {
  /* the job it is of; none for the card of what starts the workflow */
  job?: Job;
  x: number;
  y: number;
  height: number;
  rows: number;
}
/* the line from one card to another: the job that waits, and the job it waits for, or none for the start */
export interface Line {
  job: string;
  need?: string;
  d: string;
}
export interface Laid {
  start: Card;
  cards: readonly Card[];
  byId: ReadonlyMap<string, Card>;
  lines: readonly Line[];
  width: number;
  height: number;
}

/** The column of each job: one after the last of the jobs it waits for, and the first where it waits for none that is
    there. Of jobs that wait for each other in a circle, the first in the file is taken as if it did not. */
export function columnsOf(workflow: Workflow): Map<string, number> {
  const columns = new Map<string, number>();
  let left = [...workflow.jobs];
  while (left.length) {
    const ready = left.filter(job =>
      job.needs.every(need => need === job.id || columns.has(need) || !workflow.byId.has(need)),
    );
    const placed = ready.length ? ready : left.slice(0, 1);
    for (const job of placed) {
      columns.set(job.id, Math.max(0, ...job.needs.map(need => (columns.get(need) ?? -1) + 1)));
    }
    left = left.filter(job => !placed.includes(job));
  }
  return columns;
}

const f = (value: number): string => value.toFixed(1);
/** The line between two points, which leaves the one and reaches the other from the side. */
export const lineBetween = (from: Point, to: Point): string => {
  const bend = Math.max(36, Math.abs(to.x - from.x) / 2);
  return `M${f(from.x)} ${f(from.y)}C${f(from.x + bend)} ${f(from.y)} ${f(to.x - bend)} ${f(to.y)} ${f(to.x)} ${f(to.y)}`;
};
/** Where the lines of a card leave it and reach it: the middle of its head, at its two sides. */
export const portOf = (card: Card): Point => ({ x: card.x + CARD.width, y: card.y + CARD.head / 2 });
export const sideOf = (card: Card): Point => ({ x: card.x, y: card.y + CARD.head / 2 });

/** The canvas of a workflow; with adds, each card that can take another row has a foot to add one by. */
export function laidOut(workflow: Workflow, adds: boolean): Laid {
  const tall = (rows: number, foot: boolean): number => CARD.head + rows * CARD.row + (foot && adds ? CARD.foot : 6);
  const start: Card = {
    x: MARGIN,
    y: MARGIN,
    rows: workflow.triggers.length,
    height: tall(workflow.triggers.length, true),
  };
  const columns = columnsOf(workflow);
  const byId = new Map<string, Card>();
  const order = workflow.jobs.map(job => job.id);
  const last = Math.max(-1, ...columns.values());
  for (let column = 0; column <= last; column++) {
    /* a job stands about as high as the jobs it waits for, and else as the file has them */
    const middle = (job: Job): number => {
      const before = job.needs.flatMap(need => byId.get(need) ?? []);
      return before.length ? before.reduce((sum, card) => sum + card.y, 0) / before.length : 0;
    };
    const jobs = workflow.jobs
      .filter(job => columns.get(job.id) === column)
      .sort((one, other) => middle(one) - middle(other) || order.indexOf(one.id) - order.indexOf(other.id));
    let y = MARGIN;
    for (const job of jobs) {
      const rows = job.uses ? 1 : job.steps.length;
      const height = tall(rows, !job.uses);
      byId.set(job.id, { job, x: MARGIN + (column + 1) * (CARD.width + CARD.across), y, rows, height });
      y += height + CARD.down;
    }
  }
  const cards = workflow.jobs.flatMap(job => byId.get(job.id) ?? []);
  const lines = cards.flatMap((card): Line[] => {
    const job = card.job as Job;
    const needs = job.needs.flatMap(need => {
      const other = byId.get(need);
      return other && need !== job.id ? [{ job: job.id, need, d: lineBetween(portOf(other), sideOf(card)) }] : [];
    });
    return needs.length ? needs : [{ job: job.id, d: lineBetween(portOf(start), sideOf(card)) }];
  });
  const all = [start, ...cards];
  return {
    start,
    cards,
    byId,
    lines,
    width: Math.max(...all.map(card => card.x + CARD.width)) + MARGIN,
    height: Math.max(...all.map(card => card.y + card.height)) + MARGIN,
  };
}

/** The job a point is on, and the place among its steps the point
    is nearest to, from 0 to after the last. */
export function placeAt(laid: Laid, point: Point): { job: Job; place: number } | undefined {
  const card = laid.cards.find(
    one =>
      point.x >= one.x &&
      point.x <= one.x + CARD.width &&
      point.y >= one.y - CARD.down / 2 &&
      point.y <= one.y + one.height + CARD.down / 2,
  );
  if (!card?.job) {
    return undefined;
  }
  const place = Math.round((point.y - card.y - CARD.head) / CARD.row);
  return { job: card.job, place: Math.max(0, Math.min(place, card.job.steps.length)) };
}
