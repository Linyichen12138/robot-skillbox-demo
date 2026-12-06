import { ROBOTS, getRobotById, getTaskById, getTrayById } from '../data/tasks.js';
import { parseUserMessage } from './intentParser.js';

export const LEGACY_STORAGE_KEY_V2 = 'skillbox_verified_skills_v2';
export const STORAGE_KEY_PREFIX_V3 = 'skillbox_skills_v3_';

export function getRobotStorageKey(robotId) {
  return `${STORAGE_KEY_PREFIX_V3}${robotId}`;
}

export function getSafeLocalStorage(
  globalObj = typeof window !== 'undefined' ? window : null
) {
  if (!globalObj) return null;
  try {
    return globalObj.localStorage || null;
  } catch {
    return null;
  }
}

export function makeMessage(role, text, meta = {}) {
  return {
    id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    role, // 'user' | 'assistant' | 'system'
    text,
    ...meta
  };
}

export function createInitialRobotWorkspace(robotId, verifiedSkills = []) {
  return {
    robotId,
    messages: [], // Empty messages => centered Infinite hero prompt state
    activeTask: null,
    /*
      activeTask shape:
      {
        taskId: 'greet' | 'nod' | 'deliver-water' | 'unsupported',
        stage: 'clarify_scope' | 'need_tray' | 'ready_to_practice' | 'practicing' | 'practice_ready' | 'ready_to_run' | 'running' | 'stopping' | 'stopped' | 'awaiting_verify' | 'verified_done' | 'unsupported',
        targetTray: null | 'visitor' | 'colleague',
        requirementVersion: number,
        origin: 'builtin' | 'reused_verified' | 'newly_taught' | 'unsupported',
        practiceStageIndex: number,
        runId: null | string,
        runStageIndex: number,
        verifiedOutcome: null | 'correct' | 'incorrect',
        unsupportedPrompt?: string
      }
    */
    verifiedSkills, // [{ id, taskId, trayId, label, summary, verifiedAt, source: 'demo' }]
    lastNotice: null
  };
}

export function createInitialPlatformState(skillsByRobot = {}) {
  const workspaces = {};
  for (const robot of ROBOTS) {
    const saved = Array.isArray(skillsByRobot[robot.id]) ? skillsByRobot[robot.id] : [];
    workspaces[robot.id] = createInitialRobotWorkspace(robot.id, saved);
  }
  return {
    activeRobotId: ROBOTS[0].id,
    workspaces,
    globalError: null
  };
}

export function isWorkspaceBusy(workspace) {
  if (!workspace || !workspace.activeTask) return false;
  return (
    workspace.activeTask.stage === 'running' ||
    workspace.activeTask.stage === 'stopping'
  );
}

export function hasPendingVerification(workspace) {
  if (!workspace || !workspace.activeTask) return false;
  return (
    workspace.activeTask.stage === 'awaiting_verify' &&
    Boolean(workspace.activeTask.runId) &&
    workspace.activeTask.verifiedOutcome === null
  );
}

export function findVerifiedWaterSkill(workspace, trayId) {
  if (!workspace || !trayId) return null;
  return (
    workspace.verifiedSkills.find(
      (item) => item.taskId === 'deliver-water' && item.trayId === trayId
    ) || null
  );
}

function updateWorkspace(state, robotId, updater) {
  const current = state.workspaces[robotId];
  if (!current) return state;
  return {
    ...state,
    globalError: null,
    workspaces: {
      ...state.workspaces,
      [robotId]: updater(current)
    }
  };
}

export function selectRobot(state, robotId) {
  const target = getRobotById(robotId);
  if (!target) {
    return {
      ...state,
      globalError: '未找到对应设备，请先核对眼前机器人的贴纸编号。'
    };
  }
  const currentWs = state.workspaces[state.activeRobotId];
  if (isWorkspaceBusy(currentWs)) {
    return {
      ...state,
      globalError: '当前机器人正在模拟动作中，请先等待结束或点「停止这次」后再切换设备。'
    };
  }
  return {
    ...state,
    activeRobotId: target.id,
    globalError: null
  };
}

export function startNewConversation(state, robotId) {
  const ws = state.workspaces[robotId];
  if (!ws || isWorkspaceBusy(ws)) return state;
  if (hasPendingVerification(ws)) {
    return updateWorkspace(state, robotId, (prev) => ({
      ...prev,
      lastNotice: '上一轮试做还没有核对结果，请先点右侧「放对了 / 做对了」或「没做好」，再开启新对话。'
    }));
  }
  return updateWorkspace(state, robotId, (prev) => ({
    ...prev,
    messages: [],
    activeTask: null,
    lastNotice: null
  }));
}

