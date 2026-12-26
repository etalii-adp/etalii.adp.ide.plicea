/* What the canvas of a project's structure looks like: the types of the source as the boxes of UML, or as the visual a person chose
   for them, with the shapes, the design patterns and the notes beside them, and the arrows between them as on every
   canvas. Each element shows its anchors where the pointer is on it, and all do while an arrow is drawn. What it does is
   in opened.ts. */
import type { VNode } from 'preact';
import { LevelHead, type Tool } from '../../../../../core/client/common/tool/kit';
import type { Drawn } from './opened';
import { Structure } from './structure.tsx';
import { Badge, Sketch } from './members.tsx';
import type { StructureLanguage } from '../language';
import { ofProjectWith, viewWith } from './of-project-with';
export { Sketch, Badge } from './members.tsx';
export { Structure } from './structure.tsx';

/* a project that has no canvas yet */
export const Start = ({ create, higher }: { create: (() => void) | null; higher: (() => void) | undefined }): VNode => (
  <div class="tool">
    <LevelHead up={higher} />
    <div class="ns-start">
      <span>This project has no canvas yet. It is kept as a file of its own in the folder of the project.</span>
      {create ? (
        <button type="button" class="btn" onClick={create}>
          Create Canvas
        </button>
      ) : (
        ''
      )}
    </div>
  </div>
);

const DRAWN: Drawn = { Structure, Sketch, Badge, Start };
/** The canvas of a language's projects, and the same as the button Canvas of a project it was added to shows it. */
export function structureView(language: StructureLanguage): { readonly view: Tool; readonly ofProject: Tool } {
  const view = viewWith(language, DRAWN);
  return { view, ofProject: ofProjectWith(language, view, DRAWN) };
}
