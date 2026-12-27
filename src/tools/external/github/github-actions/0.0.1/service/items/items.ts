/* The jobs of a workflow as Link lists them (src/core/platform/service/items.ts). A job is known in its file by its id,
   which people change, so the id it shares with items of other documents is kept on the file's line of links
   (format/edit.ts), which every edit keeps in step: until it is linked a job is offered by its own id, and one that was
   linked and renamed elsewhere takes the name here too. */
import {
  placedKey,
  placeOfKey,
  type ItemsForm,
  type LinkableItem,
} from '../../../../../../../core/platform/service/items';
import { setJob, withLinks } from '../../format/jobs-and-steps';
import { readWorkflow } from '../../format/read-workflow';

/* what an id of a linked job may be: what the line of links holds */
const ID = /^[0-9a-z]{1,40}$/;

export const items: ItemsForm<string> = {
  read: text => text,
  write: text => text,
  items: text => {
    const workflow = readWorkflow(text);
    return workflow.jobs.map((job): LinkableItem => {
      const id = workflow.links.get(job.id);
      return { key: id ?? placedKey(job.id), ...(id ? { id } : {}), name: job.title, path: [], what: 'Job' };
    });
  },
  update: (text, update) => {
    const workflow = readWorkflow(text);
    const place = placeOfKey(update.key);
    const job = workflow.jobs.find(one =>
      place !== undefined ? one.id === place && !workflow.links.has(one.id) : workflow.links.get(one.id) === update.key,
    );
    if (!job) {
      return undefined;
    }
    let now = text;
    if (update.name?.trim() && update.name !== job.title) {
      const renamed = setJob(now, job.id, 'name', update.name);
      now = renamed.refused === undefined ? renamed.text : now;
    }
    return update.newId ? withLinks(now, new Map([...workflow.links, [job.id, update.newId]])) : now;
  },
  accepts: id => ID.test(id),
};
