/* An agent behavior model, as its tool reads it: the text of the Markdown file the agent reads, as it is (etalii.adp
   definitions/diagrams/agent-behavior-modelling.md). The tree is worked out from the text (format/body.ts), and every
   change is an edit of the text, or of the registration beside it where a row is dragged (format/arrange.ts). The
   editor of the page hands it to the tool as { text }. */
export interface AbmBox {
  text: string;
}
