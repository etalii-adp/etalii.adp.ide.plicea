/* SNMP Devices in a browser on the program: node test/e2e/snmp.mjs [name]. On the network devices of the Atlas Platform,
   whose device is a small switch of the test here, its interfaces and values are shown; a name is set, undone and set
   again in the document; it is applied to the device after what will change was shown, and undone on the device; and a
   device that does not answer is in the Problems. It needs dist/ (npm run build).

   With SCREENSHOTS=<folder> it takes the images of the tool instead (docs/screenshots/readme.md), of that same switch,
   so that no device anywhere is asked. */
import '../git-settings.mjs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { snmpDevice, switchOf } from '../../src/tools/adp-users/network-snmp/0.0.1/tests/snmp-device.ts';
import { expand, row } from './page.mjs';
import { assert, cloneOfExample, inIde, newPage, runner, startProgram } from './program.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);
const FILE = 'quality/service-checks/network-devices.adp';
const NAME = '1.3.6.1.2.1.1.5.0';
const CONTACT = '1.3.6.1.2.1.1.4.0';

/* the example with the device of the test in the place of the public one, and nothing it should be yet */
async function opened(another, errors, device, more = text => text) {
  const program = await startProgram();
  const clone = await cloneOfExample(program.home, 'atlas-platform', { alone: true });
  const file = join(clone.folder, FILE);
  const text = await readFile(file, 'utf8');
  await writeFile(
    file,
    more(
      text
        .replace('host: demo.pysnmp.com', `host: 127.0.0.1, port: ${device.port}, writeCommunity: private`)
        .replace(/^settings:\n( {2}- .*\n)+/m, '')
        .replace(/^recorded:\n( {2}- .*\n)+/m, ''),
    ),
  );
  const page = await newPage(await another(), errors);
  await inIde(page, program, clone.folder);
  await expand(page, 'Quality');
  await expand(page, 'Service checks');
  await row(page, 'Network devices').dblclick();
  await page.locator('#doc .snmp-row').first().waitFor();
  return { program, file, page };
}
const tab = (page, name) => page.locator('#doc .snmp-device [role=tab]', { hasText: name }).click();
const nameField = page => page.locator('#doc .snmp-facts').getByLabel('Name', { exact: true });
async function until(is, what) {
  for (let tries = 0; tries < 80; tries++) {
    if (await is()) {
      return;
    }
    await new Promise(settled => setTimeout(settled, 100));
  }
  throw new Error(what);
}
const onDisk = (file, is, what) => until(async () => is(await readFile(file, 'utf8')), what);

