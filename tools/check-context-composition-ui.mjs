// Real browser regression for issue #34 single-session context composition,
// quota/context card split, dual-mode (list/bar) toggle, lazy GetTokenBase loading,
// avg cache hit rate row, SVG trend updates, and idle DOM stability.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { trajectoryMetrics } from '../sidecars/panel/metrics.mjs';
import { compositionMetrics, tokenBaseMetrics } from '../sidecars/panel/composition.mjs';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
const [i18nSrc, themeSrc, widgetSrc] = await Promise.all([
  'compat/i18n.cjs', 'compat/theme.cjs', 'compat/inline-widget.cjs',
].map(file => readFile(join(repo, file), 'utf8')));
const extract = s => s.slice(s.indexOf('module.exports = ') + 17).trim().replace(/;$/, '');
const install = `window.__agPulseI18nFactory=(${extract(i18nSrc)});window.__agPulseThemeFactory=(${extract(themeSrc)});(${extract(widgetSrc)})();`;

const cidA = '11111111-1111-1111-1111-111111111111';
const cidB = '22222222-2222-2222-2222-222222222222';
const tokenBase = tokenBaseMetrics({
  customizationTokenBase: {
    totalTokens: 16500,
    groups: [{ name: 'Rules', numTokens: 6600 }, { name: 'Skills', numTokens: 9300 }, { name: 'Mcp Tools', numTokens: 600 }],
  },
  customizationBudget: 20000,
  remainingBudget: 3500,
});
const makeSample = (id, values, markerKind = 'compaction') => {
  const steps = [{ type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: {} }];
  const generators = [];
  values.forEach((v, idx) => {
    const stepIdx = steps.length;
    steps.push({ type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { modelUsage: { inputTokens: String(v), thinkingOutputTokens: '1200', responseOutputTokens: '800', outputTokens: '2000' } } });
    generators.push({
      stepIndices: [stepIdx],
      chatModel: {
        modelDisplayName: 'Gemini 4 Neon (High)',
        chatStartMetadata: { contextWindowMetadata: { estimatedTokensUsed: 120000, maxContextTokens: 512000 } },
        usage: { messageId: `${id}-m${idx}`, inputTokens: String(Math.round(v * 0.2)), cacheReadTokens: String(Math.round(v * 0.8)), outputTokens: '2000', responseOutputTokens: '800', thinkingOutputTokens: '1200', apiProvider: 'API_PROVIDER_GOOGLE_GEMINI' },
        streamingDuration: '2s',
      },
    });
    if (idx === 1) steps.push({ type: markerKind === 'checkpoint' ? 'CORTEX_STEP_TYPE_CHECKPOINT' : 'CORTEX_STEP_TYPE_COMPACTION', metadata: {} });
  });
  const base = trajectoryMetrics({ trajectory: { cascadeId: id, steps, generatorMetadata: generators } });
  base.transcriptStats = {
    status: 'partial', matchedSteps: steps.length, userTokens: 3000, assistantTokens: 4000,
    toolTokens: 42000, systemTokens: 1500, compactionMarkers: markerKind === 'compaction' ? 1 : 0, totalTokens: 50500,
  };
  const comp = compositionMetrics({
    context: base.context,
    steps,
    generators,
    transcript: base.transcriptStats,
  });
  return { base, comp };
};

const sampleA = makeSample(cidA, [30000, 75000, 42000, 118000], 'compaction');
const sampleB = makeSample(cidB, [95000, 80000, 60000, 35000], 'checkpoint');

