/* What the Properties say of a user beside what they say of every item: its email as a field and its state as a
   choice, which change the account at once, and what the program knows of its sign-ins. */
import { choice, typed } from '../../../common/ide/tools/shared';
import type { Item, PropGroup } from '../../../common/ide/types';
import { lockOut, setEmail, unlock } from '../../actions';
import { factsOf, when } from './tools-facts';

const ACTIVE = 'Active';
const LOCKED = 'Locked out';

export const properties = (item: Item): PropGroup | false => {
  const facts = factsOf(item);
  /* a user that was deleted has no account: nothing of one is said of it */
  if (!facts) return false;
  return [
    'Account',
    [
      ['Email', typed(facts.email, email => setEmail(item, email), false)],
      [
        'State',
        choice(
          facts.state === 'locked' ? LOCKED : ACTIVE,
          [ACTIVE, LOCKED],
          to => (to === LOCKED ? lockOut(item) : unlock(item)),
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
