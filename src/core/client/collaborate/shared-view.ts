/* The storage of the shared view of a collaboration (spec 102), loaded by the shared view alone (client/collaborate/):
   the shared drawing alone, as the host sent it, which the page draws as any project; and the backend that is handed
   what the host sends from then on. */
export { GuestBackend, type GuestPort, type Welcomed } from '../../service/backends/guest';
export { ScopeGuestBackend, type ScopePort } from '../../service/backends/guest/scope';
export { guestServer } from '../../service/backends/worker';
