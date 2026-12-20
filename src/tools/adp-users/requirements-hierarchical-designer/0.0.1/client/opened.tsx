/* What the Hierarchical Requirement Designer draws in the document area: the hierarchy surface, with who else works
   on the document above it. Everything it works out is in opened.ts. */
import { PresenceRow } from '../../../../../core/client/common/tool/kit';
import { LinkIcon } from '../../../../ide/ide-links/0.0.1/client/public';
import { hierarchicalRequirementSurface } from './definition';
import { type RequirementsPage, useDesigner, viewWith } from './opened';
import { Extras } from './surface/extras';
import { HierarchySurface } from './surface/surface.tsx';

/* the icon after the title of an entry that is linked with items of other documents */
const LinkMark = ({ go }: { go: (from: HTMLElement) => void }) => (
  <span class="hs-link-mark">
    <LinkIcon go={go} />
  </span>
);

function Designer(page: RequirementsPage) {
  const { model, onGesture, onShortcut, selected, onSelectNode, pending, shared, follow, extras, onMenu } = useDesigner(
    page,
    LinkMark,
  );
  return (
    <div class="tool hr-designer" onContextMenu={onMenu}>
      <Extras.Provider value={extras}>
        <HierarchySurface
          model={model}
          definition={hierarchicalRequirementSurface}
          onGesture={onGesture}
          onShortcut={onShortcut}
          selectedNode={selected}
          onSelectNode={onSelectNode}
          pendingEdits={pending}
        />
      </Extras.Provider>
      {shared ? <PresenceRow presence={shared} follow={follow} /> : null}
    </div>
  );
}

export const view = viewWith({ Designer });
