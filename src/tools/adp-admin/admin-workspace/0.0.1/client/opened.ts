import { type VNode, h } from 'preact';
import {
  calculate,
  checkedOut,
  detailsOf,
  sizeOf,
  sizeWords,
  stop,
  when,
} from '../../../admin-repository/0.0.1/client/public';
import { draw, type Item, type Tool } from '../../../../../core/client/portal/tool/kit';

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith =
  ({
    Repositories,
  }: {
    Repositories: (props: {
      rows: readonly RepositoryRow[];
      selected: string;
      pick: (id: string) => void;
      open: (id: string) => void;
      calculate: (id: string) => void;
      stop: (id: string) => void;
    }) => VNode;
  }): Tool =>
  (area, item, host) => {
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
      if (repository) {
        then(repository);
      }
    };
    draw(
      area,
      h(Repositories, {
        key: item.id,
        rows,
        selected: host.hierarchy.selected().id,
        pick: id => {
          of(id, repository => {
            host.hierarchy.pick(repository);
            host.shell.redraw();
          });
        },
        open: id => {
          of(id, host.shell.openDoc);
        },
        calculate: id => {
          of(id, repository => {
            calculate(host, repository);
          });
        },
        stop: id => {
          of(id, repository => {
            stop(host, repository);
          });
        },
      }),
    );
  };

export interface RepositoryRow {
  id: string;
  name: string;
  checkedOut: string;
  /* the subject of the last commit and who made it when; empty where there is none */
  commit: string;
  by: string;
  size: string;
  counting: boolean;
  /* why it has no size to count, where it has none: a clone outside the data folder */
  noSize: string;
}
