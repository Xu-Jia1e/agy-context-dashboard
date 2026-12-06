// Shared, serializable translations and quota presentation for both renderers.
module.exports = function createDashboardI18n(initialLanguage) {
  const pyCmd=(typeof process!=='undefined'&&process?.platform==='win32')||(typeof navigator!=='undefined'&&/Win/i.test(navigator.userAgent||navigator.platform||''))?'python':'python3';
  const dictionary={
    'zh-CN':{
      collectionBackgroundFailed:'后台暂时无法完成，稍后会自动重试。',
      collectionProcessing:'正在补全统计',
      collectionProcessingReason:'后台处理中，可继续使用。',
      collectionProgress:'查看进度',
      collectionProgressCounts:'已处理 {steps} 个步骤 · {requests} 条请求记录',
      collectionQueued:'等待处理',
      collectionSteps:'读取步骤',
      collectionGenerators:'读取请求记录',
      collectionReducing:'计算统计',
      collectionPublishing:'保存已校验统计',
      collectionLimited:'统计受限',
      collectionSaved:'上次完整统计',
      collectionSavedAt:'上次完整统计 · {time}',
      collectionReason:'此会话统计量超过采集限制。',
      collectionDetails:'查看原因',
      collectionProjected:'序列化统计大小',
      collectionRetained:'解析保留量估算',
      collectionField:'统计字段长度',
      collectionObserved:'已观测至少 {observed} / 上限 {limit}',
      collectionCharacters:'{n} 字符',
      collectionUnavailable:'统计暂不可用',
      collectionNoPartial:'本次未完成的读取未计入统计。',
      panelSpeed:'速度',
      panelCache:'Token · 缓存',
      panelQuota:'额度',
      panelContext:'上下文',
      panelDetails:'统计详情',
      panelUsed:'已用',
      argonWeek:'Argon 周额度',
      routeOrchSwitched:'双模型 · 切{n}次',
      routeOrchActive:'双模型',
      routeSwarm:'Swarm · {n}',
      subagentStats:'当前子代理统计',
      accountQuota:'账号共享额度，所有代理共用。',
      taskOwn:'当前代理',
      taskSubagents:'子代理（{n}）',
      taskLoading:'正在汇总子代理…',
      taskPartial:'部分子代理暂不可读取',
      taskCurrentOnly:'仅当前代理；子代理统计暂不可用',
      contextCompactionCount:'压缩 {n} 次',
      contextCompactionSummary:'已压缩 {n} 次',
      contextCompactionsTitle:'当前会话已记录的上下文压缩次数：{n} 次',
      compactionMetricsBasis:'按会话轨迹中的压缩/检查点步骤计数；压缩由累计上下文 token 驱动，与轮数不成比例（单轮可包含多个步骤）。',
      trendPeakShare:'▲ 占窗口 {pct}%',
      trendPeakTrigger:'阈值触发峰值',
      contextCompactBtn:'压缩',
      contextCompactBtnTitle:'点击向当前会话发送 /compact 压缩上下文',
      contextCompactDraftTitle:'输入框已有未发送内容，请先清空或发送后再压缩',
      contextCompacting:'压缩中…',
      contextCompactingChip:'压缩中',
      contextRemainingShort:'剩 {remaining}',
      contextTurnsCount:'{n} 轮',
      contextTurnsSteps:'{rounds} 轮 · {steps} 步',
      contextTurnsTitle:'{rounds} 轮用户输入 · {steps} 个轨迹步骤（含模型回复、工具调用、命令与压缩等）',
      contextChipRounds:'· {n}轮',
      stepBreakdownTitle:'步数构成 · 共 {n} 步',
      stepBucketUser:'用户输入',
      stepBucketPlanner:'模型回复/思考',
      stepBucketTool:'工具调用/命令',
      stepBucketCompaction:'压缩/检查点',
      stepBucketOther:'其他',
      stepBreakdownHint:'点击展开或收起步数构成',
      context:'上下文窗口',
      contextShort:'上下文',
      contextUsed:'{used}% 已用',
      contextTokens:'{used} / {max} toks',
      contextUnknown:'上下文容量不可用',
      contextBasis:'优先取已完成请求用量或宿主实时计数，生成中回退请求前估计；非累计 Token。',
      contextModel:'采样模型',
      contextOverWindow:'已达活跃窗口上限（原始 {raw}%），即将触发压缩',
      compositionTitle:'上下文构成',
      compositionCustomization:'规则与配置',
      compositionCustomizationValue:'配置 {tokens}',
      compositionUser:'用户消息',
      compositionThinking:'助手思考',
      compositionReply:'助手回复',
      compositionAssistant:'助手（思考+回复）',
      compositionTool:'工具结果',
      compositionSystem:'系统文本',
      compositionOther:'其他上下文',
      compositionRemaining:'剩余空间',
      compositionSourceSteps:'步级用量桶',
      compositionSourceTranscript:'日志文本估算',
      compositionSourceHybrid:'步级桶 + 日志估算',
      compositionSourceHost:'宿主 8 分类精确口径',
      compositionBasis:'动态分段为估算值，按宿主报告的已用 Token 归一（来源：{source}）；规则与配置为宿主 token 基数精确值。',
      compositionSystemPrompt:'系统提示词',
      compositionMcpTools:'MCP 工具',
      compositionSubagents:'子代理',
      compositionSkills:'技能',
      compositionPlugins:'插件',
      compositionRules:'规则',
      compositionTools:'内置工具',
      compositionChatMessages:'对话消息',
      compositionViewList:'清单',
      compositionViewBar:'条形',
      compositionViewMap:'网格',
      compositionViewToggle:'构成视图',
      compositionValueToggle:'切换构成数值：百分比 / Token / 两者',
      compositionValuePct:'百分比',
      compositionValueTokens:'Token',
      compositionValueBoth:'两者',
      compositionTopItems:'Top 占用项',
      compositionCopyReport:'复制 /context',
      compositionCopied:'已复制',
      compositionCopyFailed:'复制失败',
      compositionGroupRules:'规则',
      compositionGroupSkills:'技能',
      compositionGroupSubagents:'子代理',
      compositionGroupMcpTools:'MCP 工具',
      compositionExactTag:'精确',
      compositionEstimateTag:'估算',
      compositionWindowShare:'占窗口 {pct}%',
      tokenBaseDrilldown:'规则与技能配置',
      tokenBaseCustomBudget:'配置总预算',
      tokenBaseSkillsToolsBudget:'技能与工具预算',
      tokenBaseRulesBudget:'规则预算',
      tokenBaseTruncatedShort:'截断 {n} 项',
      tokenBaseTruncatedTitle:'已有 {n} 项规则或技能超预算被 AGY 静默降级/截断',
      drilldownShowMore:'展开其余 {n} 项',
      drilldownShowLess:'收起',
      trendTitle:'上下文趋势',
      trendBasis:'逐请求输入 Token（未缓存 + 缓存读 + 写）；虚线标记压缩/检查点事件。',
      trendSample:'{n} 次请求',
      trendCompaction:'压缩',
      trendCheckpoint:'检查点',
      trendModeToggle:'趋势口径',
      trendModeTotal:'总计',
      trendModeDelta:'增量',
      trendReclaimed:'回收 {tokens}',
      trendRef200k:'200K 参考',
      trendRef200kTitle:'200K 长上下文参考线（仅作量级参考，非官方压缩触发阈值）',
      otherAccountsTitle:'其他本机账号',
      otherAccountsCount:'{n} 个快照',
      accountResetPassed:'已过重置时间',
      accountCachedHint:'只读本机最近快照 · 切换账号后自动更新',
      strip:'Antigravity Dashboard 会话与额度状态条',
      session:'会话统计',
      cache:'缓存命中',
      five:'5h 额度',
      week:'周额度',
      weekShort:'周',
      modelTime:'模型调用用时',
      toolTime:'工具调用用时',
      ttft:'首字延迟 P50 (TTFT)',
      ttftShort:'首字 (P50 / 最新)',
      ttftBasis:'首字延迟 TTFT（到首个流式输出，部分第三方模型可能含思考缓冲）· 会话 P50：{p50} · 最新：{latest}',
      latestSpeed:'最新解码',
      latestSpeedTip:'最近一条合格请求的纯流式解码速度（总输出含思考 ÷ 流式时长；已隔离 < 1s 或 < 30 输出 Token 的短窗口样本）。',
      shortSpeedTip:'短样本（{tokens} tok / {dur}），因不足 1s 或 30 输出 Token 未计入均速与峰值。',
      bufferedSpeedTip:'缓冲突发（{tokens} tok 在 {dur} 内集中刷出），已从均速与峰值排除。',
      latestTipE2e:' · 本次端到端 {e2e} tok/s',
      latestTipPrev:' · 同模型上次合格 {prev} tok/s',
      shortSublineRef:'{tokens} tok · {dur} · 上次 {prev} tok/s',
      shortSubline:'{tokens} tok · {dur} · 未计入均速',
      bufferedSublineE2e:'{tokens} tok · {dur} · 端到端 {e2e} tok/s',
      sessionAvg:'会话解码',
      e2eSpeed:'端到端速率',
      e2eShort:'端到端',
      e2eBasis:'端到端有效速率：合格请求总输出 Token ÷（首字延迟 + 流式时长），反映计入等待后的综合效率。',
      peakSpeed:'解码峰值',
      peakBasis:'合格样本中的纯流式解码峰值（已隔离 < 1s 或 < 30 输出 Token 的短窗口突发）。',
      basisShortResponse:'仅正文输出',
      basisShortAll:'总输出（含思考）',
      tokens:'正文 / 思考输出',
      remaining:'剩余',
      refresh:'刷新额度',
      refreshStats:'刷新统计',
      refreshing:'正在刷新…',
      outlookOk:'额度充裕',
      outlookTight:'额度偏紧',
      outlookExhaust:'重置前耗尽',
      paceIdle:'暂未消耗',
      forecastLeft:'预计重置时剩 ~{pct}',
      forecastDepletes:'预计 {eta} 后耗尽、比重置早 {early}',
      forecastWarming:'已耗 {pct} · 采样预热中',
      forecastBasis:'剩余额度 {remaining} · 剩余时间 {time} · 按本窗口平均消耗线性推算',
      waiting:'等待刷新',
      waitingRequest:'尚无请求',
      unavailableQuota:'额度暂不可用',
      live:'已连接 Antigravity Dashboard',
      stale:'显示上次成功读取的额度',
      offline:'Antigravity Dashboard 暂未连接',
      responseBasis:'纯流式解码速度：正文 Token ÷ 流式时长（缺少总输出计数）；会话 TPS 按总时长加权。',
      allBasis:'纯流式解码速度：总输出 Token（含思考）÷ 流式时长；会话 TPS 按合格样本总时长加权。',
      timingShort:'短样本',
      timingBuffered:'缓冲突发',
      timingUnreliable:'计时不确定',
      ratePending:'等待重算',
      sample:'{rounds}轮 {steps}步 · {requests} 次采样',
      sampleCount:'{n} 次采样',
      rounds:'{rounds}轮 {steps}步 ·',
      noQuota:'账户未返回此额度窗口。',
      disabledQuota:'此额度窗口已停用。',
      noFraction:'账户未返回剩余比例。',
      health:'额度更新于 {time} · 真实请求统计',
      firstUpdate:'等待首次更新',
      cacheHitRateColon:'缓存命中率：',
      cacheRead:'缓存读取',
      cacheMiss:'未缓存输入',
      cacheWrite:'缓存写入',
      cacheOutput:'输出',
      cacheBasis:'缓存读取 token ÷ 总输入 token，按请求 token 总量加权；缓存写入不算命中。',
      language:'语言',
      languageSaveFailed:'设置暂时无法读取或保存，请重试。',
      reconnecting:'等待控件重新连接',
      panelUnavailable:'统计面板暂时无法连接',
      invalidData:'统计数据格式不兼容',
      quotaRingTitle:'剩余额度',
      quotaRingUnknown:'余额未知',
      quotaDisplay:'额度显示',
      quotaDisplayBoth:'双数字',
      quotaDisplayAuto:'自动',
      quotaDisplayCompact:'角标',
      quotaDisplayWeekly:'仅周',
      quotaDisplaySaveFailed:'显示模式暂时无法保存，请重试。',
      panelInlineReconnecting:'内嵌栏正在自动重连；此面板仍可查看统计。',
      panelDebugPortReady:'宿主未开启调试端口（已自动配置启动入口）；请完全退出并从快捷方式重开 Antigravity 以恢复内嵌栏，当前可在此面板查看统计。',
      panelDebugPortManual:'Antigravity 2.33+ 需带 --remote-debugging-port=0 --remote-debugging-address=127.0.0.1（或运行 '+pyCmd+' manage.py launch）启动以显示内嵌栏；此面板仍可查看统计。',
      missingDebugPort:'当前 Antigravity 未开启调试端口，无法挂载内嵌状态栏。',
      relaunchDebugButton:'一键重启并恢复状态栏',
      relaunchingDebug:'正在重启 Antigravity…',
      relaunchDebugFailed:'自动重启未能触发，请使用 Antigravity (Debug) 启动器重新打开。',
      relaunchDebugCooldown:'已发起重启请求，请稍候等待 Antigravity 重新打开。',
      relaunchDebugNotRunning:'未检测到运行中的 Antigravity 主程序。',
      autoRelaunchLabel:'缺少调试端口时自动重启恢复（如更新后）',
      autoRelaunchSaveFailed:'自动重启设置暂时无法保存。',
      poolGemini:'Gemini',
      pool3p:'Claude / 3p',
      poolLocal:'本地 / BYOM',
      poolOther:'其他',
      poolRollup:'额度池汇总',
      multiAgentDetails:'多代理与模型拆分',
      sessionRoleLabel:'代理角色',
      roleCoordinator:'协调主代理',
      roleWorker:'执行子代理',
      roleMonitor:'监控看守',
      roleSidecar:'定时后台任务',
      contextBreakdown:'上下文与工具构成',
      breakdownUser:'用户',
      breakdownReply:'回复',
      breakdownThinking:'思考',
      breakdownTools:'工具返回',
      breakdownToolCalls:'工具入参',
      breakdownSystem:'系统',
      topTools:'高占用工具',
      bloatBadge:'{n} 项膨胀',
      bloatWarningLine:'{tool} #{step}: {tokens}',
      bloatHint:'单次负载 ≥ 20K（严重 ≥ 50K）',
      inlineCacheHit:'底栏显示命中率',
      cacheChipMode:'缓存显示',
      cacheChipModeTokens:'仅总量',
      cacheChipModeBoth:'总量+命中',
      cacheChipModeHit:'仅命中',
      cacheChipModeSaveFailed:'缓存显示设置暂时无法保存，请重试。',
      taskSwarm:'Swarm（{n} 成员）',
      swarmDetails:'Swarm 协同与模型',
      swarmRoster:'Swarm 成员',
      swarmStatusKilled:'已结束',
      swarmStatusActive:'活跃',
      swarmStatusAll:'全部',
      orchCardTitle:'Orchestrator · 单会话双模型',
      orchScopeHint:'同一会话内 · 规划与执行切模型',
      orchSwitchCount:'切换 {n} 次',
      orchReadOnlyTag:'仅规划',
      swarmScopeHint:'多会话并行团队 · 主协调与各成员独立对话',
      orchRolePlanner:'主调度',
      orchRoleExecutor:'干活执行',
      orchConfiguredPair:'已配组合：{planner} → {executor}',
      orchNoSwitchYet:'仅规划/只读 · 尚未切执行模型',
      orchColdStartLabel:'切模型冷缓存',
      orchColdStartTip:'切到执行模型后首步缓存读为 0（不同模型不共享 KV 缓存，需重新计算上下文）',
      cacheMissSurgeLabel:'大额冷缓存',
      cacheMissSurgeTip:'单次请求缓存读为 0 且未缓存输入 ≥ 100K 的次数与累计量（常见于压缩、切模型或缓存过期后重算）',
      reqCountShort:'{n} 次请求',
      countTimes:'{n} 次',
      barReset:'恢复默认',
      barContextChipMode:'上下文圆环副文案',
      barContextModeRounds:'轮数',
      barContextModeLabel:'标签',
      barContextModeCompact:'极简',
      barKeepOneHint:'至少保留 1 个状态栏入口',
      barSaveFailed:'状态栏设置暂时无法保存，请重试。',
      barMoveUp:'上移',
      barMoveDown:'下移',
      barChipSpeed:'速度',
      barChipCache:'缓存',
      barChipQuota:'额度',
      barChipContext:'上下文',
      pulseSettings:'设置',
      pulseSettingsTitle:'Antigravity Dashboard 设置',
      pulseSettingsSubtitle:'明暗 · 模块开关 · 显示项',
      settingsSectionBar:'底栏模块与顺序',
      settingsSectionGeneral:'显示项',
      settingsMode:'明暗',
      modeAuto:'跟随',
      modeLight:'浅色',
      modeDark:'深色',
      themeModeSaveFailed:'明暗设置暂时无法保存，请重试。',
      cacheHitTiersLabel:'命中率配色模式',
      cacheHitTiersFixed:'固定色',
      cacheHitTiersAuto:'自动分档',
      cacheHitTiersHint:'自动分档：≥90% 高 · 80–89% 中 · 70–79% 低 · <70% 冷（灰）',
      cacheHitTiersSaveFailed:'命中率模式暂时无法保存，请重试。',
      settingsClose:'关闭',
      stripMode:'状态条显示模式',
      stripFull:'完整状态条',
      stripMinimal:'极简状态条',
      stripCollapse:'收起为极简状态条',
      stripExpand:'展开完整状态条',
      stripModeSaveFailed:'显示模式暂时无法保存，请重试。',
      barPlacement:'底栏位置',
      barPlacementInline:'同行嵌入',
      barPlacementFooter:'底部独立一行',
      barPlacementSaveFailed:'底栏位置暂时无法保存，请重试。',
      quotaFetch:'额度数据抓取',
      quotaFetchOn:'开启抓取',
      quotaFetchOff:'关闭抓取',
      quotaFetchDisabled:'已关闭额度抓取',
      quotaFetchSaveFailed:'额度抓取设置暂时无法保存，请重试。',
    },
  };
  let language='zh-CN';
  const t=(key,args={})=>(dictionary['zh-CN'][key]||key).replace(/\{(\w+)\}/g,(_,name)=>String(args[name]??''));
  function countdown(at,now=Date.now()){
    const end=Date.parse(at);if(!Number.isFinite(end))return '—';if(end<=now)return t('waiting');
    const left=Math.ceil((end-now)/1000);
    if(left<60)return '<1m';
    const days=Math.floor(left/86400),hours=Math.floor(left%86400/3600),mins=Math.floor(left%3600/60);
    if(days>0)return `${days}d ${hours}h ${mins}m`;
    if(hours>0)return `${hours}h ${mins}m`;
    return `${mins}m`;
  }
  function elapsed(value){
    if(typeof value!=='number'||!Number.isFinite(value))return '—';if(value<60)return `${value.toFixed(2)} 秒`;
    const whole=Math.round(value),h=Math.floor(whole/3600),m=Math.floor(whole%3600/60),s=whole%60;
    return `${h?`${h}小时`:''}${m}分${s}秒`;
  }
  function resetDate(value){
    const date=new Date(value);return Number.isFinite(date.getTime())?new Intl.DateTimeFormat('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Shanghai'}).format(date):'—';
  }
  function errorMessage(value){
    if(!value)return '';
    const text=String(value);
    const known={
      '请先打开 Antigravity':'请先打开 Antigravity',
      '当前采集适配器支持 Windows':'当前采集适配器支持 Windows',
      '检测到多个 Antigravity 实例，请保留一个':'检测到多个 Antigravity 实例，请保留一个',
      '未找到 Antigravity 桌面后台':'未找到 Antigravity 桌面后台',
      '读取 Antigravity 进程信息超时':'读取 Antigravity 进程信息超时',
      '无法读取 Antigravity 进程信息':'无法读取 Antigravity 进程信息',
      '当前版本未提供可用的本地检测凭据':'当前版本未提供可用的本地检测凭据',
      '等待 Antigravity 本地接口启动':'等待 Antigravity 本地接口启动',
      '未找到 Antigravity 语言服务日志，请检查日志路径':'未找到 Antigravity 语言服务日志，请检查日志路径',
      '后台已重新连接，请等待刷新':'后台已重新连接，请等待刷新',
      '会话暂时没有可用统计':'会话暂时没有可用统计',
      '完整会话统计分页暂不可用':'完整会话统计分页暂不可用',
      '会话统计数据超过内存预算':'会话统计数据超过内存预算',
      '会话统计数据超过采集上限':'会话统计数据超过采集上限',
      '会话统计字段超过采集上限':'会话统计字段超过采集上限',
      '会话统计分页读取超时':'会话统计分页读取超时',
      '会话统计分页数量无效':'会话统计分页数量无效',
      '会话统计分页格式无效':'会话统计分页格式无效',
      '会话仍在更新，请等待下一次刷新':'会话仍在更新，请等待下一次刷新',
      '接口响应超过采集上限':'接口响应超过采集上限',
      'Antigravity 接口返回了无法解析的数据':'Antigravity 接口返回了无法解析的数据',
      'Antigravity 本地接口超时':'Antigravity 本地接口超时',
      '会话标识无效':'会话标识无效',
      '等待 Antigravity Dashboard 后台启动':'等待 Antigravity Dashboard 后台启动',
      '等待 Antigravity Dashboard 重新连接':'等待 Antigravity Dashboard 重新连接',
      '等待 Antigrative Dashboard 后台启动':'等待 Antigravity Dashboard 后台启动',
      '等待 Antigrative Dashboard 重新连接':'等待 Antigravity Dashboard 重新连接',
      '等待 AG Pulse 后台启动':'等待 Antigravity Dashboard 后台启动',
      '等待 AG Pulse 重新连接':'等待 Antigravity Dashboard 重新连接',
      'Timed out reading Antigravity IDE processes':'读取 Antigravity IDE 进程信息超时',
      'Unable to read Antigravity IDE processes':'无法读取 Antigravity IDE 进程信息',
      'Waiting for Antigravity IDE processes':'等待 Antigravity IDE 进程启动',
      'Waiting for the IDE main language server':'等待 Antigravity IDE 语言服务启动',
      'Waiting for the IDE local API port':'等待 Antigravity IDE 本地接口启动',
      'IDE local API credential unavailable':'当前 IDE 版本未提供可用的本地检测凭据',
      'IDE renderer port does not belong to Antigravity IDE':'当前调试端口不属于 Antigravity IDE',
      'Multiple Antigravity IDE instances own the renderer port':'检测到多个 Antigravity IDE 实例共用同一端口',
    };
    if(known[text])return known[text];
    if(/^Antigravity 接口 (\w+) 返回 (\d+)$/.test(text))return text;
    if(Object.values(dictionary['zh-CN']).includes(text))return text;
    return t('panelUnavailable');
  }
  function connectPreferences({read,write,cache=()=>{},changed=()=>{}}) {
    let epoch=0,writes=0,revision=-1,disposed=false,error=false,queue=Promise.resolve();
    const notify=()=>{if(!disposed)changed();};
    const remember=()=>{try{cache('zh-CN');}catch{}};
    const check=value=>{if(!value||value.error||!Object.hasOwn(value,'language'))throw new Error('Invalid preference response');return value;};
    function sync(value) {
      if(disposed||writes)return;
      try {
        check(value);const next=Number.isSafeInteger(value.revision)?value.revision:0;
        if(next<revision)return;
        const prevErr=error,first=revision<0;
        revision=next;error=false;language='zh-CN';remember();
        if(first||prevErr)notify();
      } catch {error=true;notify();}
    }
    function choose() {
      if(disposed)return Promise.resolve();
      const choice=++epoch;language='zh-CN';writes++;error=false;remember();notify();
      const pending=queue.then(async()=>{
        try {
          const saved=check(await write({language:'zh-CN'}));
          revision=Math.max(revision,Number.isSafeInteger(saved.revision)?saved.revision:0);
          if(choice===epoch)error=false;
        } catch {if(choice===epoch)error=true;}
        finally {writes--;notify();}
      });
      queue=pending;return pending;
    }
    const ready=(async()=>{
      const started=epoch;
      try {
        const saved=check(await read());
        if(disposed||epoch!==started)return;
        sync(saved);
      }catch{if(!disposed&&epoch===started){error=true;notify();}}
    })();
    return {ready,sync,choose,toggle:()=>choose(),get error(){return error;},get pending(){return writes>0;},dispose(){disposed=true;}};
  }
  function connectChoicePreference({key,allowed,fallback,write,initial=null,cache=()=>{},changed=()=>{},normalize:customNormalize=null}){
    const normalize=customNormalize||(value=>allowed.includes(value)?value:fallback);
    let current=normalize(initial),epoch=0,writes=0,revision=-1,error=false,disposed=false,queue=Promise.resolve();
    const notify=()=>{if(!disposed)changed(current);};
    const remember=()=>{try{cache(current);}catch{}};
    function sync(value){
      if(disposed||writes||!value||typeof value!=='object'||value.error)return;
      const next=Number.isSafeInteger(value.revision)?value.revision:0;
      if(next<revision)return;
      const incoming=normalize(value[key]);
      if(error&&epoch>0&&incoming!==current)return; // retain an unsaved choice and its warning
      revision=next;
      const dirty=incoming!==current||error;error=false;
      if(incoming!==current){current=incoming;remember();}
      if(dirty)notify();
    }
    function choose(value){
      if(disposed||!allowed.includes(value))return Promise.resolve();
      const choice=++epoch;current=value;writes++;error=false;remember();notify();
      const pending=queue.then(async()=>{
        try{
          const saved=await write({[key]:value});
          if(!saved||saved.error||saved[key]!==value)throw new Error('Preference acknowledgement differs');
          revision=Math.max(revision,Number.isSafeInteger(saved.revision)?saved.revision:0);
          if(choice===epoch)error=false;
        }catch{if(choice===epoch)error=true;}
        finally{writes--;notify();}
      });
      queue=pending;return pending;
    }
    return {normalize,sync,choose,get value(){return current;},get error(){return error;},dispose(){disposed=true;}};
  }
  const QUOTA_DISPLAYS=['both','auto','compact','weekly'];
  const INLINE_CACHE_HITS=[false,true];
  const CACHE_CHIP_MODES=['both','tokens','hit'];
  const STRIP_MODES=['full','minimal'];
  const BAR_PLACEMENTS=['inline','footer'];
  const QUOTA_FETCHES=[true,false];
  const THEME_MODES=['auto','light','dark'];
  const CACHE_HIT_TIERS=[false,true];
  function normalizeQuotaDisplay(value){return QUOTA_DISPLAYS.includes(value)?value:'both';}
  function normalizeInlineCacheHit(value){return value!==false;}
  function normalizeCacheHitTiers(value){return value===true;}
  function normalizeStripMode(value){return STRIP_MODES.includes(value)?value:'full';}
  function normalizeBarPlacement(value){return BAR_PLACEMENTS.includes(value)?value:'inline';}
  function normalizeQuotaFetch(value){return value!==false;}
  function normalizeThemeMode(value){return THEME_MODES.includes(value)?value:'auto';}
  function connectQuotaDisplay(options){
    const ctrl=connectChoicePreference({key:'quotaDisplay',allowed:QUOTA_DISPLAYS,fallback:'both',...options});
    return {sync:ctrl.sync,choose:ctrl.choose,get value(){return ctrl.value;},get error(){return ctrl.error;},dispose:ctrl.dispose};
  }
  function normalizeCacheChipMode(value,legacyInlineCacheHit){
    return CACHE_CHIP_MODES.includes(value)?value:(legacyInlineCacheHit===false?'tokens':'both');
  }
  function connectInlineCacheHit(options){
    const ctrl=connectChoicePreference({key:'inlineCacheHit',allowed:INLINE_CACHE_HITS,fallback:true,...options});
    return {sync:ctrl.sync,choose:value=>ctrl.choose(value===true),get enabled(){return ctrl.value!==false;},get error(){return ctrl.error;},dispose:ctrl.dispose};
  }
  function connectCacheChipMode({write,initial=null,cache=()=>{},changed=()=>{}}){
    let current=normalizeCacheChipMode(initial),epoch=0,writes=0,revision=-1,error=false,disposed=false,queue=Promise.resolve();
    const notify=()=>{if(!disposed)changed();};
    const remember=()=>{try{cache(current);}catch{}};
    function sync(value){
      if(disposed||writes||!value||typeof value!=='object'||value.error)return;
      const next=Number.isSafeInteger(value.revision)?value.revision:0;
      if(next<revision)return;
      const incoming=normalizeCacheChipMode(value.cacheChipMode,value.inlineCacheHit);
      if(error&&epoch>0&&incoming!==current)return;
      revision=next;
      const dirty=incoming!==current||error;error=false;
      if(incoming!==current){current=incoming;remember();}
      if(dirty)notify();
    }
    function choose(value){
      if(disposed||!CACHE_CHIP_MODES.includes(value))return Promise.resolve();
      const choice=++epoch;current=value;writes++;error=false;remember();notify();
      const pending=queue.then(async()=>{
        try{
          const saved=await write({cacheChipMode:value,inlineCacheHit:value!=='tokens'});
          if(!saved||saved.error||saved.cacheChipMode!==value)throw new Error('Preference acknowledgement differs');
          revision=Math.max(revision,Number.isSafeInteger(saved.revision)?saved.revision:0);
          if(choice===epoch)error=false;
        }catch{if(choice===epoch)error=true;}
        finally{writes--;notify();}
      });
      queue=pending;return pending;
    }
    return {normalize:normalizeCacheChipMode,sync,choose,get value(){return current;},get error(){return error;},dispose(){disposed=true;}};
  }
  function connectStripMode(options){
    const ctrl=connectChoicePreference({key:'stripMode',allowed:STRIP_MODES,fallback:'full',...options});
    return {sync:ctrl.sync,choose:ctrl.choose,get mode(){return ctrl.value;},get error(){return ctrl.error;},dispose:ctrl.dispose};
  }
  function connectBarPlacement(options){
    const ctrl=connectChoicePreference({key:'barPlacement',allowed:BAR_PLACEMENTS,fallback:'inline',...options});
    return {sync:ctrl.sync,choose:ctrl.choose,get placement(){return ctrl.value;},get error(){return ctrl.error;},dispose:ctrl.dispose};
  }
  function connectQuotaFetch(options){
    const ctrl=connectChoicePreference({key:'quotaFetch',allowed:QUOTA_FETCHES,fallback:true,...options});
    return {sync:ctrl.sync,choose:value=>ctrl.choose(value!==false),get enabled(){return ctrl.value!==false;},get error(){return ctrl.error;},dispose:ctrl.dispose};
  }
  function connectThemeMode(options){
    const ctrl=connectChoicePreference({key:'themeMode',allowed:THEME_MODES,fallback:'auto',...options});
    return {sync:ctrl.sync,choose:ctrl.choose,get value(){return ctrl.value;},get error(){return ctrl.error;},dispose:ctrl.dispose};
  }
  function connectCacheHitTiers(options){
    const ctrl=connectChoicePreference({key:'cacheHitTiers',allowed:CACHE_HIT_TIERS,fallback:false,...options});
    return {sync:ctrl.sync,choose:value=>ctrl.choose(value===true),get enabled(){return ctrl.value===true;},get error(){return ctrl.error;},dispose:ctrl.dispose};
  }
  const BAR_CARDS=['speed','cache','quota','context'];
  const CONTEXT_CHIP_MODES=['rounds','label','compact'];
  const normalizeBarOrder=value=>Array.isArray(value)&&value.length===BAR_CARDS.length&&new Set(value).size===BAR_CARDS.length&&value.every(k=>BAR_CARDS.includes(k))?[...value]:[...BAR_CARDS];
  const normalizeBarHidden=value=>Array.isArray(value)&&value.length<BAR_CARDS.length&&new Set(value).size===value.length&&value.every(k=>BAR_CARDS.includes(k))?[...value]:[];
  const normalizeContextChipMode=value=>CONTEXT_CHIP_MODES.includes(value)?value:'rounds';
  function connectBarPreferences({write,initial=null,cache=()=>{},changed=()=>{}}){
    let order=normalizeBarOrder(initial?.order),hidden=normalizeBarHidden(initial?.hidden),contextChipMode=normalizeContextChipMode(initial?.contextChipMode);
    let epoch=0,writes=0,revision=-1,error=false,disposed=false,queue=Promise.resolve();
    const sameList=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
    const notify=()=>{if(!disposed)changed();};
    const remember=()=>{try{cache({order,hidden,contextChipMode});}catch{}};
    function sync(value){
      if(disposed||writes||!value||typeof value!=='object'||value.error)return;
      const nextRev=Number.isSafeInteger(value.revision)?value.revision:0;
      if(nextRev<revision)return;
      const nextOrder=normalizeBarOrder(value.barOrder);
      const nextHidden=normalizeBarHidden(value.barHidden);
      const nextMode=normalizeContextChipMode(value.contextChipMode);
      const differs=!sameList(nextOrder,order)||!sameList(nextHidden,hidden)||nextMode!==contextChipMode;
      if(error&&epoch>0&&differs)return;
      revision=nextRev;
      const dirty=differs||error;error=false;
      if(differs){order=nextOrder;hidden=nextHidden;contextChipMode=nextMode;remember();}
      if(dirty)notify();
    }
    function update(patch){
      if(disposed||!patch||typeof patch!=='object')return Promise.resolve();
      const nextOrder=Object.hasOwn(patch,'barOrder')?normalizeBarOrder(patch.barOrder):order;
      const nextHidden=Object.hasOwn(patch,'barHidden')?normalizeBarHidden(patch.barHidden):hidden;
      const nextMode=Object.hasOwn(patch,'contextChipMode')?normalizeContextChipMode(patch.contextChipMode):contextChipMode;
      if(Object.hasOwn(patch,'barHidden')&&Array.isArray(patch.barHidden)&&patch.barHidden.length>=BAR_CARDS.length)return Promise.resolve();
      const choice=++epoch;order=nextOrder;hidden=nextHidden;contextChipMode=nextMode;writes++;error=false;remember();notify();
      const payload={barOrder:nextOrder,barHidden:nextHidden,contextChipMode:nextMode};
      const pending=queue.then(async()=>{
        try{
          const saved=await write(payload);
          if(!saved||saved.error||!sameList(normalizeBarOrder(saved.barOrder),nextOrder)||!sameList(normalizeBarHidden(saved.barHidden),nextHidden)||normalizeContextChipMode(saved.contextChipMode)!==nextMode)throw new Error('Preference acknowledgement differs');
          revision=Math.max(revision,Number.isSafeInteger(saved.revision)?saved.revision:0);
          if(choice===epoch)error=false;
        }catch{if(choice===epoch)error=true;}
        finally{writes--;notify();}
      });
      queue=pending;return pending;
    }
    const reset=()=>update({barOrder:[...BAR_CARDS],barHidden:[],contextChipMode:'rounds'});
    return {sync,update,reset,get order(){return [...order];},get hidden(){return [...hidden];},get contextChipMode(){return contextChipMode;},get error(){return error;},dispose(){disposed=true;}};
  }
  // Straight-segment sparkline with an end point for the minimal style. Pure
  // geometry so every renderer draws the same shape.
  function minimalTrail(samples,{width,height,top=6,bottom=2,right=4}={}){
    const list=(Array.isArray(samples)?samples:[]).filter(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0);
    if(!list.length||!(width>0)||!(height>0))return null;
    const slots=Math.max(list.length,12),last=list.length-1,end=width-right,span=height-top-bottom;
    const hi=Math.max(...list),lo=Math.min(...list),flat=hi===lo,max=hi*1.08,min=lo*0.7;
    const r=v=>Math.round(v*10)/10;
    const x=i=>r(end-((last-i)*end)/(slots-1));
    const y=v=>r(flat?top+span*0.45:top+span*(1-(v-min)/((max-min)||1)));
    const points=list.map((v,i)=>[x(i),y(v)]);
    if(points.length===1)points.unshift([r(Math.max(0,end-end/(slots-1))),points[0][1]]);
    const line='M'+points.map(p=>p.join(' ')).join('L');
    return {line,area:`${line}V${height}H${points[0][0]}Z`,end:points[points.length-1]};
  }
  function rateNote(speed) {
    if (!speed) return t('waitingRequest');
    if (speed.latestRateStatus === 'legacy') return t('ratePending');
    return t(speed.rateBasis==='all-output'?'allBasis':'responseBasis');
  }
  // Shared serializable quota presentation policy for App, IDE and sidecar.
  // Bucket IDs can be opaque; labels and automatic selection must agree on
  // the host display name as well. Keep unrelated future groups intact.
  const quotaModelAliases={
    model_placeholder_m26:'Claude Opus 4.6 (Thinking)',
    model_placeholder_m35:'Claude Sonnet 4.6 (Thinking)',
    model_placeholder_m405:'Claude Sonnet 5.5 (High)',
    model_placeholder_m318:'Gemini 3.8 Flash (High)',
    model_placeholder_m319:'Gemini 3.8 Flash (Medium)',
    model_placeholder_m320:'Gemini 3.8 Flash (Low)',
    model_placeholder_m532:'Gemini 4 Neon (High)',
    model_placeholder_m533:'Gemini 4 Neon (Medium)',
    model_placeholder_m534:'Gemini 4 Neon (Low)',
    model_placeholder_m535:'Gemini 4 Neon (XHigh)',
    model_placeholder_m427:'Gemini 4 Carbon (High)',
    model_placeholder_m437:'Gemini 4 Carbon (Medium)',
    model_placeholder_m438:'Gemini 4 Carbon (Low)',
    model_placeholder_m417:'Gemini 4 Argon (High)',
    model_placeholder_m418:'Gemini 4 Argon (Medium)',
    model_placeholder_m419:'Gemini 4 Argon (Low)',
    model_placeholder_m525:'Gemini 4 Hydrogen (High)',
    model_placeholder_m526:'Gemini 4 Hydrogen (Medium)',
    model_placeholder_m527:'Gemini 4 Hydrogen (Low)',
    model_placeholder_m528:'Gemini 4 Hydrogen (XHigh)',
    model_placeholder_m537:'Orchestrator (Neon)',
    'gemini-pro-orchestrator-neon':'Orchestrator (Neon)',
    model_placeholder_m667:'Orchestrator (Carbon)',
    'gemini-pro-orchestrator':'Orchestrator (Carbon)',
    model_placeholder_m681:'Orchestrator (Argon)',
    'gemini-pro-orchestrator-argon':'Orchestrator (Argon)',
    model_placeholder_m669:'Gemini 4 Hydrogen (Orchestrator)',
    'gemini-flash-worker-agy':'Gemini 4 Hydrogen (Orchestrator)',
    model_placeholder_m18:'Gemini 2.5 Pro',
    model_placeholder_m148:'Gemini 2.5 Pro',
    model_placeholder_m50:'Gemini 2.5 Flash',
    model_placeholder_m198:'Gemini 2.5 Flash',
    model_google_gemini_internal_byom:'Gemini (Internal BYOM)',
    model_openai_gpt_oss_120b_medium:'GPT-OSS 120B (Medium)',
    'gemini-pro-orchestrator-g1-pro':'Orchestrator (Argon)',
  };
  function resolveQuotaModelToken(raw) {
    const trimmed=String(raw||'').trim();
    if(!trimmed)return '';
    const direct=quotaModelAliases[trimmed.toLowerCase()];
    const base=(direct||trimmed).replace(/^word\//i,'').trim();
    return quotaModelAliases[base.toLowerCase()]||base;
  }
  function quotaGroupKind(group) {
    const id=String(group?.id||''),resolvedId=resolveQuotaModelToken(id),resolvedName=resolveQuotaModelToken(group?.name||''),value=id+' '+resolvedId+' '+resolvedName;
    if(/(?:^|[^a-z])argon(?:$|[^a-z])/i.test(value))return 'gemini-argon';
    if(/gemini|hydrogen|carbon|neon|orchestrator/i.test(value))return 'gemini';
    if(/claude|sonnet|opus|haiku|anthropic|gpt|openai|perplexity|fable/i.test(value)||/(?:^|[^a-z0-9])o[134](?:$|[^a-z0-9])/i.test(value)||/^3p(?:$|[-_])/i.test(id))return '3p';
    return null;
  }
  function quotaGroupLabel(group) {
    if(!group)return '—';
    return ({'gemini-argon':'Gemini (Argon)',gemini:'Gemini','3p':'Claude'})[quotaGroupKind(group)]||group.name||group.id||'—';
  }
  function chooseQuotaGroup(groups,models,selected) {
    const list=Array.isArray(groups)?groups.filter(g=>g&&typeof g.id==='string'):[];
    const manual=list.find(g=>g.id===selected);if(manual)return manual;
    const candidates=Array.isArray(models)?models:[models];
    const kind=candidates.map(model=>quotaGroupKind({name:typeof model==='string'?model:''})).find(Boolean);
    const specific=kind&&list.find(g=>quotaGroupKind(g)===kind);
    if(specific)return specific;
    // Ultra can expose Argon within the original shared Gemini bucket. Keep
    // that bucket's own name/windows; never relabel it as a separate Argon
    // allowance. Prefer a dedicated host-reported group whenever it exists.
    if(kind==='gemini-argon')return list.find(g=>g.id==='gemini'&&quotaGroupKind(g)==='gemini')||null;
    return kind?null:list[0]||null;
  }
  function quotaWindows(group){
    const windows=['5h','weekly'],present=windows.filter(key=>group?.windows?.[key]?.available===true);
    return present.length?present:windows;
  }
  function quotaRemaining(bucket){
    const value=bucket?.remaining;
    return bucket?.disabled===true||bucket?.available===false||typeof value!=='number'||!Number.isFinite(value)||value<0||value>1?null:value;
  }
  function shortEta(ms){
    if(typeof ms!=='number'||!Number.isFinite(ms)||ms<=0)return '—';
    const totalMin=Math.max(1,Math.round(ms/60000));
    if(totalMin<60)return `${totalMin}m`;
    if(totalMin<1440){const h=Math.floor(totalMin/60),m=totalMin%60;return `${h}h${m?` ${m}m`:''}`;}
    const totalH=Math.round(ms/3600000),d=Math.floor(totalH/24),h=totalH%24;
    return `${d}d${h?` ${h}h`:''}`;
  }
  function quotaForecast(bucket,windowKey,now=Date.now()){
    const remaining=quotaRemaining(bucket);
    if(remaining===null)return null;
    const used=Math.max(0,Math.min(1,1-remaining));
    const resetMs=Date.parse(bucket?.resetAt);
    if(!Number.isFinite(resetMs)||resetMs<=now){
      return used===0?{remaining:1,used:0,timeRemaining:null,pace:'idle',paceDelta:0,forecastReady:false,warmingUp:false,projectedUsed:0,projectedRemaining:1,willExhaust:false,exhaustInMs:null,earlyByMs:null,outlook:'idle'}:null;
    }
    const durationMs=windowKey==='5h'?18000000:604800000;
    const leftMs=Math.max(0,Math.min(durationMs,resetMs-now)),elapsedMs=durationMs-leftMs;
    const timeRemaining=leftMs/durationMs;
    const elapsedFrac=elapsedMs/durationMs;
    const paceDelta=remaining-timeRemaining;
    let pace=used<0.0005?'idle':paceDelta<-0.05?'fast':paceDelta>0.08?'slow':'steady';
    const minSampleMs=windowKey==='5h'?300000:3600000;
    let forecastReady=false,warmingUp=false,projectedUsed=null,projectedRemaining=null,willExhaust=false,exhaustInMs=null;
    if(used<0.0005){
      forecastReady=true;projectedUsed=0;projectedRemaining=1;
    }else if(elapsedMs<minSampleMs&&used<0.1){
      warmingUp=true;
    }else{
      const rawProjectedUsed=elapsedFrac>0?used/elapsedFrac:Infinity;
      projectedUsed=Math.min(1,rawProjectedUsed);
      projectedRemaining=Math.max(0,1-rawProjectedUsed);
      willExhaust=rawProjectedUsed>1.005;
      if(willExhaust&&used>0){
        const wallExhaustMs=elapsedMs*(remaining/used);
        exhaustInMs=Math.min(leftMs,Math.max(60000,Math.round(wallExhaustMs)));
      }
      forecastReady=true;
      if(willExhaust)pace='fast';
    }
    // How far ahead of the reset the quota runs out; only meaningful when it does.
    const earlyByMs=willExhaust&&exhaustInMs!==null?Math.max(60000,leftMs-exhaustInMs):null;
    // The conclusion users act on: will this window last until it resets?
    const outlook=used<0.0005?'idle':!forecastReady?null:willExhaust?'exhaust':projectedRemaining<0.2?'tight':'ok';
    return {remaining,used,timeRemaining,pace,paceDelta,forecastReady,warmingUp,projectedUsed,projectedRemaining,willExhaust,exhaustInMs,earlyByMs,outlook};
  }
  function groupQuotaPace(group,now=Date.now()){
    const items=quotaWindows(group).map(w=>({w,f:quotaForecast(group?.windows?.[w],w,now)})).filter(x=>x.f&&typeof x.f.timeRemaining==='number');
    if(!items.length)return null;
    if(items.every(x=>x.f.outlook==='idle'))return {pace:'idle',delta:0,window:items[0].w,critical:false,label:t('paceIdle'),title:t('paceIdle')};
    // Report the window most at risk of running out before it resets.
    const rank={exhaust:0,tight:1,ok:2};
    const ready=items.filter(x=>x.f.outlook in rank).sort((a,b)=>rank[a.f.outlook]-rank[b.f.outlook]||a.f.projectedRemaining-b.f.projectedRemaining);
    if(!ready.length)return null;
    const chosen=ready[0],f=chosen.f;
    const label=t(f.outlook==='exhaust'?'outlookExhaust':f.outlook==='tight'?'outlookTight':'outlookOk');
    const winLabel=t(chosen.w==='5h'?'five':quotaGroupKind(group)==='gemini-argon'?'argonWeek':'week');
    const critical=f.remaining<0.1||(f.willExhaust&&f.exhaustInMs!==null&&f.exhaustInMs<(chosen.w==='5h'?3600000:86400000));
    return {pace:f.outlook,delta:f.paceDelta,window:chosen.w,critical,label,title:`${winLabel} · ${label}`};
  }
  // Single-ring composer chip over the chosen group's 5h/weekly windows. Each
  // listed window is {present:true,remaining} with a 0-1 fraction or null when
  // the balance is unknown or the window is disabled; an unlisted window is
  // absent (null). Unknown never degrades to 0%: it renders the dashed ring
  // and an em-dash. 'mode' is the quotaDisplay preference: 'both' paints the
  // tighter known window, 'auto' defaults to 5h and flips once any known
  // window drops to ≤25%, 'compact' pins 5h and flags the other window with
  // a dot (warn ≤25%, danger ≤10%). Levels follow the same thresholds.
  function quotaRingView(group,mode='both'){
    const listed=quotaWindows(group);
    const read=w=>{
      if(!listed.includes(w))return null;
      const remaining=group?.windows?.[w]?.disabled===true?null:quotaRemaining(group?.windows?.[w]);
      return {present:true,remaining};
    };
    const five=read('5h'),week=read('weekly');
    const value=w=>w==='5h'?five?.remaining??null:week?.remaining??null;
    const fv=value('5h'),wv=value('weekly');
    const nums=[fv,wv].filter(v=>v!==null);
    const min=nums.length?Math.min(...nums):null;
    let show=null;
    if(mode==='compact')show=five?'5h':(week?'weekly':null);
    else if(mode==='weekly')show=week?'weekly':(five?'5h':null);
    else if(mode==='auto')show=min!==null&&min<=0.25?(fv===min?'5h':'weekly'):(five?'5h':(week?'weekly':null));
    else show=five&&fv!==null&&(!week||wv===null||fv<=wv)?'5h':(wv!==null?'weekly':(five?'5h':(week?'weekly':null)));
    const arcValue=show==='5h'?fv:show==='weekly'?wv:null;
    const level=arcValue===null?'unknown':arcValue<=0.10?'danger':arcValue<=0.25?'warn':'ok';
    let dot=null;
    if(mode==='compact'&&show){const other=show==='5h'?wv:fv;if(other!==null&&other<=0.25)dot=other<=0.10?'danger':'warn';}
    return {five,week,min,show,arcValue,level,dot};
  }
  return {normalizeQuotaDisplay,connectQuotaDisplay,normalizeInlineCacheHit,connectInlineCacheHit,normalizeCacheChipMode,connectCacheChipMode,normalizeStripMode,connectStripMode,normalizeBarPlacement,connectBarPlacement,normalizeQuotaFetch,connectQuotaFetch,normalizeThemeMode,connectThemeMode,normalizeCacheHitTiers,connectCacheHitTiers,normalizeBarOrder,normalizeBarHidden,normalizeContextChipMode,connectBarPreferences,quotaRingView,minimalTrail,t,rateNote,quotaGroupKind,quotaGroupLabel,chooseQuotaGroup,quotaWindows,quotaRemaining,shortEta,quotaForecast,groupQuotaPace,countdown,elapsed,resetDate,errorMessage,connectPreferences,get language(){return language;},setLanguage(){language='zh-CN';},toggle(){language='zh-CN';return language;}};
};
