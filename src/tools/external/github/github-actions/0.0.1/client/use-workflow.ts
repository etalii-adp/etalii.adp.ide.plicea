/* What the canvas of a workflow does: choosing, dragging, linking and editing its jobs and steps. */
import type { DrawnWorkflow, WorkflowShown } from './opened';
import { useWorkflowState } from './use-workflow/workflow-state';
import { makeWorkflowOperations } from './use-workflow/workflow-operations';
import { makeWorkflowGestures } from './use-workflow/workflow-gestures';

/* The state and handlers of the workflow canvas: the workflow read from the text, its layout, and what a gesture changes. */
export function useWorkflow(props: WorkflowShown): DrawnWorkflow {
  const workflowState = useWorkflowState(props);
  const {
    together,
    workflow,
    rename,
    selecting,
    renamingNow,
    renaming,
    laid,
    plane,
    refuse,
    held,
    relating,
    dragging,
    shared,
    band,
    refused,
    findingOf,
    looked,
  } = workflowState;
  const workflowOperations = makeWorkflowOperations(workflowState);
  const { nameOf, typedIn, stopTyping, eventsMenu, stepsMenu, jobsMenu } = workflowOperations;
  const { landing, keys, menu, press, connect, under, boxOf, pointed, away, unfollow } = makeWorkflowGestures(
    workflowState,
    workflowOperations,
  );
  return {
    workflow,
    laid,
    shared,
    others: shared?.others ?? [],
    renaming,
    rename,
    nameOf,
    typedIn,
    stopTyping,
    renamingNow,
    plane,
    band,
    dragging,
    landing,
    refused,
    clearRefused: () => {
      if (refused) {
        refuse(null);
      }
    },
    relating,
    held,
    selecting,
    findingOf,
    keys,
    menu,
    press,
    connect,
    addEvent: (event: MouseEvent) => {
      under(event, eventsMenu());
    },
    addStepTo: (job: string) => (event: MouseEvent) => {
      under(event, stepsMenu(job));
    },
    addFirst: (event: MouseEvent) => {
      under(event, jobsMenu());
    },
    boxOf,
    looked,
    pointed,
    away,
    unfollow,
    follow: (id: string | null) => together?.follow(id),
  };
}
