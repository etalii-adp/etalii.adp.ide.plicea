/* What the forms of the dialogs of SNMP devices hold and work out, apart from dialogs.ts, which raises them. */
import { type Dispatch, type StateUpdater, useState } from 'preact/hooks';
import type { Watch } from '../document';
import { namesOf } from '../format/values';
import type { SnmpPage } from './page';

type State<T> = [T, Dispatch<StateUpdater<T>>];

/* what the form that sets an object is drawn with */
interface DrawnSetForm {
  name: string;
  setName: Dispatch<StateUpdater<string>>;
  known: ReturnType<SnmpPage['objectNamed']>;
  setting: ReturnType<SnmpPage['settingOf']>;
  now: ReturnType<SnmpPage['values']['get']>;
  names: ReturnType<typeof namesOf>;
  value: string;
}

/** The object that is typed in, what is known of it, and the value it has or should have. */
export function useSetForm(p: SnmpPage, oid: string | undefined): DrawnSetForm {
  const [name, setName] = useState(oid ? p.called(oid) : '');
  const known = p.objectNamed(name);
  const setting = known.oid ? p.settingOf(known.oid) : undefined;
  const now = known.oid ? p.values.get(known.oid) : undefined;
  const names = namesOf(known.object);
  const value = setting?.value ?? now?.value ?? '';
  return { name, setName, known, setting, now, names, value };
}

/** How something that is watched is to show. */
export const useShownAs = (one: Watch): State<NonNullable<Watch['as']>> => useState(one.as ?? 'value');

/** The text of a MIB file, read from the file or typed in. */
export const useMibText = (): State<string> => useState('');

export const DOWN = '2';

export const FORMS = {
  value: 'The value',
  line: 'A line over time',
  gauge: 'A bar between two ends',
  rate: 'How fast it rises',
} as const;