export function submitChatMessage(state, robotId, rawText) {
  const robot = getRobotById(robotId);
  const ws = state.workspaces[robotId];
  if (!robot || !ws) return state;

  const text = String(rawText || '').trim();
  if (!text) return state;

  // Guard 1: Busy during simulated run
  if (isWorkspaceBusy(ws)) {
    return updateWorkspace(state, robotId, (prev) => ({
      ...prev,
      messages: [
        ...prev.messages,
        makeMessage('user', text),
        makeMessage(
          'assistant',
          '眼前动作正在进行中。为保证安全，请先等待这次结束，或直接点击红色「停止这次」按钮。'
        )
      ]
    }));
  }

  // Guard 2: Pending verification blocks starting or mutating tasks across ALL entry points
  if (hasPendingVerification(ws)) {
    const parsed = parseUserMessage(text, { robot, activeTask: ws.activeTask });
    if (parsed.type === 'ask_status') {
      return updateWorkspace(state, robotId, (prev) => ({
        ...prev,
        messages: [
          ...prev.messages,
          makeMessage('user', text),
          makeMessage(
            'assistant',
            '刚才那次试做已经结束，正等你确认做对了没有。请先在任务卡里点选核对结果。'
          )
        ]
      }));
    }
    return updateWorkspace(state, robotId, (prev) => ({
      ...prev,
      messages: [
        ...prev.messages,
        makeMessage('user', text),
        makeMessage(
          'assistant',
          '刚才那次试做还没确认结果，为避免盖掉本轮记录，请先在任务卡上点「确认做对」或「没做好」，我们再继续下一件事。'
        )
      ],
      lastNotice: '请先完成上一轮试做的结果核对。'
    }));
  }

  const parsed = parseUserMessage(text, { robot, activeTask: ws.activeTask });

  // Case: status inquiry
  if (parsed.type === 'ask_status') {
    const task = ws.activeTask;
    let reply = `${robot.name}目前正待命中，还没有安排任务。你可以直接告诉我你想让它做什么。`;
    if (task) {
      const tray = getTrayById(task.targetTray);
      const taskDef = getTaskById(task.taskId);
      if (task.stage === 'need_tray') {
        reply = '目前正在等你指定水瓶要放进哪一盘：可以说“左边圆盘 / 访客盘”或“右边方盘 / 同事盘”，也可以直接在桌面图上点选。';
      } else if (task.stage === 'ready_to_practice') {
        reply = `已经记下把水放到「${tray?.name}」，点右侧「照这样练」就可以先看练习预览。`;
      } else if (task.stage === 'practicing') {
        reply = `正在为「${tray?.name}」整理练习预览，真机此刻保持静止，稍等几秒就好。`;
      } else if (task.stage === 'practice_ready') {
        reply = `「${tray?.name}」的练习画面已经就绪，核对没问题就可以点「准备试一次」；想换另一盘也可以直接告诉我。`;
      } else if (task.stage === 'ready_to_run') {
        reply = `「${taskDef?.title || '本次任务'}」已经准备妥当，核对好现场后点右侧白色按钮就能开始模拟试做。`;
      } else if (task.stage === 'stopped') {
        reply =
          task.taskId === 'deliver-water'
            ? '上一轮送水模拟演示已经停止，水瓶放回起点标记处后你可以重新试一次，或者换个任务。'
            : `上一轮「${taskDef?.title || '动作'}」模拟演示已经停止，确认前方安全后你可以重新试一次，或者换个任务。`;
      } else if (task.stage === 'verified_done') {
        reply =
          task.taskId === 'deliver-water'
            ? `刚才送到「${tray?.name || '目标盘'}」的做法已经核对通过并收进本领口袋了（演示记录）。你可以换一句话再派一次，或者教它新位置。`
            : `刚才「${taskDef?.title || '本次动作'}」已经确认完成。随时告诉我下一件想让${robot.name}做的事。`;
      }
    }
    return updateWorkspace(state, robotId, (prev) => ({
      ...prev,
      messages: [...prev.messages, makeMessage('user', text), makeMessage('assistant', reply)],
      lastNotice: null
    }));
  }

  // Case: capabilities inquiry
  if (parsed.type === 'ask_capabilities') {
    const verifiedLabels = ws.verifiedSkills.map((s) => `「${s.label}」`);
    const learnedText =
      verifiedLabels.length > 0
        ? `另外你刚教会并确认通过了：${verifiedLabels.join('、')}。`
        : '目前还没有新教并确认通过的送水做法，你可以随时教我把水送到桌上的指定盘。';
    const reply = `${robot.name}（${robot.modelLabel}）开箱就能做「${robot.builtinSkillTitle}」。${learnedText}`;
    return updateWorkspace(state, robotId, (prev) => ({
      ...prev,
      messages: [...prev.messages, makeMessage('user', text), makeMessage('assistant', reply)],
      lastNotice: null
    }));
  }

  // Case: cancel current task
  if (parsed.type === 'cancel_task') {
    return updateWorkspace(state, robotId, (prev) => ({
      ...prev,
      activeTask: null,
      messages: [
        ...prev.messages,
        makeMessage('user', text),
        makeMessage('assistant', `好的，已经先放下刚才那件事。随时告诉我你想让${robot.name}做什么。`)
      ],
      lastNotice: null
    }));
  }

  // Case: clarify pick-up vs deliver-water boundary
  if (parsed.type === 'clarify_pick_vs_deliver') {
    const nextVersion = (ws.activeTask?.requirementVersion || 0) + 1;
    return updateWorkspace(state, robotId, (prev) => ({
      ...prev,
      activeTask: {
        taskId: 'deliver-water',
        stage: 'clarify_scope',
        targetTray: null,
        requirementVersion: nextVersion,
        origin: 'newly_taught',
        practiceStageIndex: 0,
        runId: null,
        runStageIndex: 0,
        verifiedOutcome: null
      },
      messages: [
        ...prev.messages,
        makeMessage('user', text),
        makeMessage(
          'assistant',
          '「只拿起水瓶」和「把水送到桌上的盘里」是两件事。这版演示目前支持教它把水稳稳送到指定盘（访客盘或同事盘）；你想直接选一个盘试试，还是换别的事？'
        )
      ],
      lastNotice: null
    }));
  }

  // Case: negation exclusion of a tray (e.g., "不要放访客盘")
  if (parsed.type === 'exclude_tray') {
    const excluded = getTrayById(parsed.excludedTray);
    const otherTrayId = parsed.excludedTray === 'visitor' ? 'colleague' : 'visitor';
    const otherTray = getTrayById(otherTrayId);
    const currentTask = ws.activeTask;

    // If current task already targets the OTHER valid tray, preserve its practice & stage intact!
    if (
      currentTask &&
      currentTask.taskId === 'deliver-water' &&
      currentTask.targetTray === otherTrayId
    ) {
      return updateWorkspace(state, robotId, (prev) => ({
        ...prev,
        messages: [
          ...prev.messages,
          makeMessage('user', text),
          makeMessage(
            'assistant',
            `明白，不放「${excluded?.name}」。当前目标本来就是「${otherTray?.name}」（${otherTray?.shapeLabel}），原有进度已为你保留。`
          )
        ],
        lastNotice: null
      }));
    }

    // If user excluded the currently selected tray (or no tray selected yet), ask clearly without auto-picking!
    const nextVersion = (currentTask?.requirementVersion || 0) + 1;
    return updateWorkspace(state, robotId, (prev) => ({
      ...prev,
      activeTask: {
        taskId: 'deliver-water',
        stage: 'need_tray',
        targetTray: null,
        requirementVersion: nextVersion,
        origin: 'newly_taught',
        practiceStageIndex: 0,
        runId: null,
        runStageIndex: 0,
        verifiedOutcome: null
      },
      messages: [
        ...prev.messages,
        makeMessage('user', text),
        makeMessage(
          'assistant',
          `明白，排除「${excluded?.name}」。那要把水放到「${otherTray?.name}」（${otherTray?.shapeLabel}）吗？你可以直接点选或告诉我，不会替你代选。`
        )
      ],
      lastNotice: null
    }));
  }

  // Case: contextual tray selection or mid-flow correction
  if (parsed.type === 'select_or_change_tray') {
    return applyTraySelection(state, robotId, parsed.trayId, {
      userMessageText: text
    });
  }

  // Case: user explicitly negates built-in gesture (e.g., "不要挥手，先待命" / "别点头")
  if (parsed.type === 'negate_builtin_gesture') {
    const shouldClearCurrent =
      ws.activeTask && (ws.activeTask.taskId === 'greet' || ws.activeTask.taskId === 'nod');
    return updateWorkspace(state, robotId, (prev) => ({
      ...prev,
      activeTask: shouldClearCurrent ? null : prev.activeTask,
      messages: [
        ...prev.messages,
        makeMessage('user', text),
        makeMessage(
          'assistant',
          `明白，不会执行「${parsed.requestedLabel}」。${robot.name}当前保持待命，有新安排随时说。`
        )
      ],
      lastNotice: null
    }));
  }

  // Case: gesture mismatch between Songling and Huichuan
  if (parsed.type === 'robot_mismatch_gesture') {
    const reply = `${robot.name}（${robot.modelLabel}）这台设备目前开箱只配有「${robot.builtinSkillTitle}」，还不会「${parsed.requestedLabel}」。你可以试试让它「${robot.builtinSkillTitle}」，或者教它把桌上的水送到指定盘。`;
    return updateWorkspace(state, robotId, (prev) => ({
      ...prev,
      messages: [...prev.messages, makeMessage('user', text), makeMessage('assistant', reply)],
      lastNotice: null
    }));
  }

  // Case: Path A — Built-in gesture task ('greet' or 'nod')
  if (parsed.type === 'request_task' && (parsed.taskId === 'greet' || parsed.taskId === 'nod')) {
    const taskDef = getTaskById(parsed.taskId);
    const nextVersion = (ws.activeTask?.requirementVersion || 0) + 1;
    return updateWorkspace(state, robotId, (prev) => ({
      ...prev,
      activeTask: {
        taskId: taskDef.id,
        stage: 'ready_to_run',
        targetTray: null,
        requirementVersion: nextVersion,
        origin: 'builtin',
        practiceStageIndex: 0,
        runId: null,
        runStageIndex: 0,
        verifiedOutcome: null
      },
      messages: [
        ...prev.messages,
        makeMessage('user', text),
        makeMessage(
          'assistant',
          `${robot.name}本来就会「${taskDef.title}」，不用重新教。确认前方安全后，点任务卡里的「现在做一次」就行。`
        )
      ],
      lastNotice: null
    }));
  }

  // Case: Path B (or Path A reuse!) — deliver-water
  if (parsed.type === 'request_task' && parsed.taskId === 'deliver-water') {
    if (!parsed.trayId) {
      const nextVersion = (ws.activeTask?.requirementVersion || 0) + 1;
      return updateWorkspace(state, robotId, (prev) => ({
        ...prev,
        activeTask: {
          taskId: 'deliver-water',
          stage: 'need_tray',
          targetTray: null,
          requirementVersion: nextVersion,
          origin: 'newly_taught',
          practiceStageIndex: 0,
          runId: null,
          runStageIndex: 0,
          verifiedOutcome: null
        },
        messages: [
          ...prev.messages,
          makeMessage('user', text),
          makeMessage(
            'assistant',
            '好的，要把桌上的常温水放到哪一盘？你可以直接说“左边圆盘 / 访客盘”或“右边方盘 / 同事盘”，也可以直接点右侧桌面图里的盘。'
          )
        ],
        lastNotice: null
      }));
    }

    // Destination given! Check if this robot already has a verified skill for this tray -> Path A direct reuse!
    const existingSkill = findVerifiedWaterSkill(ws, parsed.trayId);
    const tray = getTrayById(parsed.trayId);
    const nextVersion = (ws.activeTask?.requirementVersion || 0) + 1;

    if (existingSkill) {
      return updateWorkspace(state, robotId, (prev) => ({
        ...prev,
        activeTask: {
          taskId: 'deliver-water',
          stage: 'ready_to_run',
          targetTray: parsed.trayId,
          requirementVersion: nextVersion,
          origin: 'reused_verified',
          practiceStageIndex: 2,
          runId: null,
          runStageIndex: 0,
          verifiedOutcome: null
        },
        messages: [
          ...prev.messages,
          makeMessage('user', text),
          makeMessage(
            'assistant',
            `记着呢！${robot.name}已经学会把水送到「${tray.name}」（${tray.shapeLabel}）了。核对好水瓶在起点标记处，直接点「现在做一次」就行。`
          )
        ],
        lastNotice: null
      }));
    }

    // Not yet verified on this robot -> Path B teach!
    return updateWorkspace(state, robotId, (prev) => ({
      ...prev,
      activeTask: {
        taskId: 'deliver-water',
        stage: 'ready_to_practice',
        targetTray: parsed.trayId,
        requirementVersion: nextVersion,
        origin: 'newly_taught',
        practiceStageIndex: 0,
        runId: null,
        runStageIndex: 0,
        verifiedOutcome: null
      },
      messages: [
        ...prev.messages,
        makeMessage('user', text),
        makeMessage(
          'assistant',
          `${robot.name}还没在这张桌上试过把水送到「${tray.name}」（${tray.shapeLabel}）。我先记下你的要求：从起点拿起水瓶，立着放进「${tray.name}」。点任务卡的「照这样练」先看一遍练习预览吧。`
        )
      ],
      lastNotice: null
    }));
  }

  // Case: Unsupported unfamiliar task -> honest refusal + show long-term video teaching preview
  const nextVersion = (ws.activeTask?.requirementVersion || 0) + 1;
  return updateWorkspace(state, robotId, (prev) => ({
    ...prev,
    activeTask: {
      taskId: 'unsupported',
      stage: 'unsupported',
      targetTray: null,
      requirementVersion: nextVersion,
      origin: 'unsupported',
      practiceStageIndex: 0,
      runId: null,
      runStageIndex: 0,
      verifiedOutcome: null,
      unsupportedPrompt: text
    },
    messages: [
      ...prev.messages,
      makeMessage('user', text),
      makeMessage(
        'assistant',
        `「${text}」这件事，${robot.name}现在还学不了，也没有对应的现场示范。目前这版你可以直接让它「${robot.builtinSkillTitle}」，或者教它把桌上的水送到指定盘；未来开放「拍一段视频教新活」后就能直接教这类全新任务。`
      )
    ],
    lastNotice: null
  }));
}

