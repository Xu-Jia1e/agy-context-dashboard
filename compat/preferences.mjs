// App-independent preferences: no renderer origin, account or conversation data.
import { readFile, mkdir, open, rename, rm, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { platformPaths } from './platform.mjs';

export function validateAutoRelaunchDebug(value) {
  if (typeof value !== 'boolean') throw new Error('Invalid auto relaunch preference');
  return value;
}
function storedAutoRelaunchDebug(value) {
  return typeof value === 'boolean' ? value : undefined;
}

export const BAR_CARDS = ['speed', 'cache', 'quota', 'context'];
export const CONTEXT_CHIP_MODES = ['rounds', 'label', 'compact'];
export const CACHE_CHIP_MODES = ['both', 'tokens', 'hit'];
export const STRIP_MODES = ['full', 'minimal'];
export const BAR_PLACEMENTS = ['inline', 'footer'];
export const THEME_MODES = ['auto', 'light', 'dark'];

export function validateBarPlacement(value) {
  if (!BAR_PLACEMENTS.includes(value)) throw new Error('Invalid bar placement preference');
  return value;
}
function storedBarPlacement(value) {
  return BAR_PLACEMENTS.includes(value) ? value : undefined;
}
export function validateStripMode(value) {
  if (!STRIP_MODES.includes(value)) throw new Error('Invalid strip mode preference');
  return value;
}
function storedStripMode(value) {
  return STRIP_MODES.includes(value) ? value : undefined;
}
export function validateBarOrder(value) {
  if (!Array.isArray(value) || value.length !== BAR_CARDS.length || new Set(value).size !== BAR_CARDS.length || value.some(k => !BAR_CARDS.includes(k))) throw new Error('Invalid bar order preference');
  return [...value];
}
function storedBarOrder(value) {
  try { return validateBarOrder(value); } catch { return undefined; }
}
export function validateBarHidden(value) {
  if (!Array.isArray(value) || value.length >= BAR_CARDS.length || new Set(value).size !== value.length || value.some(k => !BAR_CARDS.includes(k))) throw new Error('Invalid bar hidden preference');
  return [...value];
}
function storedBarHidden(value) {
  try { return validateBarHidden(value); } catch { return undefined; }
}
export function validateContextChipMode(value) {
  if (!CONTEXT_CHIP_MODES.includes(value)) throw new Error('Invalid context chip mode preference');
  return value;
}
function storedContextChipMode(value) {
  return CONTEXT_CHIP_MODES.includes(value) ? value : undefined;
}
export function validateCacheChipMode(value) {
  if (!CACHE_CHIP_MODES.includes(value)) throw new Error('Invalid cache chip mode preference');
  return value;
}
function storedCacheChipMode(value) {
  return CACHE_CHIP_MODES.includes(value) ? value : undefined;
}
export function validateThemeMode(value) {
  if (!THEME_MODES.includes(value)) throw new Error('Invalid theme mode preference');
  return value;
}
function storedThemeMode(value) {
  return THEME_MODES.includes(value) ? value : undefined;
}
export function validateInlineCacheHit(value) {
  if (typeof value !== 'boolean') throw new Error('Invalid inline cache hit preference');
  return value;
}
function storedInlineCacheHit(value) {
  return typeof value === 'boolean' ? value : undefined;
}
export function validateCacheHitTiers(value) {
  if (typeof value !== 'boolean') throw new Error('Invalid cache hit tiers preference');
  return value;
}
function storedCacheHitTiers(value) {
  return typeof value === 'boolean' ? value : undefined;
}
export function validateQuotaFetch(value) {
  if (typeof value !== 'boolean') throw new Error('Invalid quota fetch preference');
  return value;
}
function storedQuotaFetch(value) {
  return typeof value === 'boolean' ? value : undefined;
}
export function validateLanguage(value) {
  if (value !== 'zh-CN') throw new Error('Invalid language preference');
  return value;
}
const storedLanguage = value => ['en', 'zh-CN', 'zh-TW'].includes(value) ? 'zh-CN' : null;

export function validateQuotaDisplay(value) {
  if (value !== 'both' && value !== 'auto' && value !== 'compact' && value !== 'weekly') throw new Error('Invalid quota display preference');
  return value;
}
const storedQuotaDisplay = value => value === 'both' || value === 'auto' || value === 'compact' || value === 'weekly' ? value : null;

const ALLOWED_KEYS = [
  'language',
  'quotaDisplay',
  'autoRelaunchDebug',
  'inlineCacheHit',
  'cacheChipMode',
  'themeMode',
  'cacheHitTiers',
  'barOrder',
  'barHidden',
  'contextChipMode',
  'stripMode',
  'barPlacement',
  'quotaFetch',
];

function clonePrefs(v) {
  const out = { ...v };
  if (v.barOrder) out.barOrder = [...v.barOrder];
  if (v.barHidden) out.barHidden = [...v.barHidden];
  return out;
}

export class PreferencesStore {
  constructor({ file = join(dirname(platformPaths().settings), 'preferences.json') } = {}) {
    this.file = file; this.queue = Promise.resolve(); this._cache = null;
  }
  async get() {
    await this.queue;
    try {
      const info = await stat(this.file, { bigint: true });
      const stamp = `${info.mtimeNs ?? info.mtimeMs}:${info.ctimeNs ?? info.ctimeMs}:${info.size}:${info.ino}`;
      if (this._cache && this._cache.stamp === stamp) return clonePrefs(this._cache.value);
      const value = JSON.parse((await readFile(this.file, 'utf8')).replace(/^\uFEFF/, ''));
      if (value.schema !== 1) throw new Error('Invalid preferences schema');
      const autoRelaunchDebug = storedAutoRelaunchDebug(value.autoRelaunchDebug);
      const inlineCacheHit = storedInlineCacheHit(value.inlineCacheHit);
      const themeMode = storedThemeMode(value.themeMode);
      const cacheHitTiers = storedCacheHitTiers(value.cacheHitTiers);
      const barOrder = storedBarOrder(value.barOrder);
      const barHidden = storedBarHidden(value.barHidden);
      const contextChipMode = storedContextChipMode(value.contextChipMode);
      const cacheChipMode = storedCacheChipMode(value.cacheChipMode);
      const stripMode = storedStripMode(value.stripMode);
      const barPlacement = storedBarPlacement(value.barPlacement);
      const quotaFetch = storedQuotaFetch(value.quotaFetch);
      const language = value.language === null || value.language === undefined
        ? null
        : storedLanguage(value.language) ?? validateLanguage(value.language);
      const parsed = {
        language,
        quotaDisplay: storedQuotaDisplay(value.quotaDisplay),
        ...(typeof autoRelaunchDebug === 'boolean' ? { autoRelaunchDebug } : {}),
        ...(typeof inlineCacheHit === 'boolean' ? { inlineCacheHit } : {}),
        ...(cacheChipMode ? { cacheChipMode } : {}),
        ...(themeMode ? { themeMode } : {}),
        ...(typeof cacheHitTiers === 'boolean' ? { cacheHitTiers } : {}),
        ...(barOrder ? { barOrder } : {}),
        ...(barHidden ? { barHidden } : {}),
        ...(contextChipMode ? { contextChipMode } : {}),
        ...(stripMode ? { stripMode } : {}),
        ...(barPlacement ? { barPlacement } : {}),
        ...(typeof quotaFetch === 'boolean' ? { quotaFetch } : {}),
        revision: Number.isSafeInteger(value.revision) && value.revision >= 0 ? value.revision : 0,
      };
      this._cache = { stamp, value: parsed };
      return clonePrefs(parsed);
    } catch (error) {
      this._cache = null;
      if (error.code === 'ENOENT') return { language: null, quotaDisplay: null, revision: 0 };
      throw new Error('Preferences could not be read');
    }
  }
  async set(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input) || !Object.keys(input).length || Object.keys(input).some(key => !ALLOWED_KEYS.includes(key))) {
      throw new Error('Invalid preferences request');
    }
    if (Object.hasOwn(input, 'language')) validateLanguage(input.language);
    if (Object.hasOwn(input, 'quotaDisplay')) validateQuotaDisplay(input.quotaDisplay);
    if (Object.hasOwn(input, 'autoRelaunchDebug')) validateAutoRelaunchDebug(input.autoRelaunchDebug);
    if (Object.hasOwn(input, 'inlineCacheHit')) validateInlineCacheHit(input.inlineCacheHit);
    if (Object.hasOwn(input, 'cacheChipMode')) validateCacheChipMode(input.cacheChipMode);
    if (Object.hasOwn(input, 'themeMode')) validateThemeMode(input.themeMode);
    if (Object.hasOwn(input, 'cacheHitTiers')) validateCacheHitTiers(input.cacheHitTiers);
    if (Object.hasOwn(input, 'barOrder')) validateBarOrder(input.barOrder);
    if (Object.hasOwn(input, 'barHidden')) validateBarHidden(input.barHidden);
    if (Object.hasOwn(input, 'contextChipMode')) validateContextChipMode(input.contextChipMode);
    if (Object.hasOwn(input, 'stripMode')) validateStripMode(input.stripMode);
    if (Object.hasOwn(input, 'barPlacement')) validateBarPlacement(input.barPlacement);
    if (Object.hasOwn(input, 'quotaFetch')) validateQuotaFetch(input.quotaFetch);
    const operation = this.queue.then(async () => {
      await mkdir(dirname(this.file), { recursive: true });
      let prior = 0;
      let previous = {
        language: null, quotaDisplay: null, autoRelaunchDebug: undefined, inlineCacheHit: undefined,
        cacheChipMode: undefined, themeMode: undefined, cacheHitTiers: undefined, barOrder: undefined,
        barHidden: undefined, contextChipMode: undefined, stripMode: undefined, barPlacement: undefined,
        quotaFetch: undefined,
      };
      try {
        const value = JSON.parse((await readFile(this.file, 'utf8')).replace(/^\uFEFF/, ''));
        if (Number.isSafeInteger(value.revision)) prior = value.revision;
        previous = {
          language: storedLanguage(value.language),
          quotaDisplay: storedQuotaDisplay(value.quotaDisplay),
          autoRelaunchDebug: storedAutoRelaunchDebug(value.autoRelaunchDebug),
          inlineCacheHit: storedInlineCacheHit(value.inlineCacheHit),
          cacheChipMode: storedCacheChipMode(value.cacheChipMode),
          themeMode: storedThemeMode(value.themeMode),
          cacheHitTiers: storedCacheHitTiers(value.cacheHitTiers),
          barOrder: storedBarOrder(value.barOrder),
          barHidden: storedBarHidden(value.barHidden),
          contextChipMode: storedContextChipMode(value.contextChipMode),
          stripMode: storedStripMode(value.stripMode),
          barPlacement: storedBarPlacement(value.barPlacement),
          quotaFetch: storedQuotaFetch(value.quotaFetch),
        };
      } catch {}
      const language = Object.hasOwn(input, 'language') ? input.language : previous.language;
      const quotaDisplay = Object.hasOwn(input, 'quotaDisplay') ? input.quotaDisplay : previous.quotaDisplay;
      const autoRelaunchDebug = Object.hasOwn(input, 'autoRelaunchDebug') ? input.autoRelaunchDebug : previous.autoRelaunchDebug;
      const inlineCacheHit = Object.hasOwn(input, 'inlineCacheHit') ? input.inlineCacheHit : previous.inlineCacheHit;
      const cacheChipMode = Object.hasOwn(input, 'cacheChipMode')
        ? input.cacheChipMode
        : (Object.hasOwn(input, 'inlineCacheHit') && previous.cacheChipMode !== undefined ? (input.inlineCacheHit ? 'both' : 'tokens') : previous.cacheChipMode);
      const themeMode = Object.hasOwn(input, 'themeMode') ? input.themeMode : previous.themeMode;
      const cacheHitTiers = Object.hasOwn(input, 'cacheHitTiers') ? input.cacheHitTiers : previous.cacheHitTiers;
      const barOrder = Object.hasOwn(input, 'barOrder') ? validateBarOrder(input.barOrder) : previous.barOrder;
      const barHidden = Object.hasOwn(input, 'barHidden') ? validateBarHidden(input.barHidden) : previous.barHidden;
      const contextChipMode = Object.hasOwn(input, 'contextChipMode') ? validateContextChipMode(input.contextChipMode) : previous.contextChipMode;
      const stripMode = Object.hasOwn(input, 'stripMode') ? input.stripMode : previous.stripMode;
      const barPlacement = Object.hasOwn(input, 'barPlacement') ? input.barPlacement : previous.barPlacement;
      const quotaFetch = Object.hasOwn(input, 'quotaFetch') ? input.quotaFetch : previous.quotaFetch;
      const revision = Math.max(Date.now(), prior + 1);
      const extra = {
        ...(typeof autoRelaunchDebug === 'boolean' ? { autoRelaunchDebug } : {}),
        ...(typeof inlineCacheHit === 'boolean' ? { inlineCacheHit } : {}),
        ...(cacheChipMode ? { cacheChipMode } : {}),
        ...(themeMode ? { themeMode } : {}),
        ...(typeof cacheHitTiers === 'boolean' ? { cacheHitTiers } : {}),
        ...(barOrder ? { barOrder } : {}),
        ...(barHidden ? { barHidden } : {}),
        ...(contextChipMode ? { contextChipMode } : {}),
        ...(stripMode ? { stripMode } : {}),
        ...(barPlacement ? { barPlacement } : {}),
        ...(typeof quotaFetch === 'boolean' ? { quotaFetch } : {}),
      };
      const temporary = this.file + '.' + process.pid + '.' + randomUUID() + '.tmp';
      try {
        const handle = await open(temporary, 'wx', 0o600);
        try {
          await handle.writeFile(JSON.stringify({ schema: 1, language, quotaDisplay, ...extra, revision }) + '\n', 'utf8');
          await handle.sync();
        } finally {
          await handle.close();
        }
        await rename(temporary, this.file);
        this._cache = null;
      } finally {
        await rm(temporary, { force: true });
      }
      return { language, quotaDisplay, ...extra, revision };
    });
    this.queue = operation.catch(() => {});
    return operation;
  }
  async snapshot() {
    try { return await this.get(); } catch { return { error: 'Preferences could not be read' }; }
  }
}
