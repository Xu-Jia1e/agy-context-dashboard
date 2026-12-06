import { percent, rate, count, smallCount, elapsed, countdown, resetDate, apportionContextCells, adjustCompositionWidths, extractTopContextItems, buildContextReport } from './format.mjs';
import { createI18n } from './i18n.js';
import { createTheme } from './theme.js';
function initPanel(){
if(!document.querySelector('.widget')||window.__agPulsePanelInstalled)return;
window.__agPulsePanelInstalled=true;
const theme=createTheme();
let themeController=theme.attach(document.documentElement);
const localGet=key=>{try{return localStorage.getItem(key);}catch{return null;}};
const localSet=(key,value)=>{try{localStorage.setItem(key,value);}catch{}};
const language=createI18n(localGet('ag-pulse-language'));
const t=language.t;

const $ = id => document.getElementById(id);
const text=(id,value)=>{const element=$(id);if(element&&element.textContent!==String(value))element.textContent=String(value);};
const hidden=(id,value)=>{const element=$(id);if(element&&element.hidden!==value)element.hidden=value;};
const setAttr=(el,name,value)=>{if(!el)return;if(value===null){if(el.hasAttribute(name))el.removeAttribute(name);}else if(el.getAttribute(name)!==String(value))el.setAttribute(name,String(value));};
const setTip=(el,tip)=>setAttr(el,'title',tip);
const compact=n=>{if(typeof n!=='number'||!Number.isFinite(n))return '—';for(const [base,suffix,nextBase,nextSuffix]of [[1e12,'T',0,''],[1e9,'B',1e12,'T'],[1e6,'M',1e9,'B'],[1e3,'K',1e6,'M']])if(n>=base){const scaled=n/base,rounded=Number(scaled.toFixed(1));return nextBase&&rounded*base>=nextBase?`1${nextSuffix}`:`${rounded}${suffix}`;}return String(n);};
const tokUnit=n=>n===1?'tok':'toks';
const compactDetail=n=>{if(typeof n!=='number'||!Number.isFinite(n))return '—';for(const [base,suffix,nextBase,nextSuffix]of [[1e12,'T',0,''],[1e9,'B',1e12,'T'],[1e6,'M',1e9,'B'],[1e3,'K',1e6,'M']])if(n>=base){const scaled=n/base,rounded=Number(scaled.toFixed(scaled<10?2:1));return nextBase&&rounded*base>=nextBase?`1${nextSuffix}`:`${rounded}${suffix}`;}return String(n);};
const chips = [...document.querySelectorAll('[data-card]')];
let snapshot = null, selectedGroup = null, group = null, autoGroupId = null, lastModelSig = null;
let pending = false, timer = null, countdownTimer = null, pageHidden = false, serverOffset = 0, lastExpiredRefresh = 0;
let selectedCard='speed',cardMotion=null;
let lastContextDetailAt=0;
let refreshEpoch=0,inFlightRefreshEpoch=-1,inFlightNeedDetail=false,queuedRefresh=false,queuedRefreshForce=false;
let compositionView='bar',trendMode='total',tokenBaseExpanded=false,stepsDrawerOpen=false,swarmRosterFilter='active';
const expandedDrilldownGroups=new Set(['Rules']);
const expandedDrilldownMore=new Set();
const expandedMcpServers=new Set();
let refreshRequest=null,manualRequest=null;
let relaunchBusy=false,relaunchStatusKey='',autoRelaunchState={busy:false,error:false,revision:-1,value:true};
const host = window.sidecar;
if (!host) document.body.classList.add('standalone');
const transportFetch=(url,init)=>(host?.fetch?host.fetch.bind(host):fetch)(url,init);
const preferenceRequest=async(input)=>{
  const response=await transportFetch('/api/preferences',input?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)}:{cache:'no-store'});
  if(!response.ok)throw new Error('Preferences unavailable');
  return response.json();
};
const connectPreferences=()=>language.connectPreferences({read:()=>preferenceRequest(),write:preferenceRequest,
  cache:value=>localSet('ag-pulse-language',value),changed:()=>{localize();render();updateCountdowns();}});
let preferences=connectPreferences();
const connectThemeMode=()=>language.connectThemeMode({initial:localGet('ag-pulse-theme-mode'),cache:value=>localSet('ag-pulse-theme-mode',value),write:preferenceRequest,
  changed:()=>{themeController?.setThemeMode?.(themeModePref.value);}});
let themeModePref=connectThemeMode();
themeController?.setThemeMode?.(themeModePref.value);
const activeConversationId=()=>host?.conversationId||null;

function showCard(name,animate=false,{preserveScroll=false}={}) {
  const cards=['speed','cache','quota','context'];
  if(!cards.includes(name))return;
  const changed=selectedCard!==name;selectedCard=name;
  cardMotion?.cancel();cardMotion=null;
  for (const chip of chips){const selected=chip.dataset.card===name;chip.setAttribute('aria-selected',String(selected));chip.tabIndex=selected?0:-1;}
  for (const nameKey of cards) $(`${nameKey}-card`).hidden = name !== nameKey;
  if(changed&&!preserveScroll){
    if(document.scrollingElement)document.scrollingElement.scrollTop=0;
    else window.scrollTo?.(0,0);
  }
  if(changed&&animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches)cardMotion=$(`${name}-card`).animate([{opacity:.6,transform:'translateY(4px)'},{opacity:1,transform:'translateY(0)'}],{duration:160,easing:'cubic-bezier(.23,1,.32,1)'});
  if(name==='context'&&changed){
    lastContextDetailAt=0;
    void refresh(false);
  }
}
for (const cardName of ['speed','cache','quota','context']) {
  $(`${cardName}-card`)?.addEventListener('pointerdown', () => {
    if (selectedCard !== cardName) showCard(cardName, false, { preserveScroll: true });
  });
}
for (const chip of chips) {
  chip.addEventListener('click', event => showCard(chip.dataset.card,event.detail>0));
  chip.addEventListener('keydown',event=>{
    const current=chips.indexOf(chip);let next;
    if(event.key==='ArrowRight')next=(current+1)%chips.length;else if(event.key==='ArrowLeft')next=(current+chips.length-1)%chips.length;else if(event.key==='Home')next=0;else if(event.key==='End')next=chips.length-1;else return;
    event.preventDefault();showCard(chips[next].dataset.card);chips[next].focus();
  });
}
function localize(){
  document.documentElement.lang=language.language;
  for(const e of document.querySelectorAll('[data-i18n]')){const value=t(e.dataset.i18n);if(e.textContent!==value)e.textContent=value;}
  for(const e of document.querySelectorAll('[data-i18n-aria]')){const value=t(e.dataset.i18nAria);if(e.getAttribute('aria-label')!==value)e.setAttribute('aria-label',value);}
  for(const e of document.querySelectorAll('[data-i18n-aria][title]')){const value=t(e.dataset.i18nAria);if(e.title!==value)e.title=value;}
  for(const e of document.querySelectorAll('[data-i18n-placeholder]')){const value=t(e.dataset.i18nPlaceholder);if(e.getAttribute('placeholder')!==value)e.setAttribute('placeholder',value);}
  const ratePill=document.querySelector('#cache-card .rate-pill');
  if(ratePill)setTip(ratePill,t('cacheBasis'));
}

function chooseGroup(groups, speed, composerModel) {
  return language.chooseQuotaGroup(groups,[composerModel,speed?.model],selectedGroup);
}
function groupLabel(value) {
  return language.quotaGroupLabel(value);
}

function compactResetCountdown(resetAt, now) {
  if (!resetAt) return '';
  const raw = language.countdown(resetAt, now);
  if (!raw || raw === '—') return '';
  return /^\d/.test(raw) ? raw.replace(/\s+/g, '') : raw;
}

function renderQuotaStrip(now = Date.now() + serverOffset) {
  const tab = $('quota-tab');
  if (!tab) return;
  const visible = language.quotaWindows(group), isArgon = language.quotaGroupKind(group) === 'gemini-argon';
  const hasFive = visible.includes('5h'), hasWeek = visible.includes('weekly');
  const win5h = hasFive ? group?.windows?.['5h'] : null, winWk = hasWeek ? group?.windows?.['weekly'] : null;
  const rem5h = language.quotaRemaining(win5h), remWk = language.quotaRemaining(winWk);
  const cd5h = win5h && !win5h.disabled ? compactResetCountdown(win5h.resetAt, now) : '';
  const cdWk = winWk && !winWk.disabled ? compactResetCountdown(winWk.resetAt, now) : '';
  if (hasFive) {
    text('strip-quota-unit', '5h');
    hidden('strip-quota-unit', false);
    text('strip-quota', win5h?.disabled ? '—' : percent(rem5h));
    const wkPart = hasWeek && typeof remWk === 'number' && !winWk?.disabled ? `${t('weekShort')} ${Math.round(remWk * 100)}%` : '';
    text('strip-quota-sub', [wkPart, cd5h].filter(Boolean).join(' · ') || '—');
  } else if (hasWeek) {
    text('strip-quota-unit', t('weekShort'));
    hidden('strip-quota-unit', false);
    text('strip-quota', winWk?.disabled ? '—' : percent(remWk));
    text('strip-quota-sub', cdWk || (group ? groupLabel(group) : '—'));
  } else {
    const disabled = snapshot?.preferences?.quotaFetch === false;
    hidden('strip-quota-unit', true);
    text('strip-quota', '—');
    text('strip-quota-sub', disabled ? t('quotaFetchDisabled') : '—');
  }
  const tipParts = [group ? groupLabel(group) : (snapshot?.preferences?.quotaFetch === false ? t('quotaFetchDisabled') : t('unavailableQuota'))];
  if (hasFive) tipParts.push(`5h ${win5h?.disabled ? t('unavailableQuota') : percent(rem5h)}${cd5h ? ` (${cd5h})` : ''}`);
  if (hasWeek) tipParts.push(`${t(isArgon ? 'argonWeek' : 'weekShort')} ${winWk?.disabled ? t('unavailableQuota') : percent(remWk)}${cdWk ? ` (${cdWk})` : ''}`);
  setTip(tab, tipParts.join(' · '));
}

function renderQuota(window, prefix, now = Date.now() + serverOffset) {
  const bucket = group?.windows?.[window];
  const remaining = language.quotaRemaining(bucket);
  $(`${prefix}-balance`).textContent = bucket?.disabled?t('unavailableQuota'):percent(remaining);
  const forecast = language.quotaForecast(bucket, window, now);
  const barBg = remaining !== null && remaining < .05 ? 'var(--pulse-danger)' : '';
  const fill = $(`${prefix}-fill`), track = $(`${prefix}-track`);
  fill.style.width = typeof remaining === 'number' ? `${remaining * 100}%` : '0%';
  fill.style.background = barBg;
  const forecastRow = $(`${prefix}-forecast`), forecastMain = $(`${prefix}-forecast-text`);
  const showForecast = Boolean(forecast && typeof forecast.timeRemaining === 'number');
  if (forecastRow) {
    hidden(`${prefix}-forecast`, !showForecast);
    if (forecastMain) {
      forecastMain.hidden = !showForecast;
      if (showForecast) {
        if (forecast.willExhaust) {
          forecastMain.textContent = t('forecastDepletes', { eta: language.shortEta(forecast.exhaustInMs), early: language.shortEta(forecast.earlyByMs) });
          forecastMain.setAttribute('data-alert', 'true');
        } else {
          forecastMain.removeAttribute('data-alert');
          forecastMain.textContent = forecast.warmingUp ? t('forecastWarming', { pct: percent(forecast.used) }) : t('forecastLeft', { pct: percent(forecast.projectedRemaining) });
        }
      } else {
        forecastMain.removeAttribute('data-alert');
        forecastMain.textContent = '';
      }
    }
    if (showForecast) forecastRow.title = t('forecastBasis', { remaining: percent(forecast.remaining), time: percent(forecast.timeRemaining) });
    else forecastRow.removeAttribute('title');
  }
  if (typeof remaining === 'number') { track.setAttribute('aria-valuenow', String(remaining * 100)); track.setAttribute('aria-valuemin','0'); track.setAttribute('aria-valuemax','100'); }
  else track.removeAttribute('aria-valuenow');
  const unavailableNote = !bucket?.available ? t('noQuota') : bucket.disabled ? t('disabledQuota') : remaining === null ? t('noFraction') : '';
  text(`${prefix}-note`, unavailableNote);
  hidden(`${prefix}-note`, !unavailableNote);
}

function renderPanelTrail(samples) {
  const svg = $('panel-speed-trail');
  if (!svg) return;
  const key = samples.join(',');
  if (svg.dataset.renderKey === key) return;
  svg.dataset.renderKey = key;
  const NS = 'http://www.w3.org/2000/svg', W = 120, H = 44;
  const node = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v)); return n; };
  const shape = language.minimalTrail(samples, { width: W, height: H, top: 5, bottom: 2, right: 4 });
  svg.replaceChildren(
    node('line', { class: 'panel-min-base', x1: 0, x2: W, y1: H - 0.5, y2: H - 0.5 }),
    ...(shape ? [node('path', { class: 'panel-min-area', d: shape.area }), node('path', { class: 'panel-min-line', d: shape.line }), node('circle', { class: 'panel-min-dot', cx: shape.end[0], cy: shape.end[1], r: 2.4 })] : []),
  );
}

