/* What the pages read of the tool sets (etalii.adp spec 110, FR-020, src/core/loader/set.ts): of the user portal's and the
   administration portal's sets only what the content of a project is read, written and shared with (SharedTools):
   the forms on disk, how a collaboration shares a document and how a document holds items of its own. The catalogue,
   the wizard, the starters and the folders are the service's, which runs in the worker or the program (modularity
   analysis F1). The pages that open a project
   import this first; the shared view is given the whole sets (collaborate/tools-given.ts), and the login, projects and
   wizard pages read nothing of a tool and import it not. */
import { provideTools, type GivenToPages } from '../../loader/set';
import { ADMIN_TOOLS, BASE_TOOLS, PAGE_TOOLS } from '../../loader/client/page-tools';
import { drop } from '../../platform/drop';

/* what the user portal's tools are read with, filled as they come (page-tools.ts) */
const FIRST_FORMS = PAGE_TOOLS.forms;
const FIRST_READS = PAGE_TOOLS.reads;
const ADP_INSIDE = PAGE_TOOLS.insides;
const LATER = PAGE_TOOLS.later;
const unnamedOf = (): string | undefined => PAGE_TOOLS.unnamed;
const ADP_SHARED = PAGE_TOOLS.shared;
const ADP_SHARING_KINDS = PAGE_TOOLS.sharingKinds;
const sharingsReady = (): Promise<void> | undefined => PAGE_TOOLS.sharingsReady();

/* what the pages read of the sets as Plicea comes with them, of which a project that runs a version of a tool of its own
   takes the other tools (tools-loaded.ts) */
export const GIVEN_TO_PAGES: GivenToPages = {
  user: {
    forms: FIRST_FORMS,
    /* the tools of the user portal are there once their source said them (givePageTools) */
    get unnamed() {
      return unnamedOf();
    },
    collaborate: ADP_SHARED,
    insides: ADP_INSIDE,
    ready: types => formsOf(types),
    sharingLater: { kinds: ADP_SHARING_KINDS, ready: () => sharingsOf() },
  },
  /* the administration portal's and the base's come from their packages too, all at once as the page starts
     (page-tools-given.ts, allReady), and are filled in place */
  admin: {
    forms: ADMIN_TOOLS.forms,
    get unnamed() {
      return ADMIN_TOOLS.unnamed;
    },
    collaborate: ADMIN_TOOLS.shared,
    insides: ADMIN_TOOLS.insides,
  },
  base: { forms: BASE_TOOLS.forms, collaborate: BASE_TOOLS.shared, insides: BASE_TOOLS.insides },
};
provideTools(GIVEN_TO_PAGES);

/* What keeps a tool of the user portal from reading a document, by the name of its kind, as the page has it now: the
   tools a page loads when first needed bring theirs with their form. */
type Reads = (document: unknown) => string | undefined;
export const PAGE_READS: Record<string, Reads> = { ...FIRST_READS };
/* those of the tools Plicea comes with that are here, and those of the versions a project runs in their place */
const BUNDLED_READS: Record<string, Reads> = { ...FIRST_READS };
let placedReads = new Map<string, Reads | undefined>();
/* reads the versions a project runs in place of those of the tools Plicea comes with, by the name of the kind */
export function placeReads(placed: ReadonlyMap<string, Reads | undefined>): void {
  placedReads = new Map(placed);
  for (const key of Object.keys(PAGE_READS)) {
    drop(PAGE_READS, key);
  }
  for (const [name, reads] of Object.entries(BUNDLED_READS)) {
    if (!placedReads.has(name)) {
      PAGE_READS[name] = reads;
    }
  }
  for (const [name, reads] of placedReads) {
    if (reads) {
      PAGE_READS[name] = reads;
    }
  }
}
/* what is to be done once forms came: give the sets again, so that what is made of them is made anew (tools-loaded.ts
   gives them with the versions a project runs) */
let given = (): void => {
  provideTools({ ...GIVEN_TO_PAGES });
};
export const onFormsArrived = (provide: () => void): void => void (given = provide);
const coming = new Map<string, Promise<void>>();
/* once the tools of the user portal were said, the sets are given again with the type of the kind a file that names
   none is read as */
PAGE_TOOLS.onSaid(() => {
  given();
});
ADMIN_TOOLS.onSaid(() => {
  given();
});
BASE_TOOLS.onSaid(() => {
  given();
});

/* Brings the forms and readers of the kinds of these types that are not here yet (etalii.adp spec 116, part I): done
   once they are, nothing where each is here already. */
function formsOf(types: readonly string[]): Promise<void> | undefined {
  /* the form a file that names no kind is read as comes with the first form a page asks for, since what a file names is
     known only once its text is read */
  const unnamed = unnamedOf();
  const asked = unnamed && types.length ? [...types, unnamed] : types;
  const waiting = [...new Set(asked)].flatMap(type => {
    const later = LATER.get(type);
    if (!later || type in FIRST_FORMS) {
      return [];
    }
    let going = coming.get(type);
    if (!going) {
      const [name, load] = later;
      going = load().then(
        ({ form, reads, inside }) => {
          if (form) {
            FIRST_FORMS[type] = form;
          }
          if (inside) {
            ADP_INSIDE[type] = inside;
          }
          if (reads) {
            BUNDLED_READS[name] = reads;
            if (!placedReads.has(name)) {
              PAGE_READS[name] = reads;
            }
          }
          /* what is made of the forms is made anew with this one */
          if (form || inside) {
            given();
          }
        },
        () => void coming.delete(type),
      );
      coming.set(type, going);
    }
    return [going];
  });
  return waiting.length ? Promise.all(waiting).then(() => undefined) : undefined;
}

/* Brings how the documents of every kind the user portal's tools share are shared, where it is not here yet
   (etalii.adp spec 116, part I), and gives the sets again once it came: nothing where it is here already. */
function sharingsOf(): Promise<void> | undefined {
  return sharingsReady()?.then(() => {
    given();
  });
}
