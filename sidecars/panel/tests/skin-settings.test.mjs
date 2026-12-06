import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import {
  THEME_MODES,
  PreferencesStore,
  validateThemeMode,
  validateCacheHitTiers,
} from '../../../compat/preferences.mjs';

const require = createRequire(import.meta.url);
const createDashboardI18n = require('../../../compat/i18n.cjs');
const createAgPulseTheme = require('../../../compat/theme.cjs');

test('PreferencesStore persists themeMode and cacheHitTiers preferences safely', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'ag-pulse-theme-prefs-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'preferences.json');
  const store = new PreferencesStore({ file });

  const initial = await store.get();
  assert.equal(initial.themeMode, undefined);
  assert.equal(initial.cacheHitTiers, undefined);

  for (const themeMode of THEME_MODES) {
    await store.set({ themeMode });
    const modeReloaded = await new PreferencesStore({ file }).get();
    assert.equal(modeReloaded.themeMode, themeMode);
  }
  for (const cacheHitTiers of [true, false]) {
    await store.set({ cacheHitTiers });
    const tierReloaded = await new PreferencesStore({ file }).get();
    assert.equal(tierReloaded.cacheHitTiers, cacheHitTiers);
  }

  for (const badMode of ['sepia', '', null, 123]) {
    assert.throws(() => validateThemeMode(badMode), /Invalid theme mode preference/);
    await assert.rejects(() => store.set({ themeMode: badMode }), /Invalid theme mode preference/);
  }
  for (const badTiers of ['auto', '', null, 1]) {
    assert.throws(() => validateCacheHitTiers(badTiers), /Invalid cache hit tiers preference/);
    await assert.rejects(() => store.set({ cacheHitTiers: badTiers }), /Invalid cache hit tiers preference/);
  }

  await writeFile(file, JSON.stringify({
    schema: 1,
    language: 'zh-CN',
    themeMode: 'night',
    cacheHitTiers: 'yes',
    revision: 5,
  }));
  const recovered = await store.get();
  assert.equal(recovered.language, 'zh-CN');
  assert.equal(recovered.themeMode, undefined);
  assert.equal(recovered.cacheHitTiers, undefined);
});

test('runtime bridge whitelists themeMode and cacheHitTiers preferences', async () => {
  const src = await readFile(new URL('../../../compat/runtime-ui.mjs', import.meta.url), 'utf8');
  assert.ok(src.includes("'themeMode'"), 'compat/runtime-ui.mjs must whitelist themeMode');
  assert.ok(src.includes("'cacheHitTiers'"), 'compat/runtime-ui.mjs must whitelist cacheHitTiers');
});

test('i18n exposes Simplified Chinese settings keys and connects themeMode & cacheHitTiers', async () => {
  const keys = [
    'pulseSettings', 'pulseSettingsTitle', 'pulseSettingsSubtitle',
    'settingsSectionBar', 'settingsSectionGeneral',
    'settingsMode', 'modeAuto', 'modeLight', 'modeDark', 'themeModeSaveFailed',
    'cacheHitTiersLabel', 'cacheHitTiersFixed', 'cacheHitTiersAuto',
    'cacheHitTiersHint', 'cacheHitTiersSaveFailed', 'settingsClose',
  ];
  const i18n = createDashboardI18n('zh-CN');
  for (const k of keys) {
    assert.notEqual(i18n.t(k), k, `missing ${k}`);
    assert.ok(i18n.t(k).length > 0);
  }

  let cachedMode = null;
  const modeCtrl = i18n.connectThemeMode({
    initial: null,
    cache: v => { cachedMode = v; },
    write: async input => ({ themeMode: input.themeMode, revision: 2 }),
  });
  assert.equal(modeCtrl.value, 'auto');
  await modeCtrl.choose('light');
  assert.equal(modeCtrl.value, 'light');
  assert.equal(cachedMode, 'light');
  modeCtrl.dispose();

  let cachedTiers = null;
  const tiersCtrl = i18n.connectCacheHitTiers({
    initial: null,
    cache: v => { cachedTiers = v; },
    write: async input => ({ cacheHitTiers: input.cacheHitTiers, revision: 3 }),
  });
  assert.equal(tiersCtrl.enabled, false);
  await tiersCtrl.choose(true);
  assert.equal(tiersCtrl.enabled, true);
  assert.equal(cachedTiers, true);
  tiersCtrl.dispose();
});

test('theme avoids outer skin presets/barColors and inline widget keeps tiered hit styling & settings dialog', async () => {
  const theme = createAgPulseTheme();
  assert.equal(theme.SKIN_PRESETS, undefined);
  assert.equal(theme.BAR_COLOR_KEYS, undefined);
  assert.equal(theme.normalizeBarColors, undefined);
  assert.equal(theme.shadowCss().includes('--pulse-bar-'), false);
  assert.equal(theme.normalizeThemeMode('light'), 'light');
  assert.equal(theme.normalizeThemeMode('bogus'), 'auto');

  const widgetSrc = await readFile(new URL('../../../compat/inline-widget.cjs', import.meta.url), 'utf8');
  assert.ok(widgetSrc.includes('.cache-hit{font-variant-numeric:tabular-nums;font-weight:600;--pulse-hit-high:var(--pulse-accent);color:var(--pulse-hit-high)}'));
  assert.ok(widgetSrc.includes(':host([data-cache-hit-tiers=true]) .cache-hit[data-tone=high]{color:var(--pulse-hit-high)}'));
  assert.ok(widgetSrc.includes(':host([data-cache-hit-tiers=true]) .cache-hit[data-tone=mid]{color:'));
  assert.ok(widgetSrc.includes(':host([data-cache-hit-tiers=true]) .cache-hit[data-tone=low]{color:'));
  assert.ok(widgetSrc.includes(':host([data-cache-hit-tiers=true]) .cache-hit[data-tone=cold]{color:var(--pulse-muted)}'));
  assert.ok(widgetSrc.includes("hitRateNum>=0.9?'high':hitRateNum>=0.8?'mid':hitRateNum>=0.7?'low':'cold'"));
  assert.equal(widgetSrc.includes('--pulse-bar-'), false);
  assert.equal(widgetSrc.includes('data-cache-hit-tone'), false);
  assert.equal(widgetSrc.includes('data-pulse-bar-skinned'), false);
  assert.equal(widgetSrc.includes('SKIN_PRESETS'), false);
  assert.ok(widgetSrc.includes("settingsDialog.id='pulse-settings-dialog'"));
  assert.ok(widgetSrc.includes("aria-modal','false'"));
  assert.equal(widgetSrc.includes('.showModal('), false);
  assert.equal(widgetSrc.includes('quota-settings-toggle'), false);
  assert.ok(widgetSrc.includes("settingsToggleBtn.id='pulse-settings-toggle'"));
  assert.ok(widgetSrc.includes(':host([data-pulse-theme="light"]) .settings-dialog'));
});
