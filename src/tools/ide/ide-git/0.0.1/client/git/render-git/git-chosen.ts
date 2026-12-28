/* What the Git window shows of the commit that is chosen, and the keys of its list. */
import {
  ALL,
  DAYS,
  type Listed,
  OWN,
  ROOT_COLOURS,
  closesFolder,
  mine,
  opensFolder,
  refRows,
  sizes,
} from '../ref-rows';
import { fileDiff, fileMenu, gitWindow, readDetails, shownOf } from './git-shared';
import { $, type Commit, clamp, draw, follow } from '../../../../../../../core/client/portal/tool/kit';
import { EVERY_ROOT, act, body, byId, copy, linkedRepos, menu, menuAt, openDoc, project, storage } from '../../reach';
import { type ComponentChild, Fragment, h } from 'preact';
import { Git } from '../git-window.tsx';
import { nonEmpty, present } from '../../../../../../../core/platform/present';
import { whenOf } from '../../../../../../../core/storage/text';
import { commitKey } from '../../git-graph';
import { FILES_AT_ONCE } from '../../../../../../../core/storage/changes';
import type { GitLog } from '../../../../../../../core/client/contract/types';
import type { GitListParts } from './git-list';

/* what it is handed */
interface FillGitChosenPartsGiven {
  readonly log: GitLog;
  readonly tabs: ComponentChild;
  readonly git: typeof project.git;
  readonly commits: readonly Commit[];
  readonly now: Date;
}

