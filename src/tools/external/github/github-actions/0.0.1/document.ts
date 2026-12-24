/* A workflow of GitHub Actions, as its tool reads it: the text of its .yml file, as it is. What the canvas shows is
   worked out from the text (format/workflow.ts), and every change is a splice of it (format/edit.ts). The editor of the
   page hands it to the tool as { text }. */
export interface WorkflowBox {
  text: string;
}
