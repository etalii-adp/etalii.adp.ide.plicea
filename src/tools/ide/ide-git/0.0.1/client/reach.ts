/* What the Git tool window, the commit and the log reach of the page: all of it is handed to the part when the page
   starts it (PageReach, etalii.adp spec 113, contracts/page-part.md), so that nothing here imports the shell. The
   names are those the page's modules have, so that what is drawn here reads as it did in the shell. */
import type {
  Item,
  KindInfo,
  KindName,
  PageReach,
  PartState,
  ProjectStorage,
  Storage,
} from '../../../../../core/client/common/tool/kit';

let reach: PageReach | undefined;
export const reachOf = (given: PageReach): void => void (reach = given);
const page = (): PageReach => {
  if (!reach) {
    throw new Error('git storage is drawn before the page started it');
  }
  return reach;
};
/* an object of the page as it is when it is read, as the page's own modules read it */
const live = <T extends object>(of: () => T): T =>
  /* oxlint-disable-next-line typescript/consistent-type-assertions -- every member is answered by the handler below; the target is never read */
  new Proxy({} as T, {
    get: (_target, key) => Reflect.get(of(), key),
    set: (_target, key, value) => Reflect.set(of(), key, value),
    has: (_target, key) => Reflect.has(of(), key),
    ownKeys: () => Reflect.ownKeys(of()),
    getOwnPropertyDescriptor: (_target, key) => Reflect.getOwnPropertyDescriptor(of(), key),
  });

/* the window's state */
export const EVERY_ROOT = '*';
export type State = PartState;
export const state: PartState = live(() => page().state);
export const updateState: PageReach['update'] = (member, change) => {
  page().update(member, change);
};
/* made where a module is loaded, before the page started the part: what it keeps is made at its first use */
export const own: PageReach['own'] = () => {
  let made: ReturnType<PageReach['own']> | undefined;
  const kept = (): ReturnType<PageReach['own']> => (made ??= page().own());
  return {
    read: () => {
      kept().read();
    },
    changed: () => {
      kept().changed();
    },
  };
};

/* the storage of the page */
export const storage: Storage = live(() => page().storage());
export const project: ProjectStorage = live(() => page().project());
export const act: PageReach['act'] = command => page().act(command);
export const onAction: PageReach['onAction'] = (method, ask) => {
  page().onAction(method, ask);
};
export const refused: PageReach['refused'] = error => {
  page().refused(error);
};
export const personal: PageReach['personal'] = live(() => page().personal);
export const commitsStay = (): string => page().commitsStay();
export const visitsClone = (): boolean => page().visitsClone();

/* the model of the open project */
export const asText = (item: Item): boolean => page().model.asText(item);
export const byId = (id: string): Item | undefined => page().model.byId(id);
export const crumbsOf = (item: Item): Item[] => page().model.crumbsOf(item);
export const fileUnder = (owner: Item, name: string): Item => page().model.fileUnder(owner, name);
export const linkedRepos = (): Item[] => page().model.linkedRepos();
export const storedAsFiles = (item: Item): boolean => page().model.storedAsFiles(item);
export const openDoc: PageReach['open'] = (item, mode) => {
  page().open(item, mode);
};

/* the tool windows, the kinds and the editors of the page */
export const body: PageReach['windows']['body'] = id => page().windows.body(id);
export const show: PageReach['windows']['show'] = id => {
  page().windows.show(id);
};
export const KINDS: Readonly<Record<KindName, KindInfo>> = live(() => page().kinds.of);
export const iconColour: PageReach['kinds']['colour'] = item => page().kinds.colour(item);
export const annotate: PageReach['editors']['annotate'] = (item, on) => {
  page().editors.annotate(item, on);
};
export const diffLocal: PageReach['editors']['diffLocal'] = (...given) => {
  page().editors.diffLocal(...given);
};
export const diffOfCommit: PageReach['editors']['diffOfCommit'] = (...given) => {
  page().editors.diffOfCommit(...given);
};
export const diffWithLocal: PageReach['editors']['diffWithLocal'] = (...given) => {
  page().editors.diffWithLocal(...given);
};
export const askConflicts = (): void => {
  page().editors.askConflicts();
};

/* the popups of the page */
type Popups = PageReach['popups'];
export const menu: Popups['menu'] = (...given) => {
  page().popups.menu(...given);
};
export const menuAt: Popups['menuAt'] = (...given) => {
  page().popups.menuAt(...given);
};
export const popupAt: Popups['popupAt'] = (...given) => page().popups.popupAt(...given);
export const dialog: Popups['dialog'] = (...given) => {
  page().popups.dialog(...given);
};
export const notice: Popups['notice'] = (...given) => {
  page().popups.notice(...given);
};
export const closeNotice: Popups['closeNotice'] = id => {
  page().popups.closeNotice(id);
};
export const toast: Popups['toast'] = (...given) => {
  page().popups.toast(...given);
};
export const copy: Popups['copy'] = text => {
  page().popups.copy(text);
};
export const MenuLine: Popups['MenuLine'] = props => page().popups.MenuLine(props);
export const gitMissing = (): PageReach['gitMissing'] => page().gitMissing;
export const update = updateState;
