/* Signs the app for macOS ad hoc, with no certificate, before it is put in its disk image: an Apple silicon Mac runs no
   app whose code is not signed at all, and electron-builder signs nothing without a certificate. A Mac that downloads
   it still asks the person to allow it once (README of src/desktop/). */
const { execFileSync } = require('node:child_process');
const { join } = require('node:path');

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'darwin') {
    return;
  }
  const app = join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`);
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' });
  execFileSync('codesign', ['--verify', '--deep', '--strict', app], { stdio: 'inherit' });
};
