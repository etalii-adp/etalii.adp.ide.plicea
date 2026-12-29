/* The figures of a run: what is made of what the watcher saw, over the rounds, and how it is written down. */

/** the value below which a share of the values lies; 0 for none */
export function share(values, part) {
  const sorted = [...values].sort((one, other) => one - other);
  return sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * part) - 1)] : 0;
}
export const median = values => share(values, 0.5);
const sum = values => values.reduce((all, one) => all + one, 0);

/* What a person starts to notice, in milliseconds: an answer to a key or a press after a tenth of a second, a drag whose
   frames come slower than twenty in a second, and a wait of a second (Nielsen; RAIL). */
export const LIMITS = { answer: 100, frame: 50, wait: 1000 };

/* a click is over after a few frames, of which the slowest twentieth says nothing the longest does not */
const MANY = 30;

/** the figures of one step in one round, from what the watcher saw; what it saw nothing of is left out */
export const figuresOf = ({ inputs, frames, long }, wait) => ({
  ...(wait === undefined ? {} : { wait }),
  ...(inputs.length ? { answer: share(inputs, 0.95) } : {}),
  ...(frames.length >= MANY ? { frame: share(frames, 0.95) } : {}),
  ...(frames.length ? { longest: Math.max(...frames) } : {}),
  blocked: sum(long.map(one => one.blocked)),
});

/** the functions that held the long frames of a step, the longest first, with the time that went to styles and layout */
export function heldBy(long, placeOf) {
  const held = new Map();
  const add = (place, ms) => held.set(place, (held.get(place) ?? 0) + ms);
  for (const { layout, scripts } of long) {
    if (layout > 0) {
      add('styles, layout and painting', layout);
    }
    for (const one of scripts) {
      add(placeOf(one), one.ms);
    }
  }
  return [...held].map(([place, ms]) => ({ place, ms })).sort((one, other) => other.ms - one.ms);
}

/** the steps of all rounds as one list: the median round of every figure, its lowest and highest, and what held it */
export function together(rounds) {
  const names = [...new Set(rounds.flatMap(round => round.map(step => step.name)))];
  return names.map(name => {
    const steps = rounds.flatMap(round => round.filter(step => step.name === name));
    const figures = {};
    for (const key of new Set(steps.flatMap(step => Object.keys(step.figures)))) {
      const values = steps.map(step => step.figures[key]).filter(value => value !== undefined);
      figures[key] = { is: median(values), from: Math.min(...values), to: Math.max(...values) };
    }
    const held = new Map();
    for (const { place, ms } of steps.flatMap(step => step.held)) {
      held.set(place, (held.get(place) ?? 0) + ms / steps.length);
    }
    return {
      name,
      rounds: steps.length,
      figures,
      held: [...held]
        .map(([place, ms]) => ({ place, ms }))
        .sort((one, other) => other.ms - one.ms)
        .slice(0, 5),
    };
  });
}

/** which figures of a step are above what a person starts to notice */
export const above = ({ figures }) => Object.keys(LIMITS).filter(key => (figures[key]?.is ?? 0) > LIMITS[key]);

const FRAME = 17;
/** By how much a figure differs between two builds, 0 where that is the noise of the computer: it differs where every
    round of one build is above every round of the other, by more than a fifth and more than two frames. */
export function changed(is, was) {
  const by = is.is - was.is;
  const apart = is.from > was.to || is.to < was.from;
  return apart && Math.abs(by) > 2 * FRAME && Math.abs(by) > was.is / 5 ? by : 0;
}

const HEADS = {
  wait: 'Until it shows',
  answer: 'Answer',
  frame: 'Frame',
  longest: 'Longest frame',
  blocked: 'Blocked',
};
const said = value => (value === undefined ? '' : String(Math.round(value.is)));

/** the report of a run in Markdown, beside another build's where there is one */
export function report({ about, steps, memory, against }) {
  const lines = ['# Plicea while it is used', '', about, ''];
  lines.push(
    `All in milliseconds, the median of the rounds. **Until it shows** is from the click until what was asked for is on the page. **Answer** is from a key, a press or a move of the pointer until the page has drawn again, and **Frame** the time between two frames, both for the slowest twentieth. **Blocked** is how long the page took no input. Bold is above what a person starts to notice: ${LIMITS.wait} until it shows, ${LIMITS.answer} for an answer, ${LIMITS.frame} for a frame.`,
    '',
    `| Step | ${Object.values(HEADS).join(' | ')} |`,
    `|---|${'---:|'.repeat(Object.keys(HEADS).length)}`,
  );
  for (const step of steps) {
    const over = above(step);
    const was = against?.steps.find(one => one.name === step.name);
    const cells = Object.keys(HEADS).map(key => {
      const value = step.figures[key];
      const shown = over.includes(key) ? `**${said(value)}**` : said(value);
      return was?.figures[key] && value ? `${shown} (was ${said(was.figures[key])})` : shown;
    });
    lines.push(`| ${step.name} | ${cells.join(' | ')} |`);
  }
  if (against) {
    const differences = steps.flatMap(step => {
      const was = against.steps.find(one => one.name === step.name);
      return Object.keys(HEADS)
        .filter(key => was?.figures[key] && step.figures[key])
        .map(key => ({ name: step.name, key, by: changed(step.figures[key], was.figures[key]) }))
        .filter(one => one.by !== 0);
    });
    lines.push('', '## What changed', '');
    lines.push(
      ...(differences.length
        ? differences.map(
            ({ name, key, by }) =>
              `- ${name}, ${HEADS[key].toLowerCase()}: ${Math.abs(Math.round(by))} ms ${by > 0 ? 'slower' : 'faster'}`,
          )
        : ['Nothing beyond the noise of the computer.']),
    );
  }
  const held = steps.filter(step => step.held.some(one => one.ms >= FRAME));
  if (held.length) {
    lines.push('', '## What held the page', '', 'The functions that ran in frames longer than 50 ms, per round.', '');
    for (const step of held) {
      const places = step.held.filter(one => one.ms >= FRAME).map(one => `${Math.round(one.ms)} ms ${one.place}`);
      lines.push(`- ${step.name}: ${places.join('; ')}`);
    }
  }
  if (memory?.length) {
    lines.push('', '## Memory', '', '| When | Megabytes | Elements | Listeners |', '|---|---:|---:|---:|');
    for (const one of memory) {
      lines.push(`| ${one.when} | ${one.megabytes.toFixed(1)} | ${one.elements} | ${one.listeners} |`);
    }
  }
  return `${lines.join('\n')}\n`;
}
