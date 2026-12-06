import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import { estimateTextTokens } from '../trajectory-json.mjs';
import { TrajectoryReader } from '../trajectory-reader.mjs';
import { MetricsStore } from '../store.mjs';
import { readHostTheme } from '../../../compat/host-theme.mjs';
import { readHostOrchestrator } from '../../../compat/host-orchestrator.mjs';
import { PreferencesStore } from '../../../compat/preferences.mjs';
import { RuntimeUi } from '../../../compat/runtime-ui.mjs';

const makeTempDir = async (t, prefix = 'ag-perf-') => {
  const dir = await mkdtemp(join(tmpdir(), prefix));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
};

test('2. TrajectoryJson zero-alloc estimateTextTokens matches ASCII, CJK, and emoji math', () => {
  const legacyEstimate = text => {
    const other = (text.match(/[^\x00-\x7f]/g) || []).length;
    return Math.ceil((text.length - other) / 4 + other / 1.5);
  };
  for (const sample of [
    '',
    'hello world from antigravity dashboard',
    '中文性能测试 with mixed ASCII tokens and numbers 12345',
    '🚀🎉 emoji surrogates and café résumé naïve',
    'x'.repeat(512) + '测'.repeat(120),
  ]) {
    assert.equal(estimateTextTokens(sample), legacyEstimate(sample));
  }
});

test('3. TrajectoryReader uses O(1) summaryKeys lookup and tracks incremental stepBytes/genBytes', async () => {
  const cidUpper = 'AAAAAAAA-BBBB-CCCC-DDDD-EEEEEEEEEEEE';
  const cidLower = cidUpper.toLowerCase();
  const makeStep = label => ({ type: 'CORTEX_STEP_TYPE_USER_INPUT', userInput: { items: [{ text: label }] } });
  const makeGen = indices => ({
    stepIndices: indices,
    chatModel: {
      modelDisplayName: 'Fixture',
      streamingDuration: '1s',
      chatStartMetadata: { contextWindowMetadata: { estimatedTokensUsed: 1000, maxContextTokens: 100000 } },
      usage: { inputTokens: 800, cacheReadTokens: 100, outputTokens: 100, responseOutputTokens: 100 },
    },
  });

  let stepData = [makeStep('s0'), makeStep('s1'), makeStep('s2')];
  let genData = [makeGen([0]), makeGen([1, 2])];
  let status = 'CASCADE_RUN_STATUS_RUNNING';
  const stepOffsets = [];
  const metaOffsets = [];

  const reader = new TrajectoryReader({
    server: { pid: 1, port: 1, csrf: 'c' },
    now: () => 10_000,
    discover: async () => ({ pid: 1, port: 1, csrf: 'c' }),
    call: async (method, payload) => {
      if (method === 'GetAllCascadeTrajectories') {
        return {
          trajectorySummaries: {
            [cidUpper]: { stepCount: stepData.length, lastModifiedTime: `t:${stepData.length}`, status },
          },
        };
      }
      if (method === 'GetCascadeTrajectorySteps') {
        stepOffsets.push(payload.stepOffset);
        return { steps: stepData.slice(payload.stepOffset) };
      }
      if (method === 'GetCascadeTrajectoryGeneratorMetadata') {
        metaOffsets.push(payload.generatorMetadataOffset);
        return { generatorMetadata: genData.slice(payload.generatorMetadataOffset) };
      }
      throw new Error(`Unexpected RPC ${method}`);
    },
  });

  const summary = await reader.summary(cidLower, null, true);
  assert.equal(summary.stepCount, 3);
  assert.equal(reader.summaryKeys.get(cidLower), cidUpper);

  await reader.read(cidUpper, { summary, force: true });
  const entry = reader.entries.get(cidUpper);
  assert.ok(entry);
  assert.equal(entry.stepBytes.length, 3);
  assert.equal(entry.genBytes.length, 2);

  // Append a new step + generator and trigger incremental poll
  stepData = [...stepData, makeStep('s3')];
  genData = [...genData, makeGen([3])];
  status = 'CASCADE_RUN_STATUS_IDLE';
  const nextSummary = { stepCount: 4, lastModifiedTime: 't:4', status };
  const second = await reader.read(cidUpper, { summary: nextSummary, force: false });
  assert.equal(second.numTotalSteps, 4);
  assert.equal(entry.stepBytes.length, 4);
  assert.equal(entry.genBytes.length, 3);
  const expectedBytes = 32 + entry.stepBytes.reduce((a, b) => a + b, 0) + entry.genBytes.reduce((a, b) => a + b, 0);
  assert.equal(entry.bytes, expectedBytes);
  assert.ok(stepOffsets.at(-1) > 0, 'expected incremental step offset > 0');
});