const COMP_LABELS = {
  customization:'compositionCustomization',user:'compositionUser',thinking:'compositionThinking',
  reply:'compositionReply',assistant:'compositionAssistant',tool:'compositionTool',
  system:'compositionSystem',other:'compositionOther',remaining:'compositionRemaining',
  systemPrompt:'compositionSystemPrompt',mcpTools:'compositionMcpTools',subagents:'compositionSubagents',
  skills:'compositionSkills',plugins:'compositionPlugins',rules:'compositionRules',
  tools:'compositionTools',chatMessages:'compositionChatMessages',
};
const COMP_SOURCES = {
  hybrid:'compositionSourceHybrid',transcript:'compositionSourceTranscript',
  steps:'compositionSourceSteps','host-token-groups':'compositionSourceHost',
};
const DRILLDOWN_GROUP_KEYS = {
  rules:'compositionGroupRules',skills:'compositionGroupSkills',
  subagents:'compositionGroupSubagents',mcpTools:'compositionGroupMcpTools',
};
const sanitizeDisplayPath = raw => String(raw || '').replace(/^\/(?:Users|home)\/[^/]+(?=\/)/, '~');

function formatRelativeAge(iso, now = Date.now()) {
  const ms = typeof iso === 'string' ? Date.parse(iso) : NaN;
  if (!Number.isFinite(ms)) return '—';
  const diffSec = Math.max(0, Math.floor((now - ms) / 1000));
  if (diffSec < 60) return '刚刚更新';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} 分钟前更新`;
  const hrs = Math.floor(diffMin / 60);
  if (hrs < 24) return `${hrs} 小时前更新`;
  return `${Math.floor(hrs / 24)} 天前更新`;
}

function renderAccountQuotas(account, accountQuotas, now) {
  const badge = $('panel-account-badge');
  if (badge) {
    const parts = [account?.label, account?.planTag].filter(Boolean);
    const labelText = parts.join(' · ');
    hidden('panel-account-badge', !labelText);
    if (labelText) {
      if (badge.textContent !== labelText) badge.textContent = labelText;
      const tip = [account?.label, account?.tierName || account?.planName].filter(Boolean).join(' · ');
      setTip(badge, tip || labelText);
    }
  }
  const wrap = $('panel-other-accounts');
  if (!wrap) return;
  const others = (Array.isArray(accountQuotas) ? accountQuotas : []).filter(a => a && !a.active && Array.isArray(a.groups) && a.groups.length > 0);
  hidden('panel-other-accounts', !others.length);
  if (!others.length) {
    if (wrap.dataset.signature) { delete wrap.dataset.signature; $('other-accounts-body')?.replaceChildren(); }
    return;
  }
  const minuteBucket = Math.floor(now / 60000);
  const sig = JSON.stringify([language.language, minuteBucket, others]);
  if (wrap.dataset.signature === sig) return;
  wrap.dataset.signature = sig;
  text('other-accounts-label', t('otherAccountsTitle'));
  text('other-accounts-meta', t('otherAccountsCount', { n: smallCount(others.length) }));
  const nodes = [];
  const hint = document.createElement('div');
  hint.className = 'breakdown-head';
  hint.textContent = t('accountCachedHint');
  nodes.push(hint);
  for (const acct of others) {
    const card = document.createElement('div');
    card.className = 'other-acct-card';
    const head = document.createElement('div');
    head.className = 'other-acct-head';
    const idWrap = document.createElement('span');
    idWrap.className = 'other-acct-id';
    const lbl = document.createElement('span');
    lbl.className = 'other-acct-label';
    lbl.textContent = acct.label || acct.id || '—';
    idWrap.append(lbl);
    if (acct.planTag) {
      const tier = document.createElement('span');
      tier.className = 'other-acct-tier';
      tier.textContent = acct.planTag;
      idWrap.append(tier);
    }
    const age = document.createElement('span');
    age.className = 'other-acct-age';
    age.textContent = formatRelativeAge(acct.quotaUpdatedAt, now);
    head.append(idWrap, age);
    card.append(head);
    for (const g of acct.groups) {
      const row = document.createElement('div');
      row.className = 'other-acct-row';
      const gName = document.createElement('span');
      gName.className = 'other-acct-gname';
      gName.textContent = groupLabel(g);
      const vals = document.createElement('span');
      vals.className = 'other-acct-vals';
      const wins = language.quotaWindows(g);
      let anyExpired = false;
      for (const w of wins) {
        const b = g.windows?.[w];
        const rem = language.quotaRemaining(b);
        const resetMs = typeof b?.resetAt === 'string' ? Date.parse(b.resetAt) : NaN;
        const expired = Number.isFinite(resetMs) && resetMs <= now;
        if (expired) anyExpired = true;
        const tag = w === '5h' ? '5h' : (language.quotaGroupKind(g) === 'gemini-argon' ? 'Argon' : t('weekShort'));
        const span = document.createElement('span');
        span.textContent = `${tag} ${b?.disabled ? t('unavailableQuota') : percent(rem)}`;
        vals.append(span);
      }
      if (anyExpired) {
        const exp = document.createElement('span');
        exp.className = 'other-acct-expired';
        exp.textContent = t('accountResetPassed');
        vals.append(exp);
      }
      row.append(gName, vals);
      card.append(row);
    }
    nodes.push(card);
  }
  $('other-accounts-body')?.replaceChildren(...nodes);
}

const DRILLDOWN_CAP = 6;

function createDrilldownChevron() {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'drilldown-chev');
  svg.setAttribute('viewBox', '0 0 12 12');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', 'M4.5 3 7.5 6l-3 3');
  svg.append(path);
  return svg;
}

function splitDrilldownPath(display) {
  const idx = Math.max(display.lastIndexOf('/'), display.lastIndexOf('\\'));
  if (idx < 0) return { base: display, dir: '' };
  return { base: display.slice(idx + 1) || display, dir: display.slice(0, idx) };
}

function renderDrilldownBudgetCard(label, used, max) {
  const ratio = max > 0 ? used / max : 0;
  const pct = Math.round(ratio * 100);
  const levelClass = ratio >= 0.9 ? 'is-danger' : '';
  const card = document.createElement('div');
  card.className = 'drilldown-budget-card';
  const top = document.createElement('div');
  top.className = 'drilldown-budget-top';
  const pctEl = Object.assign(document.createElement('span'), {
    className: levelClass ? `drilldown-budget-pct ${levelClass}` : 'drilldown-budget-pct',
    textContent: `${pct}%`,
  });
  top.append(Object.assign(document.createElement('span'), { className: 'drilldown-budget-lbl', textContent: label }), pctEl);
  const track = document.createElement('div');
  track.className = 'drilldown-budget-track';
  const fill = document.createElement('i');
  if (levelClass) fill.className = levelClass;
  fill.style.width = `${Math.min(100, Math.max(0, pct))}%`;
  track.append(fill);
  const nums = Object.assign(document.createElement('div'), {
    className: 'drilldown-budget-nums',
    textContent: `${count(used)} / ${count(max)} ${tokUnit(max)}`,
  });
  card.append(top, track, nums);
  return card;
}

function createDrilldownItemRow(display, tokens, groupTokens, maxItemTokens, rawTitle, splitDir = false, isSub = false) {
  const share = groupTokens > 0 ? Math.round((tokens / groupTokens) * 100) : 0;
  const fillW = maxItemTokens > 0 && tokens > 0 ? Math.max(4, Math.round((tokens / maxItemTokens) * 100)) : 0;
  const row = document.createElement('div');
  row.className = isSub ? 'drilldown-item is-sub' : 'drilldown-item';
  setAttr(row, 'title', rawTitle);
  const fill = document.createElement('i');
  fill.className = 'drilldown-item-fill';
  fill.style.width = `${Math.min(100, fillW)}%`;
  const main = document.createElement('div');
  main.className = 'drilldown-item-main';
  const { base, dir } = splitDir ? splitDrilldownPath(display) : { base: display, dir: '' };
  main.append(Object.assign(document.createElement('span'), { className: 'drilldown-item-name', textContent: base }));
  if (dir) main.append(Object.assign(document.createElement('span'), { className: 'drilldown-item-sub', textContent: dir }));
  const val = document.createElement('span');
  val.className = 'drilldown-item-val';
  val.append(document.createTextNode(count(tokens)));
  if (groupTokens > 0) {
    val.append(document.createTextNode(' '), Object.assign(document.createElement('span'), {
      className: 'drilldown-item-pct',
      textContent: `${share === 0 && tokens > 0 ? '<1' : share}%`,
    }));
  }
  row.append(fill, main, val);
  return row;
}

function renderTokenBaseDrilldown(customization) {
  const wrap = $('panel-token-base-drilldown'), toggle = $('token-base-toggle'), tree = $('token-base-tree');
  if (!wrap || !toggle || !tree) return;
  const available = Boolean(customization?.available && Array.isArray(customization.drilldown) && customization.drilldown.length);
  hidden('panel-token-base-drilldown', !available);
  if (!available) return;

  text('token-base-toggle-label', t('tokenBaseDrilldown'));
  const hasDualPools = Boolean(customization.budget > 0 && customization.rulesBudget > 0);
  const rulesGrp = customization.drilldown.find(g => g.id === 'rules');
  const rulesTokens = rulesGrp?.tokens ?? (hasDualPools && customization.remainingRulesBudget !== null ? Math.max(0, customization.rulesBudget - customization.remainingRulesBudget) : 0);
  const skillsToolsTokens = hasDualPools ? Math.max(0, customization.tokens - (rulesGrp?.tokens ?? 0)) : customization.tokens;
  const customRatio = customization.budget > 0 ? skillsToolsTokens / customization.budget : null;
  const rulesRatio = customization.rulesBudget > 0 ? rulesTokens / customization.rulesBudget : null;
  const totalBudget = hasDualPools ? customization.budget + customization.rulesBudget : (customization.budget || customization.rulesBudget || null);
  const totalRatio = totalBudget ? customization.tokens / totalBudget : null;
  const truncated = customization.truncated && customization.truncated.totalItems > 0 ? customization.truncated : null;
  const isDanger = Boolean(truncated || (customRatio !== null && customRatio >= 0.9) || (rulesRatio !== null && rulesRatio >= 0.9));

  const budgetPct = totalRatio !== null ? Math.round(totalRatio * 100) : null;
  let summary = totalBudget
    ? `${compact(customization.tokens)} / ${compact(totalBudget)} · ${budgetPct}%`
    : `${compact(customization.tokens)} ${tokUnit(customization.tokens)}`;
  if (truncated) summary += ` · ${t('tokenBaseTruncatedShort', { n: smallCount(truncated.totalItems) })}`;
  text('token-base-toggle-summary', summary);
  const summaryEl = $('token-base-toggle-summary');
  if (summaryEl) setAttr(summaryEl, 'data-level', isDanger ? 'danger' : null);
  setAttr(toggle, 'aria-expanded', String(tokenBaseExpanded));
  hidden('token-base-tree', !tokenBaseExpanded);
  if (!tokenBaseExpanded) return;

  const sig = JSON.stringify([customization.tokens, customization.budget, customization.rulesBudget, customization.truncated || null, customization.drilldown, [...expandedDrilldownGroups], [...expandedDrilldownMore], [...expandedMcpServers], language.language]);
  if (tree.dataset.signature === sig) return;
  tree.dataset.signature = sig;

  const focusKey = document.activeElement?.closest?.('#token-base-tree')
    ? document.activeElement.dataset.focusKey || null
    : null;
  const nodes = [];
  if (customization.budget || customization.rulesBudget) {
    const budgets = document.createElement('div');
    budgets.className = 'drilldown-budgets';
    if (customization.budget) budgets.append(renderDrilldownBudgetCard(t(hasDualPools ? 'tokenBaseSkillsToolsBudget' : 'tokenBaseCustomBudget'), skillsToolsTokens, customization.budget));
    if (customization.rulesBudget) budgets.append(renderDrilldownBudgetCard(t('tokenBaseRulesBudget'), rulesTokens, customization.rulesBudget));
    nodes.push(budgets);
  }
  if (truncated) {
    const alertBox = document.createElement('div');
    alertBox.className = 'drilldown-truncated-alert';
    alertBox.append(Object.assign(document.createElement('div'), {
      className: 'drilldown-truncated-head',
      textContent: t('tokenBaseTruncatedTitle', { n: smallCount(truncated.totalItems) }),
    }));
    const flatItems = [];
    for (const grp of truncated.groups || []) {
      if (Array.isArray(grp.items) && grp.items.length) {
        for (const item of grp.items) flatItems.push(item);
      } else {
        flatItems.push({ name: grp.name, tokens: grp.tokens });
      }
      if (flatItems.length >= 12) break;
    }
    for (const item of flatItems.slice(0, 12)) {
      const row = document.createElement('div');
      row.className = 'drilldown-truncated-item';
      const display = sanitizeDisplayPath(item.name);
      const nameEl = Object.assign(document.createElement('span'), {
        className: 'drilldown-truncated-name',
        textContent: splitDrilldownPath(display).base,
      });
      setAttr(nameEl, 'title', display);
      row.append(nameEl);
      if (item.tokens > 0) row.append(Object.assign(document.createElement('span'), { textContent: `${count(item.tokens)} ${tokUnit(item.tokens)}` }));
      alertBox.append(row);
    }
    nodes.push(alertBox);
  }

  for (const grp of customization.drilldown) {
    const box = document.createElement('div');
    box.className = 'drilldown-group';
    const isOpen = expandedDrilldownGroups.has(grp.name);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'drilldown-group-btn';
    btn.dataset.focusKey = `grp:${grp.name}`;
    btn.setAttribute('aria-expanded', String(isOpen));
    const grpTitle = t(DRILLDOWN_GROUP_KEYS[grp.id] || grp.name);
    const children = Array.isArray(grp.children) ? grp.children : [];
    const grpShare = customization.tokens > 0 ? Math.round((grp.tokens / customization.tokens) * 100) : 0;
    const left = document.createElement('span');
    left.className = 'drilldown-group-left';
    left.append(
      createDrilldownChevron(),
      Object.assign(document.createElement('span'), { className: 'drilldown-group-name', textContent: grpTitle }),
      Object.assign(document.createElement('span'), { className: 'drilldown-count', textContent: smallCount(children.length) }),
    );
    const right = document.createElement('span');
    right.className = 'drilldown-group-meta';
    right.append(
      Object.assign(document.createElement('span'), { className: 'drilldown-group-share', textContent: `${grpShare === 0 && grp.tokens > 0 ? '<1' : grpShare}%` }),
      Object.assign(document.createElement('span'), { textContent: `${count(grp.tokens)} ${tokUnit(grp.tokens)}` }),
    );
    btn.append(left, right);
    btn.addEventListener('click', () => {
      if (expandedDrilldownGroups.has(grp.name)) expandedDrilldownGroups.delete(grp.name);
      else expandedDrilldownGroups.add(grp.name);
      renderTokenBaseDrilldown(customization);
    });
    box.append(btn);

    if (isOpen && children.length) {
      const list = document.createElement('div');
      list.className = 'drilldown-items';
      const showAll = expandedDrilldownMore.has(grp.name);
      const visible = showAll || children.length <= DRILLDOWN_CAP ? children : children.slice(0, DRILLDOWN_CAP);
      const maxItemTok = Math.max(1, ...children.map(c => c.tokens || 0));
      const splitPaths = grp.id === 'rules';
      for (const child of visible) {
        const hasSub = Array.isArray(child.children) && child.children.length > 0;
        if (hasSub) {
          const srvOpen = expandedMcpServers.has(child.name);
          const srvBtn = document.createElement('button');
          srvBtn.type = 'button';
          srvBtn.className = 'drilldown-group-btn';
          srvBtn.dataset.focusKey = `mcp:${grp.name}:${child.name}`;
          srvBtn.setAttribute('aria-expanded', String(srvOpen));
          const sLeft = document.createElement('span');
          sLeft.className = 'drilldown-group-left';
          sLeft.append(
            createDrilldownChevron(),
            Object.assign(document.createElement('span'), { className: 'drilldown-group-name', textContent: child.name }),
            Object.assign(document.createElement('span'), { className: 'drilldown-count', textContent: smallCount(child.children.length) }),
          );
          srvBtn.append(sLeft, Object.assign(document.createElement('span'), { className: 'drilldown-group-meta', textContent: count(child.tokens) }));
          srvBtn.addEventListener('click', () => {
            if (expandedMcpServers.has(child.name)) expandedMcpServers.delete(child.name);
            else expandedMcpServers.add(child.name);
            renderTokenBaseDrilldown(customization);
          });
          list.append(srvBtn);
          if (srvOpen) {
            const subMax = Math.max(1, ...child.children.map(tItem => tItem.tokens || 0));
            for (const tool of child.children) {
              list.append(createDrilldownItemRow(tool.name, tool.tokens, child.tokens, subMax, tool.name, false, true));
            }
          }
        } else {
          list.append(createDrilldownItemRow(sanitizeDisplayPath(child.name), child.tokens, grp.tokens, maxItemTok, child.name, splitPaths, false));
        }
      }
      if (children.length > DRILLDOWN_CAP) {
        const moreBtn = document.createElement('button');
        moreBtn.type = 'button';
        moreBtn.className = 'drilldown-more-btn';
        moreBtn.dataset.focusKey = `more:${grp.name}`;
        moreBtn.textContent = showAll ? t('drilldownShowLess') : t('drilldownShowMore', { n: smallCount(children.length - DRILLDOWN_CAP) });
        moreBtn.addEventListener('click', () => {
          if (expandedDrilldownMore.has(grp.name)) expandedDrilldownMore.delete(grp.name);
          else expandedDrilldownMore.add(grp.name);
          renderTokenBaseDrilldown(customization);
        });
        list.append(moreBtn);
      }
      box.append(list);
    }
    nodes.push(box);
  }
  tree.replaceChildren(...nodes);
  if (focusKey) {
    for (const button of tree.querySelectorAll('button[data-focus-key]')) {
      if (button.dataset.focusKey === focusKey) {
        button.focus({ preventScroll: true });
        break;
      }
    }
  }
}

let compCopyTimer = null;
function setCompositionHover(segId) {
  const section = $('panel-context-composition');
  if (!section) return;
  const active = typeof segId === 'string' && segId.length > 0;
  section.classList.toggle('has-hover', active);
  for (const el of section.querySelectorAll('[data-seg-id]')) {
    el.classList.toggle('is-seg-active', active && el.dataset.segId === segId);
  }
}

function renderContextComposition(composition) {
  const section = $('panel-context-composition'), trendSection = $('panel-context-trend');
  const usable = Boolean(composition && Number.isSafeInteger(composition.usedTokens) && Number.isSafeInteger(composition.maxTokens) && composition.maxTokens > 0 && Array.isArray(composition.segments) && composition.segments.some(s => s.id !== 'remaining'));
  hidden('panel-context-composition', !usable);
  if (usable && section) {
    const isHost = composition.source === 'host-token-groups';
    const injection = composition.customization?.available ? t('compositionCustomizationValue', { tokens: compact(composition.customization.tokens) }) : '';
    const sourceKey = COMP_SOURCES[composition.source];
    const sourceTag = sourceKey ? t(sourceKey) : '';
    text('panel-composition-source', isHost ? sourceTag : [injection || t('compositionCustomizationValue', { tokens: '—' }), sourceTag].filter(Boolean).join(' · '));
    setAttr(section, 'title', t('compositionBasis', { source: sourceTag || '—' }));

    setAttr($('comp-view-bar'), 'aria-pressed', String(compositionView === 'bar'));
    setAttr($('comp-view-list'), 'aria-pressed', String(compositionView === 'list'));
    setAttr($('comp-view-map'), 'aria-pressed', String(compositionView === 'map'));

    const meter = $('panel-composition-meter'), matrix = $('panel-composition-matrix'), legend = $('panel-composition-legend');
    hidden('panel-composition-meter', compositionView === 'map');
    hidden('panel-composition-matrix', compositionView !== 'map');
    const sig = JSON.stringify([composition.segments, composition.source, composition.chatBreakdown || null, composition.customization?.budget ?? null, compositionView, language.language]);
    if (meter && meter.dataset.signature !== sig) {
      meter.dataset.signature = sig;
      setCompositionHover(null);
      const visible = composition.segments.filter(s => s.fraction > 0 && s.tokens > 0);
      const widths = adjustCompositionWidths(visible, 1.6);
      const exactSet = new Set(['customization', 'systemPrompt', 'mcpTools', 'subagents', 'skills', 'plugins', 'rules', 'tools', 'chatMessages']);
      const tipFor = seg => {
        const tag = exactSet.has(seg.id) ? t('compositionExactTag') : t('compositionEstimateTag');
        const pctVal = Math.round(seg.fraction * 100);
        return `${t(COMP_LABELS[seg.id] || 'compositionTitle')}: ${count(seg.tokens)} ${tokUnit(seg.tokens)} (${pctVal === 0 ? '<1' : pctVal}% · ${tag})`;
      };
      const bindHover = (el, id) => {
        el.dataset.segId = id;
        el.addEventListener('pointerenter', () => setCompositionHover(id));
        el.addEventListener('pointerleave', () => setCompositionHover(null));
      };
      meter.replaceChildren(...visible.map((seg, i) => {
        const bar = document.createElement('i');
        bar.className = `composition-seg-${seg.id}`;
        bar.style.width = `${widths[i].toFixed(3)}%`;
        setAttr(bar, 'title', tipFor(seg));
        bindHover(bar, seg.id);
        return bar;
      }));
      if (matrix) {
        if (compositionView === 'map') {
          const cells = apportionContextCells(visible, 100);
          const dots = [];
          for (const entry of cells) {
            const tip = tipFor(entry);
            for (let k = 0; k < entry.cells; k++) {
              const dot = document.createElement('span');
              dot.className = `composition-matrix-cell composition-seg-${entry.id}`;
              setAttr(dot, 'title', tip);
              bindHover(dot, entry.id);
              dots.push(dot);
            }
          }
          matrix.replaceChildren(...dots);
        } else {
          matrix.replaceChildren();
        }
      }
      if (legend) {
        legend.classList.toggle('is-list', compositionView === 'list');
        legend.replaceChildren(...visible.filter(s => s.id !== 'remaining').map(seg => {
          const item = document.createElement('span');
          item.className = 'composition-legend-item';
          const left = document.createElement('span');
          left.className = 'composition-legend-left';
          const dot = document.createElement('i');
          dot.className = `composition-legend-dot composition-seg-${seg.id}`;
          dot.setAttribute('aria-hidden', 'true');
          const pctVal = Math.round(seg.fraction * 100), pctText = pctVal === 0 ? '<1%' : `${pctVal}%`;
          const nameSpan = document.createElement('span');
          if (compositionView === 'list') {
            nameSpan.textContent = t(COMP_LABELS[seg.id] || 'compositionTitle');
            left.append(dot, nameSpan);
            const right = document.createElement('span');
            const tag = exactSet.has(seg.id) ? t('compositionExactTag') : t('compositionEstimateTag');
            right.textContent = `${compact(seg.tokens)} (${pctText} · ${tag})`;
            item.append(left, right);
          } else {
            nameSpan.textContent = `${t(COMP_LABELS[seg.id] || 'compositionTitle')} ${pctText}`;
            left.append(dot, nameSpan);
            item.append(left);
          }
          setAttr(item, 'title', tipFor(seg));
          bindHover(item, seg.id);
          return item;
        }));
      }
    }
    const topItems = extractTopContextItems(composition, 5);
    const topWrap = $('panel-composition-top'), topList = $('panel-composition-top-list');
    hidden('panel-composition-top', !topItems.length);
    if (topWrap && topList && topItems.length) {
      text('panel-composition-top-meta', `${compact(topItems.reduce((s, it) => s + it.tokens, 0))} ${tokUnit(2)}`);
      const topSig = JSON.stringify([topItems.map(it => [it.name, it.tokens, it.groupId]), language.language]);
      if (topList.dataset.signature !== topSig) {
        topList.dataset.signature = topSig;
        topList.replaceChildren(...topItems.map(item => {
          const row = document.createElement('div');
          row.className = 'composition-top-row';
          setAttr(row, 'title', `${item.path}: ${count(item.tokens)} ${tokUnit(item.tokens)}`);
          const left = document.createElement('span');
          left.className = 'composition-top-left';
          const dot = document.createElement('i');
          dot.className = `composition-legend-dot composition-seg-${item.groupId}`;
          dot.setAttribute('aria-hidden', 'true');
          left.append(dot, Object.assign(document.createElement('span'), { className: 'composition-top-name', textContent: item.name }));
          const pctVal = Math.round(item.share * 100);
          const val = Object.assign(document.createElement('span'), {
            className: 'composition-top-val',
            textContent: `${compact(item.tokens)} (${pctVal === 0 ? '<1' : pctVal}%)`,
          });
          row.append(left, val);
          return row;
        }));
      }
    }
    renderTokenBaseDrilldown(composition.customization);
  } else {
    hidden('panel-composition-top', true);
    hidden('panel-token-base-drilldown', true);
  }

  const trend = composition?.trend;
  const trendOk = Boolean(trend && Array.isArray(trend.points) && trend.points.length >= 2);
  hidden('panel-context-trend', !trendOk);
  if (!trendSection || !trendOk) return;

  setAttr($('trend-mode-total'), 'aria-pressed', String(trendMode === 'total'));
  setAttr($('trend-mode-delta'), 'aria-pressed', String(trendMode === 'delta'));

  const points = trend.points;
  const svg = $('panel-trend-svg');
  const sig = JSON.stringify([points.map(p => [p.inputTokens, p.anchor ?? null]), trend.markers, trendMode, language.language]);
  if (svg && svg.dataset.signature !== sig) {
    svg.dataset.signature = sig;
    const NS = 'http://www.w3.org/2000/svg', W = 280, H = 42, P = 3;
    const svgEl = (tag, attrs, children = []) => {
      const el = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
      el.append(...children);
      return el;
    };
    const x = idx => P + (W - 2 * P) * (idx / (points.length - 1));
    const markerEls = (Array.isArray(trend.markers) ? trend.markers : []).map(m => {
      const at = x(Math.min(Math.max(m.pointIndex || 0, 0), points.length - 1));
      const label = m.kind === 'checkpoint' ? t('trendCheckpoint') : t('trendCompaction');
      const reclaimed = Number.isFinite(m.before) && Number.isFinite(m.after) && m.before > m.after ? ` (${t('trendReclaimed', { tokens: compact(m.before - m.after) })})` : '';
      const share = Number.isFinite(m.peakFraction) ? ` · ${t('trendPeakShare', { pct: Math.round(m.peakFraction * 100) })}` : '';
      const peak = m.peak ? ` · ${t('trendPeakTrigger')}` : '';
      const tip = `${label}: ${Number.isFinite(m.before) ? count(m.before) : '—'} → ${Number.isFinite(m.after) ? count(m.after) : '—'}${reclaimed}${share}${peak}`;
      return svgEl('g', { class: 'trend-marker-group' }, [
        svgEl('title', {}, [document.createTextNode(tip)]),
        svgEl('line', { class: m.peak ? 'trend-marker trend-marker-peak' : 'trend-marker', x1: at, x2: at, y1: P, y2: H - P }),
        svgEl('line', { class: 'trend-marker-hit', x1: at, x2: at, y1: P, y2: H - P }),
      ]);
    });

    if (trendMode === 'delta') {
      hidden('panel-trend-ref-200k', true);
      const deltas = points.map((p, i) => i === 0 ? p.inputTokens : p.inputTokens - points[i - 1].inputTokens);
      const absMax = Math.max(1, ...deltas.map(d => Math.abs(d)));
      const midY = H / 2;
      const barW = Math.max(1.5, ((W - 2 * P) / points.length) * 0.72);
      const bars = deltas.map((d, i) => {
        const cx = P + ((i + 0.5) / points.length) * (W - 2 * P) - barW / 2;
        const barH = Math.max(1, (Math.abs(d) / absMax) * (midY - P));
        const y = d >= 0 ? midY - barH : midY;
        const anchor = points[i]?.anchor;
        const hasAnchor = Number.isInteger(anchor) && anchor >= 0;
        return svgEl('rect', {
          class: d >= 0 ? 'trend-bar-pos' : 'trend-bar-neg',
          x: cx.toFixed(1), y: y.toFixed(1), width: barW.toFixed(1), height: barH.toFixed(1), rx: '0.8',
        }, [svgEl('title', {}, [document.createTextNode(`#${i + 1}: ${d >= 0 ? '+' : ''}${count(d)}${hasAnchor ? ` · #${anchor}` : ''}`)])]);
      });
      const zeroLine = svgEl('line', { class: 'trend-zero', x1: P, x2: W - P, y1: midY, y2: midY });
      svg.replaceChildren(zeroLine, ...bars, ...markerEls);
    } else {
      const max = Math.max(1, ...points.map(p => p.inputTokens || 0));
      const y = val => H - P - (H - 2 * P) * ((val || 0) / max);
      const showRef200k = max > 200_000;
      hidden('panel-trend-ref-200k', !showRef200k);
      if (showRef200k) {
        text('panel-trend-ref-200k', t('trendRef200k'));
        setAttr($('panel-trend-ref-200k'), 'title', t('trendRef200kTitle'));
      }
      const refEls = showRef200k ? [
        svgEl('line', { class: 'trend-ref-200k', x1: P, x2: W - P, y1: y(200_000).toFixed(1), y2: y(200_000).toFixed(1) }, [
          svgEl('title', {}, [document.createTextNode(t('trendRef200kTitle'))]),
        ]),
      ] : [];
      const path = svgEl('path', {
        class: 'trend-line',
        d: `M${x(0)} ${y(points[0].inputTokens)}` + points.slice(1).map((p, i) => `L${x(i + 1)} ${y(p.inputTokens)}`).join(''),
      });
      const pointHits = points.map((p, i) => {
        const anchor = p?.anchor;
        const hasAnchor = Number.isInteger(anchor) && anchor >= 0;
        return svgEl('circle', {
          class: 'trend-point-hit',
          cx: String(x(i)),
          cy: Number(y(p.inputTokens)).toFixed(1),
          r: '4',
        }, [svgEl('title', {}, [document.createTextNode(`#${i + 1}: ${count(p.inputTokens)}${hasAnchor ? ` · #${anchor}` : ''}`)])]);
      });
      svg.replaceChildren(...refEls, ...markerEls, path, ...pointHits);
    }
  }

  text('panel-trend-sample', t('trendSample', { n: count(trend.totalRequests ?? points.length) }));
  setAttr(trendSection, 'title', t('trendBasis'));

  const markersList = $('panel-trend-markers');
  if (markersList) {
    const markers = Array.isArray(trend.markers) ? trend.markers.slice(-4) : [];
    hidden('panel-trend-markers', !markers.length);
    if (markers.length) {
      markersList.replaceChildren(...markers.map(m => {
        const label = m.kind === 'checkpoint' ? t('trendCheckpoint') : t('trendCompaction');
        const beforeShort = Number.isFinite(m.before) ? compact(m.before) : '—';
        const afterShort = Number.isFinite(m.after) ? compact(m.after) : '—';
        const beforeFull = Number.isFinite(m.before) ? count(m.before) : '—';
        const afterFull = Number.isFinite(m.after) ? count(m.after) : '—';
        const reclaimed = Number.isFinite(m.before) && Number.isFinite(m.after) && m.before > m.after ? ` (${t('trendReclaimed', { tokens: compact(m.before - m.after) })})` : '';
        const pct = Number.isFinite(m.peakFraction) ? Math.round(m.peakFraction * 100) : null;
        const badgeShare = pct !== null ? ` · ▲${pct}%` : '';
        const tipShare = pct !== null ? ` · ${t('trendPeakShare', { pct })}` : '';
        const peak = m.peak ? ` · ${t('trendPeakTrigger')}` : '';
        return Object.assign(document.createElement('span'), {
          className: m.peak ? 'trend-marker-badge trend-marker-badge-peak' : 'trend-marker-badge',
          textContent: `${label}: ${beforeShort} → ${afterShort}${badgeShare}`,
          title: `${label}: ${beforeFull} → ${afterFull}${reclaimed}${tipShare}${peak}`,
        });
      }));
    }
  }
}

function render() {
  if (!snapshot) return;
  const groups = snapshot.groups || [], speed = snapshot.speed, composerModel = snapshot.composerModel || null;
  const modelSig = `${composerModel || ''}\n${speed?.model || ''}`;
  if (lastModelSig === null) lastModelSig = modelSig;
  else if (modelSig !== lastModelSig) { lastModelSig = modelSig; selectedGroup = null; }
  autoGroupId = language.chooseQuotaGroup(groups, [composerModel, speed?.model], null)?.id || null;
  group = chooseGroup(groups, speed, composerModel);
  for (const element of document.querySelectorAll('.group-name')) element.textContent = group ? groupLabel(group) : '—';
  const now = Date.now() + serverOffset;
  const panelSpot = $('panel-active-group');
  if (panelSpot) {
    text('panel-group-name', group ? groupLabel(group) : '—');
    hidden('panel-active-group', !group);
    const pace = group ? language.groupQuotaPace(group, now) : null;
    const badge = $('panel-quota-pace');
    if (badge) {
      hidden('panel-quota-pace', !pace);
      if (pace) {
        text('panel-quota-pace-text', pace.label);
        badge.dataset.pace = pace.pace;
        if (pace.critical) badge.dataset.critical = 'true'; else badge.removeAttribute('data-critical');
        badge.title = pace.title;
      }
    }
  }
  const visibleQuotaWindows=language.quotaWindows(group),isArgon=language.quotaGroupKind(group)==='gemini-argon';
  for(const [key,prefix]of[['5h','five'],['weekly','week']]){
    hidden(`${prefix}-details`,!visibleQuotaWindows.includes(key));
  }
  text('week-quota-title',t(isArgon?'argonWeek':'week'));
  $('week-details').setAttribute('aria-label',t(isArgon?'argonWeek':'week'));
  renderQuota('5h','five',now); renderQuota('weekly','week',now);
  renderQuotaStrip(now);
  renderAccountQuotas(snapshot.account || null, snapshot.accountQuotas || [], now);
  const sibWrap = $('panel-quota-siblings');
  if (sibWrap) {
    const siblings = group ? groups.filter(g => g.id !== group.id) : groups;
    hidden('panel-quota-siblings', !siblings.length);
    const sibSig = JSON.stringify(siblings.map(g => [g.id, groupLabel(g), language.quotaWindows(g), language.quotaGroupKind(g) === 'gemini-argon', language.language]));
    if (sibWrap.dataset.signature !== sibSig) {
      sibWrap.replaceChildren(...siblings.map(g => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'quota-sibling';
        btn.dataset.group = g.id;
        const wins = language.quotaWindows(g), sibArgon = language.quotaGroupKind(g) === 'gemini-argon';
        const lbl = document.createElement('span'); lbl.className = 'sibling-label';
        const dot = document.createElement('i'); dot.className = 'sibling-dot'; dot.setAttribute('aria-hidden', 'true');
        const name = document.createElement('span'); name.className = 'sibling-name'; name.textContent = groupLabel(g);
        lbl.append(dot, name);
        const metrics = document.createElement('span'); metrics.className = 'sibling-metrics';
        for (const w of wins) {
          const winEl = document.createElement('span'); winEl.className = 'sibling-win'; winEl.dataset.window = w;
          const tagEl = document.createElement('span'); tagEl.className = 'sibling-tag'; tagEl.textContent = w === '5h' ? '5h' : t(sibArgon ? 'argonWeek' : 'weekShort');
          const valEl = document.createElement('span'); valEl.className = 'sibling-val'; valEl.textContent = '—';
          const bar = document.createElement('i'); bar.className = 'sibling-bar';
          const fill = document.createElement('i'); bar.append(fill);
          winEl.append(tagEl, valEl, bar);
          metrics.append(winEl);
        }
        btn.append(lbl, metrics);
        btn.addEventListener('click', () => {
          const kb = btn.matches(':focus-visible');
          selectedGroup = g.id === autoGroupId ? null : g.id;
          render();
          if (kb) sibWrap.querySelector('.quota-sibling')?.focus({ preventScroll: true });
        });
        return btn;
      }));
      sibWrap.dataset.signature = sibSig;
    }
    for (const btn of sibWrap.children) {
      const g = groups.find(item => item.id === btn.dataset.group);
      if (!g) continue;
      const wins = language.quotaWindows(g);
      const tipParts = [];
      for (const w of wins) {
        const winEl = btn.querySelector(`.sibling-win[data-window="${w}"]`);
        if (!winEl) continue;
        const b = g?.windows?.[w], remaining = language.quotaRemaining(b), val = b?.disabled ? t('unavailableQuota') : percent(remaining);
        const valEl = winEl.querySelector('.sibling-val'), fillEl = winEl.querySelector('.sibling-bar i');
        if (valEl && valEl.textContent !== val) valEl.textContent = val;
        if (fillEl) {
          const nextWidth = typeof remaining === 'number' ? `${remaining * 100}%` : '0%';
          const nextBg = remaining !== null && remaining < .05 ? 'var(--pulse-danger)' : '';
          if (fillEl.style.width !== nextWidth) fillEl.style.width = nextWidth;
          if (fillEl.style.background !== nextBg) fillEl.style.background = nextBg;
        }
        const cd = b && !b.disabled ? compactResetCountdown(b.resetAt, now) : '';
        if (cd) tipParts.push(`${w === '5h' ? '5h重置' : '周重置'} ${cd}`);
      }
      setTip(btn, tipParts.length ? tipParts.join(' · ') : null);
    }
  }
  const isFiniteRate=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
  const rateStatus=speed?.latestRateStatus;
  const legacyRate=rateStatus==='legacy',shortRate=rateStatus==='short',bufferedRate=rateStatus==='buffered',unreliableRate=rateStatus==='unreliable';
  const statusRate=legacyRate||shortRate||bufferedRate||unreliableRate;
  const latestVal=!speed||legacyRate?null:!statusRate&&isFiniteRate(speed.latestTps)?speed.latestTps:isFiniteRate(speed.tps)?speed.tps:null;
  const trailSamples=speed&&!legacyRate?(Array.isArray(speed.recentTps)&&speed.recentTps.length?speed.recentTps.filter(v=>isFiniteRate(v)&&v>0):latestVal>0?[Math.round(latestVal*10)/10]:[]):[];
  renderPanelTrail(trailSamples);
  $('strip-tps').textContent = rate(speed?.tps);
  $('speed-tab').title=speed?`${t('sessionAvg')}: ${rate(speed.tps)} tok/s · ${t('e2eShort')}: ${rate(speed.e2eTps)} tok/s`:'— tok/s';
  $('session-tps').textContent = legacyRate?t('ratePending'):rate(speed?.tps);
  hidden('panel-session-unit',Boolean(legacyRate));
  setTip($('session-speed-cell'), speed ? language.rateNote(speed) : null);
  text('e2e-tps', legacyRate?t('ratePending'):rate(speed?.e2eTps));
  hidden('panel-e2e-unit',Boolean(legacyRate));
  setTip($('e2e-speed-cell'), t('e2eBasis'));
  $('latest-tps').textContent = shortRate?t('timingShort'):bufferedRate?t('timingBuffered'):unreliableRate?t('timingUnreliable'):legacyRate?t('ratePending'):rate(latestVal);
  setAttr($('latest-tps'),'data-status',statusRate?'true':null);
  setAttr($('latest-tps'),'data-rate-state',statusRate?rateStatus:null);
  hidden('panel-latest-unit',Boolean(statusRate));
  const durVal=speed?.latestDurationSeconds;
  const durStr=isFiniteRate(durVal)?(durVal>=10?`${durVal.toFixed(1)}s`:`${durVal.toFixed(2)}s`):'';
  const tokStr=typeof speed?.latestOutputTokens==='number'&&Number.isSafeInteger(speed.latestOutputTokens)?count(speed.latestOutputTokens):'';
  const hasPrevRef=Boolean(speed?.prevQualifiedSameModel&&isFiniteRate(speed?.prevQualifiedTps));
  const subText=shortRate&&tokStr&&durStr?(hasPrevRef?t('shortSublineRef',{tokens:tokStr,dur:durStr,prev:rate(speed.prevQualifiedTps)}):t('shortSubline',{tokens:tokStr,dur:durStr})):bufferedRate&&tokStr&&durStr?(isFiniteRate(speed?.latestE2eTps)?t('bufferedSublineE2e',{tokens:tokStr,dur:durStr,e2e:rate(speed.latestE2eTps)}):t('shortSubline',{tokens:tokStr,dur:durStr})):'';
  text('latest-sub',subText);
  hidden('latest-sub',!subText);
  let heroTip=t('latestSpeedTip');
  if((shortRate||bufferedRate)&&tokStr&&durStr){
    heroTip=t(shortRate?'shortSpeedTip':'bufferedSpeedTip',{tokens:tokStr,dur:durStr});
    if(isFiniteRate(speed?.latestE2eTps))heroTip+=t('latestTipE2e',{e2e:rate(speed.latestE2eTps)});
    if(hasPrevRef)heroTip+=t('latestTipPrev',{prev:rate(speed.prevQualifiedTps)});
  }
  setTip($('speed-hero-row'), heroTip);
  const peakCandidate=legacyRate||!speed?-1:isFiniteRate(speed.peakTps)?speed.peakTps:Math.max(isFiniteRate(speed.tps)?speed.tps:-1,!statusRate&&isFiniteRate(speed.latestTps)?speed.latestTps:-1);
  text('peak-tps',peakCandidate>=0?rate(peakCandidate):'—');
  setTip($('peak-speed-cell'), t('peakBasis'));
  $('request-count').textContent = t('sampleCount',{n:speed?.measuredRequests??0});
  $('session-steps').textContent = speed ? t('rounds',{rounds:speed.rounds,steps:speed.steps}).replace(/\s*·\s*$/,'') : '';
  const collectionLimited=snapshot.collection?.state==='limited',collectionProcessing=snapshot.collection?.state==='processing'&&snapshot.collection.code==='background-collection';
  $('strip-model').textContent = collectionProcessing?t(speed?'collectionSaved':'collectionProcessing'):collectionLimited?t(speed?'collectionSaved':'collectionLimited'):speed?.model || t(snapshot.sessionError?'collectionUnavailable':'waitingRequest');
  $('strip-model').title=$('strip-model').textContent;
  text('speed-times', speed ? `${language.elapsed(speed.modelSeconds)} / ${language.elapsed(speed.toolSeconds)}` : '—');
  setTip($('speed-times'), speed ? `${t('modelTime')} / ${t('toolTime')}：${language.elapsed(speed.modelSeconds)} / ${language.elapsed(speed.toolSeconds)}` : null);
  const formatCompactSec = v => !isFiniteRate(v) ? '—' : v < 60 ? `${v >= 10 ? v.toFixed(1) : v.toFixed(2)}s` : language.elapsed(v);
  const ttftP50 = speed?.ttftMedianSeconds ?? speed?.ttftSeconds, ttftLast = speed?.latestTtftSeconds;
  $('ttft').textContent = formatCompactSec(ttftP50);
  text('ttft-latest', isFiniteRate(ttftLast) ? ` / ${formatCompactSec(ttftLast)}` : '');
  setTip($('ttft-cell'), t('ttftBasis', { p50: language.elapsed(ttftP50), latest: language.elapsed(ttftLast) }));
  const respOut = speed?.counts?.responseOutput, thinkOut = speed?.counts?.thinkingOutput;
  $('token-detail').textContent = speed ? `${count(respOut)} / ${count(thinkOut)} ${tokUnit((respOut || 0) + (thinkOut || 0))}` : '—';
  setTip($('token-detail'), speed ? `${t('tokens')}：${count(respOut)} / ${count(thinkOut)} ${tokUnit((respOut || 0) + (thinkOut || 0))}` : null);
  text('speed-basis-tag', speed ? t(speed.rateBasis === 'all-output' ? 'basisShortAll' : 'basisShortResponse') : '');
  setTip($('speed-basis-tag'), speed ? language.rateNote(speed) : null);
  const taskUsage=Number.isSafeInteger(speed?.taskUsage?.subagents)&&speed.taskUsage.subagents>0?speed.taskUsage:null;
  const usage=taskUsage||speed,cache=usage?.cache;
  const currentOnly=!collectionLimited&&!collectionProcessing&&taskUsage?.state==='partial'&&taskUsage.loadedSubagents===0;
  const cacheTab=$('cache-tab');
  const cacheAttr=(name,value)=>{if(value===null){if(cacheTab.hasAttribute(name))cacheTab.removeAttribute(name);}else if(cacheTab.getAttribute(name)!==value)cacheTab.setAttribute(name,value);};
  cacheAttr('data-task-current-only',currentOnly?'true':null);
  cacheAttr('aria-label',currentOnly?t('taskCurrentOnly'):null);
  cacheAttr('title',currentOnly?t('taskCurrentOnly'):null);
  const context=speed?.context,hasCapacity=typeof context?.usedFraction==='number';
  const rawContextPct=hasCapacity?Math.round(context.usedFraction*100):null;
  const contextPct=hasCapacity?Math.min(100,rawContextPct):null;
  const contextOverWindow=hasCapacity&&context.usedFraction>1;
  const overWindowRaw=contextOverWindow?(rawContextPct>100?String(rawContextPct):(context.usedFraction*100).toFixed(1)):'';
  const overWindowTip=contextOverWindow?t('contextOverWindow',{raw:overWindowRaw}):'';
  const transcript=speed?.transcriptStats;
  const roundCount=Number.isSafeInteger(speed?.rounds)&&speed.rounds>0?speed.rounds:null;
  const stepCount=Number.isSafeInteger(speed?.steps)&&speed.steps>=0?speed.steps:null;
  const roundSuffix=roundCount!==null?` · ${t('contextTurnsCount',{n:smallCount(roundCount)})}`:'';
  const compactions=transcript&&['ready','partial'].includes(transcript.status)&&typeof transcript.compactionMarkers==='number'?transcript.compactionMarkers:null;
  const compSuffix=compactions!==null&&compactions>0?` · ${t('contextCompactionSummary',{n:compactions})}`:'';
  $('strip-context').textContent=hasCapacity?`${contextPct}%`:'—';
  $('strip-context-size').textContent=context?`${compact(context.usedTokens)} / ${context.maxTokens===null?'—':compact(context.maxTokens)}`:'—';
  $('context-tab').title=(context?t('contextTokens',{used:count(context.usedTokens),max:context.maxTokens===null?'—':count(context.maxTokens)}):t('contextUnknown'))+(overWindowTip?` · ${overWindowTip}`:'')+roundSuffix+compSuffix;
  $('context-summary').textContent=hasCapacity?t('contextUsed',{used:contextPct,remaining:Math.round(context.remainingFraction*100)}):(speed?.archivedFallback&&Number.isSafeInteger(context?.usedTokens)?`${compact(context.usedTokens)} ${tokUnit(context.usedTokens)}`:t('contextUnknown'));
  setTip($('context-summary'),overWindowTip||null);
  $('context-tokens').textContent=context?t('contextTokens',{used:compact(context.usedTokens),max:context.maxTokens===null?'—':compact(context.maxTokens)}):'—';
  setTip($('context-tokens'),context?`${count(context.usedTokens)} / ${context.maxTokens===null?'—':count(context.maxTokens)} toks · ${t('contextBasis')}`:t('contextBasis'));
  const showRem=hasCapacity&&Number.isSafeInteger(context?.remainingTokens)&&speed?.compactionState!=='compacting';
  hidden('context-remaining',!showRem);
  if(showRem)text('context-remaining',`· ${t('contextRemainingShort',{remaining:compact(context.remainingTokens)})}`);
  $('context-model').textContent=context?.model||speed?.model||'—';
  const roundsPill=$('context-rounds-pill'),stepsDrawer=$('context-steps-drawer');
  const sb=speed?.stepBreakdown;
  const stepBuckets=sb?[['tool','stepBucketTool'],['planner','stepBucketPlanner'],['user','stepBucketUser'],['compaction','stepBucketCompaction'],['other','stepBucketOther']].map(([key,lblKey])=>({key,label:t(lblKey),count:Number.isSafeInteger(sb[key])&&sb[key]>0?sb[key]:0})).filter(b=>b.count>0):[];
  const sbTotal=stepBuckets.reduce((sum,b)=>sum+b.count,0);
  const canExpandSteps=roundCount!==null&&sbTotal>0;
  if(!canExpandSteps)stepsDrawerOpen=false;
  if(roundsPill){
    hidden('context-rounds-pill',roundCount===null);
    if(roundCount!==null){
      const baseText=stepCount!==null?t('contextTurnsSteps',{rounds:smallCount(roundCount),steps:smallCount(stepCount)}):t('contextTurnsCount',{n:smallCount(roundCount)});
      text('context-rounds-pill-text',baseText);
      if(roundsPill.disabled!==!canExpandSteps)roundsPill.disabled=!canExpandSteps;
      setAttr(roundsPill,'aria-expanded',String(canExpandSteps&&stepsDrawerOpen));
      setTip(roundsPill,stepCount!==null?`${t('contextTurnsTitle',{rounds:smallCount(roundCount),steps:smallCount(stepCount)})}${canExpandSteps?` · ${t('stepBreakdownHint')}`:''}`:t('contextTurnsCount',{n:smallCount(roundCount)}));
    }else{
      if(!roundsPill.disabled)roundsPill.disabled=true;
      setAttr(roundsPill,'aria-expanded','false');
      setTip(roundsPill,null);
    }
  }
  const compactionPill=$('context-compaction-pill');
  if(compactionPill){
    hidden('context-compaction-pill',!(compactions!==null&&compactions>0));
    if(compactions!==null&&compactions>0){
      text('context-compaction-pill',t('contextCompactionCount',{n:compactions}));
      compactionPill.title=`${t('contextCompactionsTitle',{n:compactions})}\n${t('compactionMetricsBasis')}`;
    }
  }
  const mkEl=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;};
  const mkRow=(name,val,warn=false,critical=false)=>{
    const r=mkEl('div','breakdown-row');
    r.append(mkEl('span','breakdown-row-name',name),mkEl('span',warn?'breakdown-row-val breakdown-row-warn':'breakdown-row-val',val));
    if(critical)r.lastChild.dataset.critical='true';
    return r;
  };
  const bloatPill=$('context-bloat-pill');
  const bloatWarnings=Array.isArray(transcript?.bloatWarnings)?transcript.bloatWarnings:[];
  const hasBloat=bloatWarnings.length>0;
  if(bloatPill){
    hidden('context-bloat-pill',!hasBloat);
    if(hasBloat){
      text('context-bloat-pill',`⚠ ${t('bloatBadge',{n:bloatWarnings.length})}`);
      if(bloatWarnings.some(w=>w.severity==='critical'))bloatPill.dataset.critical='true';else bloatPill.removeAttribute('data-critical');
      bloatPill.title=bloatWarnings.map(w=>t('bloatWarningLine',{tool:w.tool,step:w.stepIndex,tokens:compact(w.tokens)})).join('\n');
    }else bloatPill.removeAttribute('data-critical');
  }
  hidden('context-submeta-row',roundCount===null&&!(compactions!==null&&compactions>0)&&!hasBloat);
  if(stepsDrawer){
    const showDrawer=canExpandSteps&&stepsDrawerOpen;
    hidden('context-steps-drawer',!showDrawer);
    if(showDrawer){
      const drawerSig=JSON.stringify([language.language,roundCount,sbTotal,stepBuckets]);
      if(stepsDrawer.dataset.signature!==drawerSig){
        stepsDrawer.dataset.signature=drawerSig;
        const head=mkEl('div','steps-drawer-head');
        head.append(mkEl('span','',t('stepBreakdownTitle',{n:smallCount(sbTotal)})),mkEl('span','steps-drawer-sub',t('contextTurnsCount',{n:smallCount(roundCount)})));
        const bar=mkEl('div','steps-bar');
        const chips=mkEl('div','steps-chips');
        for(const b of stepBuckets){
          const pct=((b.count/sbTotal)*100).toFixed(1);
          const seg=mkEl('i',`steps-seg-${b.key}`);
          seg.style.width=`${pct}%`;
          seg.title=`${b.label}: ${smallCount(b.count)} (${pct}%)`;
          bar.append(seg);
          const chip=mkEl('span','steps-chip');
          chip.title=seg.title;
          chip.append(mkEl('i',`steps-dot steps-seg-${b.key}`),mkEl('span','',b.label),mkEl('strong','',smallCount(b.count)));
          chips.append(chip);
        }
        stepsDrawer.replaceChildren(head,bar,chips);
      }
    }else if(stepsDrawer.dataset.signature){
      delete stepsDrawer.dataset.signature;stepsDrawer.replaceChildren();
    }
  }
  const ctxBreakdown=$('context-breakdown');
  if(ctxBreakdown){
    const hasSteps=Boolean(transcript&&['ready','partial'].includes(transcript.status)&&transcript.matchedSteps>0);
    const stepTools=Array.isArray(speed?.toolSummary?.tools)?speed.toolSummary.tools:[];
    const txTools=Array.isArray(transcript?.toolBreakdown)?transcript.toolBreakdown:[];
    const tools=txTools.length?txTools:stepTools;
    const showCtx=hasSteps||tools.length>0||hasBloat;
    hidden('context-breakdown',!showCtx);
    if(showCtx){
      const ctxSig=JSON.stringify([language.language,hasSteps,transcript?.userTokens,transcript?.assistantTokens,transcript?.responseTokens,transcript?.thinkingTokens,transcript?.toolTokens,transcript?.toolCallTokens,transcript?.systemTokens,transcript?.totalTokens,tools,bloatWarnings]);
      if(ctxBreakdown.dataset.signature!==ctxSig){
        ctxBreakdown.dataset.signature=ctxSig;
        text('ctx-breakdown-label',t('contextBreakdown'));
        text('ctx-breakdown-meta',hasBloat?t('bloatBadge',{n:bloatWarnings.length}):hasSteps?`${compact(transcript.totalTokens)} ${tokUnit(transcript.totalTokens)}`:`${tools.length}`);
        const nodes=[];
        if(hasSteps){
          const chips=mkEl('div','breakdown-chips');
          const think=transcript.thinkingTokens||0;
          const reply=transcript.responseTokens||Math.max(0,(transcript.assistantTokens||0)-think);
          const pairs=[['breakdownUser',transcript.userTokens||0],['breakdownReply',reply],['breakdownThinking',think],['breakdownToolCalls',transcript.toolCallTokens||0],['breakdownTools',transcript.toolTokens||0],['breakdownSystem',transcript.systemTokens||0]];
          for(const [k,v]of pairs)if(v>0){const c=mkEl('span','breakdown-chip');c.append(mkEl('span','',t(k)),mkEl('strong','',compact(v)));chips.append(c);}
          if(chips.childNodes.length)nodes.push(chips);
        }
        if(tools.length){
          const sec=mkEl('div','breakdown-section');
          sec.append(mkEl('div','breakdown-head',t('topTools')));
          for(const tl of tools.slice(0,5)){
            const res=tl.resultTokens||0,args=tl.argTokens||0,total=res+args;
            const detail=res>0?`${compact(total)} (${tl.calls}×)`:args>0?`${compact(args)} args · ${tl.calls}×`:`${tl.calls}×`;
            sec.append(mkRow(tl.name,detail,tl.maxResultTokens>=20000||args>=20000,tl.maxResultTokens>=50000||args>=50000));
          }
          nodes.push(sec);
        }
        if(hasBloat){
          const sec=mkEl('div','breakdown-section');
          sec.append(mkEl('div','breakdown-head',t('bloatHint')));
          for(const w of bloatWarnings.slice(0,4))sec.append(mkRow(`${w.tool} #${w.stepIndex}`,`${compact(w.tokens)} ${tokUnit(w.tokens)}`,true,w.severity==='critical'));
          nodes.push(sec);
        }
        $('ctx-breakdown-body').replaceChildren(...nodes);
      }
    }else if(ctxBreakdown.dataset.signature){
      delete ctxBreakdown.dataset.signature;$('ctx-breakdown-body').replaceChildren();
    }
  }
  $('context-fill').style.width=hasCapacity?`${Math.min(1,context.usedFraction)*100}%`:'0%';
  $('context-fill').style.background=hasCapacity&&context.usedFraction>=.9?'var(--pulse-danger)':hasCapacity&&context.usedFraction>=.75?'var(--pulse-warning)':'';
  if(hasCapacity){$('context-track').setAttribute('aria-valuenow',String(Math.min(100,context.usedFraction*100)));$('context-track').setAttribute('aria-valuemin','0');$('context-track').setAttribute('aria-valuemax','100');}else $('context-track').removeAttribute('aria-valuenow');
  renderContextComposition(speed?.contextComposition||null);
  text('strip-cache',percent(cache?.hitRate));text('cache-rate',percent(cache?.hitRate));
  const tokens=usage?.tokens || cache;
  const hasTotal=tokens?.measuredRequests&&Number.isSafeInteger(tokens.totalTokens)&&tokens.totalTokens>=0;
  text('strip-cache-total-num',hasTotal?compact(tokens.totalTokens):'—');
  text('cache-coverage',hasTotal?(tokens.totalTokens>=1e9?compactDetail(tokens.totalTokens):count(tokens.totalTokens)):'—');
  text('cache-coverage-unit',hasTotal?tokUnit(tokens.totalTokens):'toks');
  setTip($('cache-coverage')?.parentElement,hasTotal&&tokens.totalTokens>=1e9?`${count(tokens.totalTokens)} ${tokUnit(tokens.totalTokens)}`:null);
  const inputCoverage={uncachedTokens:'uncachedRequests',cachedTokens:'cachedRequests',cacheWriteTokens:'cacheWriteRequests'};
  for(const [field,id,labelKey]of[['cachedTokens','cache-read','cacheRead'],['uncachedTokens','cache-miss','cacheMiss'],['outputTokens','cache-output','cacheOutput']]) {
    const available=field==='outputTokens'?(tokens?.outputAvailable??(tokens?.outputRequests??tokens?.measuredRequests)):(tokens?.[inputCoverage[field]]??tokens?.inputRequests??tokens?.measuredRequests);
    const known=Number.isSafeInteger(tokens?.[field])&&tokens[field]>=0;
    const cell=$(`${id}-cell`);
    if(available&&known){
      const v=tokens[field];
      text(id,compactDetail(v));text(`${id}-unit`,` ${tokUnit(v)}`);hidden(`${id}-unit`,false);
      setTip(cell,v>=1000?`${t(labelKey)}: ${count(v)} ${tokUnit(v)}`:null);
    }else{
      text(id,'—');hidden(`${id}-unit`,true);
      setTip(cell,null);
    }
  }
  const cwAvail=tokens?.cacheWriteRequests??tokens?.inputRequests??tokens?.measuredRequests;
  const cwKnown=cwAvail&&Number.isSafeInteger(tokens?.cacheWriteTokens)&&tokens.cacheWriteTokens>=0;
  const cwVal=tokens?.cacheWriteTokens;
  text('cache-write',cwKnown?`${cwVal>=1e9?compactDetail(cwVal):count(cwVal)} ${tokUnit(cwVal)}`:'—');
  setTip($('cache-write-row'),cwKnown&&cwVal>=1e9?`${count(cwVal)} ${tokUnit(cwVal)}`:null);
  const readVal=Number.isSafeInteger(tokens?.cachedTokens)&&tokens.cachedTokens>0?tokens.cachedTokens:0;
  const missVal=Number.isSafeInteger(tokens?.uncachedTokens)&&tokens.uncachedTokens>0?tokens.uncachedTokens:0;
  const outVal=Number.isSafeInteger(tokens?.outputTokens)&&tokens.outputTokens>0?tokens.outputTokens:0;
  const meterSum=readVal+missVal+outVal;
  $('cache-seg-read').style.width=meterSum?`${(readVal/meterSum)*100}%`:'0%';
  $('cache-seg-miss').style.width=meterSum?`${(missVal/meterSum)*100}%`:'0%';
  $('cache-seg-out').style.width=meterSum?`${(outVal/meterSum)*100}%`:'0%';
  hidden('cache-write-row',!(tokens?.cacheWriteTokens>0));
  hidden('task-own-row',!taskUsage);hidden('task-subagents-row',!taskUsage);
  text('task-subagents-label',taskUsage?(taskUsage.isSwarm?t('taskSwarm',{n:count(taskUsage.subagents)}):t('taskSubagents',{n:count(taskUsage.subagents)})):'');
  for(const [field,id,rowId]of[['ownTokens','task-own','task-own-row'],['subagentTokens','task-subagents','task-subagents-row']]){
    const value=taskUsage?.[field],known=field!=='subagentTokens'||taskUsage?.loadedSubagents>0;
    const ok=known&&Number.isSafeInteger(value)&&value>=0;
    text(id,ok?`${value>=1e9?compactDetail(value):count(value)} ${tokUnit(value)}`:'—');
    setTip($(rowId),ok&&value>=1e9?`${count(value)} ${tokUnit(value)}`:null);
  }
  const taskNote=taskUsage?.state==='loading'?t('taskLoading'):taskUsage?.state==='partial'?t(taskUsage.loadedSubagents===0?'taskCurrentOnly':'taskPartial'):'';
  text('cache-note',taskNote);hidden('cache-note',!taskNote);
  const orchPhaseEl=$('orchestrator-breakdown');
  const orch=speed?.orchestrator?.detected?speed.orchestrator:null;
  if(orchPhaseEl){
    hidden('orchestrator-breakdown',!orch);
    if(orch){
      const phaseSig=JSON.stringify([language.language,orch]);
      if(orchPhaseEl.dataset.signature!==phaseSig){
        orchPhaseEl.dataset.signature=phaseSig;
        text('orch-phase-label',t('orchCardTitle'));
        text('orch-phase-meta',orch.switched?t('orchSwitchCount',{n:count(orch.phaseSwitchCount||1)}):t('orchReadOnlyTag'));
        const phaseNodes=[];
        const sec=mkEl('div','breakdown-section');
        sec.append(mkEl('div','breakdown-head',t('orchScopeHint')));
        if(orch.planner){
          const p=orch.planner,pName=`${t('orchRolePlanner')} · ${p.model||orch.configuredPlanner||'—'}`;
          const pRow=mkRow(pName,`${compact(p.totalTokens)} · ${t('reqCountShort',{n:smallCount(p.requests)})} · ${percent(p.hitRate)}`);
          setTip(pRow,pName);sec.append(pRow);
        }
        if(orch.executor){
          const e=orch.executor,eName=`${t('orchRoleExecutor')} · ${e.model||orch.configuredExecutor||'—'}`;
          const eRow=mkRow(eName,`${compact(e.totalTokens)} · ${t('reqCountShort',{n:smallCount(e.requests)})} · ${percent(e.hitRate)}`);
          setTip(eRow,eName);sec.append(eRow);
        }
        if(!orch.switched){
          sec.append(mkRow(t('orchNoSwitchYet'),''));
          if(orch.configuredPlanner&&orch.configuredExecutor){
            const pairText=t('orchConfiguredPair',{planner:orch.configuredPlanner,executor:orch.configuredExecutor});
            const pairRow=mkRow(pairText,'');
            setTip(pairRow,pairText);sec.append(pairRow);
          }
        }
        if(orch.coldStartSwitches>0){
          const csRow=mkRow(t('orchColdStartLabel'),t('countTimes',{n:smallCount(orch.coldStartSwitches)}),false,false);
          setTip(csRow,t('orchColdStartTip'));
          sec.append(csRow);
        }
        phaseNodes.push(sec);
        $('orch-phase-body').replaceChildren(...phaseNodes);
      }
    }else if(orchPhaseEl.dataset.signature){
      delete orchPhaseEl.dataset.signature;$('orch-phase-body').replaceChildren();
    }
  }
  const routePill=$('strip-route-pill');
  if(routePill){
    const routeMeta=speed?.sessionMeta||null;
    let routeLabel='',routeTip='';
    if(orch){
      routeLabel=orch.switched?t('routeOrchSwitched',{n:smallCount(orch.phaseSwitchCount||1)}):t('routeOrchActive');
      routeTip=`${t('orchCardTitle')}${orch.switched?` · ${t('orchSwitchCount',{n:count(orch.phaseSwitchCount||1)})}`:` · ${t('orchReadOnlyTag')}`}`;
    }else if(taskUsage?.isSwarm){
      routeLabel=t('routeSwarm',{n:count(taskUsage.subagents)});
      routeTip=taskUsage.swarmTitle?`Swarm · ${taskUsage.swarmTitle}`:t('taskSwarm',{n:count(taskUsage.subagents)});
    }else if(routeMeta?.isSwarmMember){
      const roleKey=routeMeta.agentRole==='monitor'?'roleMonitor':routeMeta.agentRole==='coordinator'?'roleCoordinator':'roleWorker';
      routeLabel=routeMeta.swarmMemberName?`Swarm · ${routeMeta.swarmMemberName}`:t(roleKey);
      routeTip=[routeMeta.swarmTitle?`Swarm · ${routeMeta.swarmTitle}`:'Swarm',routeMeta.swarmMemberName||t(roleKey),routeMeta.swarmMemberPhase||''].filter(Boolean).join(' · ');
    }else if(routeMeta?.isSubagent||routeMeta?.isSidecar){
      const roleKey=routeMeta.isSidecar?'roleSidecar':routeMeta.agentRole==='monitor'?'roleMonitor':routeMeta.agentRole==='coordinator'?'roleCoordinator':'roleWorker';
      routeLabel=t(roleKey);
      routeTip=`${t('sessionRoleLabel')}: ${routeLabel}`;
    }
    hidden('strip-route-pill',!routeLabel);
    if(routeLabel){text('strip-route-pill',routeLabel);setTip(routePill,routeTip);}
    else setTip(routePill,null);
  }
  const orchEl=$('orchestration-breakdown');
  if(orchEl){
    const sessionModels=Array.isArray(speed?.modelBreakdown)?speed.modelBreakdown:[];
    const taskModels=Array.isArray(taskUsage?.modelBreakdown)?taskUsage.modelBreakdown:[];
    const models=taskUsage&&taskModels.length?taskModels:sessionModels;
    const surges=speed?.cacheMissSurges||0;
    const roleMeta=speed?.sessionMeta||null;
    const showOrch=Boolean(taskUsage||sessionModels.length>1||surges>0||roleMeta?.isSubagent||roleMeta?.isSidecar||roleMeta?.isSwarmMember);
    hidden('orchestration-breakdown',!showOrch);
    if(showOrch){
      const orchSig=JSON.stringify([language.language,models,taskUsage?.poolBreakdown||null,taskUsage?.roleBreakdown||null,taskUsage?.agents||null,taskUsage?.isSwarm||false,taskUsage?.swarmTitle||null,surges,speed?.cacheMissSurgeTokens||0,roleMeta,swarmRosterFilter]);
      if(orchEl.dataset.signature!==orchSig){
        orchEl.dataset.signature=orchSig;
        const summaryLabel=taskUsage?.isSwarm?(taskUsage.swarmTitle?`Swarm · ${taskUsage.swarmTitle}`:t('swarmDetails')):t('multiAgentDetails');
        text('orch-summary-label',summaryLabel);
        const poolMap=taskUsage?.poolBreakdown||(()=>{
          const out={gemini:{totalTokens:0,requests:0},'3p':{totalTokens:0,requests:0},local:{totalTokens:0,requests:0},other:{totalTokens:0,requests:0}};
          for(const m of models){const b=out[m.pool]||out.other;b.totalTokens+=m.totalTokens||0;b.requests+=m.requests||0;}
          return out;
        })();
        const poolNames={gemini:t('poolGemini'),'3p':t('pool3p'),local:t('poolLocal'),other:t('poolOther')};
        const activePools=Object.entries(poolMap).filter(([,v])=>v&&(v.totalTokens>0||v.requests>0));
        const poolTotal=activePools.reduce((n,[,v])=>n+(v.totalTokens||0),0);
        text('orch-summary-meta',activePools.length?activePools.map(([p,v])=>`${poolNames[p]||p} ${compact(v.totalTokens)}`).slice(0,2).join(' · '):`${models.length}`);
        const nodes=[];
        if(taskUsage?.isSwarm){
          const scopeHead=mkEl('div','breakdown-head',t('swarmScopeHint'));
          nodes.push(scopeHead);
        }
        if(activePools.length){
          const sec=mkEl('div','breakdown-section');
          sec.append(mkEl('div','breakdown-head',t('poolRollup')));
          const chips=mkEl('div','breakdown-chips');
          for(const [pk,pv]of activePools){
            const c=mkEl('span','breakdown-chip'),pct=poolTotal?` (${Math.round((pv.totalTokens||0)/poolTotal*100)}%)`:'';
            c.append(mkEl('span','',poolNames[pk]||pk),mkEl('strong','',`${compact(pv.totalTokens)}${pct}`));
            chips.append(c);
          }
          sec.append(chips);nodes.push(sec);
        }
        const rb=taskUsage?.roleBreakdown;
        if(rb&&(rb.worker.agents>0||rb.monitor.agents>0||rb.sidecar.agents>0)){
          const sec=mkEl('div','breakdown-section');
          const roleLabels={coordinator:t('roleCoordinator'),worker:t('roleWorker'),monitor:t('roleMonitor'),sidecar:t('roleSidecar')};
          for(const rk of ['coordinator','worker','monitor','sidecar']){
            const rv=rb[rk];if(!rv||(!rv.agents&&!rv.requests))continue;
            sec.append(mkRow(`${roleLabels[rk]} (${rv.agents})`,`${compact(rv.totalTokens)} ${tokUnit(rv.totalTokens)}`));
          }
          nodes.push(sec);
        }else if(roleMeta?.isSwarmMember||roleMeta?.isSubagent||roleMeta?.isSidecar){
          const roleKey=roleMeta.isSidecar?'roleSidecar':roleMeta.agentRole==='monitor'?'roleMonitor':roleMeta.agentRole==='coordinator'?'roleCoordinator':'roleWorker';
          const roleVal=roleMeta.isSwarmMember&&roleMeta.swarmMemberName?`${t(roleKey)} · ${roleMeta.swarmMemberName}`:t(roleKey);
          nodes.push(mkRow(t('sessionRoleLabel'),roleVal));
        }
        if(models.length){
          const sec=mkEl('div','breakdown-section');
          for(const m of models.slice(0,6)){
            const thinkPart=m.thinkingTokens>0?` · ${compact(m.thinkingTokens)}`:'';
            const val=`${compact(m.totalTokens)} · ${t('reqCountShort',{n:smallCount(m.requests)})}${thinkPart}`;
            const mRow=mkRow(m.model,val,false,false);
            setTip(mRow,`${m.model} · ${poolNames[m.pool]||m.pool}${m.thinkingTokens>0?` · ${t('breakdownThinking')} ${compact(m.thinkingTokens)}`:''}`);
            sec.append(mRow);
          }
          if(surges>0){
            const sRow=mkRow(t('cacheMissSurgeLabel'),`${t('reqCountShort',{n:smallCount(surges)})} · ${compact(speed?.cacheMissSurgeTokens||0)}`,false,false);
            setTip(sRow,t('cacheMissSurgeTip'));
            sec.append(sRow);
          }
          nodes.push(sec);
        }
        const agList=Array.isArray(taskUsage?.agents)?taskUsage.agents:[];
        if(agList.length>1||(taskUsage?.isSwarm&&agList.length>0)){
          const sec=mkEl('div','breakdown-section');
          const activeAgents=agList.filter(a=>!a.killed),endedAgents=agList.filter(a=>a.killed);
          const hasBoth=activeAgents.length>0&&endedAgents.length>0;
          const effFilter=hasBoth?swarmRosterFilter:(activeAgents.length>0?'active':'ended');
          const visibleAgents=effFilter==='active'?activeAgents:effFilter==='ended'?endedAgents:[...activeAgents,...endedAgents];
          if(taskUsage?.isSwarm||hasBoth){
            const head=mkEl('div','roster-head');
            head.append(taskUsage?.isSwarm?mkEl('div','breakdown-head',t('swarmRoster')):mkEl('span'));
            if(hasBoth){
              const bar=mkEl('div','segmented-options roster-filter');bar.id='orch-roster-filter';bar.setAttribute('role','group');
              for(const [k,labelKey,n] of [['active','swarmStatusActive',activeAgents.length],['ended','swarmStatusKilled',endedAgents.length],['all','swarmStatusAll',agList.length]]){
                const b=mkEl('button','segmented-button',`${t(labelKey)} ${smallCount(n)}`);
                b.type='button';b.dataset.rosterFilter=k;b.setAttribute('aria-pressed',String(effFilter===k));
                b.addEventListener('click',()=>{swarmRosterFilter=k;render();});
                bar.append(b);
              }
              head.append(bar);
            }
            sec.append(head);
          }
          const maxActive=Math.max(1,...activeAgents.map(a=>a.tokens||0));
          const list=mkEl('div','roster-list');
          const shortName=l=>String(l||'').replace(/^(?:Worker|Monitor|Sidecar)\s*\((.+)\)$/,'$1');
          for(const a of visibleAgents){
            const item=mkEl('div',a.killed?'roster-item is-ended':'roster-item');
            const wsTag=a.workspaceMode&&a.workspaceMode!=='inherit'?` [${a.workspaceMode}]`:'';
            const phaseTag=a.killed?` · ${t('swarmStatusKilled')}`:(a.phase?` · ${a.phase}`:'');
            const ctxPct=a.context&&a.context.maxTokens>0?`${Math.round(a.context.usedFraction*100)}%`:'';
            const hitPct=typeof a.cacheHitRate==='number'?`${Math.round(a.cacheHitRate*100)}%`:'';
            const mismatchTip=a.modelMismatch&&a.desiredModel?` (≠ ${a.desiredModel})`:'';
            const tokText=compact(a.tokens),reqText=t('reqCountShort',{n:smallCount(a.requests)});
            const subMetrics=[reqText,ctxPct?`上下文 ${ctxPct}`:'',hitPct?`命中 ${hitPct}`:''].filter(Boolean).join(' · ');
            setTip(item,`${a.label}${wsTag}${phaseTag} · ${a.model}${mismatchTip} — ${tokText} · ${subMetrics}`);
            const top=mkEl('div','roster-top'),left=mkEl('span','roster-left');
            left.append(mkEl('span','roster-dot'),mkEl('span','roster-name',shortName(a.label)));
            if(a.workspaceMode&&a.workspaceMode!=='inherit')left.append(mkEl('span','roster-ws',a.workspaceMode));
            top.append(left,mkEl('span','roster-tok',tokText));
            const sub=mkEl('div','roster-sub');
            const modelText=a.modelMismatch&&a.desiredModel?`${a.model} ≠`:a.model;
            sub.append(mkEl('span','roster-model',modelText),mkEl('span','roster-req',subMetrics));
            item.append(top,sub);
            if(!a.killed&&(a.tokens||0)>0){
              const bar=mkEl('div','roster-bar'),fill=mkEl('i');
              fill.style.width=`${Math.max(4,Math.round((a.tokens/maxActive)*100))}%`;
              bar.append(fill);item.append(bar);
            }
            list.append(item);
          }
          sec.append(list);
          nodes.push(sec);
        }
        $('orch-body').replaceChildren(...nodes);
      }
    }else if(orchEl.dataset.signature){
      delete orchEl.dataset.signature;$('orch-body').replaceChildren();
    }
  }
  $('connection-dot').className = `connection-dot ${snapshot.connection}`;
  $('connection-dot').title = t(snapshot.connection === 'live'?'live':snapshot.connection === 'stale'?'stale':'offline');
  const timestamp = snapshot.quotaUpdatedAt ? new Date(snapshot.quotaUpdatedAt).toLocaleTimeString(language.language,{hour12:false}) : null;
  $('health-note').textContent = (collectionProcessing?t('collectionProcessingReason'):collectionLimited?t(snapshot.collection?.reason?'collectionBackgroundFailed':'collectionReason'):language.errorMessage(snapshot.error||snapshot.sessionError)) || (timestamp ? t('health',{time:timestamp}) : t('firstUpdate'));
  $('health-note').classList.toggle('warning', snapshot.connection !== 'live' || !!snapshot.sessionError || collectionLimited);
  renderIntegrationNote();
  updateCountdowns();
}

function renderIntegrationNote(){
  const note=$('integration-note');if(!note)return;
  const integration=snapshot?.integration;
  if(!integration||['mounted','disabled'].includes(integration.state)){
    note.classList.remove('has-action','warning');
    delete note.dataset.mode;
    relaunchStatusKey='';autoRelaunchState.error=false;
    if(note.childNodes.length)note.replaceChildren();
    return;
  }
  const isMissingPort=integration.reason==='missing-debug-port'||integration.reason==='debug-port-disabled';
  if(!isMissingPort){
    note.classList.remove('has-action','warning');
    delete note.dataset.mode;
    relaunchStatusKey='';autoRelaunchState.error=false;
    const msg=t('panelInlineReconnecting');
    if(note.textContent!==msg)note.textContent=msg;
    return;
  }
  note.classList.add('has-action','warning');
  if(note.dataset.mode!=='missing-debug-port'){
    note.dataset.mode='missing-debug-port';
    const message=document.createElement('span');message.className='integration-message';message.id='integration-message';
    const actions=document.createElement('div');actions.className='integration-actions';
    const button=document.createElement('button');button.type='button';button.className='integration-relaunch-btn';button.id='relaunch-debug-button';
    const status=document.createElement('span');status.className='integration-status';status.id='relaunch-debug-status';status.hidden=true;
    actions.append(button,status);
    const label=document.createElement('label');label.className='integration-auto-label';
    const toggle=document.createElement('input');toggle.type='checkbox';toggle.id='auto-relaunch-toggle';
    const labelText=document.createElement('span');labelText.id='auto-relaunch-label';
    label.append(toggle,labelText);
    note.replaceChildren(message,actions,label);
    button.addEventListener('click',async()=>{
      if(relaunchBusy)return;
      relaunchBusy=true;relaunchStatusKey='relaunchingDebug';autoRelaunchState.error=false;
      renderIntegrationNote();
      try{
        const response=await transportFetch('/api/relaunch-debug',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
        if(!response.ok){relaunchStatusKey='relaunchDebugFailed';}
        else{
          const result=await response.json();
          if(result?.scheduled)relaunchStatusKey='relaunchingDebug';
          else if(['cooldown','debounced','already-scheduled-for-pids'].includes(result?.reason))relaunchStatusKey='relaunchDebugCooldown';
          else if(result?.reason==='host-not-running')relaunchStatusKey='relaunchDebugNotRunning';
          else relaunchStatusKey='relaunchDebugFailed';
        }
      }catch{relaunchStatusKey='relaunchDebugFailed';}
      finally{relaunchBusy=false;renderIntegrationNote();}
    });
    toggle.addEventListener('change',async()=>{
      const next=toggle.checked;
      autoRelaunchState.busy=true;autoRelaunchState.error=false;autoRelaunchState.value=next;
      renderIntegrationNote();
      try{
        const saved=await preferenceRequest({autoRelaunchDebug:next});
        const rev=Number.isSafeInteger(saved?.revision)?saved.revision:0;
        autoRelaunchState.revision=Math.max(autoRelaunchState.revision,rev);
        autoRelaunchState.value=!saved?.error&&saved?.autoRelaunchDebug!==false;
        if(snapshot)snapshot.preferences=saved;
      }catch{
        autoRelaunchState.value=!next;
        toggle.checked=!next;
        autoRelaunchState.error=true;
      }finally{
        autoRelaunchState.busy=false;
        renderIntegrationNote();
      }
    });
  }
  const msgKey=integration.reason==='debug-port-disabled'
    ?(integration.launchConfigured?'panelDebugPortReady':'panelDebugPortManual')
    :'missingDebugPort';
  text('integration-message',t(msgKey));
  const button=$('relaunch-debug-button');
  if(button){button.disabled=relaunchBusy;button.textContent=t(relaunchBusy?'relaunchingDebug':'relaunchDebugButton');}
  text('auto-relaunch-label',t('autoRelaunchLabel'));
  const prefRev=Number.isSafeInteger(snapshot?.preferences?.revision)?snapshot.preferences.revision:0;
  if(!autoRelaunchState.busy&&!autoRelaunchState.error&&!snapshot?.preferences?.error&&prefRev>=autoRelaunchState.revision){
    autoRelaunchState.revision=prefRev;
    autoRelaunchState.value=snapshot?.preferences?.autoRelaunchDebug!==false;
  }
  const toggle=$('auto-relaunch-toggle');
  if(toggle)toggle.checked=autoRelaunchState.value;
  const statusKey=autoRelaunchState.error?'autoRelaunchSaveFailed':relaunchStatusKey;
  const statusEl=$('relaunch-debug-status');
  if(statusEl){
    statusEl.hidden=!statusKey;
    if(statusKey)statusEl.textContent=t(statusKey);else if(statusEl.textContent)statusEl.textContent='';
  }
}

function updateCountdowns() {
  const now = Date.now() + serverOffset;
  for (const [window,prefix] of [['5h','five'],['weekly','week']]) {
    const bucket = group?.windows?.[window];
    $(`${prefix}-countdown`).textContent = language.countdown(bucket?.resetAt,now);
    if (bucket?.resetAt && Date.parse(bucket.resetAt) <= now && snapshot?.connection === 'live' && now - lastExpiredRefresh > 30000) {
      lastExpiredRefresh = now; setTimeout(() => refresh(true),0);
    }
  }
  renderQuotaStrip(now);
}

function refreshBusy(busy){
  const button=$('refresh-button');button.setAttribute('aria-busy',String(busy));button.setAttribute('aria-disabled',String(busy));
  button.dataset.i18nAria=busy?'refreshing':'refreshStats';button.title=t(button.dataset.i18nAria);button.setAttribute('aria-label',button.title);
}
function refreshManually(){
  if(manualRequest)return;
  refreshBusy(true);const started=performance.now();
  manualRequest=(async()=>{
    try{
      if(pending)await refreshRequest;
      await refresh(true);
    }finally{
      const remaining=250-(performance.now()-started);
      if(remaining>0)await new Promise(resolve=>setTimeout(resolve,remaining));
      refreshBusy(false);manualRequest=null;
    }
  })();
}
function refresh(force = false) {
  if (pending) {
    if (force || inFlightRefreshEpoch !== refreshEpoch || (selectedCard === 'context' && !inFlightNeedDetail)) {
      queuedRefresh = true;
      queuedRefreshForce = queuedRefreshForce || force;
    }
    return refreshRequest;
  }
  pending = true;
  const epoch = refreshEpoch;
  inFlightRefreshEpoch = epoch;
  const needContextDetail = selectedCard==='context' && (force || Date.now()-lastContextDetailAt >= 12000 || (!snapshot?.speed?.archivedFallback && !snapshot?.speed?.contextComposition?.customization?.available));
  inFlightNeedDetail = needContextDetail;
  refreshRequest=(async()=>{
  try {
    const params = new URLSearchParams();
    const cid = activeConversationId();
    if (cid) params.set('conversationId',cid);
    if (force) params.set('force','1');
    if (needContextDetail) { params.set('contextDetail','1'); lastContextDetailAt = Date.now(); }
    const response = await transportFetch(`/api/metrics?${params}`,{cache:'no-store'});
    if (!response.ok) throw new Error(t('panelUnavailable'));
    const value = await response.json();
    if (!['live','stale','offline'].includes(value.connection)) throw new Error(t('invalidData'));
    if (epoch !== refreshEpoch) { queuedRefresh = true; return; }
    snapshot = value;
    if(Object.hasOwn(value,'theme'))themeController.setHostTheme(value.theme);
    if(value.preferences){preferences.sync(value.preferences);themeModePref.sync(value.preferences);}
    serverOffset = Date.parse(value.serverTime) - Date.now();
    if (!Number.isFinite(serverOffset)) serverOffset = 0;
    render();
  } catch (error) {
    if (epoch !== refreshEpoch) { queuedRefresh = true; return; }
    if (snapshot) { snapshot.connection = 'stale'; snapshot.error = error.message; render(); }
    else { $('health-note').textContent = language.errorMessage(error.message); $('health-note').classList.add('warning'); }
  } finally {
    pending = false; refreshRequest=null;
    clearTimeout(timer);
    if (pageHidden) {
      timer = null;
    } else if (queuedRefresh) {
      const nextForce = queuedRefreshForce;
      queuedRefresh = false; queuedRefreshForce = false;
      void refresh(nextForce);
    } else {
      timer = setTimeout(()=>void refresh(), document.hidden ? 10000 : 2200);
    }
  }
  })();
  return refreshRequest;
}

$('comp-view-bar')?.addEventListener('click',()=>{compositionView='bar';renderContextComposition(snapshot?.speed?.contextComposition||null);});
$('comp-view-list')?.addEventListener('click',()=>{compositionView='list';renderContextComposition(snapshot?.speed?.contextComposition||null);});
$('comp-view-map')?.addEventListener('click',()=>{compositionView='map';renderContextComposition(snapshot?.speed?.contextComposition||null);});
$('comp-copy-report')?.addEventListener('click',async()=>{
  const comp=snapshot?.speed?.contextComposition||null;
  const labels=Object.fromEntries(Object.entries(COMP_LABELS).map(([k,v])=>[k,t(v)]));
  const report=buildContextReport({composition:comp,model:snapshot?.speed?.context?.model||snapshot?.speed?.model||'',labels});
  const btn=$('comp-copy-report');
  if(!report||!btn)return;
  let copied=false;
  try{
    if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(report);copied=true;}
  }catch{}
  if(!copied){
    try{
      const ta=document.createElement('textarea');ta.value=report;ta.setAttribute('readonly','');ta.style.position='fixed';ta.style.left='-9999px';
      document.body.append(ta);ta.select();copied=document.execCommand('copy');ta.remove();
    }catch{}
  }
  btn.textContent=t(copied?'compositionCopied':'compositionCopyFailed');
  clearTimeout(compCopyTimer);
  compCopyTimer=setTimeout(()=>{if($('comp-copy-report'))$('comp-copy-report').textContent=t('compositionCopyReport');},1600);
});
$('trend-mode-total')?.addEventListener('click',()=>{trendMode='total';renderContextComposition(snapshot?.speed?.contextComposition||null);});
$('trend-mode-delta')?.addEventListener('click',()=>{trendMode='delta';renderContextComposition(snapshot?.speed?.contextComposition||null);});
$('token-base-toggle')?.addEventListener('click',()=>{tokenBaseExpanded=!tokenBaseExpanded;renderTokenBaseDrilldown(snapshot?.speed?.contextComposition?.customization);});
$('context-rounds-pill')?.addEventListener('click',()=>{if(snapshot?.speed?.stepBreakdown){stepsDrawerOpen=!stepsDrawerOpen;render();}});
$('strip-route-pill')?.addEventListener('click',event=>{
  showCard('cache',event.detail>0);
  const orchPhase=$('orchestrator-breakdown'),orch=$('orchestration-breakdown');
  if(orchPhase&&!orchPhase.hidden)orchPhase.open=true;
  if(orch&&!orch.hidden)orch.open=true;
});
const onVisibilityChange=()=>{if(!document.hidden)refresh();};
const stickyHead=$('panel-sticky-head');
let stickyObserver=null;
const syncStickyHeadHeight=()=>{
  if(!stickyHead)return;
  const h=Math.ceil(stickyHead.getBoundingClientRect().height);
  const style=document.documentElement.style;
  if(h>0&&style.getPropertyValue('--panel-sticky-height')!==`${h}px`){
    style.setProperty('--panel-sticky-height',`${h}px`);
  }
};
const startPanelLoops=()=>{
  pageHidden=false;
  if(!countdownTimer)countdownTimer=setInterval(updateCountdowns,1000);
  window.removeEventListener('resize',syncStickyHeadHeight);
  window.addEventListener('resize',syncStickyHeadHeight);
  document.removeEventListener('visibilitychange',onVisibilityChange);
  document.addEventListener('visibilitychange',onVisibilityChange);
  syncStickyHeadHeight();
  if(typeof ResizeObserver==='function'&&stickyHead&&!stickyObserver){
    stickyObserver=new ResizeObserver(syncStickyHeadHeight);
    stickyObserver.observe(stickyHead);
  }
};

$('refresh-button').addEventListener('click', refreshManually);
window.addEventListener('pagehide',()=>{
  pageHidden=true;
  clearTimeout(timer);timer=null;
  clearTimeout(compCopyTimer);compCopyTimer=null;
  clearInterval(countdownTimer);countdownTimer=null;
  window.removeEventListener('resize',syncStickyHeadHeight);
  document.removeEventListener('visibilitychange',onVisibilityChange);
  stickyObserver?.disconnect();stickyObserver=null;
  themeController?.dispose();
  preferences.dispose();themeModePref.dispose();
});
window.addEventListener('pageshow',event=>{
  if(!event.persisted)return;
  themeController=theme.attach(document.documentElement);
  preferences=connectPreferences();
  themeModePref=connectThemeMode();
  themeController?.setThemeMode?.(themeModePref.value);
  startPanelLoops();
  void refresh();
});
startPanelLoops();
localize();
showCard('speed');
refresh();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initPanel,{once:true});
else initPanel();