/**
 * Selecting or correcting a tray (either by clicking desk SVG/pills OR typing in chat).
 * Immediately invalidates any previous practice version for deliver-water!
 */
export function applyTraySelection(state, robotId, trayId, options = {}) {
  const robot = getRobotById(robotId);
  const tray = getTrayById(trayId);
  const ws = state.workspaces[robotId];
  if (!robot || !tray || !ws || isWorkspaceBusy(ws)) return state;

  if (hasPendingVerification(ws)) {
    return updateWorkspace(state, robotId, (prev) => ({
      ...prev,
      lastNotice: '上一轮试做还没确认放对没有，请先完成本次核对，再改选目标盘。'
    }));
  }

  const prevTask = ws.activeTask;
  const isEditableActiveWater = Boolean(
    prevTask &&
      prevTask.taskId === 'deliver-water' &&
      [
        'clarify_scope',
        'need_tray',
        'ready_to_practice',
        'practicing',
        'practice_ready',
        'ready_to_run'
      ].includes(prevTask.stage)
  );

  // Guard: repeating selection of the exact same target tray during an active editable task keeps stage & practice intact
  if (isEditableActiveWater && prevTask.targetTray === trayId) {
    if (!options.userMessageText) {
      return state;
    }
    return updateWorkspace(state, robotId, (prev) => ({
      ...prev,
      messages: [
        ...prev.messages,
        makeMessage('user', options.userMessageText),
        makeMessage(
          'assistant',
          `当前目标本来就是「${tray.name}」（${tray.shapeLabel}），原有进度保持不变。`
        )
      ],
      lastNotice: null
    }));
  }

  const isCorrection = Boolean(
    isEditableActiveWater && prevTask.targetTray && prevTask.targetTray !== trayId
  );
  const nextVersion = (prevTask?.requirementVersion || 0) + 1;

  const existingSkill = findVerifiedWaterSkill(ws, trayId);
  // If user is explicitly correcting mid-practice, re-enter teaching unless the target tray is already verified
  const canReuseDirectly = Boolean(existingSkill && (!isCorrection || prevTask.stage === 'ready_to_run'));

  const userMsg = options.userMessageText
    ? makeMessage('user', options.userMessageText)
    : null;

  const assistantText = canReuseDirectly
    ? isCorrection
      ? `收到，已改到「${tray.name}」（${tray.shapeLabel}）。${robot.name}已经记住这个位置的做法，核对好桌面后直接点右侧「现在做一次」就行。`
      : `${robot.name}已经记住「${tray.name}」（${tray.shapeLabel}）的做法了，核对好桌面后直接点右侧「现在做一次」就行。`
    : isCorrection
      ? `收到，已改到「${tray.name}」（${tray.shapeLabel}），刚才那版练习已作废。点右侧「照这样练」我马上按新位置重新准备预览。`
      : `我看懂了：从起点拿水瓶，立着放进「${tray.name}」（${tray.shapeLabel}）。先点右侧「照这样练」看看练习预览，满意再试做。`;

  return updateWorkspace(state, robotId, (prev) => ({
    ...prev,
    activeTask: {
      taskId: 'deliver-water',
      stage: canReuseDirectly ? 'ready_to_run' : 'ready_to_practice',
      targetTray: trayId,
      requirementVersion: nextVersion,
      origin: canReuseDirectly ? 'reused_verified' : 'newly_taught',
      practiceStageIndex: canReuseDirectly ? 2 : 0,
      runId: null,
      runStageIndex: 0,
      verifiedOutcome: null
    },
    messages: [
      ...prev.messages,
      ...(userMsg ? [userMsg] : []),
      makeMessage('assistant', assistantText)
    ],
    lastNotice: null
  }));
}

