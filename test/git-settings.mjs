/* What the tests count on of git, whatever the computer is set to: a file comes out of git with the line endings it
   went in with. Git for Windows turns core.autocrlf on for the whole computer, and then a file a test wrote with LF
   is checked out with CRLF, git warns about it in every answer, and what a test compares differs. Importing this
   sets it for the git a test runs itself and for every program it starts; the run of the first start
   (test/start/first-run.mjs) does not, because it has git as a person has it. */
import './temp-folder.mjs';
export const GIT_SETTINGS = { GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'core.autocrlf', GIT_CONFIG_VALUE_0: 'false' };
Object.assign(process.env, GIT_SETTINGS);