if (process.env.SCREENSHOTS) {
  await test('the images of SNMP Devices', async ({ errors }) => {
    const device = await snmpDevice(switchOf(24));
    /* traffic that comes and goes, so that its lines say something */
    let turn = 0;
    const traffic = setInterval(() => {
      turn++;
      for (const [oid, one] of device.values) {
        const column = /^1\.3\.6\.1\.2\.1\.(?:2\.2\.1\.(10|16|17)|31\.1\.1\.1\.(6|10))\.(\d+)$/.exec(oid);
        if (column) {
          const port = Number(column[3]);
          const isIn = column[1] === '10' || column[2] === '6';
          const wave = 2 + Math.sin(turn / 14 + port) + (isIn ? 0 : 0.8 * Math.cos(turn / 9 + port));
          device.values.set(oid, { ...one, value: String(BigInt(one.value) + BigInt(Math.round(wave * 900_000))) });
        }
      }
      const up = device.values.get('1.3.6.1.2.1.1.3.0');
      device.values.set('1.3.6.1.2.1.1.3.0', { ...up, value: String(Number(up.value) + 25) });
    }, 250);
    const another = () => browser.newContext({ viewport: { width: 1600, height: 1000 }, colorScheme: 'dark' });
    for (const [port, alias] of [
      [2, 'Protection relay, bay 1'],
      [3, 'Protection relay, bay 2'],
      [4, 'Weather station'],
      [5, 'Camera at the gate'],
    ]) {
      const oid = `1.3.6.1.2.1.31.1.1.1.18.${port}`;
      device.values.set(oid, { ...device.values.get(oid), value: alias });
    }
    device.values.set('1.3.6.1.2.1.1.6.0', { tag: 'text', value: 'Riverside substation', writes: true });
    /* what the example says of the public device is not true of this one */
    const { program, page } = await opened(another, errors, device, text =>
      text
        .replace('name: "Public test device"', 'name: "Substation switch"')
        .replace(/description: "[^"]*"/, 'description: "The switch in the control building."')
        .replaceAll('eth0', 'Uplink')
        .replaceAll(/(1\.3\.6\.1\.2\.1\.2\.2\.1\.1[067])\.2\b/g, '$1.1'),
    );
    const shot = async name => {
      await page.mouse.move(1598, 998);
      await page.waitForTimeout(600);
      await page.screenshot({ path: join(process.env.SCREENSHOTS, name) });
    };
    try {
      await page.locator('[data-tw="git"]').first().click();
      await page.getByLabel('How often the device is asked').selectOption('2');
      await tab(page, 'Interfaces');
      await page.locator('#doc .snmp-table tbody tr').nth(2).click();
      await page.waitForTimeout(Number(process.env.WAIT ?? 60_000));
      await shot('network-snmp.png');
      await tab(page, 'Overview');
      await shot('network-snmp-overview.png');
      await nameField(page).fill('substation-switch-1');
      await nameField(page).press('Tab');
      await page.locator('#doc .snmp-now').waitFor();
      await tab(page, 'Configuration');
      await page.locator('#doc .snmp-standing', { hasText: 'differs' }).waitFor();
      await shot('network-snmp-configuration.png');
      await tab(page, 'Browse');
      await page.getByLabel('Search the objects by name or number').fill('ifXTable');
      await page.locator('#doc .snmp-node').first().click();
      await page.locator('#doc .snmp-object .snmp-table').waitFor();
      await shot('network-snmp-browse.png');
    } finally {
      clearInterval(traffic);
      await program.stop();
      device.close();
    }
  });
  await browser.close();
  process.exit(done('images of SNMP Devices'));
}

await test('a device is shown, its name set, undone, applied and undone on the device', async ({ another, errors }) => {
  const device = await snmpDevice(switchOf(12));
  const { program, file, page } = await opened(another, errors, device);
  try {
    /* what it says of itself, and its front with a lamp for each interface */
    await page.locator('#doc .snmp-value', { hasText: 'A small switch for the tests' }).waitFor();
    await until(
      async () => (await nameField(page).inputValue()) === 'switch-1',
      'the name of the device does not show',
    );
    await page.locator('#doc .snmp-socket').nth(11).waitFor();
    await tab(page, 'Interfaces');
    await page.locator('#doc .snmp-table tbody tr', { hasText: 'Gi0/12' }).locator('td', { hasText: 'Down' }).waitFor();
    await tab(page, 'Overview');

    /* a setting is a change of the document, which Undo and Redo take back and make again */
    await nameField(page).fill('core-1');
    await nameField(page).press('Tab');
    await page.locator('#doc .snmp-now', { hasText: 'now switch-1' }).waitFor();
    await onDisk(file, text => text.includes('value: "core-1"') || text.includes('value: core-1'), 'it is not saved');
    await page.locator('#doc .snmp-card h3').first().click();
    await page.keyboard.press('Control+z');
    await until(async () => (await nameField(page).inputValue()) === 'switch-1', 'Undo leaves the name');
    await page.keyboard.press('Control+Shift+z');
    await until(async () => (await nameField(page).inputValue()) === 'core-1', 'Redo does not set the name again');
    assert(device.sets() === 0, 'the device is changed before Apply');

    /* Apply asks whether the device may be changed, and then shows what will change */
    await tab(page, 'Configuration');
    await page.locator('#doc .snmp-standing', { hasText: 'differs' }).waitFor();
    await page.locator('#doc .snmp-acts .btn.pri').click();
    await page.locator('.dlg .btn', { hasText: 'Allow' }).click();
    const asked = page.locator('.dlg', { hasText: 'sysName.0' });
    await asked.locator('td', { hasText: 'switch-1' }).waitFor();
    await asked.locator('td', { hasText: 'core-1' }).waitFor();
    assert(device.sets() === 0, 'the device is changed before it is confirmed');
    await asked.locator('.btn', { hasText: 'Apply' }).click();
    await page.locator('#doc .snmp-standing', { hasText: 'as it should be' }).waitFor();
    assert(device.values.get(NAME).value === 'core-1', 'the device has not the name it was given');

    /* the change is in the history, and is undone and redone on the device */
    await tab(page, 'History');
    await page.locator('#doc .snmp-table .btn', { hasText: 'Undo' }).click();
    await page.locator('#doc .snmp-table .btn', { hasText: 'Redo' }).waitFor();
    assert(device.values.get(NAME).value === 'switch-1', 'the change is not undone on the device');
    await page.locator('#doc .snmp-table .btn', { hasText: 'Redo' }).click();
    await page.locator('#doc .snmp-table .btn', { hasText: 'Undo' }).waitFor();
    assert(device.values.get(NAME).value === 'core-1', 'the change is not made again on the device');
  } finally {
    await program.stop();
    device.close();
  }
});

