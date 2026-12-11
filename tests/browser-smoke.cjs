// Run with Playwright available to Node.js: node tests/browser-smoke.cjs
// The unattended run checks permission denial with the original extension,
// then tests translation using a temporary copy with the mock origin granted.
// Set LCJP_BROWSER=chromium to switch from Edge. Set LCJP_HEADED=1 to test
// the runtime permission prompt and approve it in the disposable browser.
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { cp, mkdtemp, readFile, realpath, rm, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { basename, dirname, join, resolve } = require('node:path');
const { chromium } = require('playwright');

const sourceExtension = resolve(__dirname, '../extension');
const problemPath = '/problems/two-sum/description/';
const japanese = '日本語訳';
const inertMarkup = '<img data-lcjp-probe="literal" src="x">';
const key = 'test-local-api-key';
const model = 'local-test-model';

async function waitForText(page, selector, pattern, timeout = 8_000) {
  try {
    await page.waitForFunction(([selector, source]) => {
      const node = document.querySelector(selector);
      return node && new RegExp(source).test(node.textContent);
    }, [selector, pattern.source], { timeout });
  } catch (error) {
    const observed = await page.locator(selector).allTextContents();
    throw new Error(`Expected ${selector} to match ${pattern}, observed ${JSON.stringify(observed)}`, { cause: error });
  }
}

async function startMockApi() {
  const requests = [];
  let responseMode = 'normal';
  let releaseResponse;
  const server = createServer(async (request, response) => {
    try {
      let raw = '';
      for await (const chunk of request) raw += chunk;
      const body = JSON.parse(raw);
      const groups = JSON.parse(body.messages.find(message => message.role === 'user').content);
      requests.push({ method: request.method, url: request.url, headers: request.headers, body, groups });
      const translations = groups.map(group => group.filter(part => part !== null)
        .map(part => part.replace(/\p{Script=Han}+/gu, japanese)));
      if (responseMode === 'missing-text') {
        translations[0].pop();
      } else if (responseMode === 'model-formatting') {
        translations[1][0] += inertMarkup;
        groups.forEach((group, i) => {
          let part = 0;
          const text = translations[i];
          translations[i] = group.map(value => value === null ? null : text[part++]);
        });
      } else if (responseMode === 'delayed') {
        await new Promise(resolveResponse => { releaseResponse = resolveResponse; });
      }
      const json = JSON.stringify(translations);
      const content = responseMode === 'model-formatting' ? '```json\n' + json + '\n```' : json;
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content } }] }));
    } catch (error) {
      response.writeHead(500).end(String(error));
    }
  });
  await new Promise((listen, fail) => server.listen(0, '127.0.0.1', listen).once('error', fail));
  const port = server.address().port;
  return {
    requests,
    port,
    endpoint: `http://127.0.0.1:${port}/v1/chat/completions`,
    setMode(mode) { responseMode = mode; },
    release() { releaseResponse?.(); },
    close() { server.closeAllConnections(); return new Promise(resolveClose => server.close(resolveClose)); },
  };
}

