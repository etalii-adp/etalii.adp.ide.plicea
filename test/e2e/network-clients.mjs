/* The network clients in a browser on the program: node test/e2e/network-clients.mjs [name]. On the service checks of the
   Atlas Platform, whose services are servers of the test here, a request is sent and its answer is shown, held to its
   checks; a request is written, saved in the file and taken back; and a connection is kept open and talked over. It needs
   dist/ (npm run build).

   With SCREENSHOTS=<folder> it takes the images of the five clients for the catalogue instead (docs/screenshots/readme.md),
   from what the public services of the examples answer, which the computer it runs on has to reach. */
import '../git-settings.mjs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createServer as createLines } from 'node:net';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { WebSocketServer } from 'ws';
import { expand, row } from './page.mjs';
import { assert, cloneOfExample, equal, inIde, newPage, runner, startProgram } from './program.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);
const FOLDER = 'quality/service-checks';

/* the services of the examples as servers of this computer: a REST API that says back what it was asked, one that says
   the carbon intensity as the real one does, a WebSocket that echoes and a line of text that is answered */
async function services() {
  const http = createServer((request, response) => {
    let body = '';
    request.on('data', part => (body += part));
    request.on('end', () => {
      response.setHeader('content-type', 'application/json; charset=utf-8');
      response.setHeader('set-cookie', 'visited=yes; Path=/');
      response.end(
        request.url === '/intensity'
          ? '{"data":[{"from":"2026-12-24T12:00Z","to":"2026-12-24T12:30Z","intensity":{"forecast":112,"actual":108,"index":"moderate"}}]}'
          : JSON.stringify({ method: request.method, url: request.url, headers: request.headers, body }),
      );
    });
  });
  const sockets = new WebSocketServer({ server: http });
  sockets.on('connection', socket => {
    socket.on('message', (data, isBinary) => {
      socket.send(data, { binary: isBinary });
    });
  });
  const lines = createLines(socket => {
    socket.on('error', () => undefined);
    socket.on('data', data =>
      socket.end(`domain:       ${data.toString().trim().toUpperCase()}\r\norganisation: A registry\r\n`),
    );
  });
  const listening = server =>
    new Promise(ready =>
      server.listen(0, '127.0.0.1', () => {
        ready(server.address().port);
      }),
    );
  const port = await listening(http);
  return {
    http: `http://127.0.0.1:${port}`,
    ws: `ws://127.0.0.1:${port}`,
    lines: await listening(lines),
    close: () => {
      sockets.clients.forEach(socket => {
        socket.terminate();
      });
      http.closeAllConnections();
      http.close();
      lines.close();
    },
  };
}
/* gives the requests of the examples the addresses of the test's servers */
async function toOwn(clone, own) {
  const folder = join(clone.folder, FOLDER);
  for (const name of (await readdir(folder)).filter(one => one !== '.adp')) {
    const text = await readFile(join(folder, name), 'utf8');
    await writeFile(
      join(folder, name),
      text
        .replace('https://api.carbonintensity.org.uk', own.http)
        .replace('https://postman-echo.com', own.http)
        .replaceAll('wss://ws.postman-echo.com', own.ws)
        .replace('host: whois.iana.org, port: 43', `host: 127.0.0.1, port: ${own.lines}`),
    );
  }
}
async function opened(another, errors, own) {
  const program = await startProgram();
  const clone = await cloneOfExample(program.home, 'atlas-platform', { alone: true });
  if (own) {
    await toOwn(clone, own);
  }
  const page = await newPage(await another(), errors);
  await inIde(page, program, clone.folder);
  await expand(page, 'Quality');
  await expand(page, 'Service checks');
  return { program, clone, page };
}
const show = async (page, name) => {
  await row(page, name).dblclick();
  await page.locator('#tabs .on', { hasText: name }).waitFor();
  await page.locator('#doc .nc-rows .nc-row').first().waitFor();
};
const requestRow = (page, name) => page.locator('#doc .nc-rows .nc-row', { hasText: name });
const pick = async (page, name) => {
  await requestRow(page, name).click();
  await page.locator(`#doc .nc-row.on`, { hasText: name }).waitFor();
};
const send = page => page.locator('#doc .nc-send').click();
const verdict = (page, is) => page.locator('#doc .nc-verdict .pill', { hasText: is }).waitFor({ timeout: 20_000 });
const tab = (page, where, name) => page.locator(`#doc ${where} [role=tab]`, { hasText: name }).click();
/* the file once it is what is asked of it: a change is written a moment after it is made */
async function onDisk(clone, name, is, what) {
  let now = '';
  for (let tries = 0; tries < 80; tries++) {
    now = await readFile(join(clone.folder, FOLDER, name), 'utf8');
    if (is(now)) {
      return;
    }
    await new Promise(settled => setTimeout(settled, 100));
  }
  throw new Error(`${what}: ${now}`);
}

