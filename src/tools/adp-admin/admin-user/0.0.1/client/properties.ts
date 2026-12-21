import { factsOf, when } from './facts';
import { choice, typed, type Item, type PropGroup, type ToolHost } from '../../../../../core/client/common/tool/kit';

const ACTIVE = 'Active';
const LOCKED = 'Locked out';

export const properties = (item: Item, host: ToolHost): PropGroup | false => {
  const facts = factsOf(host, item);
  /* a user that was deleted has no account: nothing of one is said of it */
  if (!facts) {
    return false;
  }
  return [
    'Account',
    [
      [
        'Email',
        typed(
          facts.email,
          email => {
            host.administration.setEmail(item, email);
          },
          false,
        ),
      ],
      [
        'State',
        choice(
          facts.state === 'locked' ? LOCKED : ACTIVE,
          [ACTIVE, LOCKED],
          to => {
            to === LOCKED ? host.administration.lockOut(item) : host.administration.unlock(item);
          },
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
