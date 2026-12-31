/* What the agent is answered by the calls of a language tool it may make (etalii.adp spec 126, contracts/agent.md), in
   words a model reads well: what a language service found, and how it is. */
import type { LanguageMark, LanguageStateOf } from '../../served';

const STATES: Readonly<Record<LanguageStateOf['state'], string>> = {
  'not-installed': 'is not installed',
  off: 'is switched off',
  untrusted: 'waits for the project to be trusted',
  starting: 'is starting',
  running: 'runs',
  resting: 'rests until it is asked something',
  stopped: 'stopped',
};

/** How a language service is, in a sentence or two. */
export function stateSaid(state: LanguageStateOf): string {
  return [
    `The ${state.name} language service ${STATES[state.state]}${state.version ? ` (version ${state.version})` : ''}.`,
    ...(state.why ? [state.why] : []),
    ...(state.offers.length ? [`It answers: ${state.offers.join(', ')}.`] : []),
  ].join(' ');
}

/* the most findings the agent is answered at once */
export const MOST_SAID = 200;

/** What a language service found, one finding a line. */
export function foundSaid(answer: {
  readonly state: LanguageStateOf;
  readonly marks: ReadonlyArray<LanguageMark & { readonly file: string }>;
}): string {
  if (answer.state.state !== 'running') {
    return stateSaid(answer.state);
  }
  if (!answer.marks.length) {
    return `The ${answer.state.name} language service found nothing there.`;
  }
  const lines = answer.marks
    .slice(0, MOST_SAID)
    .map(
      mark =>
        `${mark.file}:${mark.line}:${mark.column}: ${mark.severity}: ${mark.message}${mark.code ? ` [${mark.code}]` : ''}`,
    );
  return [...lines, ...(answer.marks.length > MOST_SAID ? [`and ${answer.marks.length - MOST_SAID} more.`] : [])].join(
    '\n',
  );
}
