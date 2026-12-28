/* The one dropdown of Plicea (ADP-VIEW-007): a field that offers a list of which one is chosen, with the look of
   base.css wherever it is. Everything a select takes it takes too; class is what the place it is in adds, at is the
   element itself, and one that is a pill shows in its place as the pill of what is chosen, in the look its class
   gives it. */
import type { JSX, Ref, VNode } from 'preact';

type DropdownProps = JSX.IntrinsicElements['select'] & {
  at?: Ref<HTMLSelectElement> | undefined;
  pill?: boolean;
  class?: string | undefined;
};

export const Dropdown = ({ at, pill, class: own, ...rest }: DropdownProps): VNode => (
  <select
    {...rest}
    {...(at ? { ref: at } : {})}
    class={[pill ? undefined : 'in', own].filter(one => one !== undefined).join(' ')}
  />
);
