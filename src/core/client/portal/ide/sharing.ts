/* The sharing of documents, as the shell's modules ask for it (etalii.adp spec 113, PageSharing): the part that shares
   documents, where the page was given one (given-parts.ts), and otherwise one that shares nothing, so that a page
   without collaborate offers no Collaborate and marks nothing as shared. */
import type { PageSharing } from '../../contract/page-parts';
import type { FormOf } from '../../../platform/service/sharing';
import { partWith } from './window/given-parts';
import { own } from './state';

const NONE: PageSharing = {
  collaborate: {
    offer: () => null,
    presence: () => null,
    report: () => undefined,
    follow: () => undefined,
    watch: () => () => undefined,
  },
  sharedBy: () => 0,
  shares: () => false,
  closed: () => undefined,
  stopAll: () => undefined,
  watch: () => undefined,
  summary: () => '',
  undo: () => undefined,
  labels: () => undefined,
  changed: () => Promise.resolve(false),
};
/* the sharing of this page */
export const sharing = (): PageSharing => partWith(one => one.sharing)?.sharing ?? NONE;
/* how a kind of item is shared, where the page has what shares it */
export const sharedForm: FormOf = kind => partWith(one => one.formOf)?.formOf?.(kind);
/* which items are shared, as the Explorer marks them, and with how many each tab is, as the tabs say: those parts read
   them, and the document area says when either changed (document-area.ts) */
export const sharingShown = own();
export const tabsShared = own();
