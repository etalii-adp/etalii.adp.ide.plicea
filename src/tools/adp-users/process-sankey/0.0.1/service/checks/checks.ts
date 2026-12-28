/* What is wrong in a Sankey diagram's file beside what keeps its tool from reading it: ids, flows that name no node or
   join a node with itself, values that are missing or below zero, colours it does not know, and flows that run back
   (format/operations.ts, findingsOf), which the diagram also lists while it shows. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import { said } from '../../../../../../core/platform/service/checking';
import { findingsOf } from '../../format/arranging/thickness-and-findings';
import type { SankeyDocument } from '../../document';

export const checks: DocumentChecks = ({ document }) =>
  said(findingsOf(document as SankeyDocument).map(finding => finding.message));