if (process.env.SCREENSHOTS) {
  const SHOTS = [
    ['rest', 'Energy data services', 'Carbon intensity now'],
    ['websockets', 'Meter event feed', 'Two events in a row'],
    ['grpc', 'gRPC service calls', 'Hear a stream of answers'],
    ['tcp', 'Line protocol checks', 'Who runs .energy'],
    ['udp', 'Clock and name lookups', 'Look up the meter gateway'],
  ];
  await test('the images of the clients', async ({ errors }) => {
    /* as large and as dark as the other images of the catalogue (docs/screenshots/capture.mjs) */
    const another = () => browser.newContext({ viewport: { width: 1600, height: 1000 }, colorScheme: 'dark' });
    const { program, page } = await opened(another, errors);
    try {
      /* the Git window closed, as in those */
      await page.locator('[data-tw="git"]').first().click();
      for (const [tool, name, request] of SHOTS) {
        await show(page, name);
        await page.locator('#doc button[aria-label^="Send all requests"]').click();
        await page.waitForFunction(
          () => {
            const rows = [...document.querySelectorAll('#doc .nc-rows .nc-row')];
            return rows.length > 0 && rows.every(one => one.querySelector('.nc-mark'));
          },
          undefined,
          { timeout: 90_000 },
        );
        await pick(page, request);
        await tab(page, '.nc-request', 'Checks');
        await page.mouse.move(1598, 998);
        await page.waitForTimeout(1200);
        await page.screenshot({ path: join(process.env.SCREENSHOTS, `network-client-${tool}.png`) });
        await page.locator('#tabs .tab.on .x').click();
      }
    } finally {
      await program.stop();
    }
  });
  await browser.close();
  process.exit(done('images of the network clients'));
}

await test('a request is sent, and its answer is held to its checks', async ({ another, errors }) => {
  const own = await services();
  const { program, clone, page } = await opened(another, errors, own);
  try {
    await show(page, 'Energy data services');
    await pick(page, 'Carbon intensity now');
    await send(page);
    await verdict(page, /^Valid$/);
    assert(
      (await page.locator('#doc .nc-received').innerText()).includes('"index": "moderate"'),
      'the answer is not shown as JSON that is laid out',
    );
    assert(
      await requestRow(page, 'Carbon intensity now').locator('.c-green').count(),
      'the list does not say it is valid',
    );
    await tab(page, '.nc-answer', 'Cookies');
    await page.locator('#doc .nc-table', { hasText: 'visited' }).waitFor();
    /* a check that does not hold makes the same answer invalid, and says what was found */
    /* what is typed the moment a field shows stays in it */
    const typedAtOnce = page.evaluate(
      () =>
        new Promise(settled => {
          const watch = new MutationObserver(() => {
            const field = document.querySelector('#doc .nc-rule input[aria-label="Value"]');
            if (field) {
              watch.disconnect();
              field.value = '202';
              field.dispatchEvent(new Event('input', { bubbles: true }));
              setTimeout(() => {
                settled(field.value);
              }, 500);
            }
          });
          watch.observe(document.querySelector('#doc'), { childList: true, subtree: true });
        }),
    );
    await tab(page, '.nc-request', 'Checks');
    equal(await typedAtOnce, '202', 'what is typed as the field shows is lost');
    const value = page.locator('#doc .nc-rule').first().getByLabel('Value', { exact: true });
    await value.fill('201');
    await value.press('Enter');
    await onDisk(clone, 'energy-data-services.adp', text => text.includes('value: "201"'), 'the check is not saved');
    await send(page);
    await verdict(page, /^Invalid$/);
    await tab(page, '.nc-answer', 'Checks');
    await page.locator('#doc .nc-judge', { hasText: '200' }).waitFor();
    /* what the body, a header and a cookie of a request are, the service says back */
    await pick(page, 'Post a meter reading');
    await send(page);
    await tab(page, '.nc-answer', 'Answer');
    await page.locator('#doc .nc-received', { hasText: 'MTR-104233' }).waitFor();
    const shown = await page.locator('#doc .nc-received').innerText();
    assert(shown.includes('region=north') && shown.includes('atlas-platform'), `not everything was sent: ${shown}`);
  } finally {
    await program.stop();
    own.close();
  }
});

