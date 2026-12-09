/* What the changelists of every backend share: the one a project starts with. */
import { methodName } from './backend';
import { Git } from './gen/adp/storage/v1/git_pb';

/* the call a refusal names where it offers "Push": the page shows what goes out before it pushes */
export const PUSH_ACTION = methodName(Git.method.push);
export const CHANGES = { id: 'changes', name: 'Changes' };
/* how many of the messages a person committed with are kept to choose from */
export const RECENT_MESSAGES = 10;
/* how many of the branches a person checked out lately are kept to choose from */
export const RECENT_BRANCHES = 5;
/* how many files of a commit are read with it at once: the item of each is looked up, and a commit can have every file
   of a large project */
export const FILES_AT_ONCE = 200;
/* a checkout that would write over changes that are not committed: "Smart Checkout" or "Force Checkout" */
export const IN_THE_WAY = 'in-the-way';
/* the branches of a remote nobody writes over: "Force Push" is not offered for them, and refused */
export const PROTECTED_BRANCHES: readonly string[] = ['main', 'master'];
/* a push the remote took none of because it has commits that are not here: an update first, and the push again */
export const REJECTED = 'rejected';
