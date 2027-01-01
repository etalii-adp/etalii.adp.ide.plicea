/* What a release pipeline offers the agent a person set: the functions of the generic designer it opens in. */
import { flowAgent } from '../../../../../base/library-designers/0.0.1/public';
import { form as file } from '../../disk/disk';

export const agent = flowAgent({
  name: 'releasepipeline',
  about: 'A release pipeline is a diagram of steps: its stages, gates, tests and deployments, in the order they come.',
  file,
  types: ['Stage', 'Gate', 'Deploy', 'Test'],
});
