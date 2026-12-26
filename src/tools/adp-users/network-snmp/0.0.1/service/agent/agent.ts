/* What SNMP Devices offers the agent a person set: the document in words, and the functions that change it as a person
   does on the page: its devices, what is watched, the settings that are wanted, and the MIB files. Reading a device,
   comparing it and applying the settings are calls of the service (service/calls/calls.ts). What the agent cannot do is
   allow changes on a device and set a password: a person does both. Nothing here reaches a device. */
import type { AgentForm, AgentFunction, AgentFunctionMeta } from '../../../../../../core/platform/service/agent';
import {
  agentFunction,
  copyOf,
  namedIn,
  numberArg,
  textArg,
  withMeta,
} from '../../../../../../core/platform/service/agent-kit';
import { form } from '../../disk/disk';
import {
  addressOf,
  AUTHS,
  isSnmpDocument,
  isThree,
  PRIVACIES,
  SET_TYPES,
  VERSIONS,
  WATCH_FORMS,
  type Device,
  type SettableForm,
  type SnmpDocument,
  type Watch,
} from '../../document';
import {
  addDevice,
  addWatch,
  importMib,
  modulesOf,
  removeDevice,
  removeModule,
  removeSetting,
  removeWatch,
  setDevice,
  setSetting,
  setWatch,
  type DeviceChange,
} from '../../model/edits';
import { findingsOf } from '../../model/findings';
import { calledAs, mibOf, numbered, objectSaid } from '../../model/mib';
import { said } from '../../model/values';

type Doc = SnmpDocument;
type Args = Readonly<Record<string, unknown>>;

