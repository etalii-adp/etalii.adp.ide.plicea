/* What the agent a person set may ask of a component (etalii.adp spec 124, contracts/agent.md): what the last check of
   its types found. */
import type { ToolCall, ToolCalls, ToolChecked } from '../../../../../../core/platform/service/tool-service';

/* how long a check that is under way is waited for */
const PATIENCE_MS = 30_000;
/* how many findings are told where the agent asks for no number */
const TOLD = 50;

const counted = (count: number, one: string): string => `${count} ${one}${count === 1 ? '' : 's'}`;

/* what a check came to, in words, with no more findings than were asked for */
function said(checked: ToolChecked | undefined, most: number): string {
  if (!checked) {
    return 'The types of this component are not checked here.';
  }
  const { state, errors, warnings, missing, by, findings } = checked;
  if (state === 'off') {
    return 'The types are not checked: "Check types" of the TypeScript component is off in the settings of the project.';
  }
  if (state === 'failed') {
    return ['The types could not be checked.', ...findings.map(one => one.message)].join('\n');
  }
  const running = state === 'checked' ? [] : ['The types are still being checked. Ask again in a moment.'];
  if (!by) {
    return running[0] ?? 'There is no TypeScript file in this component yet, so nothing was checked.';
  }
  const listed = findings.slice(0, most).map(({ path, line, column, code, severity, message }) => {
    const place = [path, line, column].filter(Boolean).join(':');
    return `- ${place ? `${place} ` : ''}${severity}${code ? ` ${code}` : ''}: ${message}`;
  });
  return [
    ...running,
    `${running.length ? 'The check before this one, by' : 'Checked by'} ${by}: ${counted(errors, 'error')}, ${counted(warnings, 'warning')}.`,
    ...(missing.length
      ? [
          `No types were found for ${missing.join(', ')}: what the code uses of ${missing.length === 1 ? 'it' : 'them'} is not checked.`,
        ]
      : []),
    ...listed,
    ...(findings.length > most ? [`${findings.length - most} more are not listed.`] : []),
  ].join('\n');
}

const check: ToolCall<{ most?: number }, ToolChecked | undefined> = {
  title: 'Read what the check of the types found',
  arguments: {
    type: 'object',
    properties: {
      most: {
        type: 'integer',
        description: `The most errors and warnings to list, ${TOLD} where none is given.`,
        minimum: 1,
        maximum: 200,
      },
    },
  },
  run: async (_, host) => host.checked?.(PATIENCE_MS),
  agent: {
    family: 'typescript_component',
    description:
      'Says what the TypeScript compiler finds wrong in a component: how many errors and warnings, each with its file, line, column, code and message, and the packages whose types are missing. Waits for a check that is under way.',
    meta: {
      title: 'Check the types',
      effect: { does: 'reads' },
      when: 'Use it after a change to the code of a TypeScript component, to find out whether it still compiles.',
      examples: [{ most: 20 }],
    },
    said: (checked, { most = TOLD }) => said(checked, most),
  },
};

export const calls = { check } satisfies ToolCalls;