const css = `body{margin:0;background:#202124;color:#eee;font:12px Arial}.panel{width:100%;box-sizing:border-box;padding:16px}.box{border-radius:16px;background:#292a2d;padding:12px}.editor{height:40px;padding:8px}.row{display:flex;align-items:center;justify-content:space-between;gap:4px;padding:2px}.native{display:flex;flex:1;min-width:0;align-items:center;gap:1px}.model-wrap{display:flex;min-width:0;gap:4px}.model{display:flex;min-width:0;align-items:center;padding:0 8px;gap:4px;height:28px}.protected{flex:none;width:28px;height:28px;border:0;color:inherit;background:transparent}.controls{display:flex;flex:none;gap:4px}.top{height:240px}`;
const html = `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body><div class="panel"><div class="top"></div><div id="conversation" role="region"><div id="test-composer" class="box rounded-composer" data-testid="agent-input-box" data-cascade-id="${cidA}"><div class="editor" contenteditable="true" role="combobox"></div><div class="row"><div class="native"><button class="protected">＋</button><div class="model-wrap"><button class="model" data-testid="model-selector-trigger">Gemini 4 Neon (High)</button></div></div><div class="controls"><button class="protected" data-testid="send-button">➤</button></div></div></div></div></div><script>
history.replaceState({}, '', '/c/' + ${JSON.stringify(cidA)});
window.testPrefs={language:'zh-CN',quotaDisplay:'both',revision:1};
window.testTokenBaseBroken=false;
window.testTokenBaseFetched=false;
window.testRequests=[];
const samples=${JSON.stringify({ [cidA]: sampleA, [cidB]: sampleB })};
const tokenBase=${JSON.stringify(tokenBase)};
const attach=(comp)=>{
  if(!window.testTokenBaseFetched)return comp;
  const custom=tokenBase.totalTokens,max=comp.maxTokens,used=comp.usedTokens;
  const room=Math.max(0,used-custom);
  const sum=comp.parts.reduce((n,[,v])=>n+v,0);
  const scale=sum>0?room/sum:0;
  const segs=[{id:'customization',tokens:custom,fraction:custom/max}];
  for(const [id,val] of comp.parts)if(val>0)segs.push({id,tokens:val,fraction:(val*scale)/max});
  const filled=segs.reduce((n,s)=>n+s.fraction,0);
  segs.push({id:'remaining',tokens:Math.max(0,max-used),fraction:Math.max(0,1-filled)});
  return {...comp,customization:{available:true,tokens:custom,budget:tokenBase.budget,remainingBudget:tokenBase.remainingBudget,groups:tokenBase.groups},segments:segs};
};
const windows={'5h':{remaining:0.874,available:true,resetAt:new Date(Date.now()+3600000).toISOString()},weekly:{remaining:0.399,available:true,resetAt:new Date(Date.now()+86400000).toISOString()}};
window.agPulseHost={
  getPreferences:async()=>window.testPrefs,
  setPreferences:async input=>(window.testPrefs={...window.testPrefs,...input,revision:window.testPrefs.revision+1}),
  getMetrics:async(input={})=>{
    window.testRequests.push({conversationId:input.conversationId||null,contextDetail:input.contextDetail===true});
    if(input.contextDetail===true&&!window.testTokenBaseBroken)window.testTokenBaseFetched=true;
    const s=samples[input.conversationId];
    return {
      connection:'live',
      preferences:window.testPrefs,
      groups:[{id:'gemini',name:'Gemini',windows}],
      quotaUpdatedAt:'2026-11-21T08:00:00Z',
      speed:s?{...s.base,contextComposition:attach(s.comp)}:null,
    };
  },
};
${install}
</script></body></html>`;

