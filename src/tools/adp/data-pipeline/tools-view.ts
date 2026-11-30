/* A data pipeline shows in the diagram of steps, with the steps that data goes through. */
import { flowTool } from '../../../ide/tools/flow';

export const view = flowTool(['Source', 'Transform', 'Validate', 'Map', 'Sink']);
