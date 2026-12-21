/* What is wrong in a knowledge table beside what keeps its tool from reading it, which its form on disk says
   (disk/disk.ts): what names a property, an option, a view or a row by an id that the table does not have, ids that
   more than one property, view or row carries, and more than one property that names the rows. Each is read as the
   designer reads it: a cell of a property that is not there is not shown, a view of one is shown without it. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import { said, twice } from '../../../../../../core/platform/service/checking';
import type { KnowledgeTableDocument, TableFilter } from '../../document';

export const checks: DocumentChecks = ({ document }) => {
  const doc = document as KnowledgeTableDocument;
  const found: string[] = [];
  const properties = new Map(doc.properties.map(one => [one.id, one]));
  twice(doc.properties, 'properties', 'id', found);
  twice(doc.views, 'views', 'id', found);
  twice(doc.rows, 'rows', 'id', found);
  const titles = doc.properties.filter(one => one.title);
  if (titles.length > 1) {
    found.push(`${titles.map(one => `"${one.name}"`).join(' and ')} each name the rows; one property names them`);
  }
  const rows = new Set(doc.rows.map(one => one.id));
  const named = (id: string | undefined, where: string): void => {
    if (id !== undefined && !properties.has(id)) {
      found.push(`${where} names the property "${id}", which the table does not have`);
    }
  };
  doc.rows.forEach((row, at) => {
    (row.cells ?? []).forEach((cell, c) => {
      const where = `rows[${at}].cells[${c}]`;
      const property = properties.get(cell.property);
      if (!property) {
        named(cell.property, where);
        return;
      }
      const options = new Set((property.options ?? []).map(one => one.id));
      for (const option of [cell.option, ...(cell.options ?? []).map(one => one.option)]) {
        if (option !== undefined && !options.has(option)) {
          found.push(`${where} chooses the option "${option}", which "${property.name}" does not offer`);
        }
      }
      if (property.type === 'relation' && !property.target) {
        for (const { row: other } of cell.rows ?? []) {
          if (!rows.has(other)) {
            found.push(`${where} names the row "${other}", which the table does not have`);
          }
        }
      }
    });
  });
  const conditions = (filters: readonly TableFilter[] | undefined, where: string): void => {
    (filters ?? []).forEach((one, at) => {
      'match' in one
        ? conditions(one.conditions, `${where}[${at}].conditions`)
        : named(one.property, `${where}[${at}]`);
    });
  };
  doc.views.forEach((view, at) => {
    const where = `views[${at}]`;
    (view.columns ?? []).forEach((one, c) => {
      named(one.property, `${where}.columns[${c}]`);
    });
    (view.sorts ?? []).forEach((one, s) => {
      named(one.property, `${where}.sorts[${s}]`);
    });
    named(view.groupBy, `${where}.groupBy`);
    named(view.freeze, `${where}.freeze`);
    conditions(view.filter, `${where}.filter`);
  });
  if (doc.activeView !== undefined && !doc.views.some(view => view.id === doc.activeView)) {
    found.push(`activeView names the view "${doc.activeView}", which the table does not have`);
  }
  return said(found);
};
