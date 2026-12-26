/* What a container holds, followed from its registrations. */
import { CONTAINED, type Value, unread } from '../follow';

/** What a container answers for a service, before it is known what that is. */
export const contained = (service: string): Value => unread(service, false, [], CONTAINED + service);
