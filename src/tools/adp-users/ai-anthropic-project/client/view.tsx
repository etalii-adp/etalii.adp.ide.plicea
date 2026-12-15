/* What the Claude Project Viewer draws: nothing but where a project is chosen while none is, and the project it
   shows once one is. */
import type { ChosenProject } from '../document';

export interface ProjectProps {
  readonly chosen: ChosenProject | null;
  readonly keySet: boolean;
}

export const ProjectView = (props: ProjectProps) => {
  if (!props.chosen)
    return (
      <div class="cp cp-empty" data-empty="">
        <p class="cp-hint">Choose a project in the Properties.</p>
      </div>
    );
  return (
    <div class="cp">
      <div class="cp-head">
        <span class="cp-name">{props.chosen.name}</span>
        <span class="cp-id">{props.chosen.id}</span>
      </div>
      {!props.keySet && (
        <p class="cp-hint" data-no-key="">
          Set the API key in Settings, under Tools, Claude Project Viewer.
        </p>
      )}
    </div>
  );
};
