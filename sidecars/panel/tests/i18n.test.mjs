import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const createDashboardI18n = require('../../../compat/i18n.cjs');

test('dashboard is locked to Simplified Chinese regardless of initial language or setLanguage/toggle calls', () => {
  for (const input of [undefined, null, 'en', 'zh-CN', 'zh-TW', 'fr']) {
    const i18n = createDashboardI18n(input);
    assert.equal(i18n.language, 'zh-CN');
    i18n.setLanguage('en');
    assert.equal(i18n.language, 'zh-CN');
    assert.equal(i18n.toggle(), 'zh-CN');
  }
  const i18n = createDashboardI18n('zh-CN');
  assert.equal(i18n.connectHostUiLocalization, undefined);
  assert.equal(i18n.normalizeHostUiLocalization, undefined);
  for (const dead of ['mountLanguagePicker', 'connectSpeedStyle', 'connectUsageScope', 'connectTurnFooter', 'connectSidebarDashboard', 'connectBarColors', 'connectCacheHitTone']) {
    assert.equal(i18n[dead], undefined, `${dead} should be removed`);
  }
  for (const kept of ['cacheBasis', 'contextBasis', 'tokens']) {
    assert.notEqual(i18n.t(kept), kept, `${kept} must stay in dictionary`);
  }
});

test('Simplified Chinese translations, countdowns, elapsed and UTC+8 reset dates work cleanly', () => {
  const i18n = createDashboardI18n('zh-CN');
  assert.equal(i18n.t('panelContext'), '上下文');
  assert.equal(i18n.t('contextUsed', { used: 42 }), '42% 已用');
  assert.equal(i18n.countdown('2026-04-16T00:00:00Z', Date.parse('2026-04-16T00:00:00Z')), '等待刷新');
  assert.equal(i18n.elapsed(12.345), '12.35 秒');
  assert.equal(i18n.elapsed(3665), '1小时1分5秒');
  assert.equal(i18n.resetDate('2026-04-16T00:00:00Z'), '04/16 08:00');
});

test('status messages normalize legacy names and IDE English messages to Simplified Chinese', () => {
  const i18n = createDashboardI18n('zh-CN');
  assert.equal(i18n.errorMessage('等待 AG Pulse 后台启动'), '等待 Antigravity Dashboard 后台启动');
  assert.equal(i18n.errorMessage('等待 Antigrative Dashboard 重新连接'), '等待 Antigravity Dashboard 重新连接');
  assert.equal(i18n.errorMessage('Waiting for Antigravity IDE processes'), '等待 Antigravity IDE 进程启动');
  assert.equal(i18n.errorMessage('Antigravity 接口 GetUserStatus 返回 503'), 'Antigravity 接口 GetUserStatus 返回 503');
  assert.equal(i18n.errorMessage('unexpected raw error'), '统计面板暂时无法连接');
});
