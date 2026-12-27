/* A branch, tag or remote as the Git window shows it. */
import { SyncCount, type SyncWay, pressKeys } from '../../../../../../core/client/common/tool/kit';
import type { VNode } from 'preact';
import type { GitActions, RefRow } from '../git-shared';
import { ico } from '../../../../ide-symbols/0.0.1/client/public';

/* the commits a branch has to take in or to push, where it has any: the title bar's arrow in its colour, and how many */
const syncMark = (way: SyncWay, count = 0): VNode | '' =>
  count ? (
    <span
      class={'g-' + way}
      title={`${count} ${count === 1 ? 'commit' : 'commits'} to ${way === 'ahead' ? 'push' : 'update'}`}
    >
      <SyncCount way={way} count={count} />
    </span>
  ) : (
    ''
  );

export const Ref = ({ row, on }: { row: RefRow; on: GitActions }): VNode =>
  row.folder ? (
    <div
      class="row g-fold"
      data-fold={row.name}
      style={`--d:${row.depth ?? 0}`}
      onClick={() => {
        on.fold(row.name);
      }}
      role="button"
      tabIndex={0}
      aria-expanded={!!row.open}
      onKeyDown={pressKeys(() => {
        on.fold(row.name);
      })}
    >
      <span class={'tw' + (row.open ? ' open' : '')}>{ico('chev')}</span>
      {ico('folder', 'c-muted')}
      <span class="nm">{row.label}</span>
    </div>
  ) : (
    <div
      class={'row' + (row.selected ? ' sel' : '')}
      data-b={row.as ?? row.name}
      style={`--d:${row.depth ?? 0}`}
      onClick={() => {
        on.keepTo(row.name);
      }}
      role="button"
      tabIndex={0}
      aria-pressed={!!row.selected}
      onKeyDown={pressKeys(() => {
        on.keepTo(row.name);
      })}
      onContextMenu={event => {
        event.preventDefault();
        on.refMenu(row, event.clientX, event.clientY);
      }}
    >
      <span class="tw"></span>
      {ico(row.icon, row.current ? 'c-green' : 'c-muted')}
      <span class="nm">{row.label}</span>
      {row.behind || row.ahead ? (
        <span class="ref g-sync">
          {syncMark('behind', row.behind)}
          {syncMark('ahead', row.ahead)}
        </span>
      ) : row.note === undefined ? (
        ''
      ) : (
        <span class="ref">{row.note}</span>
      )}
    </div>
  );
