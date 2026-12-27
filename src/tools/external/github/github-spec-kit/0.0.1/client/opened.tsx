/* What the GitHub Spec Kit designer looks like (etalii.adp spec 112), laid out as spec-workflow's dashboard and its
   Visual Studio Code extension were: a navigation of Overview, Features, Tasks and Constitution; the Overview's counts
   and the latest features; a card for each feature with its stage, the documents it has and a bar of its ticked
   tasks; a feature's documents in tabs, each read with a table of contents; its tasks by phase, ticked, filtered and
   handed to an agent with Copy prompt; and the constitution. It reads the files the page hands it, and writes nothing
   but a tick. */
import { viewWith } from './opened';
import { SpecKitView } from './spec-kit-view.tsx';
export { SpecKitView } from './spec-kit-view.tsx';

/* the tool, drawn with this template */
export const view = viewWith({ SpecKitView });
