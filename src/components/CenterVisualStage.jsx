import { motion } from 'motion/react';
import { Camera, Check, Sparkles, Video } from 'lucide-react';
import { LONG_TERM_PREVIEW, WATER_DEMO_FRAMES, getTaskById, getTrayById } from '../data/tasks.js';
import { isWorkspaceBusy } from '../state/platformStore.js';

/**
 * Pure helper exported for tests: computes active visual asset & tray overlay state
 * so resting/pre-start states never show premature motion and trays map accurately.
 */
export function computeStageOverlay({ task, demoFrameIndex, practiceFrameIndex }) {
  if (!task) {
    return {
      imageSrc: './images/stage-standby.jpg',
      viewLabel: '待命视角 | 通用机器人工作台',
      isWaterInteractive: false,
      activeStepIndex: -1,
      showTrajectory: false,
      targetTray: null
    };
  }

  if (task.taskId === 'unsupported') {
    return {
      imageSrc: './images/stage-standby.jpg',
      viewLabel: '能力边界 | 暂未接入现场示范',
      isWaterInteractive: false,
      activeStepIndex: -1,
      showTrajectory: false,
      targetTray: null
    };
  }

  if (task.taskId === 'greet' || task.taskId === 'nod') {
    const taskDef = getTaskById(task.taskId);
    return {
      imageSrc: taskDef?.imageSrc || './images/stage-standby.jpg',
      viewLabel: `示意视角 | ${taskDef?.title || '开箱动作'}`,
      isWaterInteractive: false,
      activeStepIndex:
        task.stage === 'running' || task.stage === 'stopping' ? task.runStageIndex : -1,
      showTrajectory: false,
      targetTray: null,
      bottleMarker: null
    };
  }

  // deliver-water
  const isTeachStage =
    task.stage === 'clarify_scope' ||
    task.stage === 'need_tray' ||
    task.stage === 'ready_to_practice';
  const isPracticeStage = task.stage === 'practicing' || task.stage === 'practice_ready';
  const isBusyStage = task.stage === 'running' || task.stage === 'stopping';
  const isAfterRun = task.stage === 'awaiting_verify' || task.stage === 'verified_done';

  const activeStepIndex = isTeachStage
    ? demoFrameIndex
    : isPracticeStage
      ? task.stage === 'practice_ready'
        ? practiceFrameIndex
        : task.practiceStageIndex
      : isBusyStage
        ? task.runStageIndex === 0
          ? -1
          : Math.min(2, task.runStageIndex - 1)
        : isAfterRun
          ? 2
          : -1;

  const viewLabel = isTeachStage
    ? '示范与指认 | 桌面工作台'
    : isPracticeStage
      ? '练习预览 | 真机保持静止'
      : '模拟演示视角 | 机械臂工作台';

  // Compute dynamic visual marker coordinates for pick (0), move (1), and placed-in-tray (2)
  const destPoint =
    task.targetTray === 'visitor'
      ? { x: 218, y: 420 }
      : task.targetTray === 'colleague'
        ? { x: 795, y: 420 }
        : { x: 218, y: 420 };

  let bottleMarker = null;
  if (activeStepIndex === 0) {
    bottleMarker = { x: 490, y: 365, state: 'gripping', label: '01 夹爪抓取水瓶' };
  } else if (activeStepIndex === 1) {
    bottleMarker = {
      x: (490 + destPoint.x) / 2,
      y: 285,
      state: 'moving',
      label: `02 移向${task.targetTray === 'colleague' ? '同事盘' : '访客盘'}`
    };
  } else if (activeStepIndex === 2) {
    bottleMarker = {
      x: destPoint.x,
      y: destPoint.y - 18,
      state: 'placed',
      label: `03 已立放于${task.targetTray === 'colleague' ? '同事盘' : '访客盘'} · 夹爪撤开`
    };
  }

  return {
    imageSrc: getTaskById('deliver-water')?.imageSrc || './images/stage-water-desk.jpg',
    viewLabel,
    isWaterInteractive: isTeachStage || isPracticeStage,
    activeStepIndex,
    showTrajectory: Boolean(task.targetTray) && (activeStepIndex >= 0 || isTeachStage || isPracticeStage),
    targetTray: task.targetTray,
    bottleMarker
  };
}

