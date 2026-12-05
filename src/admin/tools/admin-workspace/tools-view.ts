/* Designer: a workspace as the table of its repositories (spec 101, FR-030, FR-032): what is checked out in each, its
   last commit, and what it takes on disk once that was asked for. */
import { h } from 'preact';
import { draw } from '../../../common/dom';
import { byId } from '../../../common/ide/model';
import { openDoc, pick } from '../../../common/ide/open';
import { repaint } from '../../../common/ide/repaint';
import { state } from '../../../common/ide/state';
import type { Tool } from '../../../common/ide/tools/shared';
import type { Item } from '../../../common/ide/types';
import { calculate, checkedOut, detailsOf, sizeOf, sizeWords, stop, when } from '../admin-repository/tools-facts';
import { Repositories, type RepositoryRow } from './tools-view.tsx';

export const view: Tool = (area, item) => {
  const rows = (item.children ?? []).map((repository): RepositoryRow => {
    const read = detailsOf(repository);
    const size = sizeOf(repository);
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
    const repository = byId(id);
    if (repository) then(repository);
  };
  draw(
    area,
    h(Repositories, {
      key: item.id,
      rows,
      selected: state.selected.id,
      pick: id =>
        of(id, repository => {
          pick(repository);
          repaint('editor');
        }),
      open: id => of(id, openDoc),
      calculate: id => of(id, calculate),
      stop: id => of(id, stop),
    }),
  );
};
