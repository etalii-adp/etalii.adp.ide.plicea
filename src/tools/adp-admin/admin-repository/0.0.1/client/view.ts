/* Designer: a repository as a form (spec 101, FR-031, FR-032): its remotes and their addresses, what is checked out,
   the last commit, how far it is ahead and behind, its changed files and its branches, and what it takes on disk.
   Nothing of a user's documents shows, and no address holds what signs in. */
import { h } from 'preact';
import { UserForm, type Section } from '../../../admin-user/0.0.1/client/public';
import { checkedOut, detailsOf, sizeOf, sizeWords, when } from './facts';
import { draw, type Tool } from '../../../../../core/client/common/tool/kit';

export const view: Tool = (area, item, host) => {
  const read = detailsOf(host, item);
  const sections: Section[] = [];
  if (!read) {
    sections.push(['Repository', [['Name', item.name]]]);
  } else if (!read.repository) {
    sections.push([
      'Repository',
      [
        ['Name', item.name],
        ['State', 'There is no repository in its folder.', 'ar-state'],
        ...(read.outside ? [['Folder', read.outside, 'ar-outside'] as const] : []),
      ],
    ]);
  } else {
    const last = read.lastCommit;
    sections.push(
      [
        'Repository',
        [
          ['Name', item.name],
          ['Checked out', checkedOut(read), 'ar-checked-out'],
          ['Follows', read.upstream || 'No branch of a remote', 'ar-upstream'],
          ['Ahead and behind', read.upstream ? `${read.ahead} ahead, ${read.behind} behind` : '', 'ar-ahead'],
          ['Changed files', String(read.changedFiles), 'ar-changed'],
          ['Branches', read.branches.join(', '), 'ar-branches'],
          ...(read.outside ? [['Folder', `${read.outside} (outside the data folder)`, 'ar-outside'] as const] : []),
        ],
      ],
      [
        'Last commit',
        last
          ? [
              ['Subject', last.subject, 'ar-subject'],
              ['Author', last.author, 'ar-author'],
              ['Date', when(last.date)],
              ['Commit', last.hash.slice(0, 10)],
            ]
          : [['Subject', 'No commit yet', 'ar-subject']],
      ],
      [
        'Remotes',
        read.remotes.flatMap(remote =>
          remote.push && remote.push !== remote.fetch
            ? [[`${remote.name} (fetch)`, remote.fetch] as const, [`${remote.name} (push)`, remote.push] as const]
            : [[remote.name, remote.fetch] as const],
        ),
      ],
    );
  }
  if (read && !read.outside) {
    const size = sizeOf(host, item);
    sections.push([
      'Size on disk',
      [['Size', sizeWords(size), 'ar-size'], ...(size?.at ? [['Counted', when(size.at), 'ar-counted'] as const] : [])],
    ]);
  }
  draw(area, h(UserForm, { key: item.id, sections }));
};

/* the way it shows */
export const shows = ['form'] as const;
