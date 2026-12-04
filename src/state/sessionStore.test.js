import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { FORBIDDEN_JARGON, ROBOTS, getRobotHomeGreeting } from '../data/demoData.js';
import { computeDeskPose } from '../components/DeskSceneVisual.jsx';
import {
  canAccessLearnStep,
  chooseTray,
  completePractice,
  confirmStoppedRun,
  confirmVerificationResult,
  createInitialAppState,
  finishLiveRun,
  goToStep,
  hasPendingVerification,
  isCurrentRunVerifiedCorrect,
  isPracticeValidForSelection,
  loadInitialPersistedAppState,
  persistVerifiedSkillTransaction,
  readVerifiedSkillsFromStorage,
  requestStopRun,
  reuseVerifiedSkill,
  selectActiveRobot,
  startLiveRun,
  startPractice,
  syncVerifiedSkillsIntoState
} from './sessionStore.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v))
  };
}

describe('SkillBox fused Demo state guards', () => {
  it('keeps Songling and Huichuan completely isolated', () => {
    let s = createInitialAppState();
    s = chooseTray(s, 'songling', 'visitor');
    s = startPractice(s, 'songling');
    const v = s.sessions.songling.practice.version;
    s = completePractice(s, 'songling', v);
    s = startLiveRun(s, 'songling', 1000);
    s = finishLiveRun(s, 'songling', s.sessions.songling.run.runId);
    s = confirmVerificationResult(s, 'songling', true, '10:00');

    expect(s.sessions.songling.verifiedSkills).toHaveLength(1);
    expect(s.sessions.songling.verifiedSkills[0].trayId).toBe('visitor');
    expect(s.sessions.huichuan.verifiedSkills).toHaveLength(0);
    expect(s.sessions.huichuan.selectedTray).toBeNull();
  });

  it('rejects unknown robot IDs instead of silently falling back', () => {
    const s0 = createInitialAppState();
    const s1 = selectActiveRobot(s0, 'unknown-bot');
    expect(s1.activeRobotId).toBe('songling');
    expect(s1.globalError).toContain('未找到对应设备');
  });

  it('blocks jumping to learn while practice is still idle, and invalidates practice when changing tray', () => {
    let s = createInitialAppState();
    s = chooseTray(s, 'songling', 'visitor');
    // Practice has not started yet -> cannot navigate directly to learn
    expect(canAccessLearnStep(s.sessions.songling)).toBe(false);
    expect(goToStep(s, 'songling', 'learn').sessions.songling.step).toBe('home');

    s = startPractice(s, 'songling');
    expect(canAccessLearnStep(s.sessions.songling)).toBe(true);
    const staleVersion = s.sessions.songling.practice.version;

    // User changes mind to colleague tray before practice finishes
    s = chooseTray(s, 'songling', 'colleague');
    expect(isPracticeValidForSelection(s.sessions.songling)).toBe(false);
    expect(canAccessLearnStep(s.sessions.songling)).toBe(false);

    // Late callback from visitor practice must NOT unlock live run
    const afterStale = completePractice(s, 'songling', staleVersion);
    expect(isPracticeValidForSelection(afterStale.sessions.songling)).toBe(false);
    expect(goToStep(afterStale, 'songling', 'use').sessions.songling.step).not.toBe('use');
  });

  it('prevents duplicate runs, locks robot switch while moving, and enforces honest stopping', () => {
    let s = createInitialAppState();
    s = chooseTray(s, 'huichuan', 'colleague');
    s = startPractice(s, 'huichuan');
    s = completePractice(s, 'huichuan', s.sessions.huichuan.practice.version);
    s = selectActiveRobot(s, 'huichuan');

    s = startLiveRun(s, 'huichuan', 2000);
    const firstRunId = s.sessions.huichuan.run.runId;
    expect(firstRunId).toBeTruthy();

    const sDup = startLiveRun(s, 'huichuan', 3000);
    expect(sDup.sessions.huichuan.run.runId).toBe(firstRunId);

    const sSwitch = selectActiveRobot(s, 'songling');
    expect(sSwitch.activeRobotId).toBe('huichuan');
    expect(sSwitch.globalError).toContain('正在模拟动作中');

    s = requestStopRun(s, 'huichuan');
    expect(s.sessions.huichuan.run.status).toBe('stopping');
    s = confirmStoppedRun(s, 'huichuan', firstRunId);
    expect(s.sessions.huichuan.run.status).toBe('stopped');
  });

  it('requires fresh per-run verification even when reusing a previously verified skill', () => {
    let s = createInitialAppState();
    s = chooseTray(s, 'songling', 'visitor');
    s = startPractice(s, 'songling');
    s = completePractice(s, 'songling', s.sessions.songling.practice.version);

    // First run -> verified correct
    s = startLiveRun(s, 'songling', 4000);
    s = finishLiveRun(s, 'songling', s.sessions.songling.run.runId);
    expect(isCurrentRunVerifiedCorrect(s.sessions.songling)).toBe(false);
    s = confirmVerificationResult(s, 'songling', true, '10:06');
    expect(isCurrentRunVerifiedCorrect(s.sessions.songling)).toBe(true);
    expect(s.sessions.songling.verifiedSkills).toHaveLength(1);

    // Second run via reuse -> must NOT skip verification when finished
    s = reuseVerifiedSkill(s, 'songling', 'visitor');
    s = startLiveRun(s, 'songling', 5000);
    s = finishLiveRun(s, 'songling', s.sessions.songling.run.runId);
    expect(s.sessions.songling.step).toBe('verify');
    expect(isCurrentRunVerifiedCorrect(s.sessions.songling)).toBe(false);

    // User can still mark the second run incorrect
    const sFail = confirmVerificationResult(s, 'songling', false, '10:08');
    expect(sFail.sessions.songling.step).toBe('teach');
  });

  it('persists verified skills transactionally per robot without cross-tab clobbering', () => {
    const sharedStorage = createMemoryStorage();

    // Tab A saves a verified skill for songling
    persistVerifiedSkillTransaction(sharedStorage, 'songling', {
      id: 'water-visitor',
      trayId: 'visitor',
      trayName: '访客盘',
      summary: '把水瓶立着放进「访客盘」',
      verifiedAt: '10:10'
    });

    // Tab B (opened earlier with stale state) switches to huichuan & saves a skill for huichuan
    let tabBState = createInitialAppState();
    tabBState = selectActiveRobot(tabBState, 'huichuan');
    const persistRes = persistVerifiedSkillTransaction(sharedStorage, 'huichuan', {
      id: 'water-colleague',
      trayId: 'colleague',
      trayName: '同事盘',
      summary: '把水瓶立着放进「同事盘」',
      verifiedAt: '10:12'
    });
    expect(persistRes.ok).toBe(true);

    const latest = readVerifiedSkillsFromStorage(sharedStorage);
    expect(latest.songling).toHaveLength(1);
    expect(latest.huichuan).toHaveLength(1);

    tabBState = syncVerifiedSkillsIntoState(tabBState, persistRes.skillsByRobot);
    expect(tabBState.sessions.songling.verifiedSkills[0].trayId).toBe('visitor');
    expect(tabBState.sessions.huichuan.verifiedSkills[0].trayId).toBe('colleague');
  });

  it('keeps pending verification accessible via use navigation and blocks overwriting unverified runs', () => {
    let s = createInitialAppState();
    s = chooseTray(s, 'songling', 'visitor');
    s = startPractice(s, 'songling');
    s = completePractice(s, 'songling', s.sessions.songling.practice.version);
    s = startLiveRun(s, 'songling', 6000);
    const pendingRunId = s.sessions.songling.run.runId;
    s = finishLiveRun(s, 'songling', pendingRunId);

    expect(hasPendingVerification(s.sessions.songling)).toBe(true);
    // Navigating to 'use' while pending verification must stay on / return to 'verify'
    s = goToStep(s, 'songling', 'use');
    expect(s.sessions.songling.step).toBe('verify');

    // Navigating to home and clicking 'use' returns straight to 'verify'
    s = goToStep(s, 'songling', 'home');
    expect(s.sessions.songling.step).toBe('home');
    s = goToStep(s, 'songling', 'use');
    expect(s.sessions.songling.step).toBe('verify');

    // Starting a new run must not overwrite an unverified finished run
    const attempted = startLiveRun(s, 'songling', 7000);
    expect(attempted.sessions.songling.run.runId).toBe(pendingRunId);
    expect(attempted.sessions.songling.run.status).toBe('finished');
  });

  it('handles blocked localStorage gracefully without crashing startup or masking write failure', () => {
    const blockedGlobal = {
      get localStorage() {
        throw new Error('SecurityError: storage denied');
      }
    };
    const booted = loadInitialPersistedAppState(blockedGlobal);
    expect(booted.activeRobotId).toBe('songling');
    expect(booted.sessions.songling.verifiedSkills).toEqual([]);

    const throwingStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      }
    };
    const res = persistVerifiedSkillTransaction(throwingStorage, 'songling', {
      id: 'water-visitor',
      trayId: 'visitor',
      trayName: '访客盘',
      summary: '把水瓶立着放进「访客盘」',
      verifiedAt: '10:20'
    });
    expect(res.ok).toBe(false);
  });

  it('keeps home greeting consistent with verified skills', () => {
    const robot = ROBOTS[0];
    let s = createInitialAppState();
    expect(getRobotHomeGreeting(robot, s.sessions.songling)).toContain('还不会');

    s = chooseTray(s, 'songling', 'visitor');
    s = startPractice(s, 'songling');
    s = completePractice(s, 'songling', s.sessions.songling.practice.version);
    s = startLiveRun(s, 'songling', 8000);
    s = finishLiveRun(s, 'songling', s.sessions.songling.run.runId);
    s = confirmVerificationResult(s, 'songling', true, '10:25');

    const updatedGreeting = getRobotHomeGreeting(robot, s.sessions.songling);
    expect(updatedGreeting).toContain('访客盘');
    expect(updatedGreeting).not.toContain('还不会');
  });

  it('animates the bottle and arm across all 3 frames in teach pick mode and stays resting at -1', () => {
    const rest = computeDeskPose({ mode: 'live', selectedTray: 'visitor', activeFrameIndex: -1 });
    expect(rest.bottlePos).toEqual({ x: 320, y: 292 });
    expect(rest.gripperClosed).toBe(false);
    expect(rest.armTip.y).toBeLessThan(140);

    const f0 = computeDeskPose({ mode: 'pick', selectedTray: 'colleague', activeFrameIndex: 0 });
    const f1 = computeDeskPose({ mode: 'pick', selectedTray: 'colleague', activeFrameIndex: 1 });
    const f2 = computeDeskPose({ mode: 'pick', selectedTray: 'colleague', activeFrameIndex: 2 });

    expect(f0.bottlePos).not.toEqual(f1.bottlePos);
    expect(f1.bottlePos).not.toEqual(f2.bottlePos);
    expect(f2.bottlePos).toEqual({ x: 482, y: 214 });
    expect(f0.gripperClosed).toBe(true);
    expect(f2.gripperClosed).toBe(false);
  });

  it('preserves earlier unsaved skills for the same robot when a later skill persists', () => {
    let s = createInitialAppState();
    const unsavedVisitor = {
      id: 'water-visitor',
      trayId: 'visitor',
      trayName: '访客盘',
      summary: '把水瓶立着放进「访客盘」',
      verifiedAt: '10:30'
    };
    const savedColleague = {
      id: 'water-colleague',
      trayId: 'colleague',
      trayName: '同事盘',
      summary: '把水瓶立着放进「同事盘」',
      verifiedAt: '10:32'
    };

    // Syncing storage that only contains colleague must still keep unsaved visitor
    s = syncVerifiedSkillsIntoState(
      s,
      { songling: [savedColleague], huichuan: [] },
      [{ robotId: 'songling', skill: unsavedVisitor }]
    );
    expect(s.sessions.songling.verifiedSkills.map((i) => i.trayId)).toEqual([
      'visitor',
      'colleague'
    ]);
  });

  it('contains zero forbidden jargon and no misleading real-device receipt claims in simulation mode', () => {
    const uiFiles = [
      'src/App.jsx',
      'src/components/Navbar.jsx',
      'src/components/DeskSceneVisual.jsx',
      'src/components/SkillPocketDrawer.jsx',
      'src/data/demoData.js'
    ];
    const misleadingClaims = ['设备已回报动作结束', '已确认停止', '现场状态 · 眼前真机'];

    for (const rel of uiFiles) {
      let content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
      if (rel === 'src/data/demoData.js') {
        content = content.replace(/export const FORBIDDEN_JARGON = \[[\s\S]*?\];/, '');
      }
      for (const word of FORBIDDEN_JARGON) {
        expect(content, `Found forbidden jargon "${word}" in ${rel}`).not.toContain(word);
      }
      for (const claim of misleadingClaims) {
        expect(content, `Found misleading receipt claim "${claim}" in ${rel}`).not.toContain(claim);
      }
    }
  });
});
