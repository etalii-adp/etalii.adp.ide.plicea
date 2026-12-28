/* How a JasperReports report is shared by a collaboration (spec 102): as every text document is shared
   (src/core/storage/collaborate/text.ts), so that what one person changes reaches the others as the splice of the file
   it is, an item at a time. Nothing here reads a disk, draws, or knows a network. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';

export const form: Sharing = kit => kit.textForm('reporting-jrxml', 'adp/reporting-jrxml@0.0.1', 'JRXML report');
