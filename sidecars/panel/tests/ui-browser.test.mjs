// End-to-end headless Microsoft Edge CDP verification for font sync, all-local
// usage scope switching, and quota-window token references across renderers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { spawn, spawnSync } from 'node:child_process';
import { accessSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { CdpConnection } from '../../../compat/runtime-ui.mjs';
import { panelAppSource, panelPageSource } from '../panel-source.mjs';
import { trajectoryMetrics } from '../metrics.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const require = createRequire(import.meta.url);
const read = p => readFile(join(ROOT, p), 'utf8');
const extract = s => s.slice(s.indexOf('module.exports = ') + 17).trim().replace(/;$/, '');

function findEdge() {
  const candidates = [
    process.env.AG_EDGE_PATH,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ].filter(Boolean);
  for (const file of candidates) {
    try { accessSync(file); return file; } catch {}
  }
  return null;
}

const EDGE_EXE = findEdge();

async function launchBrowser(userDataDir, initialUrl) {
  const child = spawn(EDGE_EXE, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--window-size=1280,900',
    '--remote-debugging-port=0', `--user-data-dir=${userDataDir}`, initialUrl,
  ], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  child.unref();
  let cdp = null;
  try {
    const port = await new Promise((resolve, reject) => {
      let errText = '';
      const cleanupStderr = () => {
        child.stderr?.removeAllListeners('data');
        try { child.stderr?.destroy(); } catch {}
      };
      const timer = setTimeout(() => { cleanupStderr(); reject(new Error('Browser start timeout: ' + errText)); }, 30000);
      child.stderr.setEncoding('utf8');
      child.stderr.on('data', chunk => {
        errText += chunk;
        const m = errText.match(/DevTools listening on ws:\/\/[^:]+:(\d+)\//);
        if (m) { clearTimeout(timer); cleanupStderr(); resolve(Number(m[1])); }
      });
      child.once('exit', code => { clearTimeout(timer); cleanupStderr(); reject(new Error('Browser exited ' + code)); });
    });
    let target;
    for (let i = 0; i < 150; i++) {
      try {
        const resp = await fetch(`http://127.0.0.1:${port}/json/list`);
        const targets = await resp.json();
        target = targets.find(t => t.type === 'page' && t.url.startsWith('http://127.0.0.1'));
        if (target) break;
      } catch {}
      await new Promise(r => setTimeout(r, 100));
    }
    if (!target) throw new Error('Failed to discover Edge page target');
    cdp = new CdpConnection(target.webSocketDebuggerUrl, { timeout: 30000 });
    await cdp.open();
    await cdp.command('Runtime.enable');
    await cdp.command('Page.enable');
    return { child, cdp };
  } catch (err) {
    try { cdp?.close(); } catch {}
    killBrowser(child);
    throw err;
  }
}

function killBrowser(child) {
  if (!child) return;
  try { child.stderr?.destroy(); } catch {}
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/F', '/T', '/PID', String(child.pid)], { stdio: 'ignore', windowsHide: true, timeout: 15000 });
  } else {
    try { child.kill('SIGKILL'); } catch {}
  }
  try { child.kill(); } catch {}
}

test('font sync, scope switching and quota window reference render end-to-end in real Chromium', { skip: !EDGE_EXE }, async () => {
  const userDataDir = await mkdtemp(join(tmpdir(), 'ag-edge-ui-'));
  let child = null, cdp = null, server = null;
  try {

  const [i18nSrc, themeSrc, widgetSrc, stylesCss, formatMjs] = await Promise.all([
    read('compat/i18n.cjs'), read('compat/theme.cjs'),
    read('compat/inline-widget.cjs'),
    read('sidecars/panel/styles.css'), read('sidecars/panel/format.mjs'),
  ]);
  const themeLib = require('../../../compat/theme.cjs')();
  const id = '11111111-1111-1111-1111-111111111111';
  let prefs = { language: 'zh-CN', revision: 1 };
  let panelTheme = { fontFamily: "'Fira Code'", mode: 'dark', dark: { background: '#1e1e1e' } };
  let billionSpeed = false, integrationState = null;
  const reset5h = new Date(Date.now() + 3 * 3600000).toISOString();
  const resetWk = new Date(Date.now() + 5 * 86400000).toISOString();
  const metricsPayload = () => ({
    connection: 'live',
    theme: panelTheme,
    preferences: prefs,
    serverTime: new Date().toISOString(),
    quotaUpdatedAt: new Date().toISOString(),
    groups: [{ id: 'gemini', name: 'Gemini', windows: { '5h': { available: true, remaining: 0.874, resetAt: reset5h }, weekly: { available: true, remaining: 0.399, resetAt: resetWk } } }],
    ...(integrationState ? { integration: integrationState } : {}),
    speed: trajectoryMetrics({ trajectory: { cascadeId: id, steps: [{ type: 'USER_INPUT' }], generatorMetadata: billionSpeed
      ? [{ chatModel: { modelDisplayName: 'Gemini 4 Hydrogen (XHigh)', chatStartMetadata: { contextWindowMetadata: { estimatedTokensUsed: 100000, maxContextTokens: 512000 } }, usage: { messageId: 'm2', inputTokens: '80000000', cacheReadTokens: '1150000000', outputTokens: '4567890', responseOutputTokens: '4000000', apiProvider: 'API_PROVIDER_GOOGLE_GEMINI' }, streamingDuration: '2s', timeToFirstToken: '0.8s' } }]
      : [
          { chatModel: { modelDisplayName: 'Gemini 4 Hydrogen (XHigh)', usage: { messageId: 'm1-prev', inputTokens: '5374106', cacheReadTokens: '55857971', outputTokens: '463719', responseOutputTokens: '390000', apiProvider: 'API_PROVIDER_GOOGLE_GEMINI' }, streamingDuration: '2s', timeToFirstToken: '1.2s' } },
          { chatModel: { modelDisplayName: 'Gemini 4 Hydrogen (XHigh)', chatStartMetadata: { contextWindowMetadata: { estimatedTokensUsed: 100000, maxContextTokens: 512000 } }, usage: { messageId: 'm1', inputTokens: '10000', cacheReadTokens: '80000', outputTokens: '10000', responseOutputTokens: '10000', apiProvider: 'API_PROVIDER_GOOGLE_GEMINI' }, streamingDuration: '2s', timeToFirstToken: '0.9s' } },
        ] } }),
  });
  const inlineHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
    body{margin:0;padding:40px;background:#17181a;color:#ddd;font:13px "Segoe UI",sans-serif}
    .composer{width:820px;margin:0 auto;padding:12px;border-radius:16px;background:#252629}
    .editor{height:40px}.actions{display:flex;align-items:center;justify-content:space-between;gap:6px}.left,.right{display:flex;align-items:center;gap:6px}
    button{background:transparent;border:0;color:inherit;height:28px;font:inherit}
  </style></head><body><div class="composer"><div class="editor" contenteditable="true" role="combobox"></div><div class="actions"><div class="left"><button aria-label="Add">＋</button><button data-testid="model-selector-trigger">Gemini 4 Hydrogen</button></div><div class="right"><button aria-label="Send">➜</button></div></div></div><script>
    history.replaceState({}, '', '/c/${id}');
    window.agPulseHost = {
      getMetrics: async (input = {}) => {
        const p = new URLSearchParams();
        if (input.force) p.set('force', '1');
        return (await fetch('/api/metrics?' + p)).json();
      },
      getPreferences: async () => (await fetch('/api/preferences')).json(),
      setPreferences: async input => (await fetch('/api/preferences', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) })).json(),
      report: () => {},
    };
    window.__agPulseI18nFactory = (${extract(i18nSrc)});
    window.__agPulseThemeFactory = (${extract(themeSrc)});
    (${extract(widgetSrc)})();
  </script></body></html>`;

  server = createServer(async (req, res) => {
    const reqUrl = new URL(req.url, 'http://127.0.0.1');
    const path = reqUrl.pathname;
    if (path === '/inline-fixture') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(inlineHtml); return; }
    if (path === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(panelPageSource()); return; }
    if (path === '/app.js') { res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' }); res.end(panelAppSource()); return; }
    if (path === '/styles.css') { res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' }); res.end(stylesCss); return; }
    if (path === '/theme.css') { res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' }); res.end(themeLib.css(':root')); return; }
    if (path === '/format.mjs') { res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }); res.end(formatMjs); return; }
    if (path === '/preload.js') { res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' }); res.end(''); return; }
    if (path === '/api/metrics') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(metricsPayload())); return;
    }
    if (path === '/api/preferences') {
      if (req.method === 'POST') { let b = ''; for await (const c of req) b += c; prefs = { ...prefs, ...JSON.parse(b), revision: prefs.revision + 1 }; }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(prefs)); return;
    }
    res.writeHead(404); res.end();
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  ({ child, cdp } = await launchBrowser(userDataDir, `${baseUrl}/inline-fixture`));

  const evalJs = async expr => {
    const res = await cdp.command('Runtime.evaluate', { expression: `(${expr})()`, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) throw new Error('Page error: ' + JSON.stringify(res.exceptionDetails));
    return res.result?.value;
  };
  const waitUntil = async (expr, label, timeout = 20000) => {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      if (await evalJs(expr)) return;
      await new Promise(r => setTimeout(r, 80));
    }
    throw new Error('Timed out waiting for: ' + label);
  };

  await waitUntil(`() => {
    const bar = document.getElementById('ag-pulse-status-bar');
    return bar?.dataset.layout === 'ready' && bar.shadowRoot?.getElementById('tps')?.textContent !== '—';
  }`, 'inline widget hydrated');

  // 1. Font sync across inline widget, usage dialog, and update dialog
  await evalJs(`() => { document.documentElement.style.setProperty('--ui-font-family', '"Georgia"'); }`);
  await waitUntil(`() => getComputedStyle(document.getElementById('ag-pulse-status-bar').shadowRoot.querySelector('.bar')).fontFamily.includes('Georgia')`, 'inline widget font synced to Georgia');

  // 1b. PR #122 / Issue #120: ignore low-contrast host DOM --primary button surfaces
  // (e.g. Antigravity IDE dark #404754 on #1a1c22), falling back to hostTheme.primary or palette defaults.
  await evalJs(`() => {
    document.body.dataset.theme = 'dark';
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--background', '#1a1c22');
    rootStyle.setProperty('--primary', '#404754');
  }`);
  await waitUntil(`() => {
    const bar = document.getElementById('ag-pulse-status-bar');
    const sr = bar?.shadowRoot;
    return bar?.style.getPropertyValue('--pulse-background') === 'rgb(26 28 34)'
      && bar?.style.getPropertyValue('--pulse-accent') === ''
      && sr && getComputedStyle(sr.getElementById('five-fill')).backgroundColor === 'rgb(126, 165, 255)'
      && getComputedStyle(sr.getElementById('context-fill')).backgroundColor === 'rgb(118, 136, 178)';
  }`, 'dark low-contrast DOM --primary falls back to built-in palette');

  panelTheme = { fontFamily: "'Fira Code'", mode: 'dark', dark: { background: '#1e1e1e', primary: '#7b3fe4' } };
  await evalJs(`() => document.getElementById('ag-pulse-status-bar').shadowRoot.querySelector('.refresh').click()`);
  await waitUntil(`() => {
    const sr = document.getElementById('ag-pulse-status-bar')?.shadowRoot;
    return sr && getComputedStyle(sr.getElementById('five-fill')).backgroundColor === 'rgb(123, 63, 228)';
  }`, 'low-contrast DOM --primary falls back to explicit hostTheme.dark.primary');

  await evalJs(`() => { document.documentElement.style.setProperty('--primary', '#da7756'); }`);
  await waitUntil(`() => {
    const sr = document.getElementById('ag-pulse-status-bar')?.shadowRoot;
    return sr && getComputedStyle(sr.getElementById('five-fill')).backgroundColor === 'rgb(218, 119, 86)';
  }`, 'high-contrast DOM --primary overrides hostTheme.dark.primary');

  panelTheme = { fontFamily: "'Fira Code'", mode: 'dark', dark: { background: '#1e1e1e' } };
  await evalJs(`() => {
    document.body.dataset.theme = 'light';
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--background', '#ffffff');
    rootStyle.setProperty('--primary', '#e8edf4');
    document.getElementById('ag-pulse-status-bar').shadowRoot.querySelector('.refresh').click();
  }`);
  await waitUntil(`() => {
    const bar = document.getElementById('ag-pulse-status-bar');
    const sr = bar?.shadowRoot;
    return bar?.dataset.pulseTheme === 'light'
      && sr && getComputedStyle(sr.getElementById('five-fill')).backgroundColor === 'rgb(70, 120, 230)';
  }`, 'light low-contrast DOM --primary falls back to built-in light palette');

  await evalJs(`() => { document.documentElement.style.setProperty('--primary', '#007acc'); }`);
  await waitUntil(`() => {
    const sr = document.getElementById('ag-pulse-status-bar')?.shadowRoot;
    return sr && getComputedStyle(sr.getElementById('five-fill')).backgroundColor === 'rgb(0, 122, 204)';
  }`, 'light high-contrast DOM --primary applies normally');

  await evalJs(`() => {
    delete document.body.dataset.theme;
    const rootStyle = document.documentElement.style;
    rootStyle.removeProperty('--background');
    rootStyle.removeProperty('--primary');
    document.getElementById('ag-pulse-status-bar').shadowRoot.querySelector('.refresh').click();
  }`);
  await waitUntil(`() => {
    const bar = document.getElementById('ag-pulse-status-bar');
    const sr = bar?.shadowRoot;
    return bar?.dataset.pulseTheme === 'dark'
      && sr && getComputedStyle(sr.getElementById('five-fill')).backgroundColor === 'rgb(126, 165, 255)'
      && getComputedStyle(sr.getElementById('context-fill')).backgroundColor === 'rgb(118, 136, 178)';
  }`, 'baseline dark theme restored after DOM --primary fallback checks');

  // Quota window token hints sit inline beside forecast with full detail in tooltip
  const quotaText = await evalJs(`() => {
    const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
    sr.querySelector('[data-card="context"]').click();
    const contextTokens = sr.getElementById('context-tokens').textContent;
    const contextFillBg = getComputedStyle(sr.getElementById('context-fill')).backgroundColor;
    sr.querySelector('[data-card="quota"]').click();
    return {
      density: document.getElementById('ag-pulse-status-bar').dataset.density,
      quotaVisible: !sr.getElementById('quota-card').hidden,
      contextTokens,
      contextFillBg,
      fiveFillBg: getComputedStyle(sr.getElementById('five-fill')).backgroundColor,
    };
  }`);
  assert.equal(quotaText.density, 'full');
  assert.equal(quotaText.quotaVisible, true);
  assert.ok(quotaText.contextTokens.endsWith('toks'), 'contextTokens should use plural toks: ' + quotaText.contextTokens);
  assert.equal(quotaText.contextFillBg, 'rgb(118, 136, 178)');
  assert.equal(quotaText.fiveFillBg, 'rgb(126, 165, 255)');

  // Cache card compact breakdown with exact title tooltips + zero horizontal ellipsis
  const cacheCard = await evalJs(`() => {
    const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
    sr.querySelector('[data-card="cache"]').click();
    const cells = ['cache-read', 'cache-miss', 'cache-output'].map(id => {
      const dd = sr.getElementById(id).closest('dd');
      return {
        id,
        val: sr.getElementById(id).textContent,
        unit: sr.getElementById(id + '-unit').textContent,
        title: sr.getElementById(id + '-cell').getAttribute('title'),
        noClip: dd.scrollWidth <= dd.clientWidth,
      };
    });
    return {
      stripTotal: sr.getElementById('cache-total').textContent,
      coverage: sr.getElementById('cache-coverage').textContent,
      coverageUnit: sr.getElementById('cache-coverage-unit').textContent,
      ratePill: sr.getElementById('cache-detail-rate').parentElement.textContent,
      ratePillTitle: sr.getElementById('cache-detail-rate').parentElement.getAttribute('title'),
      rateText: sr.getElementById('cache-detail-rate').textContent,
      hasStyleToggle: Boolean(sr.querySelector('#speed-card .style-toggle')),
      speedTimesTitle: sr.getElementById('speed-times')?.getAttribute('title'),
      tokensTitle: sr.getElementById('tokens')?.getAttribute('title'),
      contextTokensTitle: sr.getElementById('context-tokens')?.getAttribute('title'),
      cells,
    };
  }`);
  assert.equal(cacheCard.stripTotal, '61.8M tok', 'compact bottom strip keeps tok');
  assert.equal(cacheCard.coverage, '61,795,796');
  assert.equal(cacheCard.coverageUnit, 'toks');
  assert.match(cacheCard.rateText, /^\d+\.\d%$/);
  assert.equal(cacheCard.ratePill, '缓存命中率：' + cacheCard.rateText);
  assert.ok(cacheCard.ratePillTitle?.includes('缓存读取 token'));
  assert.equal(cacheCard.hasStyleToggle, false, 'speed card style toggle must be removed');
  assert.ok(cacheCard.speedTimesTitle?.includes('模型调用用时'));
  assert.ok(cacheCard.tokensTitle?.includes('正文 / 思考输出'));
  assert.ok(cacheCard.contextTokensTitle?.includes('toks'));
  assert.deepEqual(cacheCard.cells.map(c => [c.val, c.unit, c.title, c.noClip]), [
    ['55.9M', ' toks', '缓存读取: 55,937,971 toks', true],
    ['5.38M', ' toks', '未缓存输入: 5,384,106 toks', true],
    ['473.7K', ' toks', '输出: 473,719 toks', true],
  ]);

  // Verify >= 1e9 (>= 1 billion) switches cache total + read breakdown to compact B notation with exact tooltip
  billionSpeed = true;
  await evalJs(`() => document.getElementById('ag-pulse-status-bar').shadowRoot.getElementById('cache-card').dispatchEvent(new Event('pointerenter'))`);
  await evalJs(`() => document.getElementById('ag-pulse-status-bar').shadowRoot.querySelector('[data-card="context"]').click()`);
  await evalJs(`() => document.getElementById('ag-pulse-status-bar').shadowRoot.querySelector('.refresh').click()`);
  await waitUntil(`() => document.getElementById('ag-pulse-status-bar').shadowRoot.getElementById('cache-total').textContent === '1.2B tok'`, 'billion counter compact B on strip');
  const billionInline = await evalJs(`() => {
    const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
    sr.querySelector('[data-card="cache"]').click();
    return {
      stripTotal: sr.getElementById('cache-total').textContent,
      coverage: sr.getElementById('cache-coverage').textContent,
      coverageUnit: sr.getElementById('cache-coverage-unit').textContent,
      coverageTitle: sr.getElementById('cache-hero-total').getAttribute('title'),
      cacheRead: sr.getElementById('cache-read').textContent,
      cacheReadTitle: sr.getElementById('cache-read-cell').getAttribute('title'),
    };
  }`);
  assert.equal(billionInline.stripTotal, '1.2B tok');
  assert.equal(billionInline.coverage, '1.23B');
  assert.equal(billionInline.coverageUnit, 'toks');
  assert.equal(billionInline.coverageTitle, '1,234,567,890 toks');
  assert.equal(billionInline.cacheRead, '1.15B');
  assert.equal(billionInline.cacheReadTitle, '缓存读取: 1,150,000,000 toks');
  billionSpeed = false;
  await evalJs(`() => document.getElementById('ag-pulse-status-bar').shadowRoot.querySelector('.refresh').click()`);
  await waitUntil(`() => document.getElementById('ag-pulse-status-bar').shadowRoot.getElementById('cache-total').textContent === '61.8M tok'`, 'restore sub-billion fixture');

  // Zero idle DOM mutations over 1s
  await waitUntil(`() => {
    const bar = document.getElementById('ag-pulse-status-bar');
    return bar?.shadowRoot?.getElementById('cache-total')?.textContent === '61.8M tok' && !bar.dataset.motion;
  }`, 'widget settled after billionSpeed reset');
  await new Promise(r => setTimeout(r, 200));
  await evalJs(`() => {
    window.__pulseMutations = 0;
    const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
    window.__pulseObs = new MutationObserver(list => { window.__pulseMutations += list.length; });
    window.__pulseObs.observe(sr, { attributes: true, childList: true, subtree: true, characterData: true });
  }`);
  await new Promise(r => setTimeout(r, 900));
  const idleMutations = await evalJs(`() => { window.__pulseObs.disconnect(); return window.__pulseMutations; }`);
  assert.equal(idleMutations, 0, 'steady-state widget polling should trigger zero idle DOM mutations');

  // Verify density recovery after font / width change & Simplified Chinese rounds/steps
  await evalJs(`() => { document.querySelector('.composer').style.width = '240px'; }`);
  await waitUntil(`() => document.getElementById('ag-pulse-status-bar')?.dataset.density === 'icons'`, 'narrow container drops to icons density');
  await evalJs(`() => {
    document.documentElement.style.setProperty('--ui-font-family', '"Segoe UI"');
    document.querySelector('.composer').style.width = '820px';
  }`);
  await waitUntil(`() => document.getElementById('ag-pulse-status-bar')?.dataset.density === 'full'`, 'widening recovers full density after font change');

  await evalJs(`() => document.getElementById('ag-pulse-status-bar').shadowRoot.querySelector('[data-card="context"]').click()`);
  const inlineRoundsZh = await evalJs(`() => {
    const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
    sr.getElementById('context-rounds-pill')?.click();
    const drawerOpen = sr.getElementById('context-steps-drawer')?.hidden === false;
    const chipCount = sr.querySelectorAll('#context-steps-drawer .steps-chip').length;
    sr.getElementById('context-rounds-pill')?.click();
    const drawerClosed = sr.getElementById('context-steps-drawer')?.hidden === true;
    return {
      chip: sr.getElementById('context-rounds')?.textContent,
      pill: sr.getElementById('context-rounds-pill')?.textContent,
      pillTitle: sr.getElementById('context-rounds-pill')?.getAttribute('title'),
      chipTitle: sr.querySelector('[data-card="context"]')?.getAttribute('title'),
      drawerOpen,
      chipCount,
      drawerClosed,
    };
  }`);
  assert.deepEqual(inlineRoundsZh, { chip: '· 1轮', pill: '1 轮 · 1 步', pillTitle: '1 轮用户输入 · 1 个轨迹步骤（含模型回复、工具调用、命令与压缩等） · 点击展开或收起步数构成', chipTitle: '上下文 20% (100K / 512K) · 1 轮', drawerOpen: true, chipCount: 1, drawerClosed: true });

  const compactCheck = await evalJs(`() => {
    const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
    const btn = sr.getElementById('context-compact-btn');
    const editor = document.querySelector('[contenteditable="true"]');
    const before = { visible: btn && !btn.hidden, text: btn?.textContent?.trim(), disabled: btn?.disabled };
    btn?.click();
    const after = {
      editorText: editor?.textContent?.trim(),
      chipText: sr.getElementById('context-percent')?.textContent,
      ringCompacting: sr.getElementById('context-ring')?.getAttribute('data-compacting'),
      btnDisabled: btn?.disabled,
    };
    if (editor) editor.textContent = '';
    return { before, after };
  }`);
  assert.deepEqual(compactCheck.before, { visible: true, text: '压缩', disabled: false });
  assert.deepEqual(compactCheck.after, { editorText: '/compact', chipText: '压缩中', ringCompacting: 'true', btnDisabled: true });

  // 2. Verify the sidecar's document flow, Fira Code, quota details and token units.
  await cdp.command('Page.navigate', { url: `${baseUrl}/` });
  await waitUntil(`() => document.getElementById('strip-tps')?.textContent && document.getElementById('strip-tps').textContent !== '—'`, 'panel hydrated');
  await cdp.command('Emulation.setDeviceMetricsOverride', { width: 320, height: 250, deviceScaleFactor: 1, mobile: false });
  const speedAndTooltips = await evalJs(`() => ({
    hasStyleToggle: Boolean(document.querySelector('#speed-card .style-toggle')),
    hasDeadViews: Boolean(document.querySelector('#panel-view-switch, #requests-view, #usage-panel-view, #insights-view, #panel-audit-section')),
    ttft: document.getElementById('ttft')?.textContent,
    ttftLatest: document.getElementById('ttft-latest')?.textContent,
    speedTimesTitle: document.getElementById('speed-times')?.getAttribute('title'),
    tokenDetailTitle: document.getElementById('token-detail')?.getAttribute('title'),
    ratePillTitle: document.querySelector('#cache-card .rate-pill')?.getAttribute('title'),
    contextTokensTitle: document.getElementById('context-tokens')?.getAttribute('title'),
  })`);
  assert.equal(speedAndTooltips.hasStyleToggle, false);
  assert.equal(speedAndTooltips.hasDeadViews, false);
  assert.equal(speedAndTooltips.ttft, '1.05s');
  assert.equal(speedAndTooltips.ttftLatest, ' / 0.90s');
  assert.ok(speedAndTooltips.speedTimesTitle?.includes('模型调用用时'));
  assert.ok(speedAndTooltips.tokenDetailTitle?.includes('正文 / 思考输出'));
  assert.ok(speedAndTooltips.ratePillTitle?.includes('缓存读取 token'));
  assert.ok(speedAndTooltips.contextTokensTitle?.includes('toks'));
  await evalJs(`() => document.getElementById('quota-tab').click()`);
  const panelCheck = await evalJs(`() => {
    const flow = card => {
      const doc = document.scrollingElement;
      doc.scrollTop = 20;
      const result = {
        overflowY: getComputedStyle(card).overflowY,
        cardExcess: card.scrollHeight - card.clientHeight,
        documentScroll: doc.scrollTop,
        stickyTop: document.getElementById('panel-sticky-head').getBoundingClientRect().top,
      };
      doc.scrollTop = 0;
      return result;
    };
    const quotaRes = {
      rootFont: getComputedStyle(document.documentElement).fontFamily,
      fiveFillBg: getComputedStyle(document.getElementById('five-fill')).backgroundColor,
      quotaFlow: flow(document.getElementById('quota-card')),
    };
    document.getElementById('context-tab').click();
    const card = document.getElementById('context-card');
    const contextRes = {
      ...quotaRes,
      contextFillBg: getComputedStyle(document.getElementById('context-fill')).backgroundColor,
      roundsPill: document.getElementById('context-rounds-pill')?.textContent,
      roundsPillTitle: document.getElementById('context-rounds-pill')?.getAttribute('title'),
      contextTabTitle: document.getElementById('context-tab')?.getAttribute('title'),
      contextHasQuota: Boolean(card.querySelector('.quota-details,#panel-active-group,#panel-quota-siblings,#host-i18n-row')),
      contextFlow: flow(card),
    };
    document.getElementById('cache-tab').click();
    return {
      ...contextRes,
      stripCacheTotal: document.getElementById('strip-cache-total').textContent,
      cacheCoverage: document.getElementById('cache-coverage').textContent,
      cacheCoverageUnit: document.getElementById('cache-coverage-unit').textContent,
      cacheRead: document.getElementById('cache-read').textContent,
      cacheReadUnit: document.getElementById('cache-read-unit').textContent,
      cacheReadTitle: document.getElementById('cache-read-cell').getAttribute('title'),
    };
  }`);
  await cdp.command('Emulation.clearDeviceMetricsOverride');
  assert.ok(panelCheck.rootFont.includes('Fira Code'), 'panel font should adopt theme.fontFamily: ' + panelCheck.rootFont);
  assert.equal(panelCheck.contextFillBg, 'rgb(118, 136, 178)');
  assert.equal(panelCheck.fiveFillBg, 'rgb(126, 165, 255)');
  assert.equal(panelCheck.roundsPill, '1 轮 · 1 步');
  assert.match(panelCheck.roundsPillTitle || '', /1 轮用户输入 · 1 个轨迹步骤/);
  assert.ok((panelCheck.contextTabTitle || '').includes('1 轮'));
  assert.equal(panelCheck.contextHasQuota, false, 'context-card must not embed quota or duplicate host-i18n');
  for (const panel of [panelCheck.quotaFlow, panelCheck.contextFlow]) {
    assert.equal(panel.overflowY, 'visible');
    assert.ok(panel.cardExcess <= 1 && panel.documentScroll > 0, JSON.stringify(panel));
    assert.equal(panel.stickyTop, 0);
  }
  assert.equal(panelCheck.stripCacheTotal, '61.8M tok', 'panel top strip retains tok');
  assert.equal(panelCheck.cacheCoverage, '61,795,796');
  assert.equal(panelCheck.cacheCoverageUnit, 'toks');
  assert.equal(panelCheck.cacheRead, '55.9M');
  assert.equal(panelCheck.cacheReadUnit, ' toks');
  assert.equal(panelCheck.cacheReadTitle, '缓存读取: 55,937,971 toks');

  // Verify >= 1e9 parity on sidecar panel as well
  billionSpeed = true;
  await evalJs(`() => document.getElementById('refresh-button').click()`);
  await waitUntil(`() => document.getElementById('strip-cache-total').textContent === '1.2B tok'`, 'panel updated to billion counter');
  const panelBillion = await evalJs(`() => ({
    strip: document.getElementById('strip-cache-total').textContent,
    coverage: document.getElementById('cache-coverage').textContent,
    coverageUnit: document.getElementById('cache-coverage-unit').textContent,
    coverageTitle: document.getElementById('cache-coverage').parentElement.getAttribute('title'),
    cacheRead: document.getElementById('cache-read').textContent,
    cacheReadTitle: document.getElementById('cache-read-cell').getAttribute('title'),
  })`);
  assert.deepEqual(panelBillion, {
    strip: '1.2B tok',
    coverage: '1.23B',
    coverageUnit: 'toks',
    coverageTitle: '1,234,567,890 toks',
    cacheRead: '1.15B',
    cacheReadTitle: '缓存读取: 1,150,000,000 toks',
  });

  // Verify #integration-note localization for debug-port-disabled and mounted cleanup
  integrationState = { state: 'reconnecting', reason: 'debug-port-disabled', hostVersion: '2.33.0', launchConfigured: true };
  await evalJs(`() => document.getElementById('refresh-button').click()`);
  await waitUntil(`() => document.getElementById('integration-note').textContent.includes('已自动配置启动入口')`, 'zh-CN debugPortReady note');

  integrationState = { state: 'reconnecting', reason: 'debug-port-disabled', hostVersion: '2.33.0', launchConfigured: false };
  await evalJs(`() => document.getElementById('refresh-button').click()`);
  const expectedPyCmd = process.platform === 'win32' ? 'python' : 'python3';
  await waitUntil(`() => document.getElementById('integration-note').textContent.includes('${expectedPyCmd} manage.py launch')`, 'zh-CN debugPortManual note');

  integrationState = { state: 'reconnecting' };
  await evalJs(`() => document.getElementById('refresh-button').click()`);
  await waitUntil(`() => document.getElementById('integration-note').textContent.includes('内嵌栏正在自动重连')`, 'zh-CN generic reconnecting note');

  integrationState = { state: 'mounted' };
  await evalJs(`() => document.getElementById('refresh-button').click()`);
  await waitUntil(`() => document.getElementById('integration-note').textContent === ''`, 'mounted clears integration-note');
  } finally {
    try { cdp?.close(); } catch {}
    killBrowser(child);
    if (server) {
      server.closeAllConnections?.();
      await new Promise(resolve => server.close(() => resolve()));
    }
    await rm(userDataDir, { recursive: true, force: true }).catch(() => {});
  }
});