const server = createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(html); });
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : 'playwright');
const browser = await chromium.launch(process.platform === 'win32' && !process.env.CI ? { channel: 'msedge', headless: true } : { headless: true });
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 850 } });
  page.on('pageerror', err => errors.push(err.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => document.getElementById('ag-pulse-status-bar')?.shadowRoot?.getElementById('context-percent')?.textContent === '23%');

  // 1. Plain polls never request contextDetail; quota chip opens #quota-card without contextDetail
  await page.locator('#ag-pulse-status-bar').locator('[data-card="quota"]').click();
  await page.locator('#ag-pulse-status-bar').locator('#quota-card').waitFor({ state: 'visible' });
  const quotaOnlyCheck = await page.evaluate(() => {
    const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
    return {
      detailCalls: window.testRequests.filter(r => r.contextDetail).length,
      quotaOpen: !sr.getElementById('quota-card').hidden,
      contextHidden: sr.getElementById('context-card').hidden,
      contextHasQuota: Boolean(sr.getElementById('context-card').querySelector('.quota-details')),
    };
  });
  assert.equal(quotaOnlyCheck.detailCalls, 0, 'Opening quota card must not trigger contextDetail:true');
  assert.equal(quotaOnlyCheck.quotaOpen, true);
  assert.equal(quotaOnlyCheck.contextHidden, true);
  assert.equal(quotaOnlyCheck.contextHasQuota, false, 'Context card must not render quota details');
  await page.keyboard.press('Escape');

  // 2. Opening context chip with broken GetTokenBase triggers contextDetail and degrades silently
  await page.evaluate(() => { window.testTokenBaseBroken = true; });
  await page.locator('#ag-pulse-status-bar').locator('[data-card="context"]').click();
  await page.locator('#ag-pulse-status-bar').locator('#context-card').waitFor({ state: 'visible' });
  await page.waitForFunction(() => window.testRequests.some(r => r.contextDetail));
  const degraded = await page.evaluate(() => {
    const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
    const rows = [...sr.querySelectorAll('#composition-list .composition-row')];
    const pcts = rows.map(r => parseFloat(r.querySelector('.composition-row-pct').textContent));
    return {
      source: sr.getElementById('composition-source').textContent,
      trackHidden: sr.getElementById('context-track').hidden,
      listHidden: sr.getElementById('composition-list').hidden,
      legendHidden: sr.getElementById('composition-legend').hidden,
      rowLabels: rows.map(r => r.querySelector('.composition-row-label').textContent),
      descending: pcts.every((v, i) => i === 0 || pcts[i - 1] >= v),
      compactionPillText: sr.getElementById('context-compaction-pill').textContent,
      compactionPillSvg: sr.getElementById('context-compaction-pill').querySelector('svg'),
      markerTitle: sr.querySelector('#context-trend-svg .trend-marker-group title')?.textContent,
      pathD: sr.querySelector('#context-trend-svg .trend-line')?.getAttribute('d'),
      sample: sr.getElementById('trend-sample').textContent,
    };
  });
  assert.equal(degraded.source, '配置 — · 步级桶 + 日志估算');
  assert.equal(degraded.trackHidden, true, 'Plain track is hidden when composition meter is active');
  assert.equal(degraded.listHidden, false, 'List mode is active by default');
  assert.equal(degraded.legendHidden, true);
  assert.equal(degraded.descending, true, 'List rows must be sorted descending by share');
  assert.equal(degraded.compactionPillText, '压缩 1 次');
  assert.equal(degraded.compactionPillSvg, null, 'Compaction pill must be plain text with no SVG icon');
  assert.equal(degraded.markerTitle, '压缩: 75,000 → 42,000');
  assert.equal(degraded.sample, '4 次请求');
  assert.ok(degraded.pathD && degraded.pathD.startsWith('M'));

  // 3. Recover GetTokenBase -> unfolds Rules, Skills, MCP tools in list mode
  await page.keyboard.press('Escape');
  await page.evaluate(() => { window.testTokenBaseBroken = false; window.testTokenBaseFetched = true; });
  await page.waitForFunction(() => document.getElementById('ag-pulse-status-bar').shadowRoot.getElementById('composition-source').textContent.includes('16.5K'));
  await page.locator('#ag-pulse-status-bar').locator('[data-card="context"]').click();
  await page.locator('#ag-pulse-status-bar').locator('#context-card').waitFor({ state: 'visible' });
  const enrichedList = await page.evaluate(() => {
    const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
    const rows = [...sr.querySelectorAll('#composition-list .composition-row')];
    return {
      labels: rows.map(r => r.querySelector('.composition-row-label').textContent),
      skillsTitle: rows.find(r => r.querySelector('.composition-row-label').textContent === '技能')?.getAttribute('title'),
      meterClasses: [...sr.getElementById('composition-meter').children].map(el => el.className),
    };
  });
  assert.ok(enrichedList.labels.includes('规则') && enrichedList.labels.includes('技能') && enrichedList.labels.includes('MCP 工具'));
  assert.match(enrichedList.skillsTitle, /^技能: 9,300 toks .* · 精确$/);
  assert.ok(enrichedList.meterClasses.includes('composition-seg-group-skills'));

  // 4. Toggle List -> Bar -> List and verify persistence in localStorage
  await page.locator('#ag-pulse-status-bar').locator('[data-composition-view="bar"]').click();
  await page.waitForTimeout(250);
  const barState = await page.evaluate(() => {
    const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
    const card = sr.getElementById('context-card');
    return {
      cardVisible: Boolean(card && !card.hidden && card.offsetHeight > 0),
      listHidden: sr.getElementById('composition-list').hidden,
      legendHidden: sr.getElementById('composition-legend').hidden,
      legendCount: sr.getElementById('composition-legend').children.length,
      stored: localStorage.getItem('ag-pulse-composition-view'),
    };
  });
  assert.equal(barState.cardVisible, true);
  assert.equal(barState.listHidden, true);
  assert.equal(barState.legendHidden, false);
  assert.ok(barState.legendCount >= 6);
  assert.equal(barState.stored, 'bar');
  await page.locator('#ag-pulse-status-bar').locator('[data-composition-view="list"]').click();
  assert.equal(await page.evaluate(() => localStorage.getItem('ag-pulse-composition-view')), 'list');

  // 4b. Value button cycles percent -> tokens -> both -> percent with persistence
  const readValueMode = () => page.evaluate(() => {
    const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
    const btn = sr.getElementById('composition-value-btn');
    return {
      mode: btn.dataset.valueMode,
      label: btn.textContent,
      title: btn.getAttribute('title'),
      aria: btn.getAttribute('aria-label'),
      stored: localStorage.getItem('ag-pulse-composition-value-mode'),
      values: [...sr.querySelectorAll('#composition-list .composition-row-pct')].map(n => n.textContent),
    };
  });
  const pctState = await readValueMode();
  assert.equal(pctState.mode, 'pct');
  assert.equal(pctState.label, '百分比');
  assert.equal(pctState.stored, null, 'Value mode must default to percent without a stored preference');
  assert.ok(pctState.title && pctState.aria, 'Value button must expose a tooltip and accessible label');
  assert.ok(pctState.values.length >= 6 && pctState.values.every(v => /^(\d+(\.\d+)?|<0\.1)%$/.test(v)), `percent values expected, got ${JSON.stringify(pctState.values)}`);
  await page.locator('#ag-pulse-status-bar').locator('#composition-value-btn').click();
  const tokensState = await readValueMode();
  assert.equal(tokensState.mode, 'tokens');
  assert.equal(tokensState.label, 'Token');
  assert.equal(tokensState.stored, 'tokens');
  assert.ok(tokensState.values.every(v => /^[\d.]+[KMB]?$/.test(v)), `token values expected, got ${JSON.stringify(tokensState.values)}`);
  await page.locator('#ag-pulse-status-bar').locator('#composition-value-btn').click();
  const bothState = await readValueMode();
  assert.equal(bothState.mode, 'both');
  assert.equal(bothState.label, '两者');
  assert.equal(bothState.stored, 'both');
  assert.ok(bothState.values.every(v => /^[\d.]+[KMB]? · (\d+(\.\d+)?|<0\.1)%$/.test(v)), `token + percent values expected, got ${JSON.stringify(bothState.values)}`);
  await page.locator('#ag-pulse-status-bar').locator('[data-composition-view="bar"]').click();
  await page.waitForTimeout(250);
  const barChips = await page.evaluate(() => {
    const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
    return [...sr.querySelectorAll('#composition-legend .composition-legend-item')].map(n => n.textContent);
  });
  assert.ok(barChips.length >= 6 && barChips.every(c => /^.+ [\d.]+[KMB]? · (\d+|<1)%$/.test(c)), `bar legend must follow the value mode, got ${JSON.stringify(barChips)}`);
  await page.locator('#ag-pulse-status-bar').locator('[data-composition-view="list"]').click();
  await page.locator('#ag-pulse-status-bar').locator('#composition-value-btn').click();
  const backState = await readValueMode();
  assert.equal(backState.mode, 'pct');
  assert.equal(backState.stored, 'pct');
  assert.deepEqual(backState.values, pctState.values, 'cycling back must restore the percent column');

  // 5. Steady-state idle DOM stability across a full 2.6s poll window (must be 0 mutations)
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  await page.evaluate(() => {
    window.__compIdleMutations = 0;
    const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
    window.__compObs = new MutationObserver(list => { window.__compIdleMutations += list.length; });
    window.__compObs.observe(sr, { attributes: true, childList: true, subtree: true, characterData: true });
  });
  await page.waitForTimeout(2600);
  const idleMutations = await page.evaluate(() => { window.__compObs.disconnect(); return window.__compIdleMutations; });
  assert.equal(idleMutations, 0, 'steady-state polling must emit zero idle DOM mutations');

  // 6. Switching conversations with identical point count updates SVG trend path & marker kind
  await page.evaluate(nextId => {
    document.getElementById('test-composer').dataset.cascadeId = nextId;
    history.replaceState({}, '', '/c/' + nextId);
  }, cidB);
  await page.waitForFunction(() => document.getElementById('ag-pulse-status-bar').shadowRoot.querySelector('#context-trend-svg .trend-marker-group title')?.textContent.includes('检查点'));
  const switched = await page.evaluate(() => {
    const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
    return {
      pathD: sr.querySelector('#context-trend-svg .trend-line')?.getAttribute('d'),
      markerTitle: sr.querySelector('#context-trend-svg .trend-marker-group title')?.textContent,
    };
  });
  assert.notEqual(switched.pathD, degraded.pathD, 'trend SVG path must re-render when point values change with same length');
  assert.equal(switched.markerTitle, '检查点: 80,000 → 60,000');

  // 7. Simplified Chinese group labels, toggle pills, cache row, and marker title stay consistent
  await page.locator('#ag-pulse-status-bar').locator('[data-card="context"]').click();
  await page.waitForFunction(() => document.getElementById('ag-pulse-status-bar').shadowRoot.getElementById('composition-source').textContent.includes('步级桶 + 日志估算'));
  const zhCheck = await page.evaluate(() => {
    const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
    const labels = [...sr.querySelectorAll('#composition-list .composition-row-label')].map(n => n.textContent);
    return {
      source: sr.getElementById('composition-source').textContent,
      labels,
      viewBtnList: sr.querySelector('[data-composition-view="list"]').textContent,
      viewBtnBar: sr.querySelector('[data-composition-view="bar"]').textContent,
      valueBtn: sr.getElementById('composition-value-btn').textContent,
      markerTitle: sr.querySelector('#context-trend-svg .trend-marker-group title')?.textContent,
    };
  });
  assert.equal(zhCheck.source, '配置 16.5K · 步级桶 + 日志估算');
  assert.ok(zhCheck.labels.includes('规则') && zhCheck.labels.includes('技能') && zhCheck.labels.includes('MCP 工具'));
  assert.equal(zhCheck.viewBtnList, '清单');
  assert.equal(zhCheck.viewBtnBar, '条形');
  assert.equal(zhCheck.valueBtn, '百分比');
  assert.equal(zhCheck.markerTitle, '检查点: 80,000 → 60,000');

  // Verify zh-CN plain-text compaction badge without SVG icon on cidA
  await page.evaluate(nextId => {
    document.getElementById('test-composer').dataset.cascadeId = nextId;
    history.replaceState({}, '', '/c/' + nextId);
  }, cidA);
  await page.waitForFunction(() => document.getElementById('ag-pulse-status-bar').shadowRoot.getElementById('context-compaction-pill').textContent === '压缩 1 次');
  const zhCompaction = await page.evaluate(() => {
    const pill = document.getElementById('ag-pulse-status-bar').shadowRoot.getElementById('context-compaction-pill');
    return { text: pill.textContent, hasSvg: Boolean(pill.querySelector('svg')) };
  });
  assert.equal(zhCompaction.text, '压缩 1 次');
  assert.equal(zhCompaction.hasSvg, false);

  // 8. Composition segment colors stay distinct per category in both themes (#196)
  const SEG_CLASSES = { chat: ['chatMessages', 'user'], tool: ['tools', 'tool'], system: ['systemPrompt', 'system'], rules: ['rules', 'customization', 'group-rules'], skills: ['skills', 'group-skills'], subagents: ['subagents', 'group-subagents'], plugins: ['plugins'], mcp: ['mcpTools', 'group-mcp'], thinking: ['thinking'], reply: ['reply'], assistant: ['assistant'], other: ['other'] };
  const SEG_SETS = { host: ['chat', 'tool', 'system', 'rules', 'skills', 'subagents', 'plugins', 'mcp'], steps: ['chat', 'tool', 'system', 'rules', 'skills', 'subagents', 'mcp', 'thinking', 'reply', 'other'] };
  const toRgb = color => {
    const hex = /^#([0-9a-f]{6})$/i.exec(color.trim());
    if (hex) return [0, 2, 4].map(i => parseInt(hex[1].slice(i, i + 2), 16));
    const nums = color.match(/[\d.]+/g);
    assert.ok(nums && nums.length >= 3, `unparsed color: ${color}`);
    return nums.slice(0, 3).map(Number);
  };
  const oklab = ([r, g, b]) => {
    const lin = c => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    const l = Math.cbrt(0.4122214708 * lin(r) + 0.5363325363 * lin(g) + 0.0514459929 * lin(b));
    const m = Math.cbrt(0.2119034982 * lin(r) + 0.6806995451 * lin(g) + 0.1073969566 * lin(b));
    const s = Math.cbrt(0.0883024619 * lin(r) + 0.2817188376 * lin(g) + 0.6299787005 * lin(b));
    return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
  };
  const minDistance = (colors, cats) => {
    let min = Infinity;
    for (let i = 0; i < cats.length; i++) for (let j = i + 1; j < cats.length; j++) {
      const a = oklab(toRgb(colors[cats[i]])), b = oklab(toRgb(colors[cats[j]]));
      min = Math.min(min, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
    }
    return min;
  };
  const cardColors = await page.evaluate(classes => {
    const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
    const out = {};
    for (const list of Object.values(classes)) for (const cls of list) {
      const probe = document.createElement('i');
      probe.className = `composition-seg-${cls}`;
      sr.append(probe);
      out[cls] = getComputedStyle(probe).backgroundColor;
      probe.remove();
    }
    return out;
  }, SEG_CLASSES);
  for (const [key, list] of Object.entries(SEG_CLASSES)) for (const cls of list) {
    assert.equal(cardColors[cls], cardColors[list[0]], `${cls} must reuse the ${key} color`);
  }
  const cardByCategory = Object.fromEntries(Object.entries(SEG_CLASSES).map(([key, list]) => [key, cardColors[list[0]]]));
  const themeColors = await page.evaluate(keys => {
    const theme = window.__agPulseThemeFactory();
    const out = {};
    for (const mode of ['dark', 'light']) {
      const host = document.createElement('div');
      document.body.append(host);
      const ctrl = theme.attach(host, { embedded: false });
      ctrl.setThemeMode(mode);
      const style = getComputedStyle(host);
      out[mode] = Object.fromEntries(keys.map(key => [key, style.getPropertyValue(`--pulse-seg-${key}`).trim()]));
      ctrl.dispose();
      host.remove();
    }
    return out;
  }, Object.keys(SEG_CLASSES));
  for (const [name, cats] of Object.entries(SEG_SETS)) {
    const cardDistance = minDistance(cardByCategory, cats);
    assert.ok(cardDistance >= 0.05, `card ${name} colors must stay distinct (min OKLab distance ${cardDistance.toFixed(3)})`);
    for (const mode of ['dark', 'light']) {
      const distance = minDistance(themeColors[mode], cats);
      assert.ok(distance >= 0.05, `${mode} ${name} palette must stay distinct (min OKLab distance ${distance.toFixed(3)})`);
    }
  }
  for (const [key, color] of Object.entries(cardByCategory)) {
    assert.deepEqual(toRgb(color), toRgb(themeColors.dark[key]), `card ${key} color must come from the dark palette`);
  }

  assert.deepEqual(errors, [], 'Inline widget must produce zero page errors');
  console.log(JSON.stringify({ ok: true, idleMutations, zhLabels: zhCheck.labels, markerTitle: zhCheck.markerTitle, pageErrors: errors }));
} finally {
  await browser.close();
  server.close();
}
