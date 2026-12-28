/* What the view of a Spec Kit folder looks like. */
import { type SpecKitPage, VIEWS } from './opened';
import type { VNode } from 'preact';
import { useSpecKitView } from './use-spec-kit-view';
import {
  PresenceRow,
  Steady,
  Tab as TabButton,
  TabStrip,
  keyScope,
} from '../../../../../../core/client/portal/tool/kit';
import { ico } from '../../../../../ide/ide-symbols/0.0.1/client/public';
import { AllTasks } from './spec-kit-view/all-tasks.tsx';
import { Constitution } from './spec-kit-view/constitution.tsx';
import { Detail } from './spec-kit-view/detail.tsx';
import { Features } from './spec-kit-view/features.tsx';
import { Overview } from './spec-kit-view/overview.tsx';

/* What the Spec Kit tool shows of a project's specifications: the list of features and the one that is selected. */
export function SpecKitView(props: { page: SpecKitPage }): VNode {
  const view = useSpecKitView(props);
  const { page, look, together, shared, menuOfDesigner, setLook, current, keys } = view;

  const shown =
    look.view === 'features' && current ? (
      <Detail view={view} one={current} />
    ) : look.view === 'features' ? (
      <Features view={view} />
    ) : look.view === 'tasks' ? (
      <AllTasks view={view} />
    ) : look.view === 'constitution' ? (
      <Constitution view={view} />
    ) : (
      <Overview view={view} />
    );

  return (
    <div class="tool sk" tabIndex={-1} ref={keyScope(keys)} onContextMenu={menuOfDesigner}>
      {/* the bar of the views stays where it is while the document area tweens, over the document as the controls of a
         canvas are */}
      <div class="sk-bar-room">
        <Steady>
          <div class="tb sk-nav">
            <TabStrip label="Views" inline>
              {VIEWS.map(([view, label, icon]) => (
                <TabButton
                  key={view}
                  data-view={view}
                  on={look.view === view}
                  choose={() => {
                    setLook({ view, feature: view === 'features' ? undefined : look.feature, file: undefined });
                  }}
                >
                  {ico(icon)}
                  {label}
                </TabButton>
              ))}
            </TabStrip>
            <span class="sp" />
            {page.locked ? (
              <span class="sk-locked" title={page.locked}>
                {ico('lock')}
                Read only
              </span>
            ) : (
              ''
            )}
          </div>
        </Steady>
      </div>
      <div class="scroll">{shown}</div>
      {shared ? <PresenceRow presence={shared} follow={id => together?.follow(id)} /> : null}
    </div>
  );
}
