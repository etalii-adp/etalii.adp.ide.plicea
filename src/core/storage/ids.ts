/* Ids: the ShortGuid every item is named by, the short hash of a commit, and the id of a call. */

/* An item's id is a ShortGuid: src/core/platform/ids.ts makes every id of Plicea. */
export {
  SHORT_GUID_LENGTH,
  SHORT_GUID,
  isShortGuid,
  newShortGuid,
  newShortGuidBeside,
  shortGuidOf,
  asShortGuid,
  sameId,
} from '../platform/ids';
import { newShortGuid } from '../platform/ids';
import { present } from '../platform/present';

/* a commit hash as git abbreviates it, seven hex digits: one made from a text, and a new one */
export const gitHashOf = (text: string): string => {
  let hash = 2166136261;
  for (const character of text) {
    hash = Math.imul(hash ^ present(character.codePointAt(0), 'character.codePointAt(0)'), 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0').slice(0, 7);
};
export const newGitHash = (): string => gitHashOf(Math.random() + '/' + Date.now());

/* the id of one call: a command that is sent again carries the same one, so it is carried out once */
export const newCallId = newShortGuid;
