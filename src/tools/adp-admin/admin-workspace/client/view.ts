/* Designer: a workspace as the table of its repositories (spec 101, FR-030, FR-032): what is checked out in each, its
   last commit, and what it takes on disk once that was asked for. */
import { h } from 'preact';
import { calculate, checkedOut, detailsOf, sizeOf, sizeWords, stop, when } from '../../admin-repository/client/public';
import { Repositories, type RepositoryRow } from './view.tsx';
import { draw, type Item, type Tool } from '../../../../core/client/common/tool/kit';

export const view: Tool = (area, item, host) => {
  const rows = (item.children ?? []).map((repository): RepositoryRow => {
    const read = detailsOf(host, repository);
    const size = sizeOf(host, repository);
    const last = read?.repository ? read.lastCommit : undefined;
    return {
      id: repository.id,
      name: repository.name,
      checkedOut: checkedOut(read),
      commit: last?.subject ?? (read?.repository ? 'No commit yet' : ''),
      by: last ? `${last.author}, ${when(last.date)}` : '',
      size: sizeWords(size),
      counting: size?.state === 'counting',
      noSize: read?.outside ? 'Outside the data folder' : '',
    };
  });
  const of = (id: string, then: (item: Item) => void): void => {
    const repository = host.hierarchy.byId(id);
    if (repository) then(repository);
  };
  draw(
    area,
    h(Repositories, {
      key: item.id,
      rows,
      selected: host.hierarchy.selected().id,
      pick: id =>
        of(id, repository => {
          host.hierarchy.pick(repository);
          host.shell.redraw();
        }),
      open: id => of(id, host.shell.openDoc),
      calculate: id => of(id, repository => calculate(host, repository)),
      stop: id => of(id, repository => stop(host, repository)),
    }),
  );
};
