/* The small parts the page of SNMP Devices is made of: a button with an icon, a line that is typed in, and a value of a
   device that can be given another. */
import { Dropdown } from '../../../../../core/client/portal/tool/kit';
import type { VNode } from 'preact';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { settingType } from '../format/mib';
import { namesOf } from '../format/values';
import type { SnmpPage } from './page';
import { useTyped, wantOf } from './parts';

/** A button that shows its icon alone, and says what it does. */
export const Act = ({
  icon,
  says,
  off,
  act,
}: {
  icon: string;
  says: string;
  off?: boolean;
  act: () => void;
}): VNode => (
  <button type="button" class="ib" title={says} aria-label={says} disabled={off} onClick={act}>
    {ico(icon)}
  </button>
);
/** A line that is typed in, taken when it is left; what it refuses is said under it. */
export const Line = ({
  value,
  commit,
  label,
  hint,
  locked,
  secret,
  number,
}: {
  value: string;
  commit: (value: string) => string | undefined;
  label: string;
  hint?: string;
  locked: boolean;
  secret?: boolean;
  number?: { least: number; most: number };
}): VNode => {
  const { wrong, field } = useTyped(value, commit);
  const same = {
    class: 'in snmp-line' + (wrong ? ' snmp-wrong' : ''),
    'aria-label': label,
    'aria-invalid': !!wrong,
    placeholder: hint,
    autocomplete: 'off',
    spellcheck: false,
    disabled: locked,
    ...field,
  } as const;
  return (
    <>
      {secret ? (
        <input type="password" {...same} />
      ) : number ? (
        <input type="number" min={number.least} max={number.most} {...same} />
      ) : (
        <input type="text" {...same} />
      )}
      {wrong ? (
        <span class="snmp-why" role="alert">
          {wrong}
        </span>
      ) : null}
    </>
  );
};
/** One of a few. */
export const Choose = <T extends string>({
  value,
  among,
  choose,
  label,
  locked,
}: {
  value: T;
  among: ReadonlyArray<{ readonly value: T; readonly label: string }>;
  choose: (value: T) => void;
  label: string;
  locked: boolean;
}): VNode => (
  <Dropdown
    aria-label={label}
    value={value}
    disabled={locked}
    onChange={event => {
      choose(event.currentTarget.value as T);
    }}
  >
    {among.map(one => (
      <option key={one.value} value={one.value}>
        {one.label}
      </option>
    ))}
  </Dropdown>
);

/** A value of a device that can be set: what it is or, where the document wants another, what it should be, with what
    it is now beside it. What is typed is a setting of the document until it is applied. */
export const Want = ({
  p,
  oid,
  label,
  alone = true,
}: {
  p: SnmpPage;
  oid: string;
  label: string;
  /* whether nothing beside it says what the device has now */
  alone?: boolean;
}): VNode => {
  const { object, setting, now, shown, differs } = wantOf(p, oid);
  const names = namesOf(object);
  const locked = p.locked || (!now && !setting);
  return (
    <div class="snmp-want">
      {names.size && settingType(object) === 'integer' ? (
        <Choose
          value={shown}
          among={[
            ...(names.has(shown) ? [] : [{ value: shown, label: shown || 'not known' }]),
            ...[...names].map(([value, name]) => ({ value, label: name })),
          ]}
          choose={value => {
            p.set(oid, value);
          }}
          label={label}
          locked={locked}
        />
      ) : (
        <Line value={shown} commit={value => p.set(oid, value)} label={label} locked={locked} />
      )}
      {setting && differs && alone ? (
        <span class="snmp-now c-yellow">
          {ico('warning')} now {now ? p.saidOf(oid, now) || 'empty' : 'not known'}
        </span>
      ) : null}
      {setting ? (
        <Act
          icon="x"
          says="Take This Setting Out"
          off={p.locked}
          act={() => {
            p.unset(setting.id);
          }}
        />
      ) : null}
    </div>
  );
};
