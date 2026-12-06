/* A platform service shows in the designer of form-based settings. */
export { formTool as view } from '../../../common/tool/kit';

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'form'] as const;
