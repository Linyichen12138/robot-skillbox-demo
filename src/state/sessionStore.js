import { ROBOTS, getRobotById, getTrayById } from '../data/demoData.js';

export const VERIFIED_SKILLS_STORAGE_KEY = 'skillbox_verified_skills_v2';

export function getSafeLocalStorage(globalObj = typeof window !== 'undefined' ? window : null) {
  if (!globalObj) return null;
  try {
    return globalObj.localStorage || null;
  } catch {
    return null;
  }
}

export function createInitialDeviceSession(robotId) {
  return {
    robotId,
    step: 'home', // home | teach | learn | use | verify
    selectedTray: null, // null | 'visitor' | 'colleague' (never auto-picked)
    practice: {
      status: 'idle', // idle | running | ready
      version: 0,
      trayId: null,
      stageIndex: 0
    },
    run: {
      status: 'idle', // idle | running | stopping | stopped | finished
      runId: null,
      trayId: null,
      stageIndex: 0,
      activeVersion: null,
      verifiedOutcome: null // null | 'correct' | 'incorrect' (scoped to this runId)
    },
    verifiedSkills: [], // { id, trayId, trayName, summary, verifiedAt }
    lastNotice: null
  };
}

export function createInitialAppState(persistedSkillsByRobot = {}) {
  const sessions = {};
  for (const robot of ROBOTS) {
    const base = createInitialDeviceSession(robot.id);
    const savedList = Array.isArray(persistedSkillsByRobot[robot.id])
      ? persistedSkillsByRobot[robot.id]
      : [];
    sessions[robot.id] = {
      ...base,
      verifiedSkills: savedList
    };
  }
  return {
    activeRobotId: ROBOTS[0].id,
    sessions,
    globalError: null
  };
}

export function isDeviceBusy(session) {
  if (!session) return false;
  return session.run.status === 'running' || session.run.status === 'stopping';
}

export function hasPendingVerification(session) {
  if (!session) return false;
  return Boolean(
    session.run.status === 'finished' &&
      session.run.runId &&
      session.run.verifiedOutcome === null
  );
}

export function canAccessLearnStep(session) {
  if (!session || !session.selectedTray) return false;
  return (
    (session.practice.status === 'running' || session.practice.status === 'ready') &&
    session.practice.trayId === session.selectedTray
  );
}

export function isPracticeValidForSelection(session) {
  if (!session || !session.selectedTray) return false;
  return (
    session.practice.status === 'ready' &&
    session.practice.trayId === session.selectedTray
  );
}

export function isCurrentRunVerifiedCorrect(session) {
  if (!session || session.run.status !== 'finished' || !session.run.runId) {
    return false;
  }
  return session.run.verifiedOutcome === 'correct';
}

