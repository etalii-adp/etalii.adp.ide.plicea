/* The records Plicea writes of itself (src/core/log.ts): where they go, from which level on, and what is written of an
   error; and the program's lines of JSON (src/service/logging.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aboutOf, ignored, log, logLevelOf, logsTo, type LogRecord } from '../../src/core/log';
import { faultIn } from '../../src/core/environment';
import { nth } from '../../src/core/platform/present';

const kept = (from: Parameters<typeof logsTo>[1]): LogRecord[] => {
  const records: LogRecord[] = [];
  logsTo(record => records.push(record), from);
  return records;
};

test('a record goes where the records were said to go, from the level that is kept on', () => {
  const records = kept('info');
  log.debug('here', 'under the level');
  log.info('here', 'at the level');
  log.error('there', 'over it', new RangeError('too far'));
  assert.deepEqual(
    records.map(record => [record.level, record.where, record.words]),
    [
      ['info', 'here', 'at the level'],
      ['error', 'there', 'over it'],
    ],
  );
  assert.equal(nth(records, 0).about, undefined);
  const about = nth(records, 1).about as { name: string; message: string; stack: string };
  assert.equal(about.name, 'RangeError');
  assert.equal(about.message, 'too far');
  assert.match(about.stack, /too far/);
});

test('an error that is let go is written down at debug, and gives nothing back', async () => {
  const records = kept('debug');
  const answer = await Promise.reject<string>(new Error('gone')).catch(ignored('storage/link'));
  assert.equal(answer, undefined);
  assert.equal(records.length, 1);
  assert.equal(nth(records, 0).level, 'debug');
  assert.equal(nth(records, 0).where, 'storage/link');
  assert.equal((nth(records, 0).about as { message: string }).message, 'gone');
  /* and is not written where debug is not kept */
  const quiet = kept('warn');
  await Promise.reject(new Error('gone')).catch(ignored('storage/link'));
  assert.equal(quiet.length, 0);
});

test('a sink that fails stops nothing', () => {
  logsTo(() => {
    throw new Error('the output is closed');
  }, 'debug');
  assert.doesNotThrow(() => {
    log.error('here', 'said all the same');
  });
});

test('what an error carries beside its message is written, and a value that is no error is written as it is', () => {
  const refused = Object.assign(new Error('no such file'), { code: 'ENOENT' });
  assert.equal((aboutOf(refused) as { code: string }).code, 'ENOENT');
  assert.deepEqual(aboutOf({ path: 'a/b' }), { path: 'a/b' });
  assert.equal(logLevelOf('DEBUG'), 'debug');
  assert.equal(logLevelOf('loud'), undefined);
  assert.equal(logLevelOf(undefined), undefined);
});

test('the program does not start with a level that is none, and says which there are', () => {
  assert.equal(faultIn({}), undefined);
  assert.equal(faultIn({ PLICEA_LOG: '' }), undefined);
  assert.equal(faultIn({ PLICEA_LOG: ' debug ' }), undefined);
  assert.equal(faultIn({ PLICEA_LOG: 'loud' }), 'PLICEA_LOG is "loud", which is none of debug, info, warn, error.');
});
