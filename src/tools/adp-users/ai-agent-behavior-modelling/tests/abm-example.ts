/* The examples the tests read: the Atlas Platform's behavior models, as Plicea's examples keep them. */
import { readFileSync } from 'node:fs';

const read = (path: string): string => readFileSync(`examples/atlas-platform/ai/behavior-models/${path}`, 'utf8');

export const BUG_FIXER = read('bug-fixer/bug-fixer.md');
export const OUTAGE_TRIAGE = read('outage-triage.md');
export const RESEARCH_ASSISTANT = read('research-assistant/research-assistant.md');
export const RESEARCH_REGISTRATION = read('research-assistant/research-assistant.adp');