export function startTaskPractice(state, robotId) {
  const ws = state.workspaces[robotId];
  if (!ws || isWorkspaceBusy(ws) || hasPendingVerification(ws)) return state;
  const task = ws.activeTask;
  if (!task || task.taskId !== 'deliver-water' || !task.targetTray) return state;

  const nextVersion = task.requirementVersion + 1;
  return updateWorkspace(state, robotId, (prev) => ({
    ...prev,
    activeTask: {
      ...prev.activeTask,
      stage: 'practicing',
      requirementVersion: nextVersion,
      practiceStageIndex: 0,
      runId: null,
      runStageIndex: 0,
      verifiedOutcome: null
    },
    lastNotice: null
  }));
}

export function advanceTaskPractice(state, robotId, version, stageIndex) {
  const ws = state.workspaces[robotId];
  const task = ws?.activeTask;
  if (!task || task.stage !== 'practicing' || task.requirementVersion !== version) {
    return state;
  }
  return updateWorkspace(state, robotId, (prev) => ({
    ...prev,
    activeTask: {
      ...prev.activeTask,
      practiceStageIndex: stageIndex
    }
  }));
}

export function finishTaskPractice(state, robotId, version) {
  const ws = state.workspaces[robotId];
  const task = ws?.activeTask;
  if (!task || task.stage !== 'practicing' || task.requirementVersion !== version) {
    return state;
  }
  const tray = getTrayById(task.targetTray);
  return updateWorkspace(state, robotId, (prev) => ({
    ...prev,
    activeTask: {
      ...prev.activeTask,
      stage: 'practice_ready',
      practiceStageIndex: 2
    },
    messages: [
      ...prev.messages,
      makeMessage(
        'assistant',
        `「${tray?.name || '目标盘'}」的练习预览准备好了，眼前设备此刻保持静止。你可以逐帧核对落点；想改另一盘可以直接说，没问题就点「准备试一次」。`
      )
    ]
  }));
}

