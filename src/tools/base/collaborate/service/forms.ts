/* The kinds of document a collaboration shares (spec 102; etalii.adp spec 113, C4): the forms the tools of the sets
   this page or program is given say in their collaborate/ folders (their service/tool.ts statements), by the kind of
   item. The storage knows a form only as what it is handed (FormOf, src/core/storage/collaborate/forms.ts). */
import { allShared, once } from '../../../set';
import type { FormOf, SharedForm } from '../../../../core/storage/collaborate/forms';

const FORMS = once(
  (): ReadonlyMap<string, SharedForm> =>
    new Map(
      allShared()
        .flatMap(set => set.collaborate)
        .map(form => [form.kind, form]),
    ),
);
/* how a kind of item is shared, where it is one a collaboration shares */
export const sharedFormOf: FormOf = kind => FORMS().get(kind);
/* the kinds a collaboration shares */
export const sharedKinds = (): readonly string[] => [...FORMS().keys()];
