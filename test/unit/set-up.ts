/* A program of a test that is set up (spec 101): the folders of the system as a set-up leaves them, with an
   administrator and a data folder, so that the user portal the test works on is open. No password here is anybody's. */
import { join } from 'node:path';
import { newShortGuid } from '../../src/core/storage/ids';
import { SetUp } from '../../src/core/service/workspace/admin/setup';
import type { Clock } from '../../src/core/service/workspace/accounts';
import type { Folders } from '../../src/core/service/workspace/system';

export const ADMIN = { name: 'administrator', password: 'a pass phrase of the administrator of the test' };
const NOW: Clock = { now: () => Date.now(), wait: () => Promise.resolve() };

/* sets a program up in the folders of a test, and gives what it is set up with */
export async function setUpIn(folders: Folders, clock: Clock = NOW): Promise<SetUp> {
  const setUp = await SetUp.open(folders, clock, newShortGuid);
  await setUp.setUp(ADMIN.name, ADMIN.password, join(folders.data, 'data'));
  return setUp;
}
