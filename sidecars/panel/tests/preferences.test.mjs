import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { PreferencesStore, validateLanguage } from '../../../compat/preferences.mjs';

const require = createRequire(import.meta.url);
const createDashboardI18n = require('../../../compat/i18n.cjs');

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'pulse-prefs-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'preferences.json');
  return { file, store: new PreferencesStore({ file }) };
}

test('PreferencesStore only accepts zh-CN for language and rejects unknown keys', async t => {
  const { file, store } = await fixture(t);
  assert.equal(validateLanguage('zh-CN'), 'zh-CN');
  assert.throws(() => validateLanguage('en'));
  assert.throws(() => validateLanguage('zh-TW'));
  await assert.rejects(store.set({ language: 'en' }));
  await assert.rejects(store.set({ hostUiLocalization: true }));
  await assert.rejects(store.set({ speedStyle: 'cat' }));
  await assert.rejects(store.set({ usageScope: 'account' }));
  await assert.rejects(store.set({ barColors: { speed: '#000000' } }));
  await assert.rejects(store.set({ cacheHitTone: 'semantic' }));
  await assert.rejects(store.set({ turnFooter: true }));
  await assert.rejects(store.set({ sidebarDashboard: true }));

  const saved = await store.set({ language: 'zh-CN' });
  assert.equal(saved.language, 'zh-CN');
  const reloaded = await new PreferencesStore({ file }).get();
  assert.equal(reloaded.language, 'zh-CN');
  assert.equal(Object.hasOwn(reloaded, 'hostUiLocalization'), false);
});

test('PreferencesStore smoothly migrates legacy en/zh-TW and silently drops historical unknown fields from disk', async t => {
  const { file, store } = await fixture(t);
  await writeFile(file, JSON.stringify({
    schema: 1,
    language: 'en',
    hostUiLocalization: true,
    speedStyle: 'cat',
    usageScope: 'account',
    barColors: { speed: '#123456' },
    cacheHitTone: 'semantic',
    turnFooter: true,
    sidebarDashboard: true,
    languageGuideDismissed: true,
    usageGuideDismissed: true,
    quotaDisplay: 'auto',
    themeMode: 'dark',
    revision: 7,
  }));
  const loaded = await store.get();
  assert.equal(loaded.language, 'zh-CN');
  assert.equal(loaded.quotaDisplay, 'auto');
  assert.equal(loaded.themeMode, 'dark');
  for (const dropped of ['hostUiLocalization', 'speedStyle', 'usageScope', 'barColors', 'cacheHitTone', 'turnFooter', 'sidebarDashboard', 'languageGuideDismissed', 'usageGuideDismissed']) {
    assert.equal(Object.hasOwn(loaded, dropped), false, `${dropped} should be dropped on read`);
  }
  const updated = await store.set({ autoRelaunchDebug: false });
  assert.equal(updated.autoRelaunchDebug, false);
  assert.equal(updated.quotaDisplay, 'auto');
  assert.equal(Object.hasOwn(updated, 'speedStyle'), false);
});

test('retained preference keys persist independently and malformed files report clean error', async t => {
  const { file, store } = await fixture(t);
  await store.set({
    quotaDisplay: 'weekly',
    autoRelaunchDebug: false,
    inlineCacheHit: true,
    cacheChipMode: 'hit',
    themeMode: 'light',
    cacheHitTiers: false,
    barOrder: ['quota', 'speed', 'cache', 'context'],
    barHidden: ['context'],
    contextChipMode: 'compact',
    stripMode: 'minimal',
    barPlacement: 'footer',
    quotaFetch: false,
  });
  const reloaded = await new PreferencesStore({ file }).get();
  assert.equal(reloaded.quotaDisplay, 'weekly');
  assert.equal(reloaded.autoRelaunchDebug, false);
  assert.equal(reloaded.inlineCacheHit, true);
  assert.equal(reloaded.cacheChipMode, 'hit');
  assert.equal(reloaded.themeMode, 'light');
  assert.equal(reloaded.cacheHitTiers, false);
  assert.deepEqual(reloaded.barOrder, ['quota', 'speed', 'cache', 'context']);
  assert.deepEqual(reloaded.barHidden, ['context']);
  assert.equal(reloaded.contextChipMode, 'compact');
  assert.equal(reloaded.stripMode, 'minimal');
  assert.equal(reloaded.barPlacement, 'footer');
  assert.equal(reloaded.quotaFetch, false);

  await writeFile(file, '{broken-json');
  assert.deepEqual(await store.snapshot(), { error: 'Preferences could not be read' });
});

test('connectPreferences stays locked to zh-CN and serializes writes', async () => {
  const writes = [];
  const i18n = createDashboardI18n('en');
  const prefs = i18n.connectPreferences({
    read: async () => ({ language: 'zh-CN', revision: 1 }),
    write: async input => {
      writes.push(input.language);
      return { language: 'zh-CN', revision: writes.length + 1 };
    },
  });
  await prefs.ready;
  assert.equal(i18n.language, 'zh-CN');
  await prefs.choose('en');
  assert.equal(i18n.language, 'zh-CN');
  assert.deepEqual(writes, ['zh-CN']);
  prefs.dispose();
});
