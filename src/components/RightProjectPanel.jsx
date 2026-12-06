import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CirclePause,
  CirclePlay,
  Crosshair,
  Hand,
  Layers,
  Move,
  OctagonX,
  PackageCheck,
  Play,
  RotateCcw,
  Sparkles,
  Video
} from 'lucide-react';
import {
  LONG_TERM_PREVIEW,
  TASK_CATALOG,
  WATER_DEMO_FRAMES,
  WATER_TRAYS,
  getTaskById,
  getTrayById
} from '../data/tasks.js';
import {
  findVerifiedWaterSkill,
  hasPendingVerification,
  isWorkspaceBusy
} from '../state/platformStore.js';

const WATER_STEPPER_NODES = [
  { id: 'locate', label: '定位', Icon: Crosshair },
  { id: 'pick', label: '抓取', Icon: Hand },
  { id: 'move', label: '移动', Icon: Move },
  { id: 'place', label: '放置', Icon: PackageCheck }
];

const GESTURE_STEPPER_NODES = [
  { id: 'ready', label: '准备', Icon: Crosshair },
  { id: 'act', label: '动作', Icon: Hand },
  { id: 'reset', label: '复位', Icon: PackageCheck }
];

export default function RightProjectPanel({
  robot,
  workspace,
  demoFrameIndex,
  isDemoPlaying,
  practiceFrameIndex,
  onToggleDemoPlay,
  onSelectDemoFrame,
  onSelectPracticeFrame,
  onSelectTray,
  onStartPractice,
  onProceedToRun,
  onStartRun,
  onStopRun,
  onVerifyRun,
  onLaunchTask,
  onQuickPrompt
}) {
  const [panelTab, setPanelTab] = useState('projects'); // 'projects' | 'skills'
  const [roadmapOpen, setRoadmapOpen] = useState(false);

  const task = workspace.activeTask;
  const busy = isWorkspaceBusy(workspace);
  const pendingVerify = hasPendingVerification(workspace);
  const projectSwitchLocked = busy || pendingVerify;

  const builtinDef = getTaskById(robot.builtinTaskId);
  const waterDef = TASK_CATALOG['deliver-water'];
  const tray = task ? getTrayById(task.targetTray) : null;

  const visitorVerified = findVerifiedWaterSkill(workspace, 'visitor');
  const colleagueVerified = findVerifiedWaterSkill(workspace, 'colleague');

  const statusPill = (() => {
    if (!task) return { label: '待命', dot: 'bg-emerald-400' };
    if (task.taskId === 'unsupported') return { label: '暂不支持', dot: 'bg-white/40' };
    if (busy) return { label: task.stage === 'stopping' ? '停止中' : '模拟中', dot: 'bg-emerald-400 animate-pulse' };
    if (pendingVerify) return { label: '待核对', dot: 'bg-amber-300' };
    if (task.stage === 'verified_done') return { label: '已确认', dot: 'bg-emerald-400' };
    if (task.stage === 'ready_to_run' || task.stage === 'practice_ready') return { label: '就绪', dot: 'bg-emerald-400' };
    if (task.stage === 'practicing') return { label: '练习中', dot: 'bg-white animate-pulse' };
    return { label: '教学中', dot: 'bg-white/75' };
  })();

  // Compute completed count for horizontal 4-node / 3-node stepper (matches Reference Image 1)
  const completedNodeCount = (() => {
    if (!task) return 0;
    if (task.taskId === 'deliver-water') {
      if (task.stage === 'verified_done' || task.stage === 'awaiting_verify') return 4;
      if (task.stage === 'running' || task.stage === 'stopping') return Math.min(4, task.runStageIndex + 1);
      if (task.stage === 'ready_to_run' || task.stage === 'practice_ready') return 1;
      if (task.stage === 'practicing') return Math.min(3, task.practiceStageIndex + 1);
      if (task.targetTray) return 1;
      return 0;
    }
    if (task.taskId === 'greet' || task.taskId === 'nod') {
      if (task.stage === 'verified_done' || task.stage === 'awaiting_verify') return 3;
      if (task.stage === 'running' || task.stage === 'stopping') return Math.min(3, task.runStageIndex + 1);
      return 1;
    }
    return 0;
  })();

  const stepperNodes =
    task && (task.taskId === 'greet' || task.taskId === 'nod')
      ? GESTURE_STEPPER_NODES
      : WATER_STEPPER_NODES;

  const thumbnailSrc =
    !task || task.taskId === 'unsupported'
      ? './images/stage-standby.jpg'
      : getTaskById(task.taskId)?.imageSrc || './images/stage-standby.jpg';

  const cardTitle = !task
    ? `${robot.name}待命中`
    : task.taskId === 'unsupported'
      ? `暂不支持：${task.unsupportedPrompt}`
      : task.taskId === 'deliver-water'
        ? tray
          ? `送水到「${tray.name}」`
          : '抓取并放置矿泉水瓶'
        : builtinDef?.title || '开箱动作';

  const cardSub = !task
    ? '在下方对话框下命令，或从下方列表选任务'
    : task.taskId === 'unsupported'
      ? '无可用示范，可切换为下方本机支持任务'
      : task.taskId === 'deliver-water'
        ? tray
          ? `从起点抓起水瓶，立着放进${tray.sideLabel}`
          : '请在左侧桌面图或下方选出目标托盘'
        : builtinDef?.shortDesc || '';

  const handleProjectClick = (project) => {
    if (projectSwitchLocked) return;
    if (project.kind === 'builtin') {
      onLaunchTask({ taskId: robot.builtinTaskId });
      return;
    }
    if (project.kind === 'water') {
      if (project.verified) {
        onLaunchTask({ taskId: 'deliver-water', trayId: project.trayId });
      } else {
        onSelectTray(project.trayId);
      }
    }
  };

  return (
    <aside aria-label="当前任务控制与项目管理" className="flex flex-col gap-3.5 h-full">
      {/* ============ CARD 1: CURRENT TASK CONTROL (MATCHED TO REFERENCE IMAGE 1 TOP-RIGHT) ============ */}
      <div className="rounded-2xl bg-[#12141C]/92 border border-white/[0.08] p-3.5 space-y-2.5 shadow-[0_18px_40px_-24px_rgba(0,0,0,0.85)]">
        {/* Card Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-medium text-white">
            <Play className="w-3.5 h-3.5 text-white/80" />
            <span>当前任务控制</span>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/[0.06] border border-white/10 text-[11px] text-white/85">
            <span className={`w-1.5 h-1.5 rounded-full ${statusPill.dot}`} />
            {statusPill.label}
          </span>
        </div>

        {/* Task Thumbnail & Summary Row */}
        <div className="flex items-center gap-3">
          <img
            src={thumbnailSrc}
            alt={cardTitle}
            className="w-12 h-12 rounded-xl object-cover border border-white/10 shrink-0 bg-[#0A0B10]"
          />
          <div className="min-w-0">
            <p className="text-sm font-medium text-white truncate">{cardTitle}</p>
            <p className="text-xs text-white/55 truncate mt-0.5">{cardSub}</p>
          </div>
        </div>

        {/* Horizontal 4-Node / 3-Node Progress Stepper (Matched to Reference Image 1) */}
        {task && task.taskId !== 'unsupported' && (
          <div className="pt-1 pb-0.5">
            <div className="flex items-center justify-between gap-1">
              {stepperNodes.map((node, idx) => {
                const done = idx < completedNodeCount;
                const Icon = node.Icon;
                return (
                  <div key={node.id} className="flex items-center flex-1 last:flex-none">
                    <div className="flex flex-col items-center gap-1">
                      <div className="flex items-center gap-1 text-[11px] text-white/70">
                        <Icon className="w-3 h-3 text-white/55" />
                        <span>{node.label}</span>
                      </div>
                      <span
                        className={`w-4 h-4 rounded-full flex items-center justify-center border ${
                          done
                            ? 'bg-white text-gray-950 border-white'
                            : 'bg-transparent border-white/25 text-transparent'
                        }`}
                      >
                        <Check className="w-2.5 h-2.5" />
                      </span>
                    </div>
                    {idx < stepperNodes.length - 1 && (
                      <div
                        className={`h-[1px] flex-1 mx-1.5 mt-4 ${
                          idx < completedNodeCount - 1 ? 'bg-white/60' : 'bg-white/12'
                        }`}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Stage-Adaptive Primary & Secondary Pill Buttons */}
        {!task && (
          <div className="grid grid-cols-2 gap-2 pt-0.5">
            {robot.starterPrompts.map((item, idx) => (
              <button
                key={item.text}
                type="button"
                onClick={() => onQuickPrompt(item.text)}
                className={`py-2.5 px-3 rounded-full text-xs font-medium transition-all cursor-pointer truncate ${
                  idx === 0
                    ? 'bg-white text-gray-950 hover:bg-white/90'
                    : 'bg-white/[0.05] border border-white/15 text-white/85 hover:bg-white/[0.1]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        {task && task.taskId === 'unsupported' && (
          <div className="grid grid-cols-2 gap-2 pt-0.5">
            {robot.starterPrompts.map((item, idx) => (
              <button
                key={item.text}
                type="button"
                onClick={() => onQuickPrompt(item.text)}
                className={`py-2.5 px-3 rounded-full text-xs font-medium transition-all cursor-pointer truncate ${
                  idx === 0
                    ? 'bg-white text-gray-950 hover:bg-white/90'
                    : 'bg-white/[0.05] border border-white/15 text-white/85 hover:bg-white/[0.1]'
                }`}
              >
                改试：{item.label}
              </button>
            ))}
          </div>
        )}

        {/* Built-in Gesture Controls */}
        {task && (task.taskId === 'greet' || task.taskId === 'nod') && builtinDef && (
          <div className="space-y-2.5">
            {(task.stage === 'ready_to_run' || task.stage === 'stopped') && (
              <button
                type="button"
                onClick={onStartRun}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-full bg-white text-gray-950 text-xs sm:text-sm font-medium hover:bg-white/90 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                现在做一次（模拟演示）
              </button>
            )}

            {busy && (
              <button
                type="button"
                onClick={onStopRun}
                disabled={task.stage === 'stopping'}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-full bg-[#D93829] text-white text-xs sm:text-sm font-medium hover:opacity-90 disabled:opacity-60 cursor-pointer"
              >
                <OctagonX className="w-4 h-4" />
                {task.stage === 'stopping' ? '正在停止…' : '停止这次'}
              </button>
            )}

            {task.stage === 'awaiting_verify' && (
              <div className="space-y-2">
                <p className="text-xs text-white/80">{builtinDef.verifyQuestion}</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onVerifyRun(true)}
                    className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full bg-white text-gray-950 text-xs font-medium hover:bg-white/90 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    做好了
                  </button>
                  <button
                    type="button"
                    onClick={() => onVerifyRun(false)}
                    className="py-2.5 px-3 rounded-full bg-white/[0.05] border border-white/15 text-white/80 text-xs hover:bg-white/10 cursor-pointer"
                  >
                    没做好
                  </button>
                </div>
              </div>
            )}

            {task.stage === 'verified_done' && (
              <button
                type="button"
                onClick={onStartRun}
                className="w-full py-2.5 px-5 rounded-full bg-white text-gray-950 text-xs sm:text-sm font-medium hover:bg-white/90 cursor-pointer"
              >
                再做一次
              </button>
            )}
          </div>
        )}

        {/* Deliver-Water Controls */}
        {task && task.taskId === 'deliver-water' && (
          <div className="space-y-2.5">
            {/* Teach: compact demo strip + tray pills + Start Practice */}
            {(task.stage === 'clarify_scope' ||
              task.stage === 'need_tray' ||
              task.stage === 'ready_to_practice') && (
              <>
                <div className="flex items-center justify-between gap-2 text-[11px] text-white/55">
                  <span>示范三步：</span>
                  <div className="flex items-center gap-1">
                    {WATER_DEMO_FRAMES.map((frame, idx) => (
                      <button
                        key={frame.id}
                        type="button"
                        onClick={() => onSelectDemoFrame(idx)}
                        className={`px-2 py-0.5 rounded-md border text-[10px] cursor-pointer ${
                          demoFrameIndex === idx
                            ? 'bg-white/15 border-white/35 text-white'
                            : 'border-white/10 text-white/50 hover:text-white'
                        }`}
                      >
                        {frame.title}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={onToggleDemoPlay}
                      className="p-1 text-white/60 hover:text-white cursor-pointer"
                      aria-label={isDemoPlaying ? '暂停示范' : '播放示范'}
                    >
                      {isDemoPlaying ? <CirclePause className="w-3.5 h-3.5" /> : <CirclePlay className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {WATER_TRAYS.map((item) => {
                    const selected = task.targetTray === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectTray(item.id)}
                        className={`py-2 px-3 rounded-full text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                          selected
                            ? 'bg-white text-gray-950 font-medium'
                            : 'bg-white/[0.05] border border-white/15 text-white/80 hover:bg-white/[0.1]'
                        }`}
                      >
                        {selected && <Check className="w-3.5 h-3.5" />}
                        <span>{item.name}</span>
                      </button>
                    );
                  })}
                </div>

                {tray && (
                  <button
                    type="button"
                    onClick={onStartPractice}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-5 rounded-full bg-white text-gray-950 text-xs sm:text-sm font-medium hover:bg-white/90 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    照这样练（{tray.name}）
                  </button>
                )}
              </>
            )}

            {/* Practice */}
            {(task.stage === 'practicing' || task.stage === 'practice_ready') && tray && (
              <>
                {task.stage === 'practicing' ? (
                  <p className="text-xs text-white/60">
                    正在按「{tray.name}」生成练习预览，真机静止中，随时可打字改盘…
                  </p>
                ) : (
                  <>
                    <div className="grid grid-cols-3 gap-1.5">
                      {WATER_DEMO_FRAMES.map((frame, idx) => (
                        <button
                          key={frame.id}
                          type="button"
                          onClick={() => onSelectPracticeFrame(idx)}
                          className={`py-1.5 px-2 rounded-lg border text-[11px] cursor-pointer ${
                            practiceFrameIndex === idx
                              ? 'bg-white text-gray-950 border-white font-medium'
                              : 'bg-white/[0.04] border-white/10 text-white/70 hover:bg-white/[0.08]'
                          }`}
                        >
                          {frame.stepNo} {frame.title}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={onProceedToRun}
                        className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full bg-white text-gray-950 text-xs font-medium hover:bg-white/90 cursor-pointer"
                      >
                        准备试一次
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onSelectTray(tray.id === 'visitor' ? 'colleague' : 'visitor')
                        }
                        className="inline-flex items-center justify-center gap-1 py-2.5 px-3 rounded-full bg-white/[0.05] border border-white/15 text-white/80 text-xs hover:bg-white/10 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        换{tray.id === 'visitor' ? '同事盘' : '访客盘'}
                      </button>
                    </div>
                  </>
                )}
              </>
            )}

            {/* Ready / Running / Stopped */}
            {(task.stage === 'ready_to_run' ||
              task.stage === 'running' ||
              task.stage === 'stopping' ||
              task.stage === 'stopped') &&
              tray && (
                <>
                  {busy ? (
                    <button
                      type="button"
                      onClick={onStopRun}
                      disabled={task.stage === 'stopping'}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-full bg-[#D93829] text-white text-xs sm:text-sm font-medium hover:opacity-90 disabled:opacity-60 cursor-pointer"
                    >
                      <OctagonX className="w-4 h-4" />
                      {task.stage === 'stopping' ? '正在停止…' : '停止这次'}
                    </button>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={onStartRun}
                        className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full bg-white text-gray-950 text-xs font-medium hover:bg-white/90 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        {task.origin === 'reused_verified' ? '现在做一次' : '开始试做'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onSelectTray(tray.id === 'visitor' ? 'colleague' : 'visitor')
                        }
                        className="py-2.5 px-3 rounded-full bg-white/[0.05] border border-white/15 text-white/80 text-xs hover:bg-white/10 cursor-pointer"
                      >
                        改送另一盘
                      </button>
                    </div>
                  )}
                </>
              )}

            {/* Verification Gate */}
            {task.stage === 'awaiting_verify' && tray && (
              <div className="space-y-2">
                <p className="text-xs text-white/85">{waterDef.getVerifyQuestion(tray)}</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onVerifyRun(true)}
                    className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full bg-white text-gray-950 text-xs font-medium hover:bg-white/90 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    确认放对了
                  </button>
                  <button
                    type="button"
                    onClick={() => onVerifyRun(false)}
                    className="py-2.5 px-3 rounded-full bg-white/[0.05] border border-white/15 text-white/80 text-xs hover:bg-white/10 cursor-pointer"
                  >
                    没放对
                  </button>
                </div>
                <p className="text-[10px] text-white/45 text-center">
                  未经确认不会写入本机本领库
                </p>
              </div>
            )}

            {/* Verified Done */}
            {task.stage === 'verified_done' && tray && (
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 text-[11px] text-emerald-300">
                  <Sparkles className="w-3.5 h-3.5" />
                  已写入{robot.name}本领库（演示记录）
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onStartRun}
                    className="py-2.5 px-3 rounded-full bg-white text-gray-950 text-xs font-medium hover:bg-white/90 cursor-pointer"
                  >
                    照上次再做一次
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSelectTray(tray.id === 'visitor' ? 'colleague' : 'visitor')
                    }
                    className="py-2.5 px-3 rounded-full bg-white/[0.05] border border-white/15 text-white/80 text-xs hover:bg-white/10 cursor-pointer"
                  >
                    教送另一盘
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ============ CARD 2: TASK PROJECTS & SKILLS (MATCHED TO REFERENCE IMAGE 1 BOTTOM-RIGHT) ============ */}
      <div className="rounded-2xl bg-[#12141C]/92 border border-white/[0.08] p-3.5 flex-1 flex flex-col justify-between gap-2.5 shadow-[0_18px_40px_-24px_rgba(0,0,0,0.85)]">
        <div className="space-y-3">
          {/* Header + Counters */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-medium text-white">
              <Layers className="w-4 h-4 text-white/75" />
              <span>任务项目与本领</span>
            </div>
            <span className="text-[11px] text-white/45">
              项目 3 &nbsp;|&nbsp; 本领 {workspace.verifiedSkills.length + 1}
            </span>
          </div>

          {/* Segmented Capsule Switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-white/[0.04] border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setPanelTab('projects')}
              className={`py-1.5 rounded-full text-xs transition-all cursor-pointer ${
                panelTab === 'projects'
                  ? 'bg-white text-gray-950 font-medium'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              任务项目
            </button>
            <button
              type="button"
              onClick={() => setPanelTab('skills')}
              className={`py-1.5 rounded-full text-xs transition-all cursor-pointer ${
                panelTab === 'skills'
                  ? 'bg-white text-gray-950 font-medium'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              机器人本领
            </button>
          </div>

          {projectSwitchLocked && (
            <p className="text-[11px] text-white/55 px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/10">
              {busy ? '模拟执行中，结束后可切换项目。' : '请先完成上方结果核对，再切换项目。'}
            </p>
          )}

          {/* List Content */}
          {panelTab === 'projects' ? (
            <div className="space-y-2">
              {builtinDef && (
                <button
                  type="button"
                  disabled={projectSwitchLocked}
                  onClick={() => handleProjectClick({ kind: 'builtin' })}
                  className={`w-full text-left p-2.5 rounded-xl border transition-colors flex items-center justify-between gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    task && task.taskId === builtinDef.id
                      ? 'bg-white/[0.09] border-white/30'
                      : 'bg-white/[0.03] border-white/[0.07] hover:bg-white/[0.07]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-white/[0.06] flex items-center justify-center shrink-0">
                      <Hand className="w-3.5 h-3.5 text-white/80" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white truncate">{builtinDef.title}</p>
                      <p className="text-[11px] text-white/45 truncate">日常接待 · 开箱即用</p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/[0.08] text-[10px] text-white/85 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    就绪
                  </span>
                </button>
              )}

              <button
                type="button"
                disabled={projectSwitchLocked}
                onClick={() =>
                  handleProjectClick({
                    kind: 'water',
                    trayId: 'visitor',
                    verified: Boolean(visitorVerified)
                  })
                }
                className={`w-full text-left p-2.5 rounded-xl border transition-colors flex items-center justify-between gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  task && task.taskId === 'deliver-water' && task.targetTray === 'visitor'
                    ? 'bg-white/[0.09] border-white/30'
                    : 'bg-white/[0.03] border-white/[0.07] hover:bg-white/[0.07]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-white/[0.06] flex items-center justify-center shrink-0">
                    <Play className="w-3 h-3 text-white/75" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-white truncate">送水 · 访客盘（圆形）</p>
                    <p className="text-[11px] text-white/45 truncate">
                      {visitorVerified ? `演示记录 · ${visitorVerified.verifiedAt}` : '桌面抓取与放置'}
                    </p>
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] shrink-0 ${
                    visitorVerified
                      ? 'bg-emerald-400/15 text-emerald-300'
                      : 'bg-white/[0.06] text-white/55'
                  }`}
                >
                  {visitorVerified ? '已学会' : '待教'}
                </span>
              </button>

              <button
                type="button"
                disabled={projectSwitchLocked}
                onClick={() =>
                  handleProjectClick({
                    kind: 'water',
                    trayId: 'colleague',
                    verified: Boolean(colleagueVerified)
                  })
                }
                className={`w-full text-left p-2.5 rounded-xl border transition-colors flex items-center justify-between gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  task && task.taskId === 'deliver-water' && task.targetTray === 'colleague'
                    ? 'bg-white/[0.09] border-white/30'
                    : 'bg-white/[0.03] border-white/[0.07] hover:bg-white/[0.07]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-white/[0.06] flex items-center justify-center shrink-0">
                    <Play className="w-3 h-3 text-white/75" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-white truncate">送水 · 同事盘（方形）</p>
                    <p className="text-[11px] text-white/45 truncate">
                      {colleagueVerified ? `演示记录 · ${colleagueVerified.verifiedAt}` : '桌面抓取与放置'}
                    </p>
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] shrink-0 ${
                    colleagueVerified
                      ? 'bg-emerald-400/15 text-emerald-300'
                      : 'bg-white/[0.06] text-white/55'
                  }`}
                >
                  {colleagueVerified ? '已学会' : '待教'}
                </span>
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {builtinDef && (
                <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.07] flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-white">{builtinDef.title}</p>
                    <p className="text-[10px] text-white/45">开箱即会</p>
                  </div>
                  <button
                    type="button"
                    disabled={projectSwitchLocked}
                    onClick={() => onLaunchTask({ taskId: builtinDef.id })}
                    className="px-3 py-1 rounded-full bg-white text-gray-950 text-[11px] font-medium disabled:opacity-40 cursor-pointer"
                  >
                    使用
                  </button>
                </div>
              )}
              {workspace.verifiedSkills.length === 0 ? (
                <p className="text-xs text-white/45 py-1.5">
                  暂无新教并确认的本领，教完点「确认放对了」即自动收录。
                </p>
              ) : (
                workspace.verifiedSkills.map((skill) => (
                  <div
                    key={skill.id}
                    className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-white truncate">{skill.label}</p>
                        <p className="text-[10px] text-white/45">演示记录 · {skill.verifiedAt}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={projectSwitchLocked}
                      onClick={() =>
                        onLaunchTask({ taskId: 'deliver-water', trayId: skill.trayId })
                      }
                      className="px-3 py-1 rounded-full bg-white text-gray-950 text-[11px] font-medium shrink-0 disabled:opacity-40 cursor-pointer"
                    >
                      复用
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Grayed-out Long-term Video Teaching Row */}
        <div className="pt-2 border-t border-white/[0.07]">
          <button
            type="button"
            onClick={() => setRoadmapOpen((p) => !p)}
            className="w-full rounded-xl border border-dashed border-white/15 bg-white/[0.02] p-2.5 flex items-center justify-between gap-2 text-left cursor-pointer"
            aria-expanded={roadmapOpen}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Video className="w-3.5 h-3.5 text-white/45 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-medium text-white/65 truncate">
                  {LONG_TERM_PREVIEW.title}
                </p>
                <p className="text-[10px] text-white/40">{LONG_TERM_PREVIEW.badge}</p>
              </div>
            </div>
            <span className="text-white/45 shrink-0">
              {roadmapOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </span>
          </button>

          <AnimatePresence>
            {roadmapOpen && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="mt-2 px-1.5 space-y-1">
                  {LONG_TERM_PREVIEW.steps.map((st, idx) => (
                    <p key={st} className="text-[11px] text-white/50">
                      0{idx + 1}. {st}
                    </p>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </aside>
  );
}
