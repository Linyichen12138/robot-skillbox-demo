import { motion } from 'motion/react';
import { DEMO_FRAMES, TRAYS } from '../data/demoData.js';

const SOURCE_LABELS = {
  home: '真实桌面示意图 · 未连接真机（模拟演示）',
  demo: '看别人示范 · 仅供参考',
  pick: '示范预览与选盘 · 点桌面上的盘指定落点',
  practice: '练习画面（模拟预览）· 真机保持静止',
  live: '模拟演示 · 未连接真机（接入后由设备回执驱动）'
};

export const START_POS = { x: 320, y: 292 };
export const TRAY_CENTERS = {
  visitor: { x: 158, y: 214 },
  colleague: { x: 482, y: 214 }
};

export function computeDeskPose({ mode, selectedTray, activeFrameIndex }) {
  const targetTrayId = selectedTray || 'visitor';

  if (mode === 'home' || activeFrameIndex < 0) {
    const armTip = selectedTray
      ? { x: 320 + (TRAY_CENTERS[selectedTray].x - 320) * 0.12, y: 124 }
      : { x: 320, y: 122 };
    return { bottlePos: START_POS, armTip, gripperClosed: false };
  }

  // In 'pick', 'demo', 'practice', and 'live', animate the 3-step trajectory cleanly
  const dest = TRAY_CENTERS[targetTrayId] || TRAY_CENTERS.visitor;
  if (activeFrameIndex === 0) {
    return {
      bottlePos: START_POS,
      armTip: { x: START_POS.x, y: START_POS.y - 12 },
      gripperClosed: true
    };
  }
  if (activeFrameIndex === 1) {
    const mid = {
      x: (START_POS.x + dest.x) / 2,
      y: (START_POS.y + dest.y) / 2 - 22
    };
    return {
      bottlePos: mid,
      armTip: { x: mid.x, y: mid.y - 12 },
      gripperClosed: true
    };
  }
  return {
    bottlePos: dest,
    armTip: { x: dest.x + (dest.x < 320 ? 36 : -36), y: dest.y - 68 },
    gripperClosed: false
  };
}

