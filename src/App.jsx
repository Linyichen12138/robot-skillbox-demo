import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  CirclePause,
  CirclePlay,
  OctagonX,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Video
} from 'lucide-react';
import Navbar from './components/Navbar.jsx';
import DeskSceneVisual from './components/DeskSceneVisual.jsx';
import SkillPocketDrawer from './components/SkillPocketDrawer.jsx';
import { useTypewriter } from './hooks/useTypewriter.js';
import {
  DEMO_FRAMES,
  LIVE_RUN_STAGES,
  LONG_TERM_PREVIEW,
  PRACTICE_STAGES,
  ROBOTS,
  TRAYS,
  getRobotById,
  getRobotHomeGreeting,
  getTrayById
} from './data/demoData.js';
import {
  VERIFIED_SKILLS_STORAGE_KEY,
  chooseTray,
  completePractice,
  confirmStoppedRun,
  confirmVerificationResult,
  finishLiveRun,
  getSafeLocalStorage,
  goToStep,
  hasPendingVerification,
  isCurrentRunVerifiedCorrect,
  isDeviceBusy,
  isPracticeValidForSelection,
  loadInitialPersistedAppState,
  persistVerifiedSkillTransaction,
  readVerifiedSkillsFromStorage,
  requestStopRun,
  resetDeviceForNewTeach,
  reuseVerifiedSkill,
  selectActiveRobot,
  startLiveRun,
  startPractice,
  syncVerifiedSkillsIntoState,
  updateLiveRunStage,
  updatePracticeProgress
} from './state/sessionStore.js';

