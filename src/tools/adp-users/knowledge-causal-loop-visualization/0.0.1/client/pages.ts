/* The pages of its own the tool serves (ToolPages): the flow page as its frame shows it (flow-page/frame.ts). */
import type { ToolPages } from '../../../../../core/platform/client/statement';
import { FRAME_PAGE, FRAME_SCRIPT, framePage, frameScript } from './flow-page/frame';

export const pages = { [FRAME_PAGE]: framePage(), [FRAME_SCRIPT]: frameScript() } satisfies ToolPages;