test('4. MetricsStore evicts LRU sessions <= 32, caps hostContextFailedAt <= 64, clears on dispose, omits conversations on selectLatest:false', async () => {
  const store = new MetricsStore({
    discover: async () => ({ pid: 1 }),
    call: async method => {
      if (method === 'GetUserStatus') return { userStatus: { email: 'user@example.test' } };
      if (method === 'RetrieveUserQuotaSummary') return {};
      return { trajectorySummaries: { parent: { lastModifiedTime: '2026-10-30T00:00:00Z' } } };
    },
    trajectory: async id => ({ trajectory: { cascadeId: id, steps: [], generatorMetadata: [] } }),
  }, { transcripts: null, history: null });

  for (let i = 0; i < 40; i++) {
    const id = `00000000-0000-0000-0000-${String(i).padStart(12, '0')}`;
    store.touchSession(id, { id });
  }
  store.trimSessions();
  assert.equal(store.sessions.size, 32);
  assert.ok(!store.sessions.has('00000000-0000-0000-0000-000000000000'));
  assert.ok(store.sessions.has('00000000-0000-0000-0000-000000000039'));

  for (let i = 0; i < 80; i++) {
    store.recordHostContextFailure(`fail-${i}`, 1000 + i);
  }
  assert.equal(store.hostContextFailedAt.size, 64);
  assert.ok(!store.hostContextFailedAt.has('fail-0'));
  assert.ok(store.hostContextFailedAt.has('fail-79'));

  await store.snapshot();
  assert.ok(store.summaries.length > 0);
  const inlineSnap = await store.snapshot({ conversationId: null, selectLatest: false, force: true });
  assert.deepEqual(inlineSnap.conversations, []);

  store.dispose();
  assert.equal(store.sessions.size, 0);
  assert.equal(store.hostContextFailedAt.size, 0);
});

test('5. readHostTheme, readHostOrchestrator, and PreferencesStore stat-cache, copy-isolate, and invalidate on edit', async t => {
  const dir = await makeTempDir(t, 'ag-config-cache-');
  const cfgFile = join(dir, 'config.json');
  const prefFile = join(dir, 'preferences.json');

  await writeFile(cfgFile, JSON.stringify({
    userSettings: {
      themeMode: 'dark',
      fontFamily: 'Inter',
      orchestratorModel: 'MODEL_CLAUDE_4_SONNET',
    },
  }));

  const theme1 = await readHostTheme({ file: cfgFile });
  theme1.mode = 'mutated';
  const theme2 = await readHostTheme({ file: cfgFile });
  assert.equal(theme2.mode, 'dark', 'cache must return isolated copy');

  const orch1 = await readHostOrchestrator({ file: cfgFile });
  assert.equal(orch1.orchestratorModel, 'Claude Sonnet 4');
  orch1.orchestratorModel = 'tampered';
  const orch2 = await readHostOrchestrator({ file: cfgFile });
  assert.equal(orch2.orchestratorModel, 'Claude Sonnet 4');

  await new Promise(r => setTimeout(r, 15));
  await writeFile(cfgFile, JSON.stringify({
    userSettings: {
      themeMode: 'light',
      orchestratorModel: 'MODEL_GEMINI_2_5_PRO',
    },
  }));
  const theme3 = await readHostTheme({ file: cfgFile });
  const orch3 = await readHostOrchestrator({ file: cfgFile });
  assert.equal(theme3.mode, 'light');
  assert.equal(orch3.orchestratorModel, 'MODEL_GEMINI_2_5_PRO');

  const store = new PreferencesStore({ file: prefFile });
  await writeFile(prefFile, JSON.stringify({
    schema: 1,
    language: 'en',
    barOrder: ['speed', 'cache', 'quota', 'context'],
    revision: 1,
  }));
  const p1 = await store.get();
  p1.barOrder.push('tampered');
  const p2 = await store.get();
  assert.deepEqual(p2.barOrder, ['speed', 'cache', 'quota', 'context']);

  await new Promise(r => setTimeout(r, 15));
  await writeFile(prefFile, JSON.stringify({
    schema: 1,
    language: 'zh-CN',
    barOrder: ['quota', 'speed', 'cache', 'context'],
    revision: 2,
  }));
  const p3 = await store.get();
  assert.equal(p3.language, 'zh-CN');
  assert.deepEqual(p3.barOrder, ['quota', 'speed', 'cache', 'context']);
});

test('6. RuntimeUi setHealth throttles repeated integration-state writes to 10s and backs off ENOENT up to 30s', async t => {
  const dir = await makeTempDir(t, 'ag-runtime-throttle-');
  const stateFile = join(dir, 'integration-state.json');

  const ui = new RuntimeUi({
    dataDir: dir,
    source: '',
    snapshot: async () => ({}),
    discover: async () => {
      const err = new Error('missing port');
      err.code = 'ENOENT';
      throw err;
    },
    interval: 1000,
  });
  t.after(() => ui.stop());

  await ui.setHealth('waiting', 'Waiting for renderer');
  const firstMtime = (await stat(stateFile)).mtimeMs;
  await new Promise(r => setTimeout(r, 20));
  await ui.setHealth('waiting', 'Waiting for renderer');
  const secondMtime = (await stat(stateFile)).mtimeMs;
  assert.equal(secondMtime, firstMtime, 'identical health within 10s must skip disk write');

  await ui.setHealth('mounted', 'Attached');
  const changed = JSON.parse(await readFile(stateFile, 'utf8'));
  assert.equal(changed.state, 'mounted');

  for (let i = 0; i < 6; i++) {
    await ui.tick();
  }
  assert.equal(ui.missingPortStreak, 6);
  const backoffDelay = ui.nextTickAt - Date.now();
  assert.ok(backoffDelay > 15_000 && backoffDelay <= 30_500, `expected <=30s backoff, got ${backoffDelay}`);

  ui.discover = async () => [];
  await ui.tick();
  assert.equal(ui.missingPortStreak, 0);
  assert.equal(ui.nextTickAt, 0);
});
