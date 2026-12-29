/* What one feature looks like. */
import { counted } from '../opened';
import type { VNode } from 'preact';
import type { Known, SpecKitShown } from '../use-spec-kit-view';
import { Bar, Reading, Source, StageChip } from '../task-row.tsx';
import { type Document, TABS, type Tab } from '../../format/project';
import { Tab as TabButton, TabStrip } from '../../../../../../../core/client/portal/tool/kit';
import { ico } from '../../../../../../ide/ide-symbols/0.0.1/client/public';
import { TaskList, TaskTools } from './tasks.tsx';

/** One feature, with its documents. */
export function Detail({ view, one }: { view: SpecKitShown; one: Known }): VNode {
  const { page, look, setLook, follow } = view;
  const { feature } = one;
  const tabs = TABS.filter(tab => feature.documents.some(d => d.tab === tab));
  const tab: Tab = tabs.includes(look.tab as Tab) ? (look.tab as Tab) : (tabs[0] ?? 'Specification');
  const files = feature.documents.filter(d => d.tab === tab);
  const file: Document | undefined = files.find(d => d.path === look.file) ?? files[0];
  const read = file ? page.read(file.path) : undefined;
  const body = (): VNode => {
    if (!file) {
      return <p class="sk-empty">This feature has no documents yet.</p>;
    }
    if (read === undefined) {
      return <p class="sk-empty">Reading {file.name}</p>;
    }
    if (read === null) {
      return <p class="sk-empty">{file.name} cannot be read.</p>;
    }
    if (tab === 'Tasks' && !look.source && one.tasks) {
      const shown = one.tasks.tasks.length;
      return (
        <>
          <TaskTools view={view} tasks={one.tasks} withPhase count={`${one.done} of ${counted(shown, 'task')} done`} />
          <TaskList view={view} one={one} path={file.path} grouped />
        </>
      );
    }
    if (look.source || !file.markdown) {
      return <Source text={read.text} line={look.line} highlight={page.highlight} />;
    }
    return <Reading key={file.path} text={read.text} path={file.path} follow={follow} />;
  };
  return (
    <div class="sk-page sk-detail" data-open={feature.folder}>
      <div class="sk-head">
        <button
          class="ib"
          title="All features"
          aria-label="All features"
          onClick={() => {
            setLook({ feature: undefined });
          }}
        >
          {ico('left')}
        </button>
        <span class="sk-num">#{feature.number}</span>
        <h2 class="sk-title">{one.title}</h2>
        <StageChip stage={one.stage} />
        {one.all ? <Bar done={one.done} all={one.all} /> : ''}
      </div>
      <div class="sk-about">
        {one.status ? (
          <div>
            <b>Status</b> {one.status}
          </div>
        ) : (
          ''
        )}
        {one.branch ? (
          <div>
            <b>Branch</b> <code>{one.branch}</code>
          </div>
        ) : (
          ''
        )}
        {one.companion ? (
          <div>
            <b>Companion</b> {[one.companion.step, one.companion.status].filter(Boolean).join(' · ')}
          </div>
        ) : (
          ''
        )}
        <div>
          <b>Folder</b> <code>{feature.folder}/</code>
        </div>
      </div>
      <div class="sk-docbar">
        <TabStrip label="Documents of the feature" inline>
          {tabs.map(name => (
            <TabButton
              key={name}
              on={name === tab}
              choose={() => {
                setLook({ tab: name, file: undefined, source: false, line: undefined });
              }}
            >
              {name}
              {name === 'Tasks' && one.all ? (
                <span class="sk-count">
                  {' '}
                  {one.done}/{one.all}
                </span>
              ) : (
                ''
              )}
            </TabButton>
          ))}
        </TabStrip>
        <span class="sp" />
        {file ? (
          <button
            class={'ib' + (look.source ? ' on' : '')}
            title={look.source ? 'Show it as it reads' : 'Show its text'}
            aria-pressed={!!look.source}
            onClick={() => {
              setLook({ source: !look.source, line: undefined });
            }}
          >
            {ico('code')}
          </button>
        ) : (
          ''
        )}
      </div>
      {files.length > 1 ? (
        <TabStrip label="Files" class="sk-files">
          {files.map(d => (
            <TabButton
              key={d.path}
              on={d === file}
              choose={() => {
                setLook({ file: d.path, line: undefined });
              }}
            >
              {d.name}
            </TabButton>
          ))}
        </TabStrip>
      ) : (
        ''
      )}
      <div class="sk-body">{body()}</div>
    </div>
  );
}
