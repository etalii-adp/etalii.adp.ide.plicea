/* The kinds of document a collaboration shares (spec 102; etalii.adp spec 113, C4): the forms the tools of the sets
   this page or program is given say in their collaborate/ folders (their service/service.ts statements), by the kind of
   item. The storage knows a form only as what it is handed (FormOf, src/core/storage/collaborate/forms.ts). */
import { allShared, once, sharedLater, sharingReady } from '../../../../../core/loader/set';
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

const FORMS = once(
  (): ReadonlyMap<string, SharedForm> =>
    new Map(
      allShared()
        .flatMap(set => set.collaborate)
        .map(formOfSharing)
        .map(form => [form.kind, form]),
    ),
);
/* how a kind of item is shared, where it is one a collaboration shares */
export const sharedFormOf: FormOf = kind => FORMS().get(kind);
/* the kinds a collaboration shares, those whose sharing comes when a collaboration first needs it included */
export const sharedKinds = (): readonly string[] => [...new Set([...FORMS().keys(), ...sharedLater()])];
/* Done once how every kind is shared is here, where a page loads it when a collaboration first needs it (etalii.adp
   spec 116, part I); nothing where it is here. A collaboration is started after it. */
export { sharingReady };
