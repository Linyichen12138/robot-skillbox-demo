import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { FORBIDDEN_JARGON } from '../data/tasks.js';
import { computeStageOverlay } from '../components/CenterVisualStage.jsx';
import {
  LEGACY_STORAGE_KEY_V2,
  applyTraySelection,
  confirmRunVerification,
  confirmStoppedSimulatedRun,
  createInitialPlatformState,
  finishSimulatedRun,
  finishTaskPractice,
  hasPendingVerification,
  launchTaskFromPocket,
  loadInitialPlatformState,
  persistRobotSkill,
  proceedToReadyToRun,
  readRobotSkillsFromStorage,
  requestStopSimulatedRun,
  selectRobot,
  startNewConversation,
  startSimulatedRun,
  startTaskPractice,
  submitChatMessage,
  syncRobotSkillsIntoState
} from './platformStore.js';

function createMemoryStorage(seed = {}) {
  const map = new Map(Object.entries(seed));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v))
  };
}

function collectSourceFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(full));
    } else if (/\.(js|jsx)$/.test(entry.name) && !entry.name.endsWith('.test.js')) {
      results.push(full);
    }
  }
  return results;
}

describe('SkillBox general chat platform guards', () => {
  it('supports Path A (built-in greeting without tray) and keeps Songling & Huichuan isolated', () => {
    let s = createInitialPlatformState();
    s = submitChatMessage(s, 'songling', '跟大家打个招呼');

    const songlingTask = s.workspaces.songling.activeTask;
    expect(songlingTask.taskId).toBe('greet');
    expect(songlingTask.stage).toBe('ready_to_run');
    expect(songlingTask.targetTray).toBeNull();
    expect(songlingTask.origin).toBe('builtin');

    // Run and verify
    s = startSimulatedRun(s, 'songling', 1000);
    s = finishSimulatedRun(s, 'songling', s.workspaces.songling.activeTask.runId);
    expect(hasPendingVerification(s.workspaces.songling)).toBe(true);

    const res = confirmRunVerification(s, 'songling', true, '10:00');
    s = res.state;
    expect(res.verifiedSkill).toBeNull(); // builtin gesture does not fabricate water skill
    expect(s.workspaces.songling.activeTask.stage).toBe('verified_done');

    // Switching to Huichuan keeps separate empty conversation & its own builtin task
    s = selectRobot(s, 'huichuan');
    expect(s.workspaces.huichuan.messages).toHaveLength(0);
    s = submitChatMessage(s, 'huichuan', '向大家点点头');
    expect(s.workspaces.huichuan.activeTask.taskId).toBe('nod');
    expect(s.workspaces.huichuan.activeTask.stage).toBe('ready_to_run');
  });

  it('supports Path B (teach water, mid-flow chat correction, late callback rejection, and rephrased reuse)', () => {
    let s = createInitialPlatformState();

    // 1. Ambiguous delivery request asks for tray (never auto-selected)
    s = submitChatMessage(s, 'songling', '把这瓶水送过去');
    expect(s.workspaces.songling.activeTask.taskId).toBe('deliver-water');
    expect(s.workspaces.songling.activeTask.stage).toBe('need_tray');
    expect(s.workspaces.songling.activeTask.targetTray).toBeNull();

    // 2. Specify tray in natural text -> ready_to_practice -> practicing
    s = submitChatMessage(s, 'songling', '放右边方盘');
    expect(s.workspaces.songling.activeTask.targetTray).toBe('colleague');
    expect(s.workspaces.songling.activeTask.stage).toBe('ready_to_practice');

    s = startTaskPractice(s, 'songling');
    const staleVersion = s.workspaces.songling.activeTask.requirementVersion;
    expect(s.workspaces.songling.activeTask.stage).toBe('practicing');

    // 3. Mid-practice user corrects via text -> invalidates old practice & drops late callback
    s = submitChatMessage(s, 'songling', '换成左边圆盘');
    expect(s.workspaces.songling.activeTask.targetTray).toBe('visitor');
    expect(s.workspaces.songling.activeTask.stage).toBe('ready_to_practice');

    const afterStale = finishTaskPractice(s, 'songling', staleVersion);
    expect(afterStale.workspaces.songling.activeTask.stage).toBe('ready_to_practice');

    // 4. Complete new practice -> ready_to_run -> run -> verify -> saved with source='demo'
    s = startTaskPractice(s, 'songling');
    s = finishTaskPractice(s, 'songling', s.workspaces.songling.activeTask.requirementVersion);
    expect(s.workspaces.songling.activeTask.stage).toBe('practice_ready');

    s = proceedToReadyToRun(s, 'songling');
    s = startSimulatedRun(s, 'songling', 2000);
    s = finishSimulatedRun(s, 'songling', s.workspaces.songling.activeTask.runId);
    const confirmed = confirmRunVerification(s, 'songling', true, '10:05');
    s = confirmed.state;
    expect(confirmed.verifiedSkill?.id).toBe('water-visitor');
    expect(confirmed.verifiedSkill?.source).toBe('demo');
    expect(s.workspaces.songling.verifiedSkills).toHaveLength(1);

    // 5. Rephrased follow-up ("再给客人送瓶水") goes straight to Path A reuse
    s = submitChatMessage(s, 'songling', '再给客人送瓶水');
    expect(s.workspaces.songling.activeTask.stage).toBe('ready_to_run');
    expect(s.workspaces.songling.activeTask.origin).toBe('reused_verified');

    // 6. Second execution still requires fresh verification
    s = startSimulatedRun(s, 'songling', 3000);
    s = finishSimulatedRun(s, 'songling', s.workspaces.songling.activeTask.runId);
    expect(hasPendingVerification(s.workspaces.songling)).toBe(true);
  });

  it('distinguishes pick-up-only from full delivery and honestly refuses unsupported unfamiliar tasks', () => {
    let s = createInitialPlatformState();

    s = submitChatMessage(s, 'songling', '拿起水瓶');
    expect(s.workspaces.songling.activeTask.stage).toBe('clarify_scope');
    expect(s.workspaces.songling.activeTask.targetTray).toBeNull();

    s = submitChatMessage(s, 'songling', '帮我整理一下会议室椅子');
    expect(s.workspaces.songling.activeTask.taskId).toBe('unsupported');
    expect(s.workspaces.songling.activeTask.stage).toBe('unsupported');
    expect(s.workspaces.songling.activeTask.runId).toBeNull();

    // Unfamiliar task mentioning a tray name or non-delivery water ("给绿植浇水") must NOT be hijacked into deliver-water
    s = submitChatMessage(s, 'songling', '把咖啡送到同事盘');
    expect(s.workspaces.songling.activeTask.taskId).toBe('unsupported');
    expect(s.workspaces.songling.activeTask.stage).toBe('unsupported');

    s = submitChatMessage(s, 'songling', '给绿植浇水');
    expect(s.workspaces.songling.activeTask.taskId).toBe('unsupported');
    expect(s.workspaces.songling.activeTask.stage).toBe('unsupported');
  });

  it('handles negated tray exclusion, preserves practice on same-tray click, reuses second verified tray after completion, and keeps builtin status copy accurate', () => {
    let s = createInitialPlatformState();

    // 1. Built-in gesture status replies must not leak water bottle / pocket wording
    s = submitChatMessage(s, 'songling', '跟大家打个招呼');
    s = startSimulatedRun(s, 'songling', 9000);
    const greetRunId = s.workspaces.songling.activeTask.runId;
    s = requestStopSimulatedRun(s, 'songling');
    s = confirmStoppedSimulatedRun(s, 'songling', greetRunId);
    s = submitChatMessage(s, 'songling', '现在到哪一步了？');
    const stoppedStatusText = s.workspaces.songling.messages.at(-1).text;
    expect(stoppedStatusText).not.toContain('水瓶');

    s = startSimulatedRun(s, 'songling', 9100);
    s = finishSimulatedRun(s, 'songling', s.workspaces.songling.activeTask.runId);
    s = confirmRunVerification(s, 'songling', true, '10:40').state;
    s = submitChatMessage(s, 'songling', '现在到哪一步了？');
    const doneStatusText = s.workspaces.songling.messages.at(-1).text;
    expect(doneStatusText).not.toContain('本领口袋');

    // 2. Teach colleague tray -> negation "不要放访客盘" must keep colleague practice intact
    s = submitChatMessage(s, 'songling', '把水送到同事盘');
    s = startTaskPractice(s, 'songling');
    s = finishTaskPractice(s, 'songling', s.workspaces.songling.activeTask.requirementVersion);
    const readyVersion = s.workspaces.songling.activeTask.requirementVersion;

    s = submitChatMessage(s, 'songling', '不要放访客盘');
    expect(s.workspaces.songling.activeTask.targetTray).toBe('colleague');
    expect(s.workspaces.songling.activeTask.stage).toBe('practice_ready');
    expect(s.workspaces.songling.activeTask.requirementVersion).toBe(readyVersion);

    // 3. Clicking the already-selected colleague tray again must NOT wipe finished practice
    const afterSameClick = applyTraySelection(s, 'songling', 'colleague');
    expect(afterSameClick.workspaces.songling.activeTask.stage).toBe('practice_ready');
    expect(afterSameClick.workspaces.songling.activeTask.requirementVersion).toBe(readyVersion);

    // 4. Complete colleague & visitor skills, then after finishing visitor ask for colleague -> direct reuse!
    s = proceedToReadyToRun(s, 'songling');
    s = startSimulatedRun(s, 'songling', 9200);
    s = finishSimulatedRun(s, 'songling', s.workspaces.songling.activeTask.runId);
    s = confirmRunVerification(s, 'songling', true, '10:41').state;

    s = submitChatMessage(s, 'songling', '把水送到访客盘');
    s = startTaskPractice(s, 'songling');
    s = finishTaskPractice(s, 'songling', s.workspaces.songling.activeTask.requirementVersion);
    s = proceedToReadyToRun(s, 'songling');
    s = startSimulatedRun(s, 'songling', 9300);
    s = finishSimulatedRun(s, 'songling', s.workspaces.songling.activeTask.runId);
    s = confirmRunVerification(s, 'songling', true, '10:42').state;

    // Now in the SAME conversation right after visitor verified_done, ask for colleague -> must reuse directly!
    s = submitChatMessage(s, 'songling', '再给同事送瓶水');
    expect(s.workspaces.songling.activeTask.targetTray).toBe('colleague');
    expect(s.workspaces.songling.activeTask.stage).toBe('ready_to_run');
    expect(s.workspaces.songling.activeTask.origin).toBe('reused_verified');

    // 5. While on ready_to_run for colleague, switching to already-verified visitor via button must say "现在做一次", NOT "照这样练"
    s = applyTraySelection(s, 'songling', 'visitor');
    expect(s.workspaces.songling.activeTask.stage).toBe('ready_to_run');
    expect(s.workspaces.songling.messages.at(-1).text).toContain('现在做一次');
    expect(s.workspaces.songling.messages.at(-1).text).not.toContain('照这样练');

    // 6. Negated built-in gestures ("不要挥手，先待命" / "别点头") must stay standby and NOT create a gesture task
    let sNeg = createInitialPlatformState();
    sNeg = submitChatMessage(sNeg, 'songling', '不要挥手，先待命');
    expect(sNeg.workspaces.songling.activeTask).toBeNull();
    expect(sNeg.workspaces.songling.messages.at(-1).text).toContain('保持待命');

    sNeg = submitChatMessage(sNeg, 'huichuan', '别点头');
    expect(sNeg.workspaces.huichuan.activeTask).toBeNull();
  });

  it('protects pending verification across ALL entry points and enforces honest stop flow', () => {
    let s = createInitialPlatformState();
    s = submitChatMessage(s, 'songling', '跟大家打个招呼');
    s = startSimulatedRun(s, 'songling', 4000);
    const runId = s.workspaces.songling.activeTask.runId;

    // Duplicate start ignored & robot switch blocked while running
    expect(startSimulatedRun(s, 'songling', 4500).workspaces.songling.activeTask.runId).toBe(runId);
    expect(selectRobot(s, 'huichuan').activeRobotId).toBe('songling');

    // Honest stop sequence: running -> stopping -> stopped
    let stopped = requestStopSimulatedRun(s, 'songling');
    expect(stopped.workspaces.songling.activeTask.stage).toBe('stopping');
    stopped = confirmStoppedSimulatedRun(stopped, 'songling', runId);
    expect(stopped.workspaces.songling.activeTask.stage).toBe('stopped');

    // Now finish run to enter pending verification
    s = finishSimulatedRun(s, 'songling', runId);
    expect(hasPendingVerification(s.workspaces.songling)).toBe(true);

    // Every mutation entry point must preserve awaiting_verify until user confirms
    const afterChat = submitChatMessage(s, 'songling', '把这瓶水送过去');
    expect(afterChat.workspaces.songling.activeTask.stage).toBe('awaiting_verify');

    const afterTray = applyTraySelection(s, 'songling', 'visitor');
    expect(afterTray.workspaces.songling.activeTask.stage).toBe('awaiting_verify');

    const afterNew = startNewConversation(s, 'songling');
    expect(afterNew.workspaces.songling.activeTask.stage).toBe('awaiting_verify');

    const afterPocket = launchTaskFromPocket(s, 'songling', { taskId: 'greet' });
    expect(afterPocket.workspaces.songling.activeTask.stage).toBe('awaiting_verify');

    const afterRestart = startSimulatedRun(s, 'songling', 5000);
    expect(afterRestart.workspaces.songling.activeTask.runId).toBe(runId);
  });

  it('migrates legacy v2 skills safely with demo source, isolates per-robot storage, and handles blocked storage', () => {
    const legacyStorage = createMemoryStorage({
      [LEGACY_STORAGE_KEY_V2]: JSON.stringify({
        songling: [{ id: 'water-visitor', trayId: 'visitor', verifiedAt: '09:30' }],
        huichuan: [{ id: 'invalid-garbage-id' }]
      })
    });

    const migratedSongling = readRobotSkillsFromStorage(legacyStorage, 'songling');
    const migratedHuichuan = readRobotSkillsFromStorage(legacyStorage, 'huichuan');
    expect(migratedSongling).toHaveLength(1);
    expect(migratedSongling[0].source).toBe('demo');
    expect(migratedHuichuan).toHaveLength(0);

    // Persist writes cleanly back to v2 key (preserving rollback compatibility + trayName) without losing other robot
    const pRes = persistRobotSkill(legacyStorage, 'huichuan', {
      id: 'water-colleague',
      verifiedAt: '10:20'
    });
    expect(pRes.ok).toBe(true);
    const rawV2After = JSON.parse(legacyStorage.getItem(LEGACY_STORAGE_KEY_V2));
    expect(rawV2After.huichuan[0].trayName).toBe('同事盘');
    expect(rawV2After.songling[0].trayId).toBe('visitor');
    expect(readRobotSkillsFromStorage(legacyStorage, 'huichuan')[0].trayId).toBe('colleague');
    expect(readRobotSkillsFromStorage(legacyStorage, 'songling')[0].trayId).toBe('visitor');

    // Blocked localStorage never crashes startup
    const blockedGlobal = {
      get localStorage() {
        throw new Error('SecurityError');
      }
    };
    const booted = loadInitialPlatformState(blockedGlobal);
    expect(booted.activeRobotId).toBe('songling');

    // Syncing storage preserves unsaved in-memory skills
    const synced = syncRobotSkillsIntoState(
      booted,
      'songling',
      [],
      [
        {
          robotId: 'songling',
          skill: { id: 'water-visitor', taskId: 'deliver-water', trayId: 'visitor', label: '送水到「访客盘」', summary: '', verifiedAt: '刚刚', source: 'demo' }
        }
      ]
    );
    expect(synced.workspaces.songling.verifiedSkills).toHaveLength(1);
  });

  it('selects real photographic stage assets per task and keeps pre-start step resting at -1', () => {
    const standby = computeStageOverlay({ task: null, demoFrameIndex: 0, practiceFrameIndex: 2 });
    expect(standby.imageSrc).toBe('./images/stage-standby.jpg');
    expect(standby.activeStepIndex).toBe(-1);

    const wave = computeStageOverlay({
      task: { taskId: 'greet', stage: 'ready_to_run', targetTray: null, runStageIndex: 0 },
      demoFrameIndex: 0,
      practiceFrameIndex: 2
    });
    expect(wave.imageSrc).toBe('./images/stage-wave-robot.jpg');
    expect(wave.isWaterInteractive).toBe(false);
    expect(wave.activeStepIndex).toBe(-1);

    // Huichuan nod must NOT reuse Songling's wave photo
    const nod = computeStageOverlay({
      task: { taskId: 'nod', stage: 'ready_to_run', targetTray: null, runStageIndex: 0 },
      demoFrameIndex: 0,
      practiceFrameIndex: 2
    });
    expect(nod.imageSrc).toBe('./images/stage-standby.jpg');
    expect(nod.imageSrc).not.toBe(wave.imageSrc);

    const waterReady = computeStageOverlay({
      task: { taskId: 'deliver-water', stage: 'ready_to_run', targetTray: 'colleague', runStageIndex: 0 },
      demoFrameIndex: 1,
      practiceFrameIndex: 2
    });
    expect(waterReady.imageSrc).toBe('./images/stage-water-desk.jpg');
    expect(waterReady.activeStepIndex).toBe(-1);
    expect(waterReady.bottleMarker).toBeNull();

    // Pick -> Move -> Placed must dynamically move bottleMarker from start to target tray
    const waterPick = computeStageOverlay({
      task: { taskId: 'deliver-water', stage: 'practice_ready', targetTray: 'colleague', runStageIndex: 0 },
      demoFrameIndex: 0,
      practiceFrameIndex: 0
    });
    const waterMove = computeStageOverlay({
      task: { taskId: 'deliver-water', stage: 'practice_ready', targetTray: 'colleague', runStageIndex: 0 },
      demoFrameIndex: 0,
      practiceFrameIndex: 1
    });
    const waterPlaced = computeStageOverlay({
      task: { taskId: 'deliver-water', stage: 'awaiting_verify', targetTray: 'colleague', runStageIndex: 3 },
      demoFrameIndex: 0,
      practiceFrameIndex: 2
    });
    expect(waterPick.bottleMarker.state).toBe('gripping');
    expect(waterMove.bottleMarker.state).toBe('moving');
    expect(waterPlaced.bottleMarker.state).toBe('placed');
    expect(waterPlaced.bottleMarker.x).toBe(795);
    expect(waterPick.bottleMarker.x).not.toBe(waterPlaced.bottleMarker.x);
  });

  it('contains zero forbidden engineering jargon or misleading real-device receipt claims across ALL src files', () => {
    const srcRoot = path.resolve(process.cwd(), 'src');
    const files = collectSourceFiles(srcRoot);
    expect(files.length).toBeGreaterThanOrEqual(7);

    const misleadingClaims = ['设备已回报动作结束', '已确认停止', '现场状态 · 眼前真机'];

    for (const filePath of files) {
      let content = fs.readFileSync(filePath, 'utf8');
      if (filePath.endsWith(path.join('data', 'tasks.js'))) {
        content = content.replace(/export const FORBIDDEN_JARGON = \[[\s\S]*?\];/, '');
      }
      for (const word of FORBIDDEN_JARGON) {
        expect(content, `Found forbidden jargon "${word}" in ${filePath}`).not.toContain(word);
      }
      for (const claim of misleadingClaims) {
        expect(content, `Found misleading claim "${claim}" in ${filePath}`).not.toContain(claim);
      }
    }
  });
});
