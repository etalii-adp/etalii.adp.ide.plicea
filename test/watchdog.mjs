/* A test script that says nothing for a long time has hung: a page that never answers, a server that never closes, a
   promise nobody settles. Without this, such a script holds its job until the limit of the CI cancels it, and says
   nothing of where it stopped. Loaded with --import (NODE_OPTIONS in the Build workflow), it ends a script of
   test/e2e/ or test/safety/ that wrote no line for TEST_QUIET_MS (nine minutes; the longest test takes about three),
   saying the last line it wrote, so that the next test is the one that hung. The scripts it starts are left alone, and
   the unit tests have a watchdog of their own (test/unit/run.mjs). */
const script = process.argv[1] ?? '';
if (!process.env.PLICEA_WATCHDOG && /[\\/]test[\\/](e2e|safety)[\\/]/.test(script)) {
  process.env.PLICEA_WATCHDOG = String(process.pid);
  const quiet = Number(process.env.TEST_QUIET_MS) || 9 * 60_000;
  let last = '(nothing yet)';
  let timer;
  const arm = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      process.stderr.write(
        `\nHUNG  ${script} wrote nothing for ${Math.round(quiet / 60_000)} minutes; the last line was: ${last}\n`,
      );
      process.exit(1);
    }, quiet);
    /* a script that is done is not held open by its watchdog */
    timer.unref();
  };
  for (const stream of [process.stdout, process.stderr]) {
    const write = stream.write.bind(stream);
    stream.write = (chunk, ...rest) => {
      const lines = String(chunk).trim().split('\n');
      if (lines[lines.length - 1]) {
        last = lines[lines.length - 1];
      }
      arm();
      return write(chunk, ...rest);
    };
  }
  arm();
}