export default function DeskSceneVisual({
  mode = 'home', // home | demo | pick | practice | live
  robot,
  selectedTray = null,
  activeFrameIndex = 0, // 0: pick, 1: move, 2: place
  isMoving = false,
  onSelectTray
}) {
  const interactive = mode === 'pick' && typeof onSelectTray === 'function';
  const targetTrayId = mode === 'demo' ? 'visitor' : selectedTray;
  const pathTrayId = targetTrayId || (mode === 'pick' ? 'visitor' : null);
  const { bottlePos, armTip, gripperClosed } = computeDeskPose({
    mode,
    selectedTray: targetTrayId,
    activeFrameIndex
  });

  const currentFrameMeta = DEMO_FRAMES[activeFrameIndex] || DEMO_FRAMES[0];

  const badgeTone =
    mode === 'live'
      ? isMoving
        ? 'bg-[#1C2E1E] text-white border-[#1C2E1E]'
        : 'bg-[#FAFBF9] text-[#1C2E1E] border-[#DCE4DC]'
      : mode === 'practice'
        ? 'bg-[#EAECE9] text-[#1C2E1E] border-[#D5DDD5]'
        : 'bg-white/95 text-[#5A635A] border-[#EAECE9]';

  return (
    <div className="relative w-full rounded-[28px] bg-[#FAFBF9] border border-[#EAECE9] p-4 sm:p-6 shadow-[0_24px_60px_-36px_rgba(28,46,30,0.16)] overflow-hidden">
      {/* Top Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <span
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border ${badgeTone}`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              mode === 'live' && isMoving ? 'bg-[#8CE07A] animate-pulse' : 'bg-[#4D6D47]'
            }`}
            aria-hidden="true"
          />
          {SOURCE_LABELS[mode]}
        </span>

        <span className="text-xs text-[#738273]">
          {robot.name} · {robot.modelLabel}（{robot.sticker}）
        </span>
      </div>

      {/* Main Architectural Tabletop SVG */}
      <div className="relative w-full aspect-[16/10] rounded-2xl bg-white border border-[#ECEFEC] overflow-hidden">
        {mode === 'pick' && (
          <div className="absolute top-3 right-3 z-10 px-2.5 py-1 rounded-full bg-white/90 border border-[#EAECE9] text-[11px] text-[#5A635A] pointer-events-none">
            {selectedTray ? '按你选的盘示范' : '看别人示范'} · {currentFrameMeta.stepNo}{' '}
            {currentFrameMeta.title}
          </div>
        )}

        <svg
          viewBox="0 0 640 400"
          className="w-full h-full block select-none"
          role="img"
          aria-label="桌面互动示意图，包含起点水瓶、圆形访客盘与方形同事盘"
        >
          <defs>
            <pattern id="subtleGrid" width="32" height="32" patternUnits="userSpaceOnUse">
              <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#F2F4F2" strokeWidth="1" />
            </pattern>
            <linearGradient id="tableSurface" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FDFDFB" />
              <stop offset="100%" stopColor="#F5F7F4" />
            </linearGradient>
            <linearGradient id="bottleBody" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#DCEEF7" />
              <stop offset="45%" stopColor="#F3FAFD" />
              <stop offset="100%" stopColor="#C3E1F0" />
            </linearGradient>
          </defs>

          <rect width="640" height="400" fill="url(#subtleGrid)" />

          {/* Tabletop Slab */}
          <rect
            x="44"
            y="108"
            width="552"
            height="252"
            rx="24"
            fill="url(#tableSurface)"
            stroke="#DFE5DF"
            strokeWidth="1.5"
          />
          <text x="64" y="134" fill="#8C998C" fontSize="11" fontWeight="500">
            桌面安全区 · 站在桌边线外观看
          </text>

          {/* Planned / Demo Path Curve */}
          {pathTrayId && (
            <motion.path
              key={pathTrayId + (selectedTray ? '-chosen' : '-demo')}
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: selectedTray ? 1 : 0.4 }}
              transition={{ duration: 0.45, ease: 'easeOut' }}
              d={
                pathTrayId === 'visitor'
                  ? 'M 320 292 Q 245 205 158 214'
                  : 'M 320 292 Q 395 205 482 214'
              }
              fill="none"
              stroke="#4D6D47"
              strokeWidth="2.5"
              strokeDasharray="6 6"
              strokeLinecap="round"
            />
          )}

          {/* Left Tray: 访客盘 (Circle) */}
          {(() => {
            const tray = TRAYS[0];
            const isSelected = targetTrayId === tray.id;
            return (
              <g
                onClick={interactive ? () => onSelectTray(tray.id) : undefined}
                className={interactive ? 'cursor-pointer group' : ''}
                role={interactive ? 'button' : undefined}
                tabIndex={interactive ? 0 : undefined}
                aria-label="选择访客盘（圆形盘）"
                onKeyDown={
                  interactive
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectTray(tray.id);
                        }
                      }
                    : undefined
                }
              >
                {isSelected && (
                  <circle
                    cx="158"
                    cy="214"
                    r="66"
                    fill="none"
                    stroke="#1C2E1E"
                    strokeWidth="2"
                    strokeDasharray="4 4"
                    opacity="0.45"
                  />
                )}
                <circle
                  cx="158"
                  cy="214"
                  r="56"
                  fill={isSelected ? '#EAECE9' : '#FFFFFF'}
                  stroke={isSelected ? '#1C2E1E' : '#CFD8CF'}
                  strokeWidth={isSelected ? '3' : '1.75'}
                />
                <circle
                  cx="158"
                  cy="214"
                  r="42"
                  fill="none"
                  stroke={isSelected ? '#4D6D47' : '#E6ECE6'}
                  strokeWidth="1.25"
                />
                <text
                  x="158"
                  y="294"
                  textAnchor="middle"
                  fill={isSelected ? '#1C2E1E' : '#5A635A'}
                  fontSize="14"
                  fontWeight={isSelected ? '600' : '500'}
                >
                  访客盘（圆形）
                </text>
                {interactive && !isSelected && (
                  <text x="158" y="218" textAnchor="middle" fill="#738273" fontSize="12">
                    点这里选
                  </text>
                )}
              </g>
            );
          })()}

          {/* Right Tray: 同事盘 (Square) */}
          {(() => {
            const tray = TRAYS[1];
            const isSelected = targetTrayId === tray.id;
            return (
              <g
                onClick={interactive ? () => onSelectTray(tray.id) : undefined}
                className={interactive ? 'cursor-pointer group' : ''}
                role={interactive ? 'button' : undefined}
                tabIndex={interactive ? 0 : undefined}
                aria-label="选择同事盘（方形盘）"
                onKeyDown={
                  interactive
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectTray(tray.id);
                        }
                      }
                    : undefined
                }
              >
                {isSelected && (
                  <rect
                    x="418"
                    y="150"
                    width="128"
                    height="128"
                    rx="22"
                    fill="none"
                    stroke="#1C2E1E"
                    strokeWidth="2"
                    strokeDasharray="4 4"
                    opacity="0.45"
                  />
                )}
                <rect
                  x="426"
                  y="158"
                  width="112"
                  height="112"
                  rx="16"
                  fill={isSelected ? '#EAECE9' : '#FFFFFF'}
                  stroke={isSelected ? '#1C2E1E' : '#CFD8CF'}
                  strokeWidth={isSelected ? '3' : '1.75'}
                />
                <rect
                  x="440"
                  y="172"
                  width="84"
                  height="84"
                  rx="10"
                  fill="none"
                  stroke={isSelected ? '#4D6D47' : '#E6ECE6'}
                  strokeWidth="1.25"
                />
                <text
                  x="482"
                  y="294"
                  textAnchor="middle"
                  fill={isSelected ? '#1C2E1E' : '#5A635A'}
                  fontSize="14"
                  fontWeight={isSelected ? '600' : '500'}
                >
                  同事盘（方形）
                </text>
                {interactive && !isSelected && (
                  <text x="482" y="218" textAnchor="middle" fill="#738273" fontSize="12">
                    点这里选
                  </text>
                )}
              </g>
            );
          })()}

          {/* Water Bottle Start Marker */}
          <circle
            cx={START_POS.x}
            cy={START_POS.y}
            r="28"
            fill="none"
            stroke="#B6C4B6"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <text x={START_POS.x} y={START_POS.y + 44} textAnchor="middle" fill="#738273" fontSize="12">
            水瓶起点标记
          </text>

          {/* Animated Sealed Water Bottle */}
          <motion.g
            initial={{ x: bottlePos.x, y: bottlePos.y }}
            animate={{ x: bottlePos.x, y: bottlePos.y }}
            transition={{ type: 'spring', stiffness: 120, damping: 18 }}
          >
            <ellipse cx="0" cy="14" rx="14" ry="6" fill="#1C2E1E" opacity="0.12" />
            <rect
              x="-12"
              y="-24"
              width="24"
              height="36"
              rx="6"
              fill="url(#bottleBody)"
              stroke="#6A9BB3"
              strokeWidth="1.5"
            />
            <rect x="-12" y="-8" width="24" height="10" fill="#1C2E1E" opacity="0.82" />
            <rect
              x="-6"
              y="-31"
              width="12"
              height="7"
              rx="2"
              fill="#E3F2F9"
              stroke="#6A9BB3"
              strokeWidth="1"
            />
            <rect x="-7" y="-36" width="14" height="6" rx="2" fill="#1C2E1E" />
          </motion.g>

          {/* Robot Base & Articulated Arm at Top Edge */}
          <g>
            <rect x="252" y="26" width="136" height="52" rx="18" fill="#1C2E1E" />
            <circle cx="282" cy="52" r="5" fill="#8CE07A" />
            <text x="332" y="56" textAnchor="middle" fill="#FFFFFF" fontSize="13" fontWeight="500">
              {robot.name} · {robot.modelLabel}
            </text>

            <motion.line
              x1="320"
              y1="78"
              x2={armTip.x}
              y2={armTip.y}
              initial={{ x2: armTip.x, y2: armTip.y }}
              animate={{ x2: armTip.x, y2: armTip.y }}
              transition={{ type: 'spring', stiffness: 110, damping: 18 }}
              stroke="#2C3E2E"
              strokeWidth="10"
              strokeLinecap="round"
            />
            <motion.line
              x1="320"
              y1="78"
              x2={armTip.x}
              y2={armTip.y}
              initial={{ x2: armTip.x, y2: armTip.y }}
              animate={{ x2: armTip.x, y2: armTip.y }}
              transition={{ type: 'spring', stiffness: 110, damping: 18 }}
              stroke="#EAECE9"
              strokeWidth="2.5"
              strokeLinecap="round"
            />

            <motion.g
              initial={{ x: armTip.x, y: armTip.y }}
              animate={{ x: armTip.x, y: armTip.y }}
              transition={{ type: 'spring', stiffness: 110, damping: 18 }}
            >
              <circle cx="0" cy="0" r="10" fill="#1C2E1E" />
              <circle cx="0" cy="0" r="4" fill="#FFFFFF" />
              <path
                d={gripperClosed ? 'M -7 6 L -9 18 L -4 20' : 'M -9 6 L -15 18 L -11 20'}
                fill="none"
                stroke="#1C2E1E"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <path
                d={gripperClosed ? 'M 7 6 L 9 18 L 4 20' : 'M 9 6 L 15 18 L 11 20'}
                fill="none"
                stroke="#1C2E1E"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </motion.g>
          </g>
        </svg>
      </div>

      {/* Bottom Legend Bar */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#738273]">
        <span>
          {interactive
            ? '提示：可直接点图中「访客盘」或「同事盘」，与眼前桌上实物形状一致'
            : selectedTray
              ? `本轮目标：把水瓶立着放进「${selectedTray === 'visitor' ? '访客盘（圆形）' : '同事盘（方形）'}」`
              : '桌上放 1 瓶密封常温水、1 个圆形访客盘和 1 个方形同事盘'}
        </span>
        <span className="text-[#4D6D47] font-medium">{robot.location}</span>
      </div>
    </div>
  );
}
