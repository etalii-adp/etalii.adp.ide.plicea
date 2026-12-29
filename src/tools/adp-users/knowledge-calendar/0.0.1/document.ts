/* The document of a calendar: what its header says, the text before its entries, and the entries, in the order its file
   has them. A moment is kept as the file has it: a day (2027-01-04) for an entry that takes entire days, or a day and a
   time (2027-01-04 09:00) for one that does not. A time is that of the place the calendar is about: it is in no time
   zone, so it reads the same wherever the file is opened. */

/** An entry of a calendar. */
export interface CalendarEntry {
  /* a ShortGuid (src/core/platform/ids.ts) */
  id: string;
  title: string;
  /* when it starts and ends; of entire days the end is the last of them */
  start: string;
  end: string;
  /* how it recurs, in words (format/repeats.ts): "weekly on Monday until 2027-03-01" */
  repeats?: string;
  /* the days on which it would recur and does not */
  skips?: string[];
  colour?: string;
  icon?: string;
  tags?: string[];
  /* the item of the project it leads to, by its id */
  link?: string;
  /* what it is about, in Markdown */
  text?: string;
  /* the fields of its file the tool does not know, which it keeps as they are */
  extra?: Record<string, string>;
}
export interface CalendarDocument {
  /* the header of the file: its title, its description and what else somebody wrote there */
  header: Record<string, unknown>;
  /* the text between the header and the first entry */
  intro: string;
  entries: CalendarEntry[];
}
