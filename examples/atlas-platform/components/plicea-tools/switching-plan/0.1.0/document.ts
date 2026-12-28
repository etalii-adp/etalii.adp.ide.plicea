/* What Switching plan keeps of an item: its steps, in the order they are shown. */
export interface Step {
  id: string;
  name: string;
  /** where it is done, as a substation and its bay */
  place?: string;
  about?: string;
  done?: boolean;
}
export interface ToolDocument {
  steps: Step[];
}

export const emptyDocument = (): ToolDocument => ({ steps: [] });

export const isToolDocument = (value: unknown): value is ToolDocument =>
  typeof value === 'object' && value !== null && Array.isArray((value as ToolDocument).steps);
