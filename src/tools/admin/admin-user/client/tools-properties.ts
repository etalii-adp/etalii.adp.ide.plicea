import { factsOf, when } from './tools-facts';
import { capability } from '../../../../client/common/tool/host';
import { choice, typed, type Item, type PropGroup } from '../../../../client/common/tool/kit';
/* what this tool needs of the page besides the core of the contract (src/client/common/tool/contract.ts) */
const needs = { accounts: capability('accounts') } as const;

const ACTIVE = 'Active';
const LOCKED = 'Locked out';

export const properties = (item: Item): PropGroup | false => {
  const facts = factsOf(item);
  /* a user that was deleted has no account: nothing of one is said of it */
  if (!facts) return false;
  return [
    'Account',
    [
      ['Email', typed(facts.email, email => needs.accounts.setEmail(item, email), false)],
      [
        'State',
        choice(
          facts.state === 'locked' ? LOCKED : ACTIVE,
          [ACTIVE, LOCKED],
          to => (to === LOCKED ? needs.accounts.lockOut(item) : needs.accounts.unlock(item)),
          false,
        ),
      ],
      ['Password', facts.canSignIn ? 'Set' : 'None: cannot sign in', !facts.canSignIn],
      ['Made', when(facts.created)],
      ['Last sign-in', when(facts.lastSignIn) || 'Never'],
      ['Open sign-ins', String(facts.openSignIns)],
    ],
  ];
};
