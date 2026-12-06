import test from 'node:test';
import assert from 'node:assert/strict';
import {
  apportionContextCells,
  adjustCompositionWidths,
  extractTopContextItems,
  buildContextReport,
} from '../format.mjs';

test('apportionContextCells apportions exactly 100 cells via Hamilton method and preserves tiny non-zero slices', () => {
  const segments = [
    { id: 'systemPrompt', tokens: 5200, fraction: 5200 / 512000 },
    { id: 'mcpTools', tokens: 160, fraction: 160 / 512000 },     // 0.03% -> still gets 1 cell
    { id: 'subagents', tokens: 340, fraction: 340 / 512000 },   // 0.07% -> still gets 1 cell
    { id: 'skills', tokens: 9347, fraction: 9347 / 512000 },
    { id: 'plugins', tokens: 1400, fraction: 1400 / 512000 },
    { id: 'rules', tokens: 6642, fraction: 6642 / 512000 },
    { id: 'tools', tokens: 7400, fraction: 7400 / 512000 },
    { id: 'chatMessages', tokens: 89511, fraction: 89511 / 512000 },
    { id: 'remaining', tokens: 392000, fraction: 392000 / 512000 },
  ];
  const cells = apportionContextCells(segments, 100);
  assert.equal(cells.length, segments.length);
  assert.equal(cells.reduce((sum, c) => sum + c.cells, 0), 100);
  assert.ok(cells.find(c => c.id === 'mcpTools').cells >= 1);
  assert.ok(cells.find(c => c.id === 'subagents').cells >= 1);
  assert.ok(cells.find(c => c.id === 'remaining').cells > 50);
  assert.deepEqual(apportionContextCells([], 100), []);
});

test('adjustCompositionWidths enforces minimum visible floor for thin slices without exceeding 100%', () => {
  const segments = [
    { id: 'mcpTools', tokens: 160, fraction: 160 / 512000 },
    { id: 'subagents', tokens: 340, fraction: 340 / 512000 },
    { id: 'chatMessages', tokens: 89511, fraction: 89511 / 512000 },
    { id: 'remaining', tokens: 421989, fraction: 421989 / 512000 },
  ];
  const widths = adjustCompositionWidths(segments, 1.6);
  assert.equal(widths.length, 4);
  assert.ok(widths[0] >= 1.6);
  assert.ok(widths[1] >= 1.6);
  const total = widths.reduce((sum, w) => sum + w, 0);
  assert.ok(total <= 100.001, `total width ${total} must not exceed 100%`);
  // Full window (no remaining) also stays <= 100%
  const full = adjustCompositionWidths([
    { id: 'mcpTools', tokens: 100, fraction: 0.001 },
    { id: 'rules', tokens: 200, fraction: 0.002 },
    { id: 'chatMessages', tokens: 99700, fraction: 0.997 },
  ], 1.6);
  assert.ok(full[0] >= 1.59 && full[1] >= 1.59);
  assert.ok(full.reduce((s, w) => s + w, 0) <= 100.001);
});

test('extractTopContextItems and buildContextReport return sanitized Top-5 items and privacy-safe plain text', () => {
  const composition = {
    usedTokens: 120000,
    maxTokens: 512000,
    segments: [
      { id: 'rules', tokens: 6642, fraction: 6642 / 512000 },
      { id: 'skills', tokens: 9347, fraction: 9347 / 512000 },
      { id: 'chatMessages', tokens: 104011, fraction: 104011 / 512000 },
      { id: 'remaining', tokens: 392000, fraction: 392000 / 512000 },
    ],
    customization: {
      available: true,
      tokens: 15989,
      drilldown: [
        {
          id: 'rules',
          name: 'Rules',
          tokens: 6642,
          children: [
            { name: '/Users/alice/.gemini/AGENTS.md', tokens: 2767 },
            { name: 'C:\\Users\\bob\\.gemini\\rules\\team.md', tokens: 3875 },
          ],
        },
        {
          id: 'skills',
          name: 'Skills',
          tokens: 9347,
          children: [
            { name: 'skill-a', tokens: 3100 },
            { name: 'skill-b', tokens: 2100 },
            { name: 'skill-c', tokens: 1900 },
            { name: 'skill-d', tokens: 1200 },
          ],
        },
      ],
    },
  };

  const top = extractTopContextItems(composition, 5);
  assert.equal(top.length, 5);
  assert.equal(top[0].name, 'team.md');
  assert.equal(top[0].path, '~\\.gemini\\rules\\team.md');
  assert.equal(top[2].name, 'AGENTS.md');
  assert.equal(top[2].path, '~/.gemini/AGENTS.md');
  assert.ok(top.every((it, i) => i === 0 || top[i - 1].tokens >= it.tokens));

  const report = buildContextReport({
    composition,
    model: 'Gemini 4 Neon (High)',
    labels: { rules: 'Rules', skills: 'Skills', chatMessages: 'Chat messages' },
  });
  assert.match(report, /上下文报告 · Gemini 4 Neon \(High\)/);
  assert.match(report, /窗口占用：120,000 \/ 512,000 tokens（已用 23\.4% · 剩余 392,000）/);
  assert.match(report, /构成明细：/);
  assert.match(report, /- Rules: 6,642/);
  assert.match(report, /高占用配置项：/);
  assert.match(report, /- \[Rules\] team\.md: 3,875/);
  assert.doesNotMatch(report, /alice|bob/i, 'Report must not leak local OS usernames');
});