async function run({ pregrant, checkDenialOnly, headed }) {
  const fixture = await readFile(join(__dirname, 'problem-page.html'), 'utf8');
  const temporaryParent = await realpath(tmpdir());
  const profile = await mkdtemp(join(temporaryParent, 'lcjp-smoke-'));
  let context;
  let api;
  try {
    api = await startMockApi();
    const permission = `http://127.0.0.1:${api.port}/*`;
    let extension = sourceExtension;
    if (pregrant) {
      extension = join(profile, 'extension');
      await cp(sourceExtension, extension, { recursive: true });
      const manifestPath = join(extension, 'manifest.json');
      const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
      manifest.host_permissions = [...(manifest.host_permissions ?? []), permission];
      await writeFile(manifestPath, JSON.stringify(manifest));
    }
    const channel = process.env.LCJP_BROWSER || 'msedge';
    context = await chromium.launchPersistentContext(join(profile, 'browser'), {
      channel,
      executablePath: process.env.LCJP_BROWSER_PATH,
      headless: !headed,
      args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
      timeout: 15_000,
    });
    context.setDefaultTimeout(10_000);
    console.log(`Browser: ${channel}`);
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
    const extensionId = new URL(worker.url()).hostname;
    const origin = `chrome-extension://${extensionId}`;
    await context.route('https://leetcode.cn/**', route => route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: fixture,
    }));
    const page = await context.newPage();
    await page.goto('https://leetcode.cn/problemset/');
    assert.equal(await page.locator('[data-lcjp-controls]').count(), 0);
    await page.evaluate(path => navigate(path), problemPath);

    const toolbar = page.locator('[data-lcjp-controls]');
    const translate = page.locator('[data-lcjp-translate]');
    const translation = page.locator('[data-lcjp-translation]');
    const description = page.locator('[data-qd-rendered-description]');
    const headingSelector = '[data-e2e-locator="question-title"] a:not([data-lcjp-translated-title])';
    const heading = page.locator(headingSelector);
    await toolbar.waitFor();
    assert.equal(await toolbar.count(), 1);
    await page.locator('#solutions-button').click();
    await toolbar.waitFor({ state: 'detached' });
    await page.locator('#description-button').click();
    await toolbar.waitFor();
    assert.equal(await toolbar.count(), 1);
    const original = await description.innerHTML();
    await translate.click();
    await waitForText(page, '[data-lcjp-status]', /设置|配置/);
    assert.equal(api.requests.length, 0);
    const optionsOpened = context.waitForEvent('page');
    await page.locator('[data-lcjp-settings]').click();
    const options = await optionsOpened;
    await options.waitForURL(`${origin}/options.html`);
    console.log('PASS non-problem page, same-document entry, unconfigured state, open options');

    await options.locator('#endpoint').fill('http://example.com/v1/chat/completions');
    await options.locator('#model').fill(model);
    await options.locator('#api-key').fill(key);
    assert.equal(await options.locator('#api-key').getAttribute('type'), 'password');
    await options.locator('#toggle-key').click();
    assert.equal(await options.locator('#api-key').getAttribute('type'), 'text');
    await options.locator('#toggle-key').click();
    await options.locator('#save').click();
    await waitForText(options, '#status', /HTTPS/);
    assert.equal(await worker.evaluate(() => chrome.storage.local.get('apiSettings').then(store => Boolean(store.apiSettings))), false);
    if (!pregrant) {
      assert.equal(await worker.evaluate(origin => chrome.permissions.contains({ origins: [origin] }), permission), false);
      await worker.evaluate(settings => chrome.storage.local.set({ apiSettings: settings }), { endpoint: api.endpoint, model, apiKey: key });
      await translate.click();
      await waitForText(page, '[data-lcjp-status]', /授予.*权限/);
      assert.equal(api.requests.length, 0);
      await worker.evaluate(() => chrome.storage.local.remove('apiSettings'));
      console.log('PASS no API traffic without granted host permission');
      if (checkDenialOnly) return;
    }
    await options.locator('#endpoint').fill(api.endpoint);
    await options.locator('#save').click();
    if (headed) console.log('Approve the loopback-only API permission in the test browser.');
    await waitForText(options, '#status', /已保存/, 45_000);
    const port = api.port;
    const permissions = await worker.evaluate(async port => ({
      current: await chrome.permissions.contains({ origins: [`http://127.0.0.1:${port}/*`] }),
      otherPort: await chrome.permissions.contains({ origins: [`http://127.0.0.1:${port === 65535 ? port - 1 : port + 1}/*`] }),
      otherHost: await chrome.permissions.contains({ origins: ['https://example.org:443/*'] }),
    }), port);
    assert.deepEqual(permissions, { current: true, otherPort: false, otherHost: false });
    await options.locator('#endpoint').fill(`http://127.0.0.1:${port === 65535 ? port - 1 : port + 1}/v1/chat/completions`);
    await options.locator('#save').click();
    await waitForText(options, '#status', /旧 Key/);
    assert.equal(await options.locator('#api-key').inputValue(), '');
    await options.reload();
    assert.equal(await options.locator('#endpoint').inputValue(), api.endpoint);
    assert.equal(await options.locator('#model').inputValue(), model);
    assert.equal(await options.locator('#api-key').inputValue(), key);
    await options.close();
    console.log(`PASS settings validation, key visibility, ${pregrant ? 'pregranted' : 'runtime'} permission scope, local persistence`);

    api.setMode('missing-text');
    await translate.click();
    await waitForText(page, '[data-lcjp-status]', /译文片段与题面不匹配/);
    assert.equal(await translation.count(), 0);
    assert.equal(await description.innerHTML(), original);

    api.setMode('model-formatting');
    await translate.click();
    await translation.waitFor();
    assert.equal(api.requests.length, 2);
    const actual = api.requests.at(-1);
    assert.equal(actual.method, 'POST');
    assert.equal(actual.url, '/v1/chat/completions');
    assert.equal(actual.headers.authorization, `Bearer ${key}`);
    assert.equal(actual.body.model, model);
    const sentText = actual.groups.flat().filter(part => part !== null).join('\n');
    assert.deepEqual(actual.groups[0], [null, '两数之和']);
    assert.doesNotMatch(sentText, /编辑器|讨论|\[\[LCJP_|\[2,7,11,15\]|\[1,2\]/);
    assert.equal(await page.locator('#editor').textContent(), '编辑器：请保留编辑器中的中文。');
    assert.equal(await page.locator('#discussion').textContent(), '讨论：请保留讨论中的中文。');
    assert.doesNotMatch(await page.locator('body').innerHTML(), new RegExp(key));
    assert.match(await translation.textContent(), new RegExp(japanese));
    assert.ok((await translation.textContent()).includes(inertMarkup));
    assert.equal(await page.locator('img[data-lcjp-probe]').count(), 0);
    assert.equal(await translation.locator('a[href="/help/"]').count(), 1);
    assert.equal(await page.locator('[data-lcjp-translated-title]').textContent(), `1. ${japanese}`);
    assert.deepEqual(await translation.locator('p').first().locator('code').allTextContents(), ['nums', 'target']);
    assert.match(await translation.locator('pre').textContent(), /nums = \[2,7,11,15\], target = 9/);
    assert.equal(await translation.locator('.example-io').textContent(), 'nums = [1,2], target = 3');
    assert.equal(await translation.locator('sup').textContent(), '4');
    assert.equal(await description.isVisible(), false);
    await translate.click();
    await description.waitFor({ state: 'visible' });
    assert.equal(await description.innerHTML(), original);
    assert.equal(await heading.textContent(), '1. 两数之和');
    assert.equal(api.requests.length, 2);
    console.log('PASS placeholder-free request, fenced and null-padded model output, preserved markup, safe rendering, original restoration');

    await page.evaluate(path => navigate(path), '/problems/add-two-numbers/description/');
    await waitForText(page, headingSelector, /两数相加/);
    await toolbar.waitFor();
    assert.equal(await toolbar.count(), 1);
    api.setMode('delayed');
    await translate.click();
    const started = Date.now();
    while (api.requests.length < 3 && Date.now() - started < 10_000) {
      await new Promise(resolveDelay => setTimeout(resolveDelay, 25));
    }
    assert.equal(api.requests.length, 3);
    assert.deepEqual(api.requests.at(-1).groups[0], [null, '两数相加']);
    await page.evaluate(path => navigate(path, 300), problemPath);
    await waitForText(page, headingSelector, /两数之和/);
    api.release();
    await page.waitForTimeout(500);
    assert.equal(await translation.count(), 0);
    assert.equal(await description.innerHTML(), original);
    assert.equal(await toolbar.count(), 1);
    await page.locator('#all-problems').click();
    await toolbar.waitFor({ state: 'detached' });
    console.log('PASS SPA problem switch, stale response discarded and toolbar removed outside a problem');
  } finally {
    api?.release();
    try {
      await context?.close();
    } finally {
      await api?.close();
      const cleanupPath = await realpath(profile);
      assert.equal(dirname(cleanupPath), temporaryParent);
      assert.match(basename(cleanupPath), /^lcjp-smoke-[a-z0-9]+$/i);
      await rm(cleanupPath, { recursive: true, maxRetries: 4 });
    }
  }
}

async function main() {
  if (process.env.LCJP_HEADED === '1') {
    await run({ pregrant: false, checkDenialOnly: false, headed: true });
    return;
  }
  await run({ pregrant: false, checkDenialOnly: true });
  await run({ pregrant: true, checkDenialOnly: false });
}

main().catch(error => { console.error(error); process.exitCode = 1; });