await test('a request is written, kept in the file, and taken back', async ({ another, errors }) => {
  const own = await services();
  const { program, clone, page } = await opened(another, errors, own);
  try {
    await show(page, 'Energy data services');
    await page.locator('#doc button[aria-label="Add a request"]').click();
    await page.locator('#doc .nc-row.on', { hasText: 'Request 6' }).waitFor();
    const address = page.locator('#doc .nc-address').getByLabel('Address', { exact: true });
    await address.fill('{{echo}}/things');
    await address.press('Enter');
    await verdict(page, /^Valid$/);
    await onDisk(
      clone,
      'energy-data-services.adp',
      text => text.includes('url: "{{echo}}/things"'),
      'the new request is not in the file',
    );
    await tab(page, '.nc-request', 'Params');
    const names = page.locator('#doc .nc-pairs').getByLabel('Name', { exact: true });
    await names.last().fill('region');
    await names.last().press('Tab');
    const values = page.locator('#doc .nc-pairs').getByLabel('Value', { exact: true });
    await values.first().fill('north');
    await values.first().press('Enter');
    await onDisk(
      clone,
      'energy-data-services.adp',
      text => text.includes('name: region, value: north'),
      'no parameter',
    );
    await send(page);
    await page.locator('#doc .nc-received', { hasText: '/things?region=north' }).waitFor();
    /* a check for the answer there is, to start from */
    await tab(page, '.nc-request', 'Checks');
    await page.locator('#doc button', { hasText: 'Check for This Answer' }).click();
    await page.locator('#doc .nc-rule').first().waitFor();
    /* a secret is set by a person, and is not in the file */
    await page.locator('#doc .nc-variables').click();
    await page.locator('#doc button', { hasText: 'Add Variable' }).click();
    const added = page.locator('#doc .nc-variable').nth(3);
    await added.waitFor();
    await added.locator('input[type=checkbox]').check();
    await added.locator('input[type=password]').fill('hush-hush');
    await added.locator('input[type=password]').press('Enter');
    await added.locator('input[placeholder^="Set."]').waitFor();
    await onDisk(clone, 'energy-data-services.adp', text => text.includes('secret: true'), 'the secret is no variable');
    const file = await readFile(join(clone.folder, FOLDER, 'energy-data-services.adp'), 'utf8');
    assert(!file.includes('hush'), 'the value of a secret is in the file');
    /* each change is a step of Undo */
    await page.locator('#doc .nc-checks .nc-none').first().click();
    await page.keyboard.press('Control+z');
    await onDisk(clone, 'energy-data-services.adp', text => !text.includes('secret: true'), 'Undo leaves the secret');
  } finally {
    await program.stop();
    own.close();
  }
});

await test('a connection is kept open and talked over, and a line is answered', async ({ another, errors }) => {
  const own = await services();
  const { program, page } = await opened(another, errors, own);
  try {
    await show(page, 'Meter event feed');
    await pick(page, 'Two events in a row');
    await send(page);
    await verdict(page, /^Valid$/);
    equal(await page.locator('#doc .nc-received .nc-text').count(), 2, 'both messages are shown');
    await page.locator('#doc button', { hasText: /^Connect$/ }).click();
    const message = page.locator('#doc .nc-next input');
    await page.locator('#doc .nc-next input:enabled').waitFor();
    await message.fill('Hello over the line');
    await message.press('Enter');
    await page.locator('#doc .nc-said-heard', { hasText: 'Hello over the line' }).waitFor();
    await page.locator('#doc button', { hasText: /^Disconnect$/ }).click();
    await page.locator('#doc .nc-next input:disabled').waitFor();
    await show(page, 'Line protocol checks');
    await pick(page, 'Who runs .energy');
    await send(page);
    await verdict(page, /^Valid$/);
  } finally {
    await program.stop();
    own.close();
  }
});
await browser.close();
process.exit(done('tests of the network clients'));
