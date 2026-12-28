/* What the page of a workflow keeps: what is selected, renamed, related and dragged. */
import { type Dispatch, type StateUpdater, useMemo, useState } from 'preact/hooks';
import { readWorkflow } from '../../format/read-workflow';
import { type Laid, laidOut } from '../layout';
import {
  type Change,
  type Diagram,
  type Item,
  type ToolHost,
  useDiagram,
  type Together,
} from '../../../../../../../core/client/portal/tool/kit';
import type { Dragging, WorkflowShown } from '../opened';
import type { Finding, Workflow } from '../../format/workflow';
import type { WorkflowBox } from '../../document';

/** What the other parts of the page take from here. */
export interface WorkflowState extends Diagram<WorkflowBox, Finding> {
  readonly locked: boolean;
  readonly host: ToolHost;
  readonly item: Item;
  readonly change: Change<WorkflowBox>;
  readonly together: Together | undefined;
  readonly workflow: Workflow;
  readonly choose: ((way: string) => void) | undefined;
  readonly laid: Laid;
  readonly pick: (element: string) => void;
  readonly drag: Dispatch<StateUpdater<Dragging | null>>;
  readonly dragging: Dragging | null;
}

/** What the page of a workflow keeps: what is selected, renamed, related and dragged. */
export function useWorkflowState(props: WorkflowShown): WorkflowState {
  const { host, item, doc, pick, locked, change, choose, together } = props;
  const text = doc?.text ?? '';
  const workflow = useMemo(() => readWorkflow(text), [text]);
  const laid = useMemo(() => laidOut(workflow, !locked), [workflow, locked]);
  const [dragging, drag] = useState<Dragging | null>(null);
  /* what is wrong is what GitHub would refuse */
  const diagram = useDiagram<WorkflowBox, Finding>(props, {
    name: 'The workflow',
    field: '.gha-edit',
    busy: dragging !== null,
    idOf: (_, element) => element,
    findings: () => workflow.findings,
  });
  return { ...diagram, locked, host, item, change, together, workflow, choose, laid, pick, drag, dragging };
}
