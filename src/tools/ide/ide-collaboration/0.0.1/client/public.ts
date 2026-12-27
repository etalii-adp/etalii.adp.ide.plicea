/* The sharing engine of the page (etalii.adp spec 116, FR-009, part C): the messages between a host and its guests,
   the link that invites a guest, the wire they travel over, and the two sides of a shared session. The collaborate
   tool (src/tools/base/collaborate/), which can be taken away, draws and runs sharing with them; it reaches them here,
   of the IDE's collaboration, and never in the core. */
export * from '../../../../../core/storage/collaborate/protocol';
export type { SharedFindings } from '../../../../../core/storage/collaborate/findings';
export * from '../../../../../core/storage/collaborate/link';
export * from '../../../../../core/storage/collaborate/wire';
export { type GuestEvents, ENDED_WORDS } from '../../../../../core/storage/collaborate/guest';
export { GuestCollaboration } from '../../../../../core/storage/collaborate/guest/guest-collaboration';
export {
  AWAY_MS,
  DEFAULT_LINK_MINUTES,
  type DocSide,
  type HostSide,
  type Link,
  LINK_TIMES,
  MOST_GUESTS,
  type ScopeSide,
} from '../../../../../core/storage/collaborate/host/host-side';
export { HostCollaboration } from '../../../../../core/storage/collaborate/host/host-collaboration';