export function proceedToReadyToRun(state, robotId) {
  const ws = state.workspaces[robotId];
  const task = ws?.activeTask;
  if (!ws || !task || isWorkspaceBusy(ws) || hasPendingVerification(ws)) return state;
  if (task.stage !== 'practice_ready' && task.stage !== 'stopped') return state;

  return updateWorkspace(state, robotId, (prev) => ({
    ...prev,
    activeTask: {
      ...prev.activeTask,
      stage: 'ready_to_run',
      runId: null,
      runStageIndex: 0,
      verifiedOutcome: null
    },
    lastNotice: null
  }));
}

export function startSimulatedRun(state, robotId, nowMs = Date.now()) {
  const ws = state.workspaces[robotId];
  const task = ws?.activeTask;
  if (!ws || !task) return state;
  if (isWorkspaceBusy(ws) || hasPendingVerification(ws)) return state;
  if (task.stage !== 'ready_to_run' && task.stage !== 'stopped' && task.stage !== 'verified_done') {
    return state;
  }

  const runId = `run-${robotId}-${task.taskId}-${task.requirementVersion}-${nowMs}`;
  return updateWorkspace(state, robotId, (prev) => ({
    ...prev,
    activeTask: {
      ...prev.activeTask,
      stage: 'running',
      runId,
      runStageIndex: 0,
      verifiedOutcome: null
    },
    lastNotice: null
  }));
}