export function selectActiveRobot(state, robotId) {
  const target = getRobotById(robotId);
  if (!target) {
    return {
      ...state,
      globalError: '未找到对应设备，请先核对眼前机器人的机身贴纸。'
    };
  }
  const currentSession = state.sessions[state.activeRobotId];
  if (isDeviceBusy(currentSession)) {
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

function updateDevice(state, robotId, updater) {
  const current = state.sessions[robotId];
  if (!current) return state;
  return {
    ...state,
    globalError: null,
    sessions: {
      ...state.sessions,
      [robotId]: updater(current)
    }
  };
}

export function goToStep(state, robotId, nextStep) {
  const session = state.sessions[robotId];
  if (!session || isDeviceBusy(session)) return state;

  // If a finished run still awaits user verification, clicking 'use' returns to 'verify'
  if (nextStep === 'use' && hasPendingVerification(session)) {
    return updateDevice(state, robotId, (prev) => ({
      ...prev,
      step: 'verify',
      lastNotice: null
    }));
  }

  if (nextStep === 'learn' && !canAccessLearnStep(session)) {
    return state;
  }
  if (nextStep === 'use' && !isPracticeValidForSelection(session)) {
    return state;
  }
  if (nextStep === 'verify' && session.run.status !== 'finished') {
    return state;
  }

  return updateDevice(state, robotId, (prev) => ({
    ...prev,
    step: nextStep,
    lastNotice: null
  }));
}

export function chooseTray(state, robotId, trayId) {
  const tray = getTrayById(trayId);
  const session = state.sessions[robotId];
  if (!tray || !session || isDeviceBusy(session)) return state;

  return updateDevice(state, robotId, (prev) => {
    const changed = prev.selectedTray !== trayId;
    if (!changed) return prev;
    return {
      ...prev,
      selectedTray: trayId,
      practice: {
        status: 'idle',
        version: prev.practice.version + 1,
        trayId: null,
        stageIndex: 0
      },
      run: {
        status: 'idle',
        runId: null,
        trayId: null,
        stageIndex: 0,
        activeVersion: null,
        verifiedOutcome: null
      },
      lastNotice: null
    };
  });
}

export function startPractice(state, robotId) {
  const session = state.sessions[robotId];
  if (!session || !session.selectedTray || isDeviceBusy(session)) return state;

  return updateDevice(state, robotId, (prev) => {
    const nextVersion = prev.practice.version + 1;
    return {
      ...prev,
      step: 'learn',
      practice: {
        status: 'running',
        version: nextVersion,
        trayId: prev.selectedTray,
        stageIndex: 0
      },
      run: {
        status: 'idle',
        runId: null,
        trayId: null,
        stageIndex: 0,
        activeVersion: null,
        verifiedOutcome: null
      },
      lastNotice: null
    };
  });
}

export function updatePracticeProgress(state, robotId, version, stageIndex) {
  const session = state.sessions[robotId];
  if (!session) return state;
  if (session.practice.version !== version || session.practice.status !== 'running') {
    return state;
  }
  return updateDevice(state, robotId, (prev) => ({
    ...prev,
    practice: {
      ...prev.practice,
      stageIndex
    }
  }));
}

export function completePractice(state, robotId, version) {
  const session = state.sessions[robotId];
  if (!session) return state;
  if (
    session.practice.version !== version ||
    session.practice.status !== 'running' ||
    session.practice.trayId !== session.selectedTray
  ) {
    return state;
  }
  return updateDevice(state, robotId, (prev) => ({
    ...prev,
    practice: {
      ...prev.practice,
      status: 'ready',
      stageIndex: 2
    }
  }));
}

export function startLiveRun(state, robotId, nowMs = Date.now()) {
  const session = state.sessions[robotId];
  if (!session) return state;
  // Block starting a new run if practice is invalid, device is busy, or previous run is unverified
  if (!isPracticeValidForSelection(session)) return state;
  if (isDeviceBusy(session) || hasPendingVerification(session)) {
    return state;
  }

  const runId = `run-${robotId}-${session.practice.version}-${nowMs}`;
  return updateDevice(state, robotId, (prev) => ({
    ...prev,
    step: 'use',
    run: {
      status: 'running',
      runId,
      trayId: prev.selectedTray,
      stageIndex: 0,
      activeVersion: prev.practice.version,
      verifiedOutcome: null
    },
    lastNotice: null
  }));
}

export function updateLiveRunStage(state, robotId, runId, stageIndex) {
  const session = state.sessions[robotId];
  if (!session) return state;
  if (session.run.status !== 'running' || session.run.runId !== runId) {
    return state;
  }
  return updateDevice(state, robotId, (prev) => ({
    ...prev,
    run: {
      ...prev.run,
      stageIndex
    }
  }));
}

export function requestStopRun(state, robotId) {
  const session = state.sessions[robotId];
  if (!session || session.run.status !== 'running') return state;

  return updateDevice(state, robotId, (prev) => ({
    ...prev,
    run: {
      ...prev.run,
      status: 'stopping'
    },
    lastNotice: '模拟演示中：正在请求停下来（接入真机后将等待设备回执确认）…'
  }));
}

export function confirmStoppedRun(state, robotId, runId) {
  const session = state.sessions[robotId];
  if (!session) return state;
  if (session.run.status !== 'stopping' || session.run.runId !== runId) {
    return state;
  }

  return updateDevice(state, robotId, (prev) => ({
    ...prev,
    run: {
      ...prev.run,
      status: 'stopped'
    },
    lastNotice: '模拟演示已停止。真实上桌时请把水瓶放回起点标记处，再决定是否重新试一次。'
  }));
}

export function finishLiveRun(state, robotId, runId) {
  const session = state.sessions[robotId];
  if (!session) return state;
  if (session.run.status !== 'running' || session.run.runId !== runId) {
    return state;
  }

  return updateDevice(state, robotId, (prev) => ({
    ...prev,
    step: 'verify',
    run: {
      ...prev.run,
      status: 'finished',
      stageIndex: 3,
      verifiedOutcome: null
    },
    lastNotice: null
  }));
}

export function confirmVerificationResult(state, robotId, isCorrect, timeLabel = '刚刚') {
  const session = state.sessions[robotId];
  if (!session || session.run.status !== 'finished' || !session.run.runId) return state;
  const tray = getTrayById(session.run.trayId);
  if (!tray) return state;

  if (!isCorrect) {
    return updateDevice(state, robotId, (prev) => ({
      ...prev,
      step: 'teach',
      run: {
        status: 'idle',
        runId: null,
        trayId: null,
        stageIndex: 0,
        activeVersion: null,
        verifiedOutcome: 'incorrect'
      },
      practice: {
        status: 'idle',
        version: prev.practice.version + 1,
        trayId: null,
        stageIndex: 0
      },
      lastNotice: `已记下这次「${tray.name}」没放对，未更新本领口袋。把水瓶放回起点后，你可以核对落点再教一次。`
    }));
  }

  return updateDevice(state, robotId, (prev) => {
    const skillId = `water-${tray.id}`;
    const nextSkill = {
      id: skillId,
      trayId: tray.id,
      trayName: tray.name,
      summary: `把水瓶立着放进「${tray.name}」`,
      verifiedAt: timeLabel
    };
    const filtered = prev.verifiedSkills.filter((item) => item.id !== skillId);
    return {
      ...prev,
      run: {
        ...prev.run,
        verifiedOutcome: 'correct'
      },
      verifiedSkills: [nextSkill, ...filtered],
      lastNotice: null
    };
  });
}

export function reuseVerifiedSkill(state, robotId, trayId) {
  const session = state.sessions[robotId];
  if (!session || isDeviceBusy(session)) return state;
  const matched = session.verifiedSkills.find((item) => item.trayId === trayId);
  if (!matched) return state;

  return updateDevice(state, robotId, (prev) => ({
    ...prev,
    step: 'use',
    selectedTray: trayId,
    practice: {
      status: 'ready',
      version: prev.practice.version + 1,
      trayId,
      stageIndex: 2
    },
    run: {
      status: 'idle',
      runId: null,
      trayId: null,
      stageIndex: 0,
      activeVersion: null,
      verifiedOutcome: null
    },
    lastNotice: `已调出本机上次确认通过的做法：送到「${matched.trayName}」。核对好桌面后点「让它现在做」，结束后仍需确认本次是否放对。`
  }));
}

export function resetDeviceForNewTeach(state, robotId) {
  const session = state.sessions[robotId];
  if (!session || isDeviceBusy(session)) return state;

  return updateDevice(state, robotId, (prev) => ({
    ...prev,
    step: 'teach',
    selectedTray: null,
    practice: {
      status: 'idle',
      version: prev.practice.version + 1,
      trayId: null,
      stageIndex: 0
    },
    run: {
      status: 'idle',
      runId: null,
      trayId: null,
      stageIndex: 0,
      activeVersion: null,
      verifiedOutcome: null
    },
    lastNotice: null
  }));
}

export function readVerifiedSkillsFromStorage(storage) {
  if (!storage) return {};
  try {
    const raw = storage.getItem(VERIFIED_SKILLS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * Transactional per-robot skill write: reads latest storage first, merges ONLY
 * the updated skill for `robotId`, and reports whether persistence succeeded.
 */
export function persistVerifiedSkillTransaction(storage, robotId, nextSkill) {
  if (!getRobotById(robotId) || !nextSkill) {
    return { ok: false, skillsByRobot: {} };
  }
  if (!storage) {
    return { ok: false, skillsByRobot: null };
  }
  const latest = readVerifiedSkillsFromStorage(storage);
  const existingForRobot = Array.isArray(latest[robotId]) ? latest[robotId] : [];
  const mergedForRobot = [
    nextSkill,
    ...existingForRobot.filter((item) => item && item.id !== nextSkill.id)
  ];
  const nextAll = {
    ...latest,
    [robotId]: mergedForRobot
  };
  try {
    storage.setItem(VERIFIED_SKILLS_STORAGE_KEY, JSON.stringify(nextAll));
    return { ok: true, skillsByRobot: nextAll };
  } catch {
    return { ok: false, skillsByRobot: nextAll };
  }
}

export function syncVerifiedSkillsIntoState(state, skillsByRobot, unsavedEntries = []) {
  if (!skillsByRobot || typeof skillsByRobot !== 'object') return state;
  const nextSessions = { ...state.sessions };
  for (const robot of ROBOTS) {
    const current = nextSessions[robot.id];
    const incoming = Array.isArray(skillsByRobot[robot.id])
      ? skillsByRobot[robot.id]
      : current.verifiedSkills;
    const pendingForRobot = unsavedEntries
      .filter((entry) => entry && entry.robotId === robot.id && entry.skill)
      .map((entry) => entry.skill);
    const merged = [...incoming];
    for (const pending of pendingForRobot) {
      if (!merged.some((item) => item && item.id === pending.id)) {
        merged.unshift(pending);
      }
    }
    nextSessions[robot.id] = {
      ...current,
      verifiedSkills: merged
    };
  }
  return {
    ...state,
    sessions: nextSessions
  };
}

export function loadInitialPersistedAppState(globalObj = typeof window !== 'undefined' ? window : null) {
  const storage = getSafeLocalStorage(globalObj);
  const skillsByRobot = readVerifiedSkillsFromStorage(storage);
  return createInitialAppState(skillsByRobot);
}
