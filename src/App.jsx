import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, OctagonX, Sparkles, User } from 'lucide-react';
import Navbar from './components/Navbar.jsx';
import CenterVisualStage from './components/CenterVisualStage.jsx';
import RightProjectPanel from './components/RightProjectPanel.jsx';
import { ROBOTS, WATER_DEMO_FRAMES, getRobotById } from './data/tasks.js';
import {
  LEGACY_STORAGE_KEY_V2,
  STORAGE_KEY_PREFIX_V3,
  advanceSimulatedRun,
  advanceTaskPractice,
  applyTraySelection,
  confirmRunVerification,
  confirmStoppedSimulatedRun,
  finishSimulatedRun,
  finishTaskPractice,
  getSafeLocalStorage,
  hasPendingVerification,
  isWorkspaceBusy,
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
} from './state/platformStore.js';

function MiniBrandAvatar() {
  return (
    <span className="w-6 h-6 rounded-lg bg-white/[0.08] border border-white/10 flex items-center justify-center shrink-0 mt-0.5">
      <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" className="text-white">
        <rect x="2" y="2" width="8.5" height="8.5" rx="2" />
        <rect x="13.5" y="2" width="8.5" height="8.5" rx="2" />
        <rect x="2" y="13.5" width="8.5" height="8.5" rx="2" />
        <rect x="13.5" y="13.5" width="8.5" height="8.5" rx="2" />
      </svg>
    </span>
  );
}

