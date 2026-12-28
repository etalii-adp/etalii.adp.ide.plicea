/* Why something was not done, in the words to show: what the storage refused it with, or that it did not answer.
   Anything else is a fault of the page and is thrown on. */
import { Refused, Unreachable } from '../../../storage';

export const reason = (error: unknown): string => {
  if (error instanceof Refused || error instanceof Unreachable) {
    return error.message;
  }
  throw error;
};
