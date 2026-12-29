/* What the agent can do with the settings of a tension graph as a whole: try them, set them and keep them. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import { type Doc, attemptAt, leftOut } from './describe';
import { agentFunction, copyOf, textArg } from '../../../../../../core/platform/service/agent-kit';
import { decide, keepAttempt, setAttempt } from '../../format/operations';
import { judged, settled } from '../../format/tension';
import { nth } from '../../../../../../core/platform/present';
import { NAME, SETTINGS, made, settingsArg } from './arguments';

export const trying: ReadonlyArray<AgentFunction<Doc>> = [
  agentFunction<Doc>(
    'try_settings',
    'Tells who a setting of the values would leave out and why, and changes nothing. Use it to compare several settings before you keep one or set the values.',
    { settings: SETTINGS },
    ['settings'],
    (doc, args) => {
      const { set, said } = settingsArg(doc, args);
      return { said: `With ${said}: ${leftOut(doc, judged(doc, settled(doc, set)))}` };
    },
  ),
  agentFunction<Doc>(
    'set_values',
    'Sets several values at once, and decides them.',
    { settings: SETTINGS },
    ['settings'],
    (before, args) => {
      const doc = copyOf(before);
      const { set, said } = settingsArg(doc, args);
      doc.values.forEach((value, place) => {
        const at = set.get(value.id);
        if (at !== undefined) {
          decide(doc, place, at);
        }
      });
      return { document: doc, said: `Set ${said}. ${leftOut(doc)}`, label: 'Set values' };
    },
  ),
  agentFunction<Doc>(
    'keep_attempt',
    'Keeps how the values are set now, or the settings given, as an attempt with a name, to compare with others by who it leaves out. The values stay as they are.',
    { name: NAME, settings: SETTINGS },
    ['name'],
    (before, args) => {
      const doc = copyOf(before);
      const attempt = nth(doc.attempts, made(keepAttempt(doc, textArg(args, 'name'))));
      if (args.settings !== undefined && args.settings !== null) {
        const { set } = settingsArg(doc, args);
        attempt.settings = attempt.settings.map(one => ({ value: one.value, at: set.get(one.value) ?? one.at }));
      }
      const settings = new Map(attempt.settings.map(one => [one.value, one.at] as const));
      return {
        document: doc,
        said: `Kept the attempt "${attempt.name}" (id ${attempt.id}). ${leftOut(doc, judged(doc, settled(doc, settings)))}`,
        label: `Keep ${attempt.name}`,
      };
    },
  ),
  agentFunction<Doc>(
    'set_attempt',
    'Sets the values as a kept attempt has them.',
    { attempt: { type: 'string', description: 'A kept attempt, by its id or its name.' } },
    ['attempt'],
    (before, args) => {
      const doc = copyOf(before);
      const at = attemptAt(doc, textArg(args, 'attempt'));
      setAttempt(doc, at);
      const { name } = nth(doc.attempts, at);
      return { document: doc, said: `The values are set as in "${name}". ${leftOut(doc)}`, label: `Set ${name}` };
    },
  ),
];
