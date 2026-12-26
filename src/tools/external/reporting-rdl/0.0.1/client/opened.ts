/* Designer: a report definition, on the designer every reporting tool has (library-report), which is given the format. */
import { reportDesigner } from '../../../../libraries/library-report/0.0.1/client/public';
import { newEmptyFile } from '../disk/starter';
import { rdl } from '../format/format';

export const view = reportDesigner(rdl, newEmptyFile);
