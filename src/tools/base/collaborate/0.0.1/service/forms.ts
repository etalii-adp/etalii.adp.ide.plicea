/* The kinds of document a collaboration shares (spec 102; etalii.adp spec 113, C4): the forms the tools of the sets
   this page or program is given say in their collaborate/ folders (their service/service.ts statements), by the kind of
   item. The storage knows a form only as what it is handed (FormOf, src/core/platform/service/sharing.ts). */
import { sharedKindsGiven } from '../../../../../core/platform/service/shared-kinds';
import type { FormOf, SharedForm, Sharing, SharingKit } from '../../../../ide/ide-collaboration/0.0.1/public';
import { jsonForm } from './json-form';
import { ordersOf } from './order';
import { canvasForm } from './canvas';
import { partsForm } from './parts-form';
import { sourceForm, textForm } from './text';

/* what a tool's form is made with: a tool imports none of it, so that it builds without collaborate */
const KIT: SharingKit = { textForm, sourceForm, jsonForm, partsForm, canvasForm, ordersOf };
/* a tool's form, made where the tool says it with the kit */
export const formOfSharing = (sharing: Sharing): SharedForm => (typeof sharing === 'function' ? sharing(KIT) : sharing);

let made: (() => ReadonlyMap<string, SharedForm>) | undefined;
/* the form of each kind the loaded tools share, by its kind; made when it is first asked for, once for each set of them */
const forms = (): ReadonlyMap<string, SharedForm> => {
  const kinds = sharedKindsGiven();
  made ??= kinds.once(
    () =>
      new Map(
        kinds
          .sharings()
          .map(formOfSharing)
          .map(form => [form.kind, form]),
      ),
  );
  return made();
};
/* how a kind of item is shared, where it is one a collaboration shares */
export const sharedFormOf: FormOf = kind => forms().get(kind);
/* the kinds a collaboration shares, those whose sharing comes when a collaboration first needs it included */
export const sharedKinds = (): readonly string[] => [...new Set([...forms().keys(), ...sharedKindsGiven().later()])];
/* Done once how every kind is shared is here, where a page loads it when a collaboration first needs it (etalii.adp
   spec 116, part I); nothing where it is here. A collaboration is started after it. */
export const sharingReady = (): Promise<void> | undefined => sharedKindsGiven().ready();
