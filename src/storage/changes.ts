/* What the changelists of every backend share: the one a project starts with. */
export const CHANGES = { id: 'changes', name: 'Changes' };
/* how many of the messages a person committed with are kept to choose from */
export const RECENT_MESSAGES = 10;
/* the branches of a remote nobody writes over: "Force Push" is not offered for them, and refused */
export const PROTECTED_BRANCHES: readonly string[] = ['main', 'master'];
/* a push the remote took none of because it has commits that are not here: an update first, and the push again */
export const REJECTED = 'rejected';
