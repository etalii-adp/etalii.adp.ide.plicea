/* The text modifiers of a symbol as fields of their own (Peter, 2026-12-15): what each modifier of MIL-STD-2525 and APP-6
   that is written beside a symbol is called, by its letters as NVG and mil-sym-ts write it (T, W, AM), and what is typed
   into it: a text, a number within bounds, a date and a time (a date-time group, as 141200ZDEC2026), or one of a list.
   The modifiers a symbol takes come from mil-sym-ts (client/draw.ts, symbolInfo); the ones that are part of its code
   (echelon, headquarters, task force, operational condition) or that it draws itself are not fields. */
import { present } from '../../../../core/platform/present';

export type ModifierInput =
  | { readonly kind: 'text'; readonly long?: boolean }
  | {
      readonly kind: 'number';
      readonly min?: number;
      readonly max?: number;
      readonly step?: number;
      readonly whole?: boolean;
      /* what it is counted in, said beside the field (km/h, °) */
      readonly unit?: string;
      /* dragged with a slider between min and max rather than typed */
      readonly slider?: boolean;
    }
  | { readonly kind: 'time' }
  /* a country by its three letters, found by its name */
  | { readonly kind: 'country' }
  | { readonly kind: 'choice'; readonly options: ReadonlyArray<readonly [value: string, label: string]> };

export interface ModifierField {
  /* its letters, as NVG writes it in modifiers="T:1-1;W:141200ZDEC2026" */
  readonly letter: string;
  readonly label: string;
  readonly about: string;
  readonly input: ModifierInput;
}

const text: ModifierInput = { kind: 'text' };
const RATINGS = ['A', 'B', 'C', 'D', 'E', 'F'].flatMap(reliability =>
  ['1', '2', '3', '4', '5', '6'].map(credibility => [reliability + credibility, reliability + credibility] as const),
);

/** Every modifier that is a field of its own, in the order the Properties show them. */
export const MODIFIER_FIELDS: readonly ModifierField[] = [
  {
    letter: 'T',
    label: 'Designation of unit/subunit',
    about: 'The designation of the unit or subunit (unique designation)',
    input: text,
  },
  { letter: 'T1', label: 'Designation 2', about: 'A second unique designation', input: text },
  { letter: 'M', label: 'Higher formation', about: 'The number or title of the higher echelon command', input: text },
  { letter: 'V', label: 'Type', about: 'The type of equipment', input: text },
  {
    letter: 'C',
    label: 'Quantity of equipment',
    about: 'The quantity of equipment',
    input: { kind: 'number', min: 1, whole: true },
  },
  {
    letter: 'Z',
    label: 'Speed',
    about: 'Its speed, in kilometres per hour',
    input: { kind: 'number', min: 0, unit: 'km/h' },
  },
  {
    letter: 'Q',
    label: 'Course',
    about: 'The direction of movement, in degrees from north, drawn as an arrow from the symbol',
    input: { kind: 'number', min: 0, max: 360, whole: true, unit: '°', slider: true },
  },
  {
    letter: 'X',
    label: 'Altitude/Depth',
    about: 'Its altitude above sea level in metres, or its depth below it as a negative number',
    input: { kind: 'number', unit: 'm' },
  },
  { letter: 'W', label: 'Date & time', about: 'The date-time group (DDHHMMZMONYYYY)', input: { kind: 'time' } },
  { letter: 'W1', label: 'Date & time 2', about: 'A second date-time group, where it lasts', input: { kind: 'time' } },
  {
    letter: 'F',
    label: 'Reinforced or reduced',
    about: 'Whether the unit is reinforced (+), reduced (-) or both',
    input: {
      kind: 'choice',
      options: [
        ['', 'Not said'],
        ['+', 'Reinforced (+)'],
        ['-', 'Reduced (-)'],
        ['±', 'Reinforced and reduced (±)'],
      ],
    },
  },
  { letter: 'G', label: 'Staff comments', about: 'Comments of the staff', input: { kind: 'text', long: true } },
  {
    letter: 'H',
    label: 'Additional information',
    about: 'Additional information',
    input: { kind: 'text', long: true },
  },
  { letter: 'H1', label: 'Additional information 2', about: 'More additional information', input: text },
  { letter: 'H2', label: 'Additional information 3', about: 'More additional information', input: text },
  {
    letter: 'J',
    label: 'Evaluation rating',
    about: 'The reliability (A to F) and credibility (1 to 6) of what is reported',
    input: { kind: 'choice', options: [['', 'Not said'], ...RATINGS] },
  },
  { letter: 'K', label: 'Combat effectiveness', about: 'Its combat effectiveness', input: text },
  {
    letter: 'L',
    label: 'Signature equipment',
    about: 'Whether it has hostile signature equipment (!)',
    input: {
      kind: 'choice',
      options: [
        ['', 'Not said'],
        ['!', 'Detectable (!)'],
      ],
    },
  },
  {
    letter: 'N',
    label: 'Hostile',
    about: 'Marks a hostile (enemy) tactical graphic: ENY',
    input: {
      kind: 'choice',
      options: [
        ['', 'Not said'],
        ['ENY', 'Hostile (ENY)'],
      ],
    },
  },
  { letter: 'P', label: 'IFF/SIF/AIS', about: 'Its IFF, SIF or AIS mode and code', input: text },
  { letter: 'Y', label: 'Location', about: 'Its location, as it is to be written beside it', input: text },
  {
    letter: 'AA',
    label: 'Special C2 headquarters',
    about: 'The name of a special command and control HQ',
    input: text,
  },
  { letter: 'AD', label: 'Platform type', about: 'The type of platform (ELNOT or CENOT)', input: text },
  {
    letter: 'AE',
    label: 'Teardown time',
    about: 'The equipment teardown time, in minutes',
    input: { kind: 'number', min: 0, whole: true },
  },
  { letter: 'AF', label: 'Common identifier', about: 'A common name, as Hawk for a Hawk SAM system', input: text },
  { letter: 'AM', label: 'Distance', about: 'A distance, in metres', input: { kind: 'number', min: 0 } },
  {
    letter: 'AN',
    label: 'Azimuth',
    about: 'An azimuth, in degrees from north',
    input: { kind: 'number', min: 0, max: 359, whole: true },
  },
  { letter: 'AO', label: 'Engagement bar', about: 'The engagement status of a target', input: text },
  { letter: 'AP', label: 'Target number', about: 'The number of a target', input: text },
  { letter: 'AP1', label: 'Target number 2', about: 'A second target number', input: text },
  { letter: 'AQ', label: 'Guarded unit', about: 'The unit that is guarded', input: text },
  { letter: 'AR', label: 'Special designator', about: 'A special designator', input: text },
  { letter: 'AS', label: 'Country', about: 'The country, by its three letters (ISO 3166)', input: { kind: 'country' } },
];
const BY_LETTER = new Map(MODIFIER_FIELDS.map(one => [one.letter, one]));
/** The field of a modifier by its letters; none for one that is no field of its own. */
export const modifierField = (letter: string): ModifierField | undefined => BY_LETTER.get(letter.toUpperCase());

