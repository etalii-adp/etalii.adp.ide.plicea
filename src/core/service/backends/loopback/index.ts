/* The loopback backend (etalii.adp spec 109, T031): the worker on the examples in memory, with what can go wrong on a
   connection put around each connection to it. It shows and tests the wire without anything hosted: a message lost
   on the way, an answer lost on the way back, a connection that is cut. */
import { fromBinary } from '@bufbuild/protobuf';
import { EnvelopeSchema } from '../../../storage/gen/adp/storage/v1/envelope_pb';
import type { Wire } from '../common/wire/client';
import { served } from '../worker';
import { faulty, noFaults, type Faults } from './pair';

/** whether what goes over the wire is a response */
export const isAnswer = (data: Uint8Array): boolean => {
  try {
    return fromBinary(EnvelopeSchema, data).kind.case === 'response';
  } catch {
    return false;
  }
};

/* A backend that serves the examples in memory, on this page, through a socket that may be made to fail for tests. */
export function loopback(faults: Faults = noFaults(), worker?: string): Wire {
  return served('loopback', 'examples', 'memory', 'user', worker, socket => faulty(socket, faults, isAnswer));
}
