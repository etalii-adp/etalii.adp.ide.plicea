/* The worker that checks the files of projects beside the service: a check whose code never ends, or takes all the
   memory there is, ends with the worker and not with Plicea. The build makes one script of it for the program's thread
   (checks-program.js) and one for a page's worker (checks.js), among the packages of the tools it loads. */
import './tools-given';
import { serveWork } from '../../../../platform/service/tool-work-served';
import { work } from './check-work';

serveWork(work);
