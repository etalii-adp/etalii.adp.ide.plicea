/* What the constitution of a project looks like. */
import type { VNode } from 'preact';
import { Reading } from '../task-row.tsx';
import { Tab as TabButton, TabStrip } from '../../../../../../../core/client/portal/tool/kit';
import { nth, present } from '../../../../../../../core/platform/present';
import type { SpecKitShown } from '../use-spec-kit-view';

/** The constitution of a project, and the other documents it remembers. */
export function Constitution({ view }: { view: SpecKitShown }): VNode {
  const { page, look, setLook, root, project, follow } = view;
  const docs = [project.constitution, ...project.memory].filter((p): p is string => !!p);
  if (!docs.length) {
    return <p class="sk-empty sk-page">This project has no constitution yet.</p>;
  }
  const path = docs.includes(look.file ?? '') ? present(look.file, 'look.file') : nth(docs, 0);
  const read = page.read(path);
  const under = (root ? root + '/' : '') + '.specify/memory/';
  return (
    <div class="sk-page sk-constitution">
      {docs.length > 1 ? (
        <TabStrip label="Documents" class="sk-files">
          {docs.map(one => (
            <TabButton
              key={one}
              on={one === path}
              choose={() => {
                setLook({ file: one });
              }}
            >
              {one === project.constitution ? 'Constitution' : one.slice(under.length).replace(/\.md$/, '')}
            </TabButton>
          ))}
        </TabStrip>
      ) : (
        ''
      )}
      <div class="sk-body">
        {read === undefined ? (
          <p class="sk-empty">Reading</p>
        ) : read === null ? (
          <p class="sk-empty">{path} cannot be read.</p>
        ) : (
          <Reading key={path} text={read.text} path={path} follow={follow} />
        )}
      </div>
    </div>
  );
}
