/* What the Commit window shows of the changes, and what its buttons do. */
import {
  MESSAGE_HEIGHT,
  chooses,
  choosesAsBefore,
  closesRow,
  everyChosen,
  filesOf,
  listed,
  mine,
  opensEveryRow,
  opensRow,
  refresh,
  shown,
  shownOf,
  ticked,
} from '../commit';
import { type CommitLine, type CommitRow, type CommitTab, fileKey } from '../commit-shared';
import { present } from '../../../../../../core/platform/present';
import { $, $maybe, KEYS, clamp, draw, follow } from '../../../../../../core/client/portal/tool/kit';
import { act, askConflicts, askPush, menu, project, state } from '../../../../ide-git/0.0.1/client/public';
import { commitWindow, rollbackSelected, rowEntries, rowMenu } from './commit-shared';
import { shelveSilently } from '../shelf';
import { type Attributes, Fragment, type VNode, h } from 'preact';
import { Commit } from '../commit-window.tsx';
import { firstLine, jump, showDiff } from '../text-of';

/* what it is handed */
interface FillCommitPanelPartsGiven {
  readonly git: typeof project.git;
  readonly panel: HTMLElement;
  readonly tabs: VNode<Attributes & { tab: CommitTab; pick: (to: CommitTab) => void }> | null;
}

