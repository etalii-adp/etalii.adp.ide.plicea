/* What the small parts of the page work out: what is being typed in a field, and how a value stands to what it should
   be. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { MibObject, Setting } from '../document';
import { fits, isSame, type Value } from '../format/values';
import type { SnmpPage } from './page';

/** What a person types in a field, which is theirs until they leave it: a page that is drawn again meanwhile, as when a
    device answers, leaves it as it is. */
export function useTyped(
  value: string,
  commit: (value: string) => string | undefined,
): {
  wrong: string | undefined;
  field: {
    value: string;
    onInput: (event: { currentTarget: { value: string } }) => void;
    onChange: (event: { currentTarget: { value: string } }) => void;
  };
} {
  const [typed, setTyped] = useState<string | undefined>();
  const [wrong, setWrong] = useState<string | undefined>();
  const last = useRef(value);
  useEffect(() => {
    if (last.current !== value) {
      last.current = value;
      setTyped(undefined);
      setWrong(undefined);
    }
  }, [value]);
  return {
    wrong,
    field: {
      value: typed ?? value,
      onInput: (event: { currentTarget: { value: string } }) => {
        setTyped(event.currentTarget.value);
      },
      onChange: (event: { currentTarget: { value: string } }) => {
        const now = event.currentTarget.value;
        setWrong(now === value ? undefined : (commit(now) ?? undefined));
      },
    },
  };
}
export interface Want {
  readonly object: MibObject | undefined;
  readonly setting: Setting | undefined;
  readonly now: Value | undefined;
  /** what the field holds: what it should be, or what it is */
  readonly shown: string;
  readonly differs: boolean;
}
/** How a value of a device stands to the setting of it, where it has one. */
export function wantOf(p: SnmpPage, oid: string): Want {
  const object = p.mib.of(oid);
  const setting = p.settingOf(oid);
  const held = p.values.get(oid);
  const now = held?.type === 'none' ? undefined : held;
  return {
    object,
    setting,
    now,
    shown: setting?.value ?? now?.value ?? '',
    differs: !!setting && !(now && (isSame(setting, now) || fits(setting, now, object))),
  };
}