await test('an object is found by its name, set and watched, and a MIB file read', async ({ another, errors }) => {
  const device = await snmpDevice(switchOf(4));
  const { program, file, page } = await opened(another, errors, device);
  try {
    await tab(page, 'Browse');
    const find = page.getByLabel('Search the objects by name or number');
    await find.fill('sysContact');
    await page.locator('#doc .snmp-node', { hasText: 'sysContact' }).click();
    await page.locator('#doc .snmp-values td', { hasText: 'network@example.com' }).waitFor();
    await page.getByLabel('Set sysContact.0').click();
    await page.locator('.dlg #snmp-set-value').fill('desk@example.com');
    await page.locator('.dlg .btn.pri').click();
    await onDisk(file, text => text.includes('desk@example.com'), 'the setting is not in the file');
    assert(device.values.get(CONTACT).value === 'network@example.com', 'the device is changed by setting it');
    /* a table is one, with a row for each interface */
    await find.fill('ifXTable');
    await page.locator('#doc .snmp-node', { hasText: 'ifXTable' }).click();
    await page.locator('#doc .snmp-object .snmp-cell', { hasText: 'Uplink' }).waitFor();
    /* the objects of a maker, from its MIB file */
    await page.getByLabel('Import MIB File').click();
    await page
      .locator('.dlg #snmp-mib')
      .fill('MAKER-MIB DEFINITIONS ::= BEGIN\nmaker OBJECT IDENTIFIER ::= { enterprises 99999 }\nEND');
    await page.locator('.dlg .btn.pri').click();
    await find.fill('maker');
    await page.locator('#doc .snmp-node', { hasText: 'maker' }).waitFor();
    await onDisk(file, text => text.includes('MAKER-MIB'), 'the objects of the MIB file are not in the file');
  } finally {
    await program.stop();
    device.close();
  }
});

await test('a device that does not answer is in the Problems, and its secrets are not in the file', async ({
  another,
  errors,
}) => {
  const device = await snmpDevice(switchOf(4));
  const { program, file, page } = await opened(another, errors, device, text =>
    text.replace('community: public', 'community: unknown, timeout: 0.3'),
  );
  try {
    await page.locator('#doc .snmp-dot-down').first().waitFor({ timeout: 20_000 });
    await tab(page, 'Connection');
    await page.locator('#doc .snmp-note[role=alert]').waitFor();
    await page.locator('[data-tw="problems"]').first().click();
    await page
      .locator('#problems, .tw, body')
      .getByText(/"Public test device": /)
      .first()
      .waitFor();
    const secret = page.getByLabel('Secret community', { exact: true });
    await secret.fill('public');
    await secret.press('Tab');
    await page.locator('#doc .snmp-dot-up').first().waitFor({ timeout: 20_000 });
    assert((await readFile(file, 'utf8')).includes('community: unknown'), 'the secret is in the file');
  } finally {
    await program.stop();
    device.close();
  }
});
await browser.close();
process.exit(done('tests of SNMP Devices'));