/** What the Commit window shows of the changes, and what its buttons do. */
export function fillCommitPanel({ git, panel, tabs }: FillCommitPanelPartsGiven): void {
  const lists = listed();
  /* what was ticked of a file that is no longer changed is forgotten */
  const here = new Set(
    lists.flatMap(list => list.groups.flatMap(group => group.files.map(file => fileKey(group.item.id, file.file)))),
  );
  for (const one of everyChosen()) {
    if (!here.has(one)) {
      choosesAsBefore(one);
    }
  }
  const picked = lists.flatMap(list =>
    list.groups.flatMap(group =>
      group.files
        .filter(file => ticked(group.item.id, file.file))
        .map(file => ({ item: group.item, file: file.file, vcs: file.vcs })),
    ),
  );
  /* what the last commit of a repository says */
  const lastOf = (root: string | undefined): string =>
    git.linked.find(one => one.id === root)?.lastMessage ?? git.lastMessage;
  const lines = shownOf(lists);
  const lineOf = (row: CommitRow): CommitLine =>
    present(
      lines.find(
        line =>
          line.row.list === row.list &&
          !line.row.repository === !row.repository &&
          line.row.group === row.group &&
          line.row.file === row.file,
      ),
      'lines.find(line => line.row.list === row.list && line.row...',
    );
  const message = (): HTMLTextAreaElement => $<HTMLTextAreaElement>('#cm-msg', panel);
  const says = (text: string): void => {
    state.commitMessage = text;
    mine.changed();
  };
  /* the repositories that are committed in: those of the files that are ticked */
  const roots = [...new Set(picked.map(file => git.rootOf(file)))];
  const commit = async (push: boolean): Promise<void> => {
    const field = message();
    if (!field.value.trim()) {
      field.focus();
    }
    if (!(await act(project.git.commit(field.value, picked, false, commitWindow.amend)))) {
      return;
    }
    state.commitMessage = '';
    commitWindow.amend = false;
    commitWindow.typed = '';
    shown();
    /* "Commit and Push": the commit is made, and what goes out shows before it goes; of more than one repository the
       first is shown */
    if (push) {
      askPush(roots[0]);
    }
  };
  /* ticks files in or out of the commit, and shows what that leaves */
  const tick = (row: CommitRow, on: boolean): void => {
    for (const file of filesOf(lists, row)) {
      chooses(fileKey(file.item.id, file.file), on);
    }
    state.commitMessage = message().value;
    mine.changed();
  };
  /* what is typed stays as it is over a row that is selected, opened or closed */
  const again = (): void => {
    state.commitMessage = message().value;
    mine.changed();
  };
  const select = (line: CommitLine | undefined): void => {
    if (!line) {
      return;
    }
    commitWindow.selected = line.key;
    again();
    $maybe('.sel', panel)?.scrollIntoView({ block: 'nearest' });
  };
  const toggle = (line: CommitLine): void => {
    if (line.file) {
      return;
    }
    if (!opensRow(line.key)) {
      closesRow(line.key);
    }
    again();
  };
  /* "Shelve Silently": the files of the row that is selected, or of the active changelist where none is, under the
     name of their changelist */
  const shelve = (): void => {
    const line =
      lines.find(one => one.key === commitWindow.selected) ?? lines.find(one => one.list.active && !one.group);
    if (!line) {
      return;
    }
    const name =
      line.list.unversioned || line.repository ? (lists.find(one => one.active)?.name ?? '') : line.list.name;
    shelveSilently(filesOf(lists, line.row), name);
  };
  draw(
    panel,
    h(
      Fragment,
      null,
      tabs,
      h(Commit, {
        branch: git.branch,
        operation: git.operation,
        conflicts: git.conflicts.length,
        unavailable: git.unavailable,
        lines,
        selected: commitWindow.selected,
        picked: picked.length,
        message: state.commitMessage ?? git.suggestedMessage,
        amend: commitWindow.amend,
        recent: git.recentMessages.length,
        box: commitWindow.messageHeight,
        on: {
          select: row => {
            select(lineOf(row));
          },
          toggle: row => {
            toggle(lineOf(row));
          },
          tick,
          menu: (row, x, y) => {
            select(lineOf(row));
            rowMenu(lists, lineOf(row), x, y);
          },
          /* a double click opens or closes a changelist, jumps to the source of an item, and shows the difference of
             a file */
          act: row => {
            row.group === undefined
              ? toggle(lineOf(row))
              : row.file === undefined
                ? jump(lineOf(row))
                : showDiff(lineOf(row));
          },
          /* The keys of a row's menu do what the menu does, and Shelve Silently what the button does; the arrows go
             from row to row and open and close one, and the space bar ticks the selected row. A key that is pressed in
             a tick box is that box's own. */
          keys: {
            commands: () => {
              const line = lines.find(one => one.key === commitWindow.selected);
              if (!line) {
                return [];
              }
              return [
                ...rowEntries(lists, line),
                {
                  label: 'Shelve Silently',
                  shortcut: KEYS.shelveSilently,
                  disabled: line.ticks.length ? null : 'Nothing is ticked',
                  action: shelve,
                },
              ];
            },
            keys: event => {
              if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
                return false;
              }
              const at = lines.findIndex(line => line.key === commitWindow.selected);
              const line: CommitLine | undefined = lines[at];
              if (event.key === 'ArrowDown') {
                select(lines[Math.min(at + 1, lines.length - 1)]);
              } else if (event.key === 'ArrowUp') {
                select(lines[Math.max(at - 1, 0)]);
              } else if (!line) {
                return false;
              } else if (event.key === (line.open ? 'ArrowLeft' : 'ArrowRight') && !line.file) {
                toggle(line);
              } else if (event.key === ' ' && !(event.target instanceof HTMLInputElement) && line.ticks.length) {
                tick(line.row, !line.ticks.every(Boolean));
              } else {
                return false;
              }
              return true;
            },
          },
          message: text => {
            state.commitMessage = text;
          },
          /* the bar is followed until it is let go: dragged up the message grows and the changes have less room, down
             to a few rows of them */
          resize: event => {
            const bar = event.currentTarget as HTMLElement;
            const box = bar.nextElementSibling as HTMLElement;
            const [from, most] = [
              commitWindow.messageHeight,
              commitWindow.messageHeight +
                present(bar.previousElementSibling, 'bar.previousElementSibling').clientHeight -
                60,
            ];
            follow(event, bar, {
              move: (_dx, dy) => {
                commitWindow.messageHeight = clamp(from - dy, MESSAGE_HEIGHT, Math.max(MESSAGE_HEIGHT, most));
                box.style.setProperty('--cm-msg', commitWindow.messageHeight + 'px');
              },
            });
          },
          recent: button => {
            const rect = button.getBoundingClientRect();
            menu(
              git.recentMessages.map(recent => ({
                label: firstLine(recent),
                action: () => {
                  says(recent);
                },
              })),
              rect.left,
              rect.bottom + 3,
            );
          },
          /* an amended commit starts from the message of the last one; what was typed comes back when it is not asked
           for after all */
          amend: on => {
            commitWindow.amend = on;
            if (on) {
              commitWindow.typed = message().value;
            }
            says(on ? lastOf(roots[0]) || commitWindow.typed : commitWindow.typed);
          },
          commit: push => void commit(push),
          rollback: rollbackSelected,
          diff: () => {
            showDiff(lines.find(line => line.key === commitWindow.selected));
          },
          resolve: askConflicts,
          shelve,
          refresh,
          unfold: open => {
            opensEveryRow();
            if (!open) {
              for (const line of shownOf(lists)) {
                if (!line.file) {
                  closesRow(line.key);
                }
              }
            }
            again();
          },
        },
      }),
    ),
  );
}