export function advanceSimulatedRun(state, robotId, runId, stageIndex) {
  const ws = state.workspaces[robotId];
  const task = ws?.activeTask;
  if (!task || task.stage !== 'running' || task.runId !== runId) return state;

  return updateWorkspace(state, robotId, (prev) => ({
    ...prev,
    activeTask: {
      ...prev.activeTask,
      runStageIndex: stageIndex
    }
  }));
}

export function requestStopSimulatedRun(state, robotId) {
  const ws = state.workspaces[robotId];
  const task = ws?.activeTask;
  if (!task || task.stage !== 'running') return state;

  return updateWorkspace(state, robotId, (prev) => ({
    ...prev,
    activeTask: {
      ...prev.activeTask,
      stage: 'stopping'
    },
    lastNotice: '模拟演示中：正在请求停下来（接入真机后将等待设备回执确认）…'
  }));
}

export function confirmStoppedSimulatedRun(state, robotId, runId) {
  const ws = state.workspaces[robotId];
  const task = ws?.activeTask;
  if (!task || task.stage !== 'stopping' || task.runId !== runId) return state;

  const isWater = task.taskId === 'deliver-water';
  return updateWorkspace(state, robotId, (prev) => ({
    ...prev,
    activeTask: {
      ...prev.activeTask,
      stage: 'stopped'
    },
    messages: [
      ...prev.messages,
      makeMessage(
        'assistant',
        isWater
          ? '本轮送水模拟动作已停止。真实上桌时请把水瓶放回起点标记处，再决定是否重新试一次。'
          : '本轮模拟动作已停止。真实上桌时请确认前方安全，再决定是否重新试一次。'
      )
    ],
    lastNotice: null
  }));
}

export function finishSimulatedRun(state, robotId, runId) {
  const ws = state.workspaces[robotId];
  const task = ws?.activeTask;
  if (!task || task.stage !== 'running' || task.runId !== runId) return state;
  const taskDef = getTaskById(task.taskId);
  const tray = getTrayById(task.targetTray);
  const question =
    task.taskId === 'deliver-water'
      ? taskDef.getVerifyQuestion(tray)
      : taskDef?.verifyQuestion || '刚才这步做对了吗？';

  return updateWorkspace(state, robotId, (prev) => ({
    ...prev,
    activeTask: {
      ...prev.activeTask,
      stage: 'awaiting_verify',
      verifiedOutcome: null
    },
    messages: [
      ...prev.messages,
      makeMessage('assistant', `本轮模拟动作已结束。请确认：${question}`)
    ],
    lastNotice: null
  }));
}

