/* A prompt queue, as its tool reads it: the text of its .prompts.md file, as it is (etalii.adp spec 111). What the
   designer shows of it is worked out from the text (client/tools-queue.ts), and every change is a splice of it. */
export type PromptQueueDocument = string;
