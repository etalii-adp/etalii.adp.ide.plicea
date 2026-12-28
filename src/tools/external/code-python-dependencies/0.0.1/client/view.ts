/* The view Dependencies: the diagram of the library, for Python. */
import { dependenciesView } from '../../../../libraries/library-dependencies/0.0.1/client/public';

export const view = dependenciesView(() => import('../format/language'));