/**
 * Single source of truth for verification: returns `{ state, verifiedSkill }`
 * so UI persists the exact canonical skill object produced by the state layer.
 */
export function confirmRunVerification(state, robotId, isCorrect, timeLabel = '刚刚') {
  const robot = getRobotById(robotId);
  const ws = state.workspaces[robotId];
  const task = ws?.activeTask;
  if (!robot || !ws || !task || !hasPendingVerification(ws)) {
    return { state, verifiedSkill: null };
  }

  const taskDef = getTaskById(task.taskId);
  const tray = getTrayById(task.targetTray);

  if (!isCorrect) {
    const nextStage = task.taskId === 'deliver-water' ? 'ready_to_practice' : 'ready_to_run';
    const nextVersion = task.requirementVersion + 1;
    const reply =
      task.taskId === 'deliver-water'
        ? `收到，已记下这次送到「${tray?.name || '目标盘'}」没放对，未更新本领口袋。把水瓶放回起点后，你可以直接说想改哪一盘，或重新点「照这样练」。`
        : `收到，已记下这次「${taskDef?.title}」没做好。确认前方安全后可以随时再试一次。`;

    const nextState = updateWorkspace(state, robotId, (prev) => ({
      ...prev,
      activeTask: {
        ...prev.activeTask,
        stage: nextStage,
        requirementVersion: nextVersion,
        runId: null,
        runStageIndex: 0,
        verifiedOutcome: 'incorrect'
      },
      messages: [...prev.messages, makeMessage('assistant', reply)],
      lastNotice: null
    }));
    return { state: nextState, verifiedSkill: null };
  }

  // Verified correct -> construct canonical skill record (for deliver-water) or record gesture confirmation
  let canonicalSkill = null;
  if (task.taskId === 'deliver-water' && tray) {
    canonicalSkill = {
      id: `water-${tray.id}`,
      taskId: 'deliver-water',
      trayId: tray.id,
      trayName: tray.name,
      label: `送水到「${tray.name}」`,
      summary: `把水瓶立着放进「${tray.name}」（${tray.shapeLabel}）`,
      verifiedAt: timeLabel,
      source: 'demo'
    };
  }

  const reply = canonicalSkill
    ? `太棒了！${robot.name}已经记住「${canonicalSkill.label}」了（演示记录）。下次你可以直接换句话说，比如“再给${tray.id === 'visitor' ? '客人' : '同事'}送瓶水”，我会直接照这次做。`
    : `收到，这次「${taskDef?.title}」确认完成！随时告诉我下一件想让${robot.name}做的事。`;

  const nextState = updateWorkspace(state, robotId, (prev) => {
    const nextSkills = canonicalSkill
      ? [
          canonicalSkill,
          ...prev.verifiedSkills.filter((item) => item.id !== canonicalSkill.id)
        ]
      : prev.verifiedSkills;

    return {
      ...prev,
      activeTask: {
        ...prev.activeTask,
        stage: 'verified_done',
        verifiedOutcome: 'correct'
      },
      verifiedSkills: nextSkills,
      messages: [...prev.messages, makeMessage('assistant', reply)],
      lastNotice: null
    };
  });

  return { state: nextState, verifiedSkill: canonicalSkill };
}

export function launchTaskFromPocket(state, robotId, { taskId, trayId = null }) {
  const robot = getRobotById(robotId);
  const ws = state.workspaces[robotId];
  if (!robot || !ws || isWorkspaceBusy(ws)) return state;
  if (hasPendingVerification(ws)) {
    return updateWorkspace(state, robotId, (prev) => ({
      ...prev,
      lastNotice: '上一轮试做还没有确认结果，请先在任务卡上完成核对，再调用其他本领。'
    }));
  }

  const taskDef = getTaskById(taskId);
  if (!taskDef || !taskDef.supportedRobots.includes(robot.id)) return state;

  const nextVersion = (ws.activeTask?.requirementVersion || 0) + 1;
  if (taskId === 'deliver-water') {
    const tray = getTrayById(trayId);
    const verified = findVerifiedWaterSkill(ws, trayId);
    if (!tray || !verified) return state;

    return updateWorkspace(state, robotId, (prev) => ({
      ...prev,
      activeTask: {
        taskId: 'deliver-water',
        stage: 'ready_to_run',
        targetTray: trayId,
        requirementVersion: nextVersion,
        origin: 'reused_verified',
        practiceStageIndex: 2,
        runId: null,
        runStageIndex: 0,
        verifiedOutcome: null
      },
      messages: [
        ...prev.messages,
        makeMessage('user', `照上次的做法，把水送到「${tray.name}」`),
        makeMessage(
          'assistant',
          `已调出${robot.name}的「送水到${tray.name}」做法。核对好水瓶在起点标记处后，点右侧「现在做一次」即可。`
        )
      ],
      lastNotice: null
    }));
  }

  return updateWorkspace(state, robotId, (prev) => ({
    ...prev,
    activeTask: {
      taskId: taskDef.id,
      stage: 'ready_to_run',
      targetTray: null,
      requirementVersion: nextVersion,
      origin: 'builtin',
      practiceStageIndex: 0,
      runId: null,
      runStageIndex: 0,
      verifiedOutcome: null
    },
    messages: [
      ...prev.messages,
      makeMessage('user', `让${robot.name}${taskDef.title}`),
      makeMessage(
        'assistant',
        `好的，「${taskDef.title}」已准备就绪，确认前方安全后点右侧「现在做一次」即可。`
      )
    ],
    lastNotice: null
  }));
}

