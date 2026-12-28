/* The files a project's root folder holds beside its .adp (project-format.md, section 2): what git ignores, and how git
   merges a settings file. A program that makes a project writes them. A program that opens a project without them
   says so and writes nothing. Nothing here reads a disk. */
import { PREVIEW_FILE, SETTINGS_FILE, USER_SETTINGS_FILE } from '../storage/rules/names-and-paths';

export const IGNORE_FILE = '.gitignore';
export const ATTRIBUTES_FILE = '.gitattributes';

/* what is one person's own, or made again when it is gone: never committed */
export const IGNORED: readonly string[] = [USER_SETTINGS_FILE, PREVIEW_FILE];
/* A settings file is text with LF on every system, and git merges it by keeping the lines of both sides: two people
   who each add an element to a level merge without a conflict. A document that is an .adp of its own, as a knowledge
   table, is merged the same way: two people who each add a row to it merge without a conflict. */
export const SETTINGS_ATTRIBUTES: readonly string[] = ['text', 'eol=lf', 'merge=union'];
/* The pattern that names every .adp: the settings of a folder and a document alike. The pattern `.adp` of a project
   made before a document could be an .adp names the settings of a folder alone: git gives `a/risks.adp` nothing by
   it. */
export const ADP_PATTERN = '*' + SETTINGS_FILE;

/** The .gitignore of a new project; built are the patterns of what the builds of its code leave behind. */
export const newIgnoreFile = (built: readonly string[] = []): string =>
  [...IGNORED, ...(built.length ? ['', '# what the builds of the code leave behind', ...built] : [])]
    .map(line => line + '\n')
    .join('');
export const newAttributesFile = (): string => `${ADP_PATTERN} ${SETTINGS_ATTRIBUTES.join(' ')}\n`;

/* The lines of such a file, without the space and the CR around them. A line that is commented out begins with its
   `#` and so names nothing. */
const lines = (text: string): string[] => text.split('\n').map(line => line.trim());

/* What a project's root files lack, in words for the person, given their text or undefined for a file that is not
   there. Nothing is said of a root that has all of it. documents says that the project holds a document that is an
   .adp of its own: only then is it said that such a file is not merged as a settings file is. */
export function rootWarnings(ignore: string | undefined, attributes: string | undefined, documents = false): string[] {
  const warnings: string[] = [];
  const ignored = new Set(lines(ignore ?? ''));
  const missing = IGNORED.filter(name => !ignored.has(name));
  if (missing.length) {
    warnings.push(
      `${IGNORE_FILE} of the project does not name ${missing.join(' and ')}: git will offer what is one person's own for a commit.`,
    );
  }
  const givenBy = (...patterns: string[]): string[] =>
    lines(attributes ?? '')
      .map(line => line.split(/\s+/))
      .filter(([pattern]) => pattern !== undefined && patterns.includes(pattern))
      .flatMap(([, ...rest]) => rest);
  const lackingOf = (given: string[]): string[] => SETTINGS_ATTRIBUTES.filter(attribute => !given.includes(attribute));
  const lacking = lackingOf(givenBy(SETTINGS_FILE, ADP_PATTERN));
  if (lacking.length) {
    warnings.push(
      `${ATTRIBUTES_FILE} of the project does not give ${SETTINGS_FILE} files ${lacking.join(' and ')}: two people who add to one level will get a conflict.`,
    );
  }
  const ofDocuments = documents ? lackingOf(givenBy(ADP_PATTERN)) : [];
  if (ofDocuments.length) {
    warnings.push(
      `${ATTRIBUTES_FILE} of the project does not hold the line "${ADP_PATTERN} ${SETTINGS_ATTRIBUTES.join(' ')}": two people who add to one document that is a file of its own will get a conflict.`,
    );
  }
  return warnings;
}
