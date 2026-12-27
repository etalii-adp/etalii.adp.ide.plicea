/* What the functions of the agent for SNMP devices are described with. */
import { type SnmpDocument, WATCH_FORMS } from '../../document';
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export type Doc = SnmpDocument;
export type Args = Readonly<Record<string, unknown>>;

export const metaOf: Readonly<Record<string, AgentFunctionMeta>> = {
  add_device: { title: 'Add a device', effect: { does: 'adds' } },
  change_device: { title: 'Change how a device is reached', effect: { does: 'changes' } },
  remove_device: { title: 'Remove a device', effect: { does: 'removes' } },
  set_setting: {
    title: 'Set what an object should be',
    effect: { does: 'changes' },
    when: 'Use it to change the configuration of a device: it writes down what is wanted, compare shows what differs, and apply makes the device so.',
    examples: [{ device: 'Core switch', object: 'ifAlias.3', value: 'Uplink to hall 2' }],
  },
  remove_setting: { title: 'Remove a setting', effect: { does: 'removes' } },
  add_watch: {
    title: 'Watch an object',
    effect: { does: 'adds' },
    examples: [{ device: 'Core switch', object: 'ifHCInOctets.3', name: 'Uplink in', as: 'rate', unit: 'octets' }],
  },
  change_watch: { title: 'Change how an object is watched', effect: { does: 'changes' } },
  remove_watch: { title: 'Stop watching an object', effect: { does: 'removes' } },
  find_objects: {
    title: 'Find objects by name or purpose',
    effect: { does: 'reads' },
    when: 'Use it where you do not know what an object is called.',
  },
  import_mib: { title: 'Import a MIB file', effect: { does: 'adds', repeatable: false } },
  remove_mib: { title: 'Remove a MIB file', effect: { does: 'removes' } },
};

export const DEVICE = {
  type: 'string',
  description: 'The device: its id, or its name where no other device has that name.',
} as const;
export const OBJECT = {
  type: 'string',
  description: 'The object, by its name with its row, as sysName or ifAlias.3, or by its number.',
} as const;
export const WATCH = { type: 'string', description: 'What is watched: its id, or its name.' } as const;
export const WATCHED = {
  as: {
    type: 'string',
    enum: WATCH_FORMS,
    description:
      'How it shows: the value alone, a line over time, a gauge from least to most, or how fast a counter rises. A counter is a rate where it is left out.',
  },
  least: { type: 'number', description: 'Where a gauge begins.' },
  most: { type: 'number', description: 'Where a gauge ends.' },
  unit: {
    type: 'string',
    description: 'The unit after the value, as octets; a rate adds /s itself. "" takes it away.',
  },
} as const;