export default function CenterVisualStage({
  robot,
  workspace,
  demoFrameIndex,
  practiceFrameIndex,
  onSelectTray
}) {
  const task = workspace.activeTask;
  const busy = isWorkspaceBusy(workspace);
  const tray = task ? getTrayById(task.targetTray) : null;
  const taskDef = task ? getTaskById(task.taskId) : null;

  const overlay = computeStageOverlay({ task, demoFrameIndex, practiceFrameIndex });
  const canClickTrays =
    overlay.isWaterInteractive && !busy && typeof onSelectTray === 'function';

  const activeFrameMeta =
    task?.taskId === 'deliver-water' && overlay.activeStepIndex >= 0
      ? WATER_DEMO_FRAMES[overlay.activeStepIndex]
      : null;

  // Coordinates aligned to real trays & bottle in /images/stage-water-desk.jpg (viewBox 1000x625)
  const trajectoryPath =
    overlay.targetTray === 'visitor'
      ? 'M 490 365 Q 355 240 218 420'
      : overlay.targetTray === 'colleague'
        ? 'M 490 365 Q 640 240 795 420'
        : null;

  return (
    <div className="relative w-full rounded-2xl border border-white/[0.09] bg-[#0E1017] overflow-hidden shadow-[0_24px_60px_-28px_rgba(0,0,0,0.9)]">
      {/* Main Photorealistic Stage Viewport (tuned to keep entire 1280x800 screen above the fold) */}
      <div className="relative w-full aspect-[16/10.5] sm:aspect-[16/9.5] lg:aspect-[16/8.15] bg-[#0B0D14] overflow-hidden select-none">
        {/* Background High-Craft Studio Image */}
        <motion.img
          key={overlay.imageSrc}
          src={overlay.imageSrc}
          alt={overlay.viewLabel}
          initial={{ opacity: 0.45, scale: 1.015 }}
          animate={{ opacity: 1, scale: busy ? 1.02 : 1 }}
          transition={{ duration: 0.55, ease: 'easeOut' }}
          className="absolute inset-0 w-full h-full object-cover object-center"
        />

        {/* Subtle Cinematic Edge Vignette for Crisp HUD Readability */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090A0F]/85 via-transparent to-[#090A0F]/55"
        />

        {/* Top HUD Bar (Matched to Reference Image 1) */}
        <div className="relative z-20 p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-black/55 backdrop-blur-md border border-white/10 text-xs text-white/90">
            <Camera className="w-3.5 h-3.5 text-white/70" />
            <span>{overlay.viewLabel}</span>
          </div>

          <div className="inline-flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/55 backdrop-blur-md border border-white/10 text-[11px] text-white/90">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  busy ? 'bg-emerald-400 animate-pulse' : 'bg-emerald-400'
                }`}
              />
              {busy ? '模拟执行中' : '在线'}
            </span>
            <span className="hidden sm:inline-block px-2.5 py-1 rounded-lg bg-black/55 backdrop-blur-md border border-white/10 text-[11px] text-white/75">
              模拟演示 · 未连真机
            </span>
            <span className="hidden sm:inline-block px-2.5 py-1 rounded-lg bg-black/55 backdrop-blur-md border border-white/10 text-[11px] text-white/70">
              {robot.name} {robot.sticker}
            </span>
          </div>
        </div>

        {/* ============ OVERLAY 1: STANDBY HERO TEXT (LEFT DARK SPACE OF IMAGE 2) ============ */}
        {!task && (
          <div className="absolute inset-y-0 left-0 z-10 flex flex-col justify-end sm:justify-center pt-12 pb-4 sm:py-0 px-4 sm:px-9 max-w-[82%] sm:max-w-md pointer-events-none">
            <span className="text-[10px] sm:text-[11px] uppercase tracking-[0.18em] text-white/55 mb-1.5">
              {robot.modelLabel} · {robot.location}
            </span>
            <h1 className="font-display-light text-2xl sm:text-4xl lg:text-[40px] font-light text-white leading-[1.08] tracking-[-0.03em]">
              你想让{robot.name}
              <br />
              做什么？
            </h1>
            <p className="hidden sm:block text-xs sm:text-sm text-white/65 mt-2.5 leading-relaxed">
              直接在下方对话框下命令，或在右侧「任务项目与本领」里选一个任务开始演示。
            </p>
          </div>
        )}

        {/* ============ OVERLAY 2: WATER DESK INTERACTIVE TRAYS & TRAJECTORY OVER PHOTO ============ */}
        {task && task.taskId === 'deliver-water' && (
          <>
            {/* Luminous Trajectory Arc & Dynamic Step Marker (Pick / Move / Placed) over Photo */}
            {(overlay.showTrajectory || overlay.bottleMarker) && (
              <svg
                viewBox="0 0 1000 625"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 w-full h-full z-10"
              >
                {overlay.showTrajectory && trajectoryPath && (
                  <>
                    <motion.path
                      key={overlay.targetTray}
                      d={trajectoryPath}
                      initial={{ pathLength: 0, opacity: 0 }}
                      animate={{ pathLength: 1, opacity: 0.85 }}
                      transition={{ duration: 0.5, ease: 'easeOut' }}
                      fill="none"
                      stroke="rgba(255,255,255,0.82)"
                      strokeWidth="2.5"
                      strokeDasharray="7 7"
                      strokeLinecap="round"
                    />
                    <circle cx="490" cy="365" r="5" fill="#FFFFFF" opacity="0.6" />
                    <circle
                      cx={overlay.targetTray === 'visitor' ? 218 : 795}
                      cy="420"
                      r="6"
                      fill="#FFFFFF"
                      opacity="0.85"
                    />
                  </>
                )}

                {/* Dynamic Bottle & Gripper Position Marker Reflecting Pick -> Move -> Placed */}
                {overlay.bottleMarker && (
                  <motion.g
                    initial={{ x: overlay.bottleMarker.x, y: overlay.bottleMarker.y }}
                    animate={{ x: overlay.bottleMarker.x, y: overlay.bottleMarker.y }}
                    transition={{ type: 'spring', stiffness: 150, damping: 20 }}
                  >
                    {/* Luminous Halo Ring */}
                    <circle
                      cx="0"
                      cy="0"
                      r={overlay.bottleMarker.state === 'placed' ? '34' : '26'}
                      fill="rgba(10,11,17,0.58)"
                      stroke={overlay.bottleMarker.state === 'placed' ? '#6EE7B7' : '#FFFFFF'}
                      strokeWidth="2.5"
                    />
                    {/* Crisp Bottle Silhouette Inside Marker */}
                    <rect
                      x="-9"
                      y="-15"
                      width="18"
                      height="28"
                      rx="4"
                      fill="rgba(214,241,252,0.92)"
                      stroke="#FFFFFF"
                      strokeWidth="1.2"
                    />
                    <rect x="-5" y="-21" width="10" height="6" rx="1.5" fill="#FFFFFF" />
                    {/* Gripper Claws Shown Only While Gripping / Moving; Open & Retracted When Placed */}
                    {overlay.bottleMarker.state !== 'placed' ? (
                      <>
                        <path
                          d="M -18 -8 L -12 -2 L -12 8"
                          fill="none"
                          stroke="#FFFFFF"
                          strokeWidth="2.6"
                          strokeLinecap="round"
                        />
                        <path
                          d="M 18 -8 L 12 -2 L 12 8"
                          fill="none"
                          stroke="#FFFFFF"
                          strokeWidth="2.6"
                          strokeLinecap="round"
                        />
                      </>
                    ) : (
                      <circle cx="18" cy="-18" r="9" fill="#34D399" />
                    )}
                  </motion.g>
                )}
              </svg>
            )}

            {/* Left Real Ceramic Circle Tray Hotspot: 访客盘 */}
            <button
              type="button"
              disabled={!canClickTrays}
              onClick={() => canClickTrays && onSelectTray('visitor')}
              aria-label="选择访客盘（圆形盘）"
              style={{ left: '8.5%', top: '61%', width: '26%', height: '18%' }}
              className={`absolute z-20 rounded-[50%] transition-all duration-300 flex items-center justify-center ${
                canClickTrays ? 'cursor-pointer' : 'cursor-default'
              } ${
                overlay.targetTray === 'visitor'
                  ? 'border-2 border-white/95 shadow-[0_0_26px_rgba(255,255,255,0.55)] bg-white/[0.08]'
                  : canClickTrays
                    ? 'border border-white/35 hover:border-white/80 hover:bg-white/[0.06]'
                    : 'border border-transparent'
              }`}
            >
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-medium backdrop-blur-md transition-all inline-flex items-center gap-1 whitespace-nowrap ${
                  overlay.targetTray === 'visitor'
                    ? 'bg-white text-gray-950 shadow-lg'
                    : 'bg-black/65 text-white/85 border border-white/15'
                }`}
              >
                {overlay.targetTray === 'visitor' && <Check className="w-3 h-3 shrink-0" />}
                <span>访客盘</span>
                <span className="hidden sm:inline">（圆形）</span>
              </span>
            </button>

            {/* Right Real Dark Square Tray Hotspot: 同事盘 */}
            <button
              type="button"
              disabled={!canClickTrays}
              onClick={() => canClickTrays && onSelectTray('colleague')}
              aria-label="选择同事盘（方形盘）"
              style={{ left: '67.5%', top: '62%', width: '25.5%', height: '18%' }}
              className={`absolute z-20 rounded-xl transition-all duration-300 flex items-center justify-center ${
                canClickTrays ? 'cursor-pointer' : 'cursor-default'
              } ${
                overlay.targetTray === 'colleague'
                  ? 'border-2 border-white/95 shadow-[0_0_26px_rgba(255,255,255,0.55)] bg-white/[0.08]'
                  : canClickTrays
                    ? 'border border-white/35 hover:border-white/80 hover:bg-white/[0.06]'
                    : 'border border-transparent'
              }`}
            >
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-medium backdrop-blur-md transition-all inline-flex items-center gap-1 whitespace-nowrap ${
                  overlay.targetTray === 'colleague'
                    ? 'bg-white text-gray-950 shadow-lg'
                    : 'bg-black/65 text-white/85 border border-white/15'
                }`}
              >
                {overlay.targetTray === 'colleague' && <Check className="w-3 h-3 shrink-0" />}
                <span>同事盘</span>
                <span className="hidden sm:inline">（方形）</span>
              </span>
            </button>

            {/* Bottom Floating Stage Caption Pill */}
            <div className="absolute bottom-3 left-3.5 right-3.5 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
              <span className="px-3 py-1.5 rounded-xl bg-black/70 backdrop-blur-md border border-white/10 text-xs text-white/90">
                {busy
                  ? task.stage === 'stopping'
                    ? '正在模拟停止，请留意桌面…'
                    : taskDef?.runStages[task.runStageIndex] || '正在模拟执行'
                  : overlay.bottleMarker
                    ? `${overlay.bottleMarker.label}（示意标记叠加于桌面底图）`
                    : tray
                      ? `机械臂待命就绪 · 目标：把水瓶立着放进「${tray.name}」`
                      : '请直接点击图中左圆盘（访客盘）或右方盘（同事盘）'}
              </span>
            </div>
          </>
        )}

        {/* ============ OVERLAY 3: BUILT-IN GESTURE OVERLAY ON ROBOT PHOTO ============ */}
        {task && (task.taskId === 'greet' || task.taskId === 'nod') && taskDef && (
          <div className="absolute bottom-4 left-4 right-4 z-20 flex flex-wrap items-end justify-between gap-3 pointer-events-none">
            <div className="px-4 py-3 rounded-2xl bg-black/65 backdrop-blur-md border border-white/10 max-w-md">
              <p className="text-[11px] text-emerald-300 mb-0.5">开箱即会 · 无需教学</p>
              <p className="text-base font-medium text-white">{taskDef.title}</p>
              <p className="text-xs text-white/70 mt-0.5">
                {busy
                  ? task.stage === 'stopping'
                    ? '正在模拟停止…'
                    : taskDef.runStages[task.runStageIndex] || '正在模拟执行'
                  : taskDef.shortDesc}
              </p>
            </div>
          </div>
        )}

        {/* ============ OVERLAY 4: UNSUPPORTED TASK HONEST OVERLAY ============ */}
        {task && task.taskId === 'unsupported' && (
          <div className="absolute inset-0 z-20 bg-[#090A0F]/75 backdrop-blur-[3px] p-6 sm:p-8 flex flex-col justify-between">
            <div className="mt-8">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs text-white/80 mb-3">
                <Sparkles className="w-3.5 h-3.5" />
                能力边界如实说明
              </span>
              <h2 className="text-xl sm:text-2xl font-light text-white tracking-tight">
                「{task.unsupportedPrompt}」目前还学不了
              </h2>
              <p className="text-xs sm:text-sm text-white/70 mt-2 max-w-lg leading-relaxed">
                当前这台{robot.name}没有该任务的现成做法或现场示范，系统不会强行启动动作。你可以从右侧挑选已支持任务，或看下方长期视频教学路线。
              </p>
            </div>

            <div className="rounded-2xl border border-dashed border-white/20 bg-black/55 p-4">
              <div className="flex items-center gap-2 mb-2">
                <Video className="w-4 h-4 text-white/60" />
                <span className="text-xs font-medium text-white/85">
                  {LONG_TERM_PREVIEW.title}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] text-white/60">
                  {LONG_TERM_PREVIEW.badge}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {LONG_TERM_PREVIEW.steps.map((st, idx) => (
                  <p key={st} className="text-[11px] text-white/65 leading-relaxed">
                    <span className="text-white/40 mr-1">0{idx + 1}.</span>
                    {st}
                  </p>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
