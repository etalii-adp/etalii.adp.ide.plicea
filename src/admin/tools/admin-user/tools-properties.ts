import { factsOf, when } from './tools-facts';
import { host } from '../../../common/tool/host';
import { choice, typed, type Item, type PropGroup } from '../../../common/tool/kit';

const ACTIVE = 'Active';
const LOCKED = 'Locked out';

export const properties = (item: Item): PropGroup | false => {
  const facts = factsOf(item);
  /* a user that was deleted has no account: nothing of one is said of it */
  if (!facts) return false;
  return [
    'Account',
    [
      ['Email', typed(facts.email, email => host.accounts.setEmail(item, email), false)],
      [
        'State',
        choice(
          facts.state === 'locked' ? LOCKED : ACTIVE,
          [ACTIVE, LOCKED],
          to => (to === LOCKED ? host.accounts.lockOut(item) : host.accounts.unlock(item)),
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