const metaOf: Readonly<Record<string, AgentFunctionMeta>> = {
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

const DEVICE = {
  type: 'string',
  description: 'The device: its id, or its name where no other device has that name.',
} as const;
const OBJECT = {
  type: 'string',
  description: 'The object, by its name with its row, as sysName or ifAlias.3, or by its number.',
} as const;
const WATCH = { type: 'string', description: 'What is watched: its id, or its name.' } as const;
const WATCHED = {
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
const REACHED = {
  description: { type: 'string', description: 'What the device is, in a sentence; "" takes it away.' },
  host: { type: 'string', description: 'Its name on the network or its IP address.' },
  port: { type: 'integer', minimum: 1, maximum: 65_535, description: 'Its port; 161 where it is left out.' },
  version: { type: 'string', enum: VERSIONS, description: 'The version of SNMP; 2c where it is left out.' },
  community: {
    type: 'string',
    description:
      'The community it is read with, where it is one everybody may know, as public. A secret one is set by the person.',
  },
  user: { type: 'string', description: 'The user of SNMPv3. Its passwords are set by the person.' },
  auth: { type: 'string', enum: AUTHS, description: 'How the user of SNMPv3 proves who it is.' },
  privacy: { type: 'string', enum: PRIVACIES, description: 'How what is said over SNMPv3 is hidden.' },
  context: { type: 'string', description: 'The context of SNMPv3, where the device has several.' },
  timeout: { type: 'number', minimum: 0.2, maximum: 60, description: 'How many seconds an answer is waited for.' },
} as const;

const deviceOf = (doc: Doc, args: Args): Device =>
  doc.devices[
    namedIn(
      doc.devices,
      textArg(args, 'device'),
      'device',
      one => one.id,
      one => one.name,
    )
  ];
const watchOf = (doc: Doc, args: Args): Watch => {
  const list = doc.watches ?? [];
  const mib = mibOf(doc);
  return list[
    namedIn(
      list,
      textArg(args, 'watch'),
      'watched object',
      one => one.id,
      one => one.name ?? calledAs(mib, one.oid),
    )
  ];
};
const reachedOf = (args: Args): DeviceChange =>
  Object.fromEntries(Object.keys(REACHED).flatMap(key => (args[key] === undefined ? [] : [[key, args[key]]])));
const watchedOf = (args: Args) => ({
  ...(args.name === undefined ? {} : { name: textArg(args, 'name', true) }),
  ...(args.as === undefined ? {} : { as: args.as as Watch['as'] }),
  ...(args.least === undefined ? {} : { least: numberArg(args, 'least') }),
  ...(args.most === undefined ? {} : { most: numberArg(args, 'most') }),
  ...(args.unit === undefined ? {} : { unit: textArg(args, 'unit', true) }),
});
/* what is wrong with the document after a change, beside what was wrong before it */
function wrong(before: Doc, doc: Doc): string {
  const was = new Set(findingsOf(before).map(one => one.message));
  const found = findingsOf(doc).filter(one => !was.has(one.message));
  return found.length ? ` What is wrong with it: ${found.map(one => one.message).join(' ')}` : '';
}

/** The document in words. */
export function describe(doc: Doc): string {
  const mib = mibOf(doc);
  const lines = [`Devices (${doc.devices.length}):`];
  if (!doc.devices.length) {
    lines.push('- none yet');
  }
  for (const one of doc.devices) {
    const how = isThree(one)
      ? `SNMPv3 as ${one.user ?? 'no user yet'}, ${one.auth ?? 'no authentication'}, ${one.privacy ?? 'no privacy'}`
      : `SNMPv${one.version ?? '2c'}`;
    lines.push(
      `- "${one.name}" (id ${one.id}) at ${one.host ? addressOf(one) : 'no address yet'}, ${how}; ${one.writes ? 'a person allowed changes on it' : 'it may not be changed from here until a person allows it'}${one.description ? `. ${one.description}` : ''}`,
    );
    for (const each of (doc.settings ?? []).filter(setting => setting.device === one.id)) {
      lines.push(
        `  should have ${calledAs(mib, each.oid)} = ${said(each, mib.of(each.oid))}${each.note ? ` (${each.note})` : ''} (id ${each.id})`,
      );
    }
    for (const each of (doc.watches ?? []).filter(watch => watch.device === one.id)) {
      lines.push(
        `  watches ${calledAs(mib, each.oid)}${each.name ? ` as "${each.name}"` : ''}, shown as a ${each.as ?? 'value'} (id ${each.id})`,
      );
    }
    const kept = doc.recorded?.find(each => each.device === one.id);
    if (kept) {
      lines.push(`  ${kept.values.length} values were kept of it at ${kept.when}, shown where it cannot be asked`);
    }
  }
  const modules = modulesOf(doc);
  if (modules.length) {
    lines.push('', `MIB files: ${modules.join(', ')}.`);
  }
  const findings = findingsOf(doc);
  if (findings.length) {
    lines.push('', 'What is wrong with it:', ...findings.map(one => `- ${one.message}`));
  }
  return lines.join('\n');
}
const MOST_FOUND = 40;

const functions: ReadonlyArray<AgentFunction<Doc>> = [
  agentFunction<Doc>(
    'add_device',
    'Adds a device, with how it is reached. It is only asked from then on: a person allows that it is changed.',
    { name: { type: 'string', description: 'What it is called in the list.' }, ...REACHED },
    ['name', 'host'],
    (before, args) => {
      const doc = copyOf(before);
      const device = addDevice(doc, textArg(args, 'name'), reachedOf(args));
      return {
        document: doc,
        said: `Added "${device.name}" (id ${device.id}).${wrong(before, doc)}`,
        label: `Add ${device.name}`,
      };
    },
  ),
  agentFunction<Doc>(
    'change_device',
    'Changes what a device is called or how it is reached: what is given takes the place of what there was, and the rest stays. A text of "" takes a field away.',
    { device: DEVICE, name: { type: 'string', description: 'What it is called from now on.' }, ...REACHED },
    ['device'],
    (before, args) => {
      const doc = copyOf(before);
      const device = deviceOf(doc, args);
      setDevice(device, { ...reachedOf(args), ...(args.name === undefined ? {} : { name: textArg(args, 'name') }) });
      return { document: doc, said: `Changed "${device.name}".${wrong(before, doc)}`, label: `Change ${device.name}` };
    },
  ),
  agentFunction<Doc>(
    'remove_device',
    'Takes a device out of the document, with what is watched, wanted and kept of it. The device itself stays as it is.',
    { device: DEVICE },
    ['device'],
    (before, args) => {
      const doc = copyOf(before);
      const device = deviceOf(doc, args);
      removeDevice(doc, device.id);
      return { document: doc, said: `Removed "${device.name}".`, label: `Remove ${device.name}` };
    },
  ),
  agentFunction<Doc>(
    'set_setting',
    'Writes down what an object of a device should be, in the place of what was written there. The device is changed only by apply.',
    {
      device: DEVICE,
      object: OBJECT,
      value: {
        type: 'string',
        description: 'The value: a text, a number, or the name of a value, as down of ifAdminStatus.',
      },
      type: {
        type: 'string',
        enum: SET_TYPES,
        description: 'What the value is; only for an object that find_objects does not know.',
      },
      note: { type: 'string', description: 'Why, in a few words; "" takes it away.' },
    },
    ['device', 'object', 'value'],
    (before, args) => {
      const doc = copyOf(before);
      const device = deviceOf(doc, args);
      if (typeof args.value !== 'string') {
        throw new Error('value is a text.');
      }
      const setting = setSetting(doc, device.id, textArg(args, 'object'), args.value, {
        type: args.type as SettableForm | undefined,
        note: args.note === undefined ? undefined : textArg(args, 'note', true),
      });
      const mib = mibOf(doc);
      const name = calledAs(mib, setting.oid);
      return {
        document: doc,
        said: `${name} of "${device.name}" should be ${said(setting, mib.of(setting.oid))} (id ${setting.id}). ${device.writes ? 'Apply makes it so.' : 'A person has to allow changes on the device before it can be applied.'}`,
        label: `Set ${name}`,
      };
    },
  ),
  agentFunction<Doc>(
    'remove_setting',
    'Takes a setting out of the document. Where it was applied already, compare shows it as left on the device, and apply puts back what was there before.',
    { device: DEVICE, object: OBJECT },
    ['device', 'object'],
    (before, args) => {
      const doc = copyOf(before);
      const device = deviceOf(doc, args);
      const mib = mibOf(doc);
      const oid = numbered(mib, textArg(args, 'object'));
      const found = doc.settings?.find(one => one.device === device.id && one.oid === oid);
      if (!found) {
        throw new Error(`"${device.name}" has no setting of ${calledAs(mib, oid)}.`);
      }
      removeSetting(doc, found.id);
      return {
        document: doc,
        said: `Removed the setting of ${calledAs(mib, oid)}.`,
        label: `Remove ${calledAs(mib, oid)}`,
      };
    },
  ),
  agentFunction<Doc>(
    'add_watch',
    'Shows an object of a device on its overview, as it is now or over time.',
    { device: DEVICE, object: OBJECT, name: { type: 'string', description: 'What it is called there.' }, ...WATCHED },
    ['device', 'object'],
    (before, args) => {
      const doc = copyOf(before);
      const device = deviceOf(doc, args);
      const watch = addWatch(doc, device.id, textArg(args, 'object'), watchedOf(args));
      const name = watch.name ?? calledAs(mibOf(doc), watch.oid);
      return {
        document: doc,
        said: `Watches ${name} of "${device.name}" (id ${watch.id}).${wrong(before, doc)}`,
        label: `Watch ${name}`,
      };
    },
  ),
  agentFunction<Doc>(
    'change_watch',
    'Changes what a watched object is called and how it shows; what is not given stays.',
    { watch: WATCH, name: { type: 'string', description: 'What it is called; "" is its own name.' }, ...WATCHED },
    ['watch'],
    (before, args) => {
      const doc = copyOf(before);
      const watch = watchOf(doc, args);
      setWatch(watch, watchedOf(args));
      const name = watch.name ?? calledAs(mibOf(doc), watch.oid);
      return { document: doc, said: `Changed ${name}.${wrong(before, doc)}`, label: `Change ${name}` };
    },
  ),
  agentFunction<Doc>(
    'remove_watch',
    'Takes a watched object off the overview.',
    { watch: WATCH },
    ['watch'],
    (before, args) => {
      const doc = copyOf(before);
      const watch = watchOf(doc, args);
      removeWatch(doc, watch.id);
      const name = watch.name ?? calledAs(mibOf(doc), watch.oid);
      return { document: doc, said: `${name} is no longer watched.`, label: `Remove ${name}` };
    },
  ),
  agentFunction<Doc>(
    'find_objects',
    'Finds objects by a part of their names or of what they are for, and answers their numbers, what their values are and whether they can be changed.',
    { words: { type: 'string', description: 'A word or a part of a name, as location, ifIn or battery.' } },
    ['words'],
    (doc, args) => {
      const words = textArg(args, 'words').toLowerCase().split(/\s+/);
      const found = mibOf(doc).objects.filter(one => {
        const text = `${one.name} ${one.oid} ${one.about ?? ''}`.toLowerCase();
        return words.every(word => text.includes(word));
      });
      const more = found.length - MOST_FOUND;
      return {
        said: found.length
          ? [
              ...found.slice(0, MOST_FOUND).map(one => `- ${objectSaid(one)}`),
              ...(more > 0 ? [`(and ${more} more: say more of the name)`] : []),
            ].join('\n')
          : 'No object is known by that. Import the MIB file of the maker of the device, or walk its number.',
      };
    },
  ),
  agentFunction<Doc>(
    'import_mib',
    'Reads the objects of a MIB file into the document, so that their names can be used. A module that is there already is read anew.',
    { text: { type: 'string', maxLength: 4_000_000, description: 'The whole text of the MIB file.' } },
    ['text'],
    (before, args) => {
      const doc = copyOf(before);
      const read = importMib(doc, textArg(args, 'text'));
      return {
        document: doc,
        said: `${read.module} has ${read.objects.length} objects, of which ${read.taken} were not known yet.${read.missing.length ? ` Not found: ${read.missing.map(one => `${one.name}${one.module ? ` of ${one.module}` : ''}`).join(', ')}. Import those files first, and then this one again.` : ''}`,
        label: `Import ${read.module}`,
      };
    },
  ),
  agentFunction<Doc>(
    'remove_mib',
    'Takes the objects of a MIB file out of the document. What names them shows their numbers from then on.',
    { module: { type: 'string', description: 'The name of its module, as CISCO-ENVMON-MIB.' } },
    ['module'],
    (before, args) => {
      const doc = copyOf(before);
      const module = textArg(args, 'module');
      if (!modulesOf(doc).includes(module)) {
        throw new Error(`There is no ${module} here. There is ${modulesOf(doc).join(', ') || 'none'}.`);
      }
      removeModule(doc, module);
      return { document: doc, said: `Removed ${module}.`, label: `Remove ${module}` };
    },
  ),
];

export const agent: AgentForm<Doc> = {
  name: 'snmp',
  about:
    'Devices of a network that are asked and set over SNMP. The document holds the devices, what is watched of them and the settings they should have; undo and redo change the document, and snmp_apply makes the devices what it says. To change a configuration, write the settings with set_setting, look at snmp_compare, and apply them where the person asked for it. Read a device with snmp_read and snmp_walk. A person allows changes on a device and sets its secrets; you can do neither.',
  read: source => {
    const doc = form.text.read(source);
    if (!isSnmpDocument(doc)) {
      throw new Error('SNMP Devices has a list of devices.');
    }
    return doc;
  },
  write: form.text.write,
  describe,
  functions: withMeta(functions, metaOf),
};
