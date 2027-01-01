/* What a data pipeline offers the agent a person set: the functions of the generic designer it opens in. */
import { flowAgent } from '../../../../../base/library-designers/0.0.1/public';
import { form as file } from '../../disk/disk';

export const agent = flowAgent({
  name: 'datapipeline',
  about:
    'A data pipeline is a diagram of steps: from its sources, through what checks and changes the data, to where it ends up.',
  file,
  types: ['Source', 'Transform', 'Validate', 'Map', 'Sink'],
});