export default function App() {
  const [appState, setAppState] = useState(() => loadInitialPersistedAppState());
  const [isPocketOpen, setIsPocketOpen] = useState(false);
  const [unsavedSkillsMap, setUnsavedSkillsMap] = useState({});
  const unsavedSkillsRef = useRef(unsavedSkillsMap);
  unsavedSkillsRef.current = unsavedSkillsMap;

  // Teach demo playback state (local UI only)
  const [demoFrameIndex, setDemoFrameIndex] = useState(0);
  const [isDemoPlaying, setIsDemoPlaying] = useState(true);
  const [showRoadmapPreview, setShowRoadmapPreview] = useState(false);

  // Learn keyframe scrubber
  const [practiceFrameIndex, setPracticeFrameIndex] = useState(2);

  // Subtle desktop mouse parallax offset for ambient backdrop
  const [parallaxX, setParallaxX] = useState(0);
  const lastMouseXRef = useRef(null);

  const activeRobot = getRobotById(appState.activeRobotId) || ROBOTS[0];
  const session = appState.sessions[activeRobot.id];
  const selectedTrayObj = getTrayById(session.selectedTray);
  const busy = isDeviceBusy(session);
  const practiceReady = isPracticeValidForSelection(session);
  const currentRunVerified = isCurrentRunVerifiedCorrect(session);
  const pendingVerification = hasPendingVerification(session);
  const homeGreeting = getRobotHomeGreeting(activeRobot, session);

  // Typewriter hero headline
  const heroHeadlineText =
    session.step === 'home'
      ? `教这台${activeRobot.name}\n学会送一瓶水`
      : session.step === 'teach'
        ? '你想让它\n把水放哪一盘？'
        : session.step === 'learn'
          ? '看看它理解得\n对不对'
          : session.step === 'use'
            ? '让眼前这台\n试做一次'
            : `瓶子立在\n${selectedTrayObj ? `「${selectedTrayObj.name}」` : '指定盘'}里了吗？`;

  const { displayed: typedHeadline, done: typingDone } = useTypewriter(
    heroHeadlineText,
    36,
    180
  );

  // Sync verified skills across tabs without clobbering unsaved in-memory skills
  useEffect(() => {
    const handleStorage = (event) => {
      if (event.key !== VERIFIED_SKILLS_STORAGE_KEY) return;
      const storage = getSafeLocalStorage();
      if (!storage) return;
      const latest = readVerifiedSkillsFromStorage(storage);
      setAppState((prev) =>
        syncVerifiedSkillsIntoState(prev, latest, Object.values(unsavedSkillsRef.current))
      );
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Subtle desktop-only horizontal mouse motion for ambient backdrop
  useEffect(() => {
    const handleMouseMove = (event) => {
      if (window.innerWidth < 1024) return;
      if (lastMouseXRef.current === null) {
        lastMouseXRef.current = event.clientX;
        return;
      }
      const delta = event.clientX - lastMouseXRef.current;
      lastMouseXRef.current = event.clientX;
      setParallaxX((prev) => {
        const next = prev + delta * 0.035;
        return Math.max(-24, Math.min(24, next));
      });
    };
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  // Built-in demo frame gentle auto-cycle on 'teach' screen
  useEffect(() => {
    if (session.step !== 'teach' || !isDemoPlaying) return;
    const id = window.setInterval(() => {
      setDemoFrameIndex((prev) => (prev + 1) % DEMO_FRAMES.length);
    }, 1800);
    return () => window.clearInterval(id);
  }, [session.step, isDemoPlaying]);

  // Simulated practice stage runner (version-guarded so changing tray cancels stale results)
  useEffect(() => {
    if (session.practice.status !== 'running') return;
    const robotId = activeRobot.id;
    const version = session.practice.version;

    const t1 = window.setTimeout(() => {
      setAppState((prev) => updatePracticeProgress(prev, robotId, version, 1));
      setPracticeFrameIndex(1);
    }, 950);

    const t2 = window.setTimeout(() => {
      setAppState((prev) => updatePracticeProgress(prev, robotId, version, 2));
      setPracticeFrameIndex(2);
    }, 1950);

    const t3 = window.setTimeout(() => {
      setAppState((prev) => completePractice(prev, robotId, version));
      setPracticeFrameIndex(2);
    }, 2800);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [activeRobot.id, session.practice.status, session.practice.version]);

  // Simulated run stage runner (runId-guarded; replaced by device callbacks when connected)
  useEffect(() => {
    if (session.run.status !== 'running' || !session.run.runId) return;
    const robotId = activeRobot.id;
    const runId = session.run.runId;

    const t1 = window.setTimeout(() => {
      setAppState((prev) => updateLiveRunStage(prev, robotId, runId, 1));
    }, 1050);

    const t2 = window.setTimeout(() => {
      setAppState((prev) => updateLiveRunStage(prev, robotId, runId, 2));
    }, 2250);

    const t3 = window.setTimeout(() => {
      setAppState((prev) => updateLiveRunStage(prev, robotId, runId, 3));
    }, 3450);

    const t4 = window.setTimeout(() => {
      setAppState((prev) => finishLiveRun(prev, robotId, runId));
    }, 4500);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
    };
  }, [activeRobot.id, session.run.status, session.run.runId]);

  // Simulated stop confirmation transition (replaced by device stop ack when connected)
  useEffect(() => {
    if (session.run.status !== 'stopping' || !session.run.runId) return;
    const robotId = activeRobot.id;
    const runId = session.run.runId;
    const t = window.setTimeout(() => {
      setAppState((prev) => confirmStoppedRun(prev, robotId, runId));
    }, 750);
    return () => window.clearTimeout(t);
  }, [activeRobot.id, session.run.status, session.run.runId]);

  const handleSelectRobot = (robotId) => {
    setAppState((prev) => selectActiveRobot(prev, robotId));
  };

  const handleNavigate = (stepId) => {
    setAppState((prev) => goToStep(prev, activeRobot.id, stepId));
  };

  const handleChooseTray = (trayId) => {
    setAppState((prev) => chooseTray(prev, activeRobot.id, trayId));
  };

  const handleStartPractice = () => {
    setPracticeFrameIndex(0);
    setAppState((prev) => startPractice(prev, activeRobot.id));
  };

  const handleStartLiveRun = () => {
    setAppState((prev) => startLiveRun(prev, activeRobot.id));
  };

  const handleStopRun = () => {
    setAppState((prev) => requestStopRun(prev, activeRobot.id));
  };

  const handleVerify = (isCorrect) => {
    const nowLabel = new Date().toLocaleTimeString('zh-CN', {
      hour: '2-digit',
      minute: '2-digit'
    });
    const currentTray = getTrayById(session.run.trayId);
    let mergedSkills = null;
    let nextUnsavedMap = { ...unsavedSkillsRef.current };

    if (isCorrect && currentTray) {
      const nextSkill = {
        id: `water-${currentTray.id}`,
        trayId: currentTray.id,
        trayName: currentTray.name,
        summary: `把水瓶立着放进「${currentTray.name}」`,
        verifiedAt: nowLabel
      };
      const entryKey = `${activeRobot.id}:${nextSkill.id}`;
      const persistRes = persistVerifiedSkillTransaction(
        getSafeLocalStorage(),
        activeRobot.id,
        nextSkill
      );
      if (persistRes.ok) {
        delete nextUnsavedMap[entryKey];
        mergedSkills = persistRes.skillsByRobot;
      } else {
        nextUnsavedMap[entryKey] = { robotId: activeRobot.id, skill: nextSkill };
      }
      setUnsavedSkillsMap(nextUnsavedMap);
    }

    const remainingUnsaved = Object.values(nextUnsavedMap);
    setAppState((prev) => {
      const updated = confirmVerificationResult(
        prev,
        activeRobot.id,
        isCorrect,
        nowLabel
      );
      return mergedSkills
        ? syncVerifiedSkillsIntoState(updated, mergedSkills, remainingUnsaved)
        : updated;
    });
  };

  const handleRetryPersistSkills = () => {
    const storage = getSafeLocalStorage();
    const currentEntries = Object.entries(unsavedSkillsRef.current);
    if (currentEntries.length === 0) return;

    const remainingMap = { ...unsavedSkillsRef.current };
    let latestMerged = null;
    for (const [key, entry] of currentEntries) {
      if (entry.robotId !== activeRobot.id) continue;
      const res = persistVerifiedSkillTransaction(storage, entry.robotId, entry.skill);
      if (res.ok) {
        delete remainingMap[key];
        latestMerged = res.skillsByRobot;
      }
    }
    setUnsavedSkillsMap(remainingMap);
    if (latestMerged) {
      setAppState((prev) =>
        syncVerifiedSkillsIntoState(prev, latestMerged, Object.values(remainingMap))
      );
    }
  };

  const handleReuseSkill = (trayId) => {
    setAppState((prev) => reuseVerifiedSkill(prev, activeRobot.id, trayId));
  };

  const handleTeachNew = () => {
    setAppState((prev) => resetDeviceForNewTeach(prev, activeRobot.id));
  };

  const visualMode =
    session.step === 'home'
      ? 'home'
      : session.step === 'teach'
        ? 'pick'
        : session.step === 'learn'
          ? 'practice'
          : 'live';

  const visualFrameIndex =
    session.step === 'teach'
      ? demoFrameIndex
      : session.step === 'learn'
        ? practiceReady
          ? practiceFrameIndex
          : session.practice.stageIndex
        : session.step === 'use'
          ? session.run.status === 'running' || session.run.status === 'stopping'
            ? session.run.stageIndex === 0
              ? -1
              : Math.min(2, session.run.stageIndex - 1)
            : -1
          : 2;

  const activeRobotUnsavedCount = Object.values(unsavedSkillsMap).filter(
    (entry) => entry.robotId === activeRobot.id
  ).length;

  return (
    <div className="relative bg-white text-neutral-900 font-sans selection:bg-[#EAECE9] selection:text-[#1C2E1E] antialiased overflow-x-hidden min-h-screen flex flex-col">
      {/* Subtle Ambient Botanical Backdrop (Desktop Mouse Parallax, Zero Distraction) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div
          style={{ transform: `translate3d(${parallaxX}px, 0, 0)` }}
          className="hidden lg:block absolute -right-24 -bottom-24 w-[520px] h-[520px] rounded-full bg-[radial-gradient(circle_at_center,rgba(234,236,233,0.75)_0%,rgba(255,255,255,0)_70%)] transition-transform duration-300 ease-out"
        />
      </div>

      {/* Interactive Navbar */}
      <Navbar
        activeRobot={activeRobot}
        session={session}
        onNavigate={handleNavigate}
        onSelectRobot={handleSelectRobot}
        onOpenPocket={() => setIsPocketOpen(true)}
      />

      {/* Main Content Layer */}
      <div className="relative z-10 flex-1 flex flex-col pt-24 sm:pt-28 pb-12">
        <main className="w-full max-w-7xl mx-auto px-5 sm:px-8 flex-1 flex flex-col justify-center">
          {/* Pending Verification Reminder when user navigated away before confirming */}
          <AnimatePresence>
            {pendingVerification && session.step !== 'verify' && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="mb-4 px-4 py-3 rounded-2xl bg-[#FAFBF9] border border-[#4D6D47]/40 text-sm text-[#1C2E1E] flex flex-wrap items-center justify-between gap-3"
              >
                <span>
                  这台{activeRobot.name}刚结束一次试做，还等你确认是否放对。
                </span>
                <button
                  type="button"
                  onClick={() => handleNavigate('verify')}
                  className="px-4 py-1.5 rounded-full bg-[#1C2E1E] text-white text-xs font-medium cursor-pointer"
                >
                  回到核对页
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Honest Local Storage Save Failure Notice with Retry */}
          <AnimatePresence>
            {activeRobotUnsavedCount > 0 && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="mb-4 px-4 py-3 rounded-2xl bg-[#FAFBF9] border border-[#DCE4DC] text-sm text-[#5A635A] flex flex-wrap items-center justify-between gap-3"
              >
                <span>
                  当前浏览器限制了本地保存，{activeRobot.name}有 {activeRobotUnsavedCount}{' '}
                  条学会记录仅在本次页面打开期间有效。
                </span>
                <button
                  type="button"
                  onClick={handleRetryPersistSkills}
                  className="px-3.5 py-1.5 rounded-full border border-[#1C2E1E] text-[#1C2E1E] text-xs font-medium cursor-pointer"
                >
                  重试保存
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Global Guard Notice */}
          <AnimatePresence>
            {(appState.globalError || session.lastNotice) && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="mb-6 px-4 py-3 rounded-2xl bg-[#FAFBF9] border border-[#DCE4DC] text-sm text-[#1C2E1E] flex items-center justify-between gap-4"
              >
                <span>{appState.globalError || session.lastNotice}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            {/* LEFT COLUMN: Editorial Copy & Guided Controls */}
            <div className="lg:col-span-6 flex flex-col">
              {/* Step Pill & Honest Demo Mode Tag */}
              <div className="flex flex-wrap items-center gap-2 mb-5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FAFBF9] border border-[#EAECE9] text-xs text-[#4D6D47] font-medium">
                  {session.step === 'home' && '第一步 · 认出眼前这台机器人'}
                  {session.step === 'teach' && '教它做 · 看示范并指认落点'}
                  {session.step === 'learn' && '看它学 · 肉眼核对练习画面'}
                  {session.step === 'use' && '现场试 · 确认安全后开始'}
                  {session.step === 'verify' && '核对结果 · 由你确认放对没有'}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-[#F1F3F1] text-[11px] text-[#738273]">
                  当前为模拟演示 · 未连接真机
                </span>
              </div>

              {/* Typewriter Headline */}
              <motion.div
                key={session.step + activeRobot.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45 }}
              >
                <h1 className="text-4xl sm:text-5xl lg:text-[58px] font-normal tracking-tight text-black leading-[1.1] mb-5 select-none whitespace-pre-wrap">
                  {typedHeadline}
                  {!typingDone && (
                    <span
                      aria-hidden="true"
                      className="inline-block w-[2px] h-[1.05em] bg-black align-middle ml-[2px] animate-blink"
                    />
                  )}
                </h1>
              </motion.div>

              {/* ============ STEP 0: HOME ============ */}
              {session.step === 'home' && (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, delay: 0.08 }}
                >
                  <p className="text-lg text-[#5A635A] leading-relaxed mb-8 max-w-xl">
                    看一遍别人怎么送水，再指给它看，你这张桌上的水该放哪一盘。等它练好，你就能让眼前这台机器人做给你看。
                  </p>

                  {/* Device Selector Pills */}
                  <div className="mb-8">
                    <h2 className="text-xl font-medium tracking-tight text-black mb-1.5">
                      眼前哪一台是你准备教的？
                    </h2>
                    <p className="text-sm text-[#738273] mb-4">
                      两台机器人的记录完全分开，按机身贴纸认领即可
                    </p>
                    <div className="flex flex-wrap gap-3">
                      {ROBOTS.map((robot) => {
                        const isSelected = robot.id === activeRobot.id;
                        const robotLearnedCount = appState.sessions[robot.id].verifiedSkills.length;
                        return (
                          <motion.button
                            key={robot.id}
                            type="button"
                            whileTap={{ scale: 0.98 }}
                            onClick={() => handleSelectRobot(robot.id)}
                            className={`inline-flex items-center gap-2.5 px-5 py-3 rounded-full text-sm sm:text-base transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-[#1C2E1E] text-white shadow-md shadow-emerald-950/10'
                                : 'bg-white text-[#1C2E1E] border border-[#E5E9E5] hover:bg-[#F1F3F1]/70'
                            }`}
                          >
                            {isSelected && (
                              <motion.span
                                initial={{ scale: 0, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                              >
                                <Check className="w-4 h-4" />
                              </motion.span>
                            )}
                            <span className="font-medium">
                              {robot.name} · {robot.modelLabel}
                            </span>
                            <span
                              className={`text-xs ${
                                isSelected ? 'text-white/70' : 'text-[#738273]'
                              }`}
                            >
                              {robot.sticker}
                              {robotLearnedCount > 0 ? ` · 已会 ${robotLearnedCount} 项` : ''}
                            </span>
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Robot Partner Greeting Card */}
                  <div className="rounded-2xl bg-[#FAFBF9] border border-[#EAECE9] p-5 mb-7">
                    <p className="text-sm text-[#1C2E1E] leading-relaxed">
                      “{homeGreeting}”
                    </p>
                    <p className="text-xs text-[#738273] mt-2">
                      先看示范，机器人会一直保持静止，等你亲自点开始才会动。
                    </p>
                  </div>

                  {/* Primary & Reuse CTAs */}
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleNavigate('teach')}
                      className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full bg-[#1C2E1E] text-white text-base font-medium hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      教它送水
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    {session.verifiedSkills.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleReuseSkill(session.verifiedSkills[0].trayId)}
                        className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-white border border-[#DCE4DC] text-[#1C2E1E] text-base font-medium hover:bg-[#FAFBF9] transition-colors cursor-pointer"
                      >
                        照上次的做一次（{session.verifiedSkills[0].trayName}）
                      </button>
                    )}
                  </div>
                </motion.div>
              )}

              {/* ============ STEP 1: TEACH ============ */}
              {session.step === 'teach' && (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4 }}
                  className="flex flex-col"
                >
                  <p className="text-base sm:text-lg text-[#5A635A] leading-relaxed mb-6">
                    先看一遍现成示范，再点选你这张桌上的目标盘，不需要写任何指令。
                  </p>

                  {/* Compact Built-in Demo Strip */}
                  <div className="rounded-2xl bg-[#FAFBF9] border border-[#EAECE9] p-4 mb-6">
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="text-xs font-medium text-[#1C2E1E]">
                        看别人示范 · 三步拿稳并立放（联动桌面图）
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsDemoPlaying((p) => !p)}
                        className="inline-flex items-center gap-1 text-xs text-[#4D6D47] hover:opacity-75 cursor-pointer"
                      >
                        {isDemoPlaying ? (
                          <>
                            <CirclePause className="w-3.5 h-3.5" /> 暂停轮播
                          </>
                        ) : (
                          <>
                            <CirclePlay className="w-3.5 h-3.5" /> 播放示范
                          </>
                        )}
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {DEMO_FRAMES.map((frame, index) => {
                        const isActive = demoFrameIndex === index;
                        return (
                          <button
                            key={frame.id}
                            type="button"
                            onClick={() => {
                              setIsDemoPlaying(false);
                              setDemoFrameIndex(index);
                            }}
                            className={`text-left p-2.5 rounded-xl border transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-white border-[#1C2E1E] shadow-xs'
                                : 'bg-transparent border-transparent hover:bg-white/60'
                            }`}
                          >
                            <span className="text-[11px] text-[#738273] block">
                              {frame.stepNo}
                            </span>
                            <span className="text-sm font-medium text-[#1C2E1E] block">
                              {frame.title}
                            </span>
                            <span className="text-[11px] text-[#5A635A] leading-snug block mt-0.5">
                              {frame.caption}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Interactive Tray Selection Pills */}
                  <div className="mb-4">
                    <h2 className="text-xl font-medium tracking-tight text-black mb-1">
                      在你这张桌上，水送到哪一盘？
                    </h2>
                    <p className="text-sm text-[#738273] mb-4">
                      直接点下方按钮，或直接点桌面图里的盘
                    </p>
                    <div className="flex flex-wrap gap-3">
                      {TRAYS.map((tray) => {
                        const isSelected = session.selectedTray === tray.id;
                        return (
                          <motion.button
                            key={tray.id}
                            type="button"
                            whileTap={{ scale: 0.98 }}
                            onClick={() => handleChooseTray(tray.id)}
                            className={`inline-flex items-center gap-2.5 px-5 py-3 rounded-full text-base transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-[#1C2E1E] text-white shadow-md shadow-emerald-950/10'
                                : 'bg-white text-[#1C2E1E] border border-[#E5E9E5] hover:bg-[#F1F3F1]/70'
                            }`}
                          >
                            {isSelected && (
                              <motion.span
                                initial={{ scale: 0, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                              >
                                <Check className="w-4 h-4" />
                              </motion.span>
                            )}
                            <span className="font-medium">{tray.name}</span>
                            <span
                              className={`text-xs ${
                                isSelected ? 'text-white/75' : 'text-[#738273]'
                              }`}
                            >
                              {tray.shapeLabel}
                            </span>
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Contingent Clicker Confirmation Banner */}
                  <div className="min-h-[86px] mb-6">
                    <AnimatePresence mode="wait">
                      {!selectedTrayObj ? (
                        <motion.p
                          key="empty-tray"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 0.55 }}
                          exit={{ opacity: 0 }}
                          className="italic text-xs text-[#5A635A] pt-2"
                        >
                          请先在按钮或桌面图里选出你要送达的那一盘（系统不会替你代选）。
                        </motion.p>
                      ) : (
                        <motion.div
                          key={selectedTrayObj.id}
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.28 }}
                          className="overflow-hidden"
                        >
                          <div className="mt-2 p-4 sm:p-5 rounded-2xl bg-[#FAFBF9] border border-[#DCE4DC] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div>
                              <p className="text-xs text-[#4D6D47] font-medium mb-1">
                                我看懂了你的要求
                              </p>
                              <p className="text-sm sm:text-base text-[#1C2E1E] font-medium">
                                把桌上的这瓶水，立着放进「{selectedTrayObj.name}」（
                                {selectedTrayObj.shapeLabel}）
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={handleStartPractice}
                              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-[#1C2E1E] text-white text-sm font-medium shrink-0 hover:opacity-90 transition-opacity cursor-pointer"
                            >
                              照这样学
                              <ArrowRight className="w-4 h-4" />
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Grayed-out Long-term Direction Preview Card (For Boss / Roadmap Vision) */}
                  <div className="rounded-2xl border border-dashed border-[#DCE2DC] bg-[#FAFBF9]/60 p-4">
                    <button
                      type="button"
                      onClick={() => setShowRoadmapPreview((prev) => !prev)}
                      className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
                      aria-expanded={showRoadmapPreview}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-xl bg-[#EAECE9] text-[#738273] flex items-center justify-center shrink-0">
                          <Video className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-[#5A635A]">
                              {LONG_TERM_PREVIEW.title}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-[#EAECE9] text-[11px] text-[#738273]">
                              {LONG_TERM_PREVIEW.badge}
                            </span>
                          </div>
                          <p className="text-xs text-[#738273] mt-0.5 truncate sm:whitespace-normal">
                            {LONG_TERM_PREVIEW.shortDesc}
                          </p>
                        </div>
                      </div>
                      <span className="text-[#738273] shrink-0">
                        {showRoadmapPreview ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </span>
                    </button>

                    <AnimatePresence>
                      {showRoadmapPreview && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="overflow-hidden"
                        >
                          <div className="mt-3 pt-3 border-t border-[#EAECE9] space-y-2">
                            <p className="text-xs text-[#738273]">
                              未来升级路线（当前演示暂不开放，点击不会影响本轮教学）：
                            </p>
                            {LONG_TERM_PREVIEW.roadmapSteps.map((stepText, idx) => (
                              <div
                                key={stepText}
                                className="flex items-start gap-2 text-xs text-[#5A635A]"
                              >
                                <span className="text-[#738273] font-medium">
                                  0{idx + 1}.
                                </span>
                                <span>{stepText}</span>
                              </div>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </motion.div>
              )}

              {/* ============ STEP 2: LEARN ============ */}
              {session.step === 'learn' && selectedTrayObj && (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4 }}
                >
                  <p className="text-base sm:text-lg text-[#5A635A] leading-relaxed mb-6">
                    眼前真机此刻保持静止。你先看一遍它的练习画面，确认它理解的「
                    {selectedTrayObj.name}」和你指的是同一个。
                  </p>

                  {/* Honest Stage Progress */}
                  <div className="rounded-2xl bg-[#FAFBF9] border border-[#EAECE9] p-5 mb-6 space-y-3">
                    {PRACTICE_STAGES.map((stage, idx) => {
                      const isDone =
                        practiceReady ||
                        (session.practice.status === 'running' &&
                          session.practice.stageIndex > idx);
                      const isActive =
                        session.practice.status === 'running' &&
                        session.practice.stageIndex === idx;
                      return (
                        <div key={stage.id} className="flex items-start gap-3">
                          <span
                            className={`mt-0.5 w-5 h-5 rounded-full flex items-center justify-center text-xs shrink-0 ${
                              isDone
                                ? 'bg-[#1C2E1E] text-white'
                                : isActive
                                  ? 'bg-[#EAECE9] text-[#1C2E1E] animate-pulse'
                                  : 'bg-white border border-[#DCE2DC] text-[#738273]'
                            }`}
                          >
                            {isDone ? <Check className="w-3 h-3" /> : idx + 1}
                          </span>
                          <div>
                            <p
                              className={`text-sm font-medium ${
                                isDone || isActive ? 'text-[#1C2E1E]' : 'text-[#738273]'
                              }`}
                            >
                              {stage.label}
                            </p>
                            <p className="text-xs text-[#738273]">{stage.detail}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Strict 3-state Practice Panel (idle / running / ready) */}
                  <AnimatePresence mode="wait">
                    {session.practice.status === 'running' ? (
                      <motion.div
                        key="practicing"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="text-sm text-[#5A635A] mb-6"
                      >
                        正在按你指的「{selectedTrayObj.name}」生成模拟练习画面，请稍等几秒…
                      </motion.div>
                    ) : practiceReady ? (
                      <motion.div
                        key="practice-ready"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className="space-y-5"
                      >
                        <div className="p-4 rounded-2xl bg-[#FAFBF9] border border-[#4D6D47]/35">
                          <p className="text-xs font-medium text-[#4D6D47] mb-1">
                            本轮练习画面已准备好（模拟预览）
                          </p>
                          <p className="text-sm sm:text-base text-[#1C2E1E] font-medium">
                            练习画面里，水瓶立着放进了「{selectedTrayObj.name}」（
                            {selectedTrayObj.shapeLabel}）。点击下面三幅画面可逐帧核对：
                          </p>

                          <div className="grid grid-cols-3 gap-2 mt-3">
                            {DEMO_FRAMES.map((frame, idx) => {
                              const active = practiceFrameIndex === idx;
                              return (
                                <button
                                  key={frame.id}
                                  type="button"
                                  onClick={() => setPracticeFrameIndex(idx)}
                                  className={`p-2.5 rounded-xl text-left border transition-colors cursor-pointer ${
                                    active
                                      ? 'bg-[#1C2E1E] text-white border-[#1C2E1E]'
                                      : 'bg-white text-[#1C2E1E] border-[#E5E9E5] hover:bg-[#F1F3F1]/70'
                                  }`}
                                >
                                  <span
                                    className={`text-[11px] block ${
                                      active ? 'text-white/70' : 'text-[#738273]'
                                    }`}
                                  >
                                    画面 {frame.stepNo}
                                  </span>
                                  <span className="text-xs sm:text-sm font-medium">
                                    {idx === 1
                                      ? `移向${selectedTrayObj.name}`
                                      : frame.title}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                          <button
                            type="button"
                            onClick={() => handleNavigate('use')}
                            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#1C2E1E] text-white text-base font-medium hover:opacity-90 transition-opacity cursor-pointer"
                          >
                            去现场试试
                            <ArrowRight className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleNavigate('teach')}
                            className="inline-flex items-center gap-2 px-5 py-3.5 rounded-full bg-white border border-[#DCE4DC] text-[#5A635A] text-sm font-medium hover:bg-[#FAFBF9] transition-colors cursor-pointer"
                          >
                            <RotateCcw className="w-4 h-4" />
                            换个盘重教
                          </button>
                        </div>
                      </motion.div>
                    ) : (
                      <motion.div
                        key="practice-idle"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="flex flex-wrap items-center gap-3"
                      >
                        <button
                          type="button"
                          onClick={handleStartPractice}
                          className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#1C2E1E] text-white text-base font-medium hover:opacity-90 transition-opacity cursor-pointer"
                        >
                          开始为「{selectedTrayObj.name}」练习
                          <ArrowRight className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNavigate('teach')}
                          className="px-5 py-3.5 rounded-full bg-white border border-[#DCE4DC] text-[#5A635A] text-sm font-medium hover:bg-[#FAFBF9] transition-colors cursor-pointer"
                        >
                          返回改选盘
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              )}

              {/* ============ STEP 3: USE ============ */}
              {session.step === 'use' && selectedTrayObj && (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4 }}
                >
                  <p className="text-base sm:text-lg text-[#5A635A] leading-relaxed mb-6">
                    这是整套流程里唯一会发起动作的按钮。当前为模拟演示（未连接真机）；接入真机后，按下后会由眼前设备回执驱动每一步进度。
                  </p>

                  {/* Pre-flight Safety Checklist */}
                  <div className="rounded-2xl bg-[#FAFBF9] border border-[#EAECE9] p-5 mb-6 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-medium text-[#4D6D47] mb-1">
                      <ShieldCheck className="w-4 h-4" />
                      开始前看一眼桌面
                    </div>
                    <p className="text-sm text-[#1C2E1E]">
                      1. 认准这台设备：<strong>{activeRobot.name} · {activeRobot.modelLabel}</strong>（{activeRobot.sticker}）
                    </p>
                    <p className="text-sm text-[#1C2E1E]">
                      2. 本次目标：把起点水瓶立着放进 <strong>「{selectedTrayObj.name}」</strong>（{selectedTrayObj.shapeLabel}）
                    </p>
                    <p className="text-sm text-[#5A635A]">
                      3. 真实上桌时请确认水瓶放在起点标记处，周围人站在桌边线外。
                    </p>
                  </div>

                  {/* Honest Simulated Execution Status Readout */}
                  {(session.run.status === 'running' ||
                    session.run.status === 'stopping') && (
                    <div className="mb-6 p-4 rounded-2xl bg-[#1C2E1E] text-white">
                      <p className="text-xs text-white/70 mb-1">
                        模拟演示进度（接入真机后将同步设备回执）
                      </p>
                      <p className="text-base font-medium">
                        {session.run.status === 'stopping'
                          ? '正在模拟停止，请稍候…'
                          : LIVE_RUN_STAGES[session.run.stageIndex] || '正在做'}
                      </p>
                    </div>
                  )}

                  {/* Primary Trigger vs Emergency Stop */}
                  <div className="flex flex-wrap items-center gap-3">
                    {!busy ? (
                      <>
                        <button
                          type="button"
                          onClick={handleStartLiveRun}
                          className="inline-flex items-center gap-2.5 px-8 py-4 rounded-full bg-[#1C2E1E] text-white text-base font-medium shadow-lg shadow-emerald-950/15 hover:opacity-90 transition-opacity cursor-pointer"
                        >
                          让它现在做（模拟演示）
                          <ArrowRight className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNavigate('learn')}
                          className="px-5 py-3.5 rounded-full bg-white border border-[#DCE4DC] text-[#5A635A] text-sm font-medium hover:bg-[#FAFBF9] transition-colors cursor-pointer"
                        >
                          返回看练习画面
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={handleStopRun}
                        disabled={session.run.status === 'stopping'}
                        className="inline-flex items-center gap-2.5 px-8 py-4 rounded-full bg-[#C83E2B] text-white text-base font-medium shadow-lg shadow-red-950/15 hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer"
                      >
                        <OctagonX className="w-5 h-5" />
                        {session.run.status === 'stopping' ? '正在停止…' : '停止这次'}
                      </button>
                    )}
                  </div>
                </motion.div>
              )}

              {/* ============ STEP 4: VERIFY ============ */}
              {session.step === 'verify' && selectedTrayObj && (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4 }}
                >
                  {!currentRunVerified ? (
                    <>
                      <p className="text-base sm:text-lg text-[#5A635A] leading-relaxed mb-7">
                        本轮模拟演示动作已结束（接入真机后将等待设备回报完成）。请核对桌面结果：水瓶是否稳稳立在「
                        {selectedTrayObj.name}」里，而且机械手已经松开撤回？
                      </p>

                      <div className="flex flex-wrap gap-3 mb-4">
                        <button
                          type="button"
                          onClick={() => handleVerify(true)}
                          className="inline-flex items-center gap-2 px-8 py-4 rounded-full bg-[#1C2E1E] text-white text-base font-medium hover:opacity-90 transition-opacity cursor-pointer"
                        >
                          <Check className="w-5 h-5" />
                          放对了，记住这次做法
                        </button>
                        <button
                          type="button"
                          onClick={() => handleVerify(false)}
                          className="inline-flex items-center gap-2 px-6 py-4 rounded-full bg-white border border-[#DCE4DC] text-[#5A635A] text-base font-medium hover:bg-[#FAFBF9] transition-colors cursor-pointer"
                        >
                          没放对，回去重教
                        </button>
                      </div>
                      <p className="text-xs text-[#738273]">
                        每次试做结束后都需由你亲手核对；点「放对了」才会记入{activeRobot.name}的本领口袋。
                      </p>
                    </>
                  ) : (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="space-y-6"
                    >
                      <div className="rounded-2xl bg-[#FAFBF9] border border-[#4D6D47]/40 p-6">
                        <div className="inline-flex items-center gap-2 text-xs font-medium text-[#4D6D47] mb-2">
                          <Sparkles className="w-4 h-4" />
                          本轮核对通过 · 已收入本机本领口袋
                        </div>
                        <h2 className="text-2xl font-medium text-[#1C2E1E] tracking-tight mb-2">
                          太棒了！{activeRobot.name}已经记住了这次做法
                        </h2>
                        <p className="text-sm sm:text-base text-[#5A635A] leading-relaxed">
                          下次在这张桌上，它可以直接按你刚才教的做法，把水稳稳送到「
                          {selectedTrayObj.name}」。
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-3">
                        <button
                          type="button"
                          onClick={() => handleReuseSkill(selectedTrayObj.id)}
                          className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#1C2E1E] text-white text-base font-medium hover:opacity-90 transition-opacity cursor-pointer"
                        >
                          照上次的再做一次
                          <ArrowRight className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={handleTeachNew}
                          className="px-6 py-3.5 rounded-full bg-white border border-[#DCE4DC] text-[#1C2E1E] text-sm font-medium hover:bg-[#FAFBF9] transition-colors cursor-pointer"
                        >
                          再教它送到另一盘
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNavigate('home')}
                          className="px-5 py-3.5 rounded-full text-[#738273] text-sm hover:text-black transition-colors cursor-pointer"
                        >
                          回到首页换一台教
                        </button>
                      </div>
                    </motion.div>
                  )}
                </motion.div>
              )}
            </div>

            {/* RIGHT COLUMN: Tactile Interactive Desk Stage */}
            <div className="lg:col-span-6 lg:sticky lg:top-28">
              <DeskSceneVisual
                mode={visualMode}
                robot={activeRobot}
                selectedTray={session.selectedTray}
                activeFrameIndex={visualFrameIndex}
                isMoving={busy}
                onSelectTray={session.step === 'teach' ? handleChooseTray : undefined}
              />
            </div>
          </div>
        </main>
      </div>

      {/* Per-robot Verified Skills Drawer */}
      <SkillPocketDrawer
        isOpen={isPocketOpen}
        robot={activeRobot}
        session={session}
        busy={busy}
        onClose={() => setIsPocketOpen(false)}
        onReuseSkill={handleReuseSkill}
        onTeachNew={handleTeachNew}
      />
    </div>
  );
}