/**
 * Storage helpers: single-write on `skillbox_verified_skills_v2` (retaining fields
 * required by both current and legacy main builds for rollback safety), while reading
 * and merging any prior `skillbox_skills_v3_<robotId>` entries if present.
 */
function normalizeSkillRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.id !== 'water-visitor' && raw.id !== 'water-colleague') return null;
  const trayId = raw.id === 'water-visitor' ? 'visitor' : 'colleague';
  const tray = getTrayById(trayId);
  if (!tray) return null;
  return {
    id: raw.id,
    taskId: 'deliver-water',
    trayId,
    trayName: tray.name,
    label: `送水到「${tray.name}」`,
    summary: `把水瓶立着放进「${tray.name}」（${tray.shapeLabel}）`,
    verifiedAt: typeof raw.verifiedAt === 'string' ? raw.verifiedAt : '较早演示',
    source: 'demo'
  };
}

function readAllV2Map(storage) {
  if (!storage) return {};
  try {
    const rawV2 = storage.getItem(LEGACY_STORAGE_KEY_V2);
    if (!rawV2) return {};
    const parsed = JSON.parse(rawV2);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function readRobotSkillsFromStorage(storage, robotId) {
  if (!storage || !getRobotById(robotId)) return [];
  try {
    const v2Map = readAllV2Map(storage);
    const v2List = Array.isArray(v2Map[robotId])
      ? v2Map[robotId].map(normalizeSkillRecord).filter(Boolean)
      : [];

    let v3List = [];
    const rawV3 = storage.getItem(getRobotStorageKey(robotId));
    if (rawV3) {
      const parsedV3 = JSON.parse(rawV3);
      if (Array.isArray(parsedV3)) {
        v3List = parsedV3.map(normalizeSkillRecord).filter(Boolean);
      }
    }

    // Merge v2 (primary) + any legacy v3 records by id without duplicates
    const merged = [...v2List];
    for (const item of v3List) {
      if (!merged.some((existing) => existing.id === item.id)) {
        merged.push(item);
      }
    }
    return merged;
  } catch {
    return [];
  }
}

export function persistRobotSkill(storage, robotId, skill) {
  const normalized = normalizeSkillRecord(skill);
  if (!storage || !getRobotById(robotId) || !normalized) {
    return { ok: false, skills: null };
  }
  const v2Map = readAllV2Map(storage);
  const latest = readRobotSkillsFromStorage(storage, robotId);
  const merged = [
    normalized,
    ...latest.filter((item) => item.id !== normalized.id)
  ];
  const nextV2Map = {
    ...v2Map,
    [robotId]: merged
  };
  try {
    storage.setItem(LEGACY_STORAGE_KEY_V2, JSON.stringify(nextV2Map));
    return { ok: true, skills: merged };
  } catch {
    return { ok: false, skills: merged };
  }
}

export function syncRobotSkillsIntoState(state, robotId, skills, unsavedEntries = []) {
  if (!state.workspaces[robotId] || !Array.isArray(skills)) return state;
  const pendingForRobot = unsavedEntries
    .filter((entry) => entry && entry.robotId === robotId && entry.skill)
    .map((entry) => entry.skill);

  const merged = [...skills];
  for (const pending of pendingForRobot) {
    if (!merged.some((item) => item.id === pending.id)) {
      merged.unshift(pending);
    }
  }
  return updateWorkspace(state, robotId, (prev) => ({
    ...prev,
    verifiedSkills: merged
  }));
}

export function loadInitialPlatformState(
  globalObj = typeof window !== 'undefined' ? window : null
) {
  const storage = getSafeLocalStorage(globalObj);
  const skillsByRobot = {};
  for (const robot of ROBOTS) {
    skillsByRobot[robot.id] = readRobotSkillsFromStorage(storage, robot.id);
  }
  return createInitialPlatformState(skillsByRobot);
}
