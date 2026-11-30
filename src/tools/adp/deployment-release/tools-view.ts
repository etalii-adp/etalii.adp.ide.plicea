/* A release pipeline shows in the diagram of steps, with the steps of a release. */
import { flowTool } from '../../../ide/tools/flow';

export const view = flowTool(['Stage', 'Gate', 'Deploy', 'Test']);