/** The modifiers every symbol of one place has a field for, whatever mil-sym-ts says it takes (Peter, 2026-12-15:
    "Speed, Course, Date & Time, Quantity of Equipment, Type, Staff comments, Altitude/Depth, Additional Information,
    Designation of unit / subunit"). */
export const MODIFIERS_ALWAYS = ['T', 'V', 'C', 'Z', 'Q', 'X', 'W', 'G', 'H'] as const;

/** The fields of the modifiers a symbol takes (its letters, as mil-sym-ts lists them), with every one an element has
    already, in the order of MODIFIER_FIELDS. */
export function modifierFieldsOf(takes: readonly string[], has: readonly string[]): readonly ModifierField[] {
  const wanted = new Set([...takes, ...has].map(one => one.toUpperCase()));
  return MODIFIER_FIELDS.filter(one => wanted.has(one.letter));
}

/** What is wrong with a value of a modifier, in words; nothing where it fits. */
export function modifierRefused(field: ModifierField, value: string): string | undefined {
  if (!value) {
    return undefined;
  }
  if (value.includes(';')) {
    return `${field.label} holds no ";": it separates the modifiers.`;
  }
  const { input } = field;
  if (input.kind === 'number') {
    const number = Number(value);
    if (!Number.isFinite(number) || (input.whole && !Number.isInteger(number))) {
      return `${field.label} is ${input.whole ? 'a whole number' : 'a number'}, not "${value}".`;
    }
    if ((input.min !== undefined && number < input.min) || (input.max !== undefined && number > input.max)) {
      return `${field.label} is a number from ${input.min ?? '-∞'} to ${input.max ?? '∞'}, not ${value}.`;
    }
  }
  if (input.kind === 'country' && !/^[A-Z]{3}$/.test(value)) {
    return `${field.label} is a country by its three capital letters, as NLD, not "${value}".`;
  }
  if (input.kind === 'time' && !DTG.test(value)) {
    return `${field.label} is a date-time group, as 141200ZDEC2026, not "${value}".`;
  }
  if (input.kind === 'choice' && !input.options.some(([one]) => one === value)) {
    return `${field.label} is one of ${input.options
      .filter(([one]) => one)
      .map(([one]) => one)
      .join(', ')}, not "${value}".`;
  }
  return undefined;
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
/* a date-time group: day, hours, minutes (and seconds), a time zone letter, a month and a year of two or four digits */
const DTG = /^(\d{2})(\d{2})(\d{2})(\d{2})?([A-Z])(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)(\d{2}|\d{4})$/;
const two = (value: number): string => String(value).padStart(2, '0');

/** A date and a time of day as a browser picks them (2026-12-14T12:00), in UTC, as a date-time group (141200ZDEC2026);
    '' for nothing or what is no date. */
export function dtgOf(local: string): string {
  const found = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(local);
  if (!found) {
    return '';
  }
  const [, year, month, day, hours, minutes] = found;
  return `${day}${hours}${minutes}Z${MONTHS[Number(month) - 1] ?? ''}${year}`;
}
/** A date-time group as a browser shows a date and a time (2026-12-14T12:00), as said in its own zone; '' for one that
    cannot be read. */
export function localOf(dtg: string): string {
  const found = DTG.exec(dtg.trim().toUpperCase());
  if (!found) {
    return '';
  }
  const [, day, hours, minutes, , , month, year] = found;
  const full = present(year, 'year').length === 2 ? `20${year}` : present(year, 'year');
  return `${full}-${two(MONTHS.indexOf(present(month, 'month')) + 1)}-${day}T${hours}:${minutes}`;
}