/** What the Git window shows of the commit that is chosen, and the keys of its list. */
export function fillGitChosen(
  { log, tabs, git, commits, now }: FillGitChosenPartsGiven,
  { listed, linked, every, labels, roots, letters, graph, again, readOn }: GitListParts,
): void {
  const chosenOf = listed ? listed.root : log.selectedOf;
  const chosen: Listed | undefined =
    listed ??
    (gitWindow.details?.hash === log.selected && gitWindow.detailsIn === chosenOf ? gitWindow.details : undefined);
  if (listed || log.selected) {
    readDetails(listed?.hash ?? log.selected, chosenOf);
  }
  draw(
    body('git'),
    h(
      Fragment,
      null,
      tabs,
      h(Git, {
        head: git.branch
          ? {
              name: git.branch,
              as: 'HEAD',
              kind: 'local',
              label: 'HEAD (Current Branch)',
              icon: 'branch',
              current: true,
              selected: log.branch === git.branch,
            }
          : null,
        local: refRows('local'),
        remote: refRows('remote'),
        tags: refRows('tag', 'tagi'),
        linked: linkedRepos(),
        at: new Map(git.linked.map(one => [one.id, one.at])),
        filters: {
          ...(git.linked.length ? { repository: linked ? linked.name : every ? ALL : OWN } : {}),
          branch: linked ? linked.at : (nonEmpty(log.branch) ?? 'All'),
          user: nonEmpty(log.user) ?? 'All',
          date: log.days ? 'Last ' + (log.days === 1 ? '24 hours' : '7 days') : 'All',
        },
        sizes,
        rows: commits.map((commit, i) => ({
          at: i,
          commit,
          when: whenOf(commit.at, now),
          selected: commit === listed,
          labels: labels.get(commitKey(commit.root, commit.hash)) ?? [],
          /* the repository a commit is of is said where the log has those of several */
          ...(every
            ? {
                root: {
                  name: git.linked.find(one => one.id === commit.root)?.name ?? OWN,
                  colour: `var(--${ROOT_COLOURS[Math.max(0, roots.indexOf(commit.root)) % ROOT_COLOURS.length]})`,
                  named: gitWindow.rootsNamed,
                  letters,
                },
              }
            : {}),
        })),
        graph,
        more: git.more,
        shown: chosen ? shownOf(chosen, chosenOf, now) : null,
        on: {
          search: text => {
            log.search = text.toLowerCase();
            mine.changed();
          },
          /* the log of every repository, of the project's own, or of one a link reads: of what that link follows */
          repositories: button => {
            menuAt(button, [
              {
                label: ALL,
                checked: every,
                action: () => {
                  log.root = EVERY_ROOT;
                  log.branch = null;
                  again();
                },
              },
              '-',
              {
                label: OWN,
                checked: !linked && !every,
                action: () => {
                  log.root = '';
                  /* a commit of a linked repository is none of this log */
                  if (log.selectedOf) {
                    [log.selected, log.selectedOf] = ['', ''];
                  }
                  again();
                },
              },
              ...git.linked.map(one => ({
                label: one.name,
                hint: one.at,
                checked: one === linked,
                action: () => {
                  log.root = one.id;
                  log.selected = '';
                  log.selectedOf = '';
                  again();
                },
              })),
            ]);
          },
          /* the stripes say the names of the repositories, or no longer */
          nameRoots: () => {
            gitWindow.rootsNamed = !gitWindow.rootsNamed;
            mine.changed();
          },
          /* a branch that is chosen is one of the project's own repository, whose log shows then */
          branches: button => {
            menuAt(button, [
              {
                label: 'All branches',
                checked: !linked && !log.branch,
                action: () => {
                  if (linked) {
                    log.root = EVERY_ROOT;
                  }
                  log.branch = null;
                  again();
                },
              },
              '-',
              ...project.git.refs.map(ref => ({
                label: ref.name,
                checked: !linked && log.branch === ref.name,
                action: () => {
                  if (linked) {
                    log.root = EVERY_ROOT;
                  }
                  log.branch = ref.name;
                  again();
                },
              })),
            ]);
          },
          users: button => {
            const me = storage.identity.user.name;
            menuAt(button, [
              {
                label: 'Everyone',
                checked: !log.user,
                action: () => {
                  log.user = null;
                  again();
                },
              },
              {
                label: 'Me',
                checked: log.user === me,
                action: () => {
                  log.user = me;
                  again();
                },
              },
              '-',
              ...project.git.people
                .filter(person => person !== me)
                .map(person => ({
                  label: person,
                  checked: log.user === person,
                  action: () => {
                    log.user = person;
                    again();
                  },
                })),
            ]);
          },
          dates: button => {
            menuAt(
              button,
              DAYS.map(([days, label]) => ({
                label,
                checked: log.days === days,
                action: () => {
                  log.days = days;
                  again();
                },
              })),
            );
          },
          fetch: () => void act(project.git.fetch()),
          keepTo: ref => {
            log.branch = !linked && log.branch === ref ? null : ref;
            if (linked) {
              log.root = EVERY_ROOT;
            }
            again();
          },
          fold: folder => {
            if (!opensFolder(folder)) {
              closesFolder(folder);
            }
            mine.changed();
          },
          refMenu: (row, x, y) => {
            const ref = git.refs.find(one => one.kind === row.kind && one.name === row.name);
            if (ref) {
              menu(gitWindow.offeredOnRef(ref), x, y);
            }
          },
          /* the bar is followed until it is let go: the branches grow to the right, the details to the left */
          resize: (part, event) => {
            const bar = event.currentTarget as HTMLElement;
            const [box, from] = [present(bar.parentElement, 'bar.parentElement'), sizes[part]];
            follow(event, bar, {
              move: dx => {
                sizes[part] = clamp(part === 'branches' ? from + dx : from - dx, 120, 640);
                box.style.setProperty(part === 'branches' ? '--g-br' : '--g-det', sizes[part] + 'px');
              },
            });
          },
          select: commit => {
            log.selected = commit.hash;
            log.selectedOf = commit.root;
            mine.changed();
          },
          moreFiles: () => {
            gitWindow.filesAsked += FILES_AT_ONCE;
            mine.changed();
          },
          fileDiff,
          fileMenu,
          menu: (commit, x, y) => {
            log.selected = commit.hash;
            log.selectedOf = commit.root;
            mine.changed();
            /* a commit of a linked repository is read: nothing of it is taken into what is checked out here */
            if (commit.root) {
              menu(
                [
                  {
                    label: 'Copy Revision Number',
                    action: () => {
                      copy(commit.full);
                    },
                  },
                ],
                x,
                y,
              );
            } else {
              gitWindow.offered(commit, x, y);
            }
          },
          scrolled: readOn,
          /* a linked repository in the branch tree opens that item */
          open: itemId => {
            const item = byId(itemId);
            if (item) {
              openDoc(item);
            }
          },
        },
      }),
    ),
  );
  readOn($('#g-rows', body('git')));
}