export default function App() {
  const [platformState, setPlatformState] = useState(() => loadInitialPlatformState());
  const [draftsByRobot, setDraftsByRobot] = useState({});
  const [unsavedSkillsMap, setUnsavedSkillsMap] = useState({});
  const unsavedSkillsRef = useRef(unsavedSkillsMap);
  unsavedSkillsRef.current = unsavedSkillsMap;

  const [demoFrameIndex, setDemoFrameIndex] = useState(0);
  const [isDemoPlaying, setIsDemoPlaying] = useState(true);
  const [practiceFrameIndex, setPracticeFrameIndex] = useState(2);

  const chatEndRef = useRef(null);

  const activeRobot = getRobotById(platformState.activeRobotId) || ROBOTS[0];
  const workspace = platformState.workspaces[activeRobot.id];
  const activeTask = workspace.activeTask;
  const busy = isWorkspaceBusy(workspace);
  const pendingVerify = hasPendingVerification(workspace);
  const currentDraft = draftsByRobot[activeRobot.id] || '';

  const setCurrentDraft = (val) => {
    setDraftsByRobot((prev) => ({ ...prev, [activeRobot.id]: val }));
  };

  // Cross-tab storage sync (supports single-write v2 key & any legacy v3 key)
  useEffect(() => {
    const handleStorage = (event) => {
      const storage = getSafeLocalStorage();
      if (!storage) return;
      if (event.key === LEGACY_STORAGE_KEY_V2) {
        for (const robot of ROBOTS) {
          const latest = readRobotSkillsFromStorage(storage, robot.id);
          setPlatformState((prev) =>
            syncRobotSkillsIntoState(
              prev,
              robot.id,
              latest,
              Object.values(unsavedSkillsRef.current)
            )
          );
        }
        return;
      }
      if (!event.key || !event.key.startsWith(STORAGE_KEY_PREFIX_V3)) return;
      const changedRobotId = event.key.slice(STORAGE_KEY_PREFIX_V3.length);
      if (!getRobotById(changedRobotId)) return;
      const latest = readRobotSkillsFromStorage(storage, changedRobotId);
      setPlatformState((prev) =>
        syncRobotSkillsIntoState(
          prev,
          changedRobotId,
          latest,
          Object.values(unsavedSkillsRef.current)
        )
      );
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Auto-scroll compact dialogue container
  useEffect(() => {
    if (workspace.messages.length > 0 && chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [workspace.messages.length]);

  // Demo frame cycle while teaching water delivery
  useEffect(() => {
    const shouldCycle =
      activeTask &&
      activeTask.taskId === 'deliver-water' &&
      (activeTask.stage === 'clarify_scope' ||
        activeTask.stage === 'need_tray' ||
        activeTask.stage === 'ready_to_practice') &&
      isDemoPlaying;
    if (!shouldCycle) return;
    const id = window.setInterval(() => {
      setDemoFrameIndex((prev) => (prev + 1) % WATER_DEMO_FRAMES.length);
    }, 1800);
    return () => window.clearInterval(id);
  }, [activeTask, isDemoPlaying]);

  // Simulated practice runner (version-guarded; resumes from current stageIndex if robot switched)
  useEffect(() => {
    if (!activeTask || activeTask.stage !== 'practicing') return;
    const robotId = activeRobot.id;
    const version = activeTask.requirementVersion;
    const startStage = activeTask.practiceStageIndex || 0;
    const timers = [];

    if (startStage < 1) {
      timers.push(
        window.setTimeout(() => {
          setPlatformState((prev) => advanceTaskPractice(prev, robotId, version, 1));
          setPracticeFrameIndex(1);
        }, 900)
      );
    }

    if (startStage < 2) {
      timers.push(
        window.setTimeout(() => {
          setPlatformState((prev) => advanceTaskPractice(prev, robotId, version, 2));
          setPracticeFrameIndex(2);
        }, startStage === 0 ? 1850 : 950)
      );
    }

    timers.push(
      window.setTimeout(() => {
        setPlatformState((prev) => finishTaskPractice(prev, robotId, version));
        setPracticeFrameIndex(2);
      }, startStage === 0 ? 2700 : startStage === 1 ? 1800 : 850)
    );

    return () => {
      for (const id of timers) window.clearTimeout(id);
    };
  }, [activeRobot.id, activeTask?.stage, activeTask?.requirementVersion]);

  // Simulated live run runner (runId-guarded)
  useEffect(() => {
    if (!activeTask || activeTask.stage !== 'running' || !activeTask.runId) return;
    const robotId = activeRobot.id;
    const runId = activeTask.runId;
    const isWater = activeTask.taskId === 'deliver-water';

    const t1 = window.setTimeout(() => {
      setPlatformState((prev) => advanceSimulatedRun(prev, robotId, runId, 1));
    }, 950);

    const t2 = window.setTimeout(() => {
      setPlatformState((prev) => advanceSimulatedRun(prev, robotId, runId, 2));
    }, 2050);

    const t3 = isWater
      ? window.setTimeout(() => {
          setPlatformState((prev) => advanceSimulatedRun(prev, robotId, runId, 3));
        }, 3150)
      : null;

    const tDone = window.setTimeout(
      () => {
        setPlatformState((prev) => finishSimulatedRun(prev, robotId, runId));
      },
      isWater ? 4150 : 3000
    );

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      if (t3) window.clearTimeout(t3);
      window.clearTimeout(tDone);
    };
  }, [activeRobot.id, activeTask?.stage, activeTask?.runId, activeTask?.taskId]);

  // Honest simulated stop transition
  useEffect(() => {
    if (!activeTask || activeTask.stage !== 'stopping' || !activeTask.runId) return;
    const robotId = activeRobot.id;
    const runId = activeTask.runId;
    const t = window.setTimeout(() => {
      setPlatformState((prev) => confirmStoppedSimulatedRun(prev, robotId, runId));
    }, 700);
    return () => window.clearTimeout(t);
  }, [activeRobot.id, activeTask?.stage, activeTask?.runId]);

  const handleSendText = (textToSend) => {
    const clean = String(textToSend ?? currentDraft).trim();
    if (!clean) return;
    setPlatformState((prev) => submitChatMessage(prev, activeRobot.id, clean));
    setCurrentDraft('');
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    handleSendText(currentDraft);
  };

  const handleNewConversation = () => {
    const next = startNewConversation(platformState, activeRobot.id);
    setPlatformState(next);
    if (
      next.workspaces[activeRobot.id].messages.length === 0 &&
      !next.workspaces[activeRobot.id].activeTask
    ) {
      setCurrentDraft('');
    }
  };

  const handleVerifyRun = (isCorrect) => {
    const timeLabel = new Date().toLocaleTimeString('zh-CN', {
      hour: '2-digit',
      minute: '2-digit'
    });
    const { state: nextState, verifiedSkill } = confirmRunVerification(
      platformState,
      activeRobot.id,
      isCorrect,
      timeLabel
    );

    if (verifiedSkill) {
      const entryKey = `${activeRobot.id}:${verifiedSkill.id}`;
      const res = persistRobotSkill(getSafeLocalStorage(), activeRobot.id, verifiedSkill);
      const nextUnsaved = { ...unsavedSkillsRef.current };
      if (res.ok) {
        delete nextUnsaved[entryKey];
        setUnsavedSkillsMap(nextUnsaved);
        setPlatformState(
          syncRobotSkillsIntoState(
            nextState,
            activeRobot.id,
            res.skills,
            Object.values(nextUnsaved)
          )
        );
        return;
      }
      nextUnsaved[entryKey] = { robotId: activeRobot.id, skill: verifiedSkill };
      setUnsavedSkillsMap(nextUnsaved);
    }
    setPlatformState(nextState);
  };

  const handleRetryPersist = () => {
    const storage = getSafeLocalStorage();
    const nextUnsaved = { ...unsavedSkillsRef.current };
    let latestSkills = null;
    for (const [key, entry] of Object.entries(nextUnsaved)) {
      if (entry.robotId !== activeRobot.id) continue;
      const res = persistRobotSkill(storage, entry.robotId, entry.skill);
      if (res.ok) {
        delete nextUnsaved[key];
        latestSkills = res.skills;
      }
    }
    setUnsavedSkillsMap(nextUnsaved);
    if (latestSkills) {
      setPlatformState((prev) =>
        syncRobotSkillsIntoState(
          prev,
          activeRobot.id,
          latestSkills,
          Object.values(nextUnsaved)
        )
      );
    }
  };

  const quickChips = (() => {
    if (busy || pendingVerify) return [];
    if (!activeTask) {
      return [...activeRobot.starterPrompts.map((p) => p.text), '帮我整理会议室椅子'];
    }
    if (activeTask.taskId === 'deliver-water') {
      if (activeTask.stage === 'need_tray' || activeTask.stage === 'clarify_scope') {
        return ['放到左边圆形访客盘', '放到右边方形同事盘'];
      }
      if (
        activeTask.stage === 'ready_to_practice' ||
        activeTask.stage === 'practicing' ||
        activeTask.stage === 'practice_ready'
      ) {
        const other = activeTask.targetTray === 'visitor' ? '右边方盘' : '左边圆盘';
        return [`换成${other}`, '现在到哪一步了？'];
      }
      if (activeTask.stage === 'verified_done') {
        const trayWord = activeTask.targetTray === 'visitor' ? '客人' : '同事';
        return [`再给${trayWord}送瓶水`, activeRobot.starterPrompts[0].text];
      }
    }
    return [activeRobot.starterPrompts[0].text, '把这瓶水送过去', '帮我整理会议室椅子'];
  })();

  const activeRobotUnsavedCount = Object.values(unsavedSkillsMap).filter(
    (item) => item.robotId === activeRobot.id
  ).length;

  return (
    <div className="relative min-h-screen bg-[#090A0F] text-white font-sans antialiased overflow-x-hidden flex flex-col selection:bg-white/20 selection:text-white">
      {/* Subtle 48px Architectural Grid (8% opacity) */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <svg className="w-full h-full opacity-[0.07]" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern id="infiniteGrid48" width="48" height="48" patternUnits="userSpaceOnUse">
              <path d="M 48 0 L 0 0 0 48" fill="none" stroke="#94a3b8" strokeWidth="0.6" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#infiniteGrid48)" />
        </svg>
      </div>

      {/* Main Centered Container (Matched to Reference Image 1 Proportions) */}
      <div className="relative z-10 flex-1 flex flex-col gap-3.5 p-3 sm:p-4 max-w-[1440px] w-full mx-auto">
        <Navbar
          activeRobot={activeRobot}
          workspace={workspace}
          allWorkspaces={platformState.workspaces}
          onSelectRobot={(id) => setPlatformState((prev) => selectRobot(prev, id))}
          onNewConversation={handleNewConversation}
        />

        {/* Guard Notices */}
        <AnimatePresence>
          {(platformState.globalError || workspace.lastNotice) && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="px-4 py-2.5 rounded-xl bg-[#161923] border border-white/15 text-xs text-white/90"
            >
              {platformState.globalError || workspace.lastNotice}
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {activeRobotUnsavedCount > 0 && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="px-4 py-2.5 rounded-xl bg-[#161923] border border-white/15 text-xs text-white/75 flex flex-wrap items-center justify-between gap-2"
            >
              <span>
                当前浏览器限制了本地保存，{activeRobot.name}有 {activeRobotUnsavedCount}{' '}
                条学会记录仅本次页面有效。
              </span>
              <button
                type="button"
                onClick={handleRetryPersist}
                className="px-3 py-1 rounded-full bg-white text-gray-950 text-xs font-medium cursor-pointer"
              >
                重试保存
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 12-Column Primary Grid: 8 cols Visual Stage + Bottom Chat | 4 cols Controls & Projects */}
        <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
          {/* LEFT / CENTER 8 COLS */}
          <section
            aria-label="主画面演示与底部对话命令区"
            className="lg:col-span-8 flex flex-col gap-3.5"
          >
            <CenterVisualStage
              robot={activeRobot}
              workspace={workspace}
              demoFrameIndex={demoFrameIndex}
              practiceFrameIndex={practiceFrameIndex}
              onSelectTray={(trayId) =>
                setPlatformState((prev) => applyTraySelection(prev, activeRobot.id, trayId))
              }
            />

            {/* Bottom Dialogue & Command Box (Matched to Reference Image 1 Bottom-Left) */}
            <div className="rounded-2xl bg-[#12141C]/92 border border-white/[0.08] p-3 sm:p-3.5 flex flex-col gap-2.5 shadow-[0_18px_40px_-24px_rgba(0,0,0,0.85)]">
              {/* Compact Message Thread */}
              {workspace.messages.length > 0 && (
                <div className="space-y-2 max-h-[104px] overflow-y-auto pr-1">
                  {workspace.messages.map((msg) => (
                    <div key={msg.id} className="flex items-start gap-2.5">
                      {msg.role === 'user' ? (
                        <span className="w-6 h-6 rounded-full bg-white/[0.07] border border-white/10 flex items-center justify-center shrink-0 mt-0.5">
                          <User className="w-3.5 h-3.5 text-white/75" />
                        </span>
                      ) : (
                        <MiniBrandAvatar />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-[11px] text-white/45 mb-0.5">
                          <span className="font-medium text-white/75">
                            {msg.role === 'user' ? '我' : `${activeRobot.name} · AI 助手`}
                          </span>
                        </div>
                        <p className="text-xs sm:text-[13px] text-white/90 leading-relaxed">
                          {msg.text}
                        </p>
                      </div>
                    </div>
                  ))}
                  <div ref={chatEndRef} />
                </div>
              )}

              {/* Quick Suggestion Chips */}
              {quickChips.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {quickChips.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => handleSendText(chip)}
                      className="px-3 py-1 rounded-full bg-white/[0.04] border border-white/10 text-[11px] text-white/70 hover:bg-white/[0.1] hover:text-white transition-colors cursor-pointer"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              )}

              {/* Full-width Capsule Command Bar (Exact Match to Reference Image 1) */}
              <form
                onSubmit={handleFormSubmit}
                className="rounded-full bg-[#0A0B10] border border-white/12 focus-within:border-white/30 pl-4 pr-1.5 py-1.5 flex items-center gap-2.5"
              >
                <Sparkles className="w-4 h-4 text-white/55 shrink-0" aria-hidden="true" />
                <input
                  type="text"
                  value={currentDraft}
                  onChange={(e) => setCurrentDraft(e.target.value)}
                  placeholder={
                    pendingVerify
                      ? '请先在右侧任务控制区确认刚才是否做对…'
                      : `向 AI 发送指令…（例如：${activeRobot.starterPrompts[0].text}，或把矿泉水瓶放到右侧托盘）`
                  }
                  aria-label="向 AI 发送指令"
                  className="flex-1 bg-transparent text-xs sm:text-sm text-white placeholder:text-white/35 focus:outline-none py-1.5 min-w-0"
                />
                <button
                  type="submit"
                  disabled={!currentDraft.trim()}
                  aria-label="发送指令"
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white text-gray-950 flex items-center justify-center shrink-0 hover:bg-white/90 disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer"
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </div>
          </section>

          {/* RIGHT 4 COLS: CONTROLS & PROJECTS */}
          <div className="lg:col-span-4 pb-16 lg:pb-0">
            <RightProjectPanel
              robot={activeRobot}
              workspace={workspace}
              demoFrameIndex={demoFrameIndex}
              isDemoPlaying={isDemoPlaying}
              practiceFrameIndex={practiceFrameIndex}
              onToggleDemoPlay={() => setIsDemoPlaying((p) => !p)}
              onSelectDemoFrame={(idx) => {
                setIsDemoPlaying(false);
                setDemoFrameIndex(idx);
              }}
              onSelectPracticeFrame={setPracticeFrameIndex}
              onSelectTray={(trayId) =>
                setPlatformState((prev) => applyTraySelection(prev, activeRobot.id, trayId))
              }
              onStartPractice={() => {
                setPracticeFrameIndex(0);
                setPlatformState((prev) => startTaskPractice(prev, activeRobot.id));
              }}
              onProceedToRun={() =>
                setPlatformState((prev) => proceedToReadyToRun(prev, activeRobot.id))
              }
              onStartRun={() =>
                setPlatformState((prev) => startSimulatedRun(prev, activeRobot.id))
              }
              onStopRun={() =>
                setPlatformState((prev) => requestStopSimulatedRun(prev, activeRobot.id))
              }
              onVerifyRun={handleVerifyRun}
              onLaunchTask={(payload) =>
                setPlatformState((prev) =>
                  launchTaskFromPocket(prev, activeRobot.id, payload)
                )
              }
              onQuickPrompt={handleSendText}
            />
          </div>
        </main>
      </div>

      {/* Mobile Sticky Safety Stop Bar during Simulated Motion */}
      <AnimatePresence>
        {busy && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            className="lg:hidden fixed bottom-4 inset-x-4 z-[65] rounded-2xl bg-[#161925]/95 backdrop-blur-xl border border-white/15 p-3 flex items-center justify-between gap-3 shadow-2xl"
          >
            <span className="text-xs text-white/85">
              {activeRobot.name}正在模拟执行中
            </span>
            <button
              type="button"
              onClick={() =>
                setPlatformState((prev) => requestStopSimulatedRun(prev, activeRobot.id))
              }
              disabled={activeTask?.stage === 'stopping'}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#D93829] text-white text-xs font-medium"
            >
              <OctagonX className="w-3.5 h-3.5" />
              {activeTask?.stage === 'stopping' ? '正在停止…' : '停止这次'}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
