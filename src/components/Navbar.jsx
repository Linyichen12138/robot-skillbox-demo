import { useState } from 'react';
import { Bot, Cpu, Menu, Plus, X } from 'lucide-react';
import { ROBOTS } from '../data/tasks.js';
import { hasPendingVerification, isWorkspaceBusy } from '../state/platformStore.js';

function SkillBoxLogo() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className="text-white shrink-0"
    >
      <rect x="2" y="2" width="8.5" height="8.5" rx="2" />
      <rect x="13.5" y="2" width="8.5" height="8.5" rx="2" />
      <rect x="2" y="13.5" width="8.5" height="8.5" rx="2" />
      <rect x="13.5" y="13.5" width="8.5" height="8.5" rx="2" />
    </svg>
  );
}

export default function Navbar({
  activeRobot,
  workspace,
  allWorkspaces,
  onSelectRobot,
  onNewConversation
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const busy = isWorkspaceBusy(workspace);
  const pendingVerify = hasPendingVerification(workspace);

  return (
    <>
      <header className="relative z-[60] w-full rounded-2xl bg-[#12141C]/92 backdrop-blur-xl border border-white/[0.08] px-4 sm:px-5 py-2.5 flex items-center justify-between shadow-[0_12px_40px_-20px_rgba(0,0,0,0.85)]">
        {/* Left: 4-square Brand Mark + SKILLBOX */}
        <button
          type="button"
          disabled={busy || pendingVerify}
          onClick={onNewConversation}
          className="flex items-center gap-2.5 text-left disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          aria-label="回到待命主舞台"
        >
          <SkillBoxLogo />
          <span className="text-[15px] font-medium tracking-[0.16em] uppercase text-white">
            SKILLBOX
          </span>
        </button>

        {/* Center: Frosted Capsule Device Switcher (Desktop) */}
        <nav
          aria-label="切换眼前机器人"
          className="hidden md:flex items-center gap-1 bg-white/[0.04] border border-white/[0.08] rounded-full p-1"
        >
          {ROBOTS.map((robot, idx) => {
            const isSelected = robot.id === activeRobot.id;
            const ws = allWorkspaces[robot.id];
            const count = ws ? ws.verifiedSkills.length : 0;
            const Icon = idx === 0 ? Cpu : Bot;
            return (
              <button
                key={robot.id}
                type="button"
                disabled={busy}
                onClick={() => onSelectRobot(robot.id)}
                className={`text-xs sm:text-[13px] font-medium px-4 py-1.5 rounded-full transition-all flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed ${
                  isSelected
                    ? 'bg-white text-gray-950 shadow-sm'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>
                  {robot.name} · {robot.modelLabel}
                </span>
                <span
                  className={`text-[11px] ${
                    isSelected ? 'text-gray-500' : 'text-white/40'
                  }`}
                >
                  {robot.sticker}
                  {count > 0 ? ` · +${count}` : ''}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Right: Pure White New Task Button (Desktop) */}
        <div className="hidden md:flex items-center gap-2.5">
          <button
            type="button"
            disabled={busy || pendingVerify || (workspace.messages.length === 0 && !workspace.activeTask)}
            onClick={onNewConversation}
            className="flex items-center gap-1.5 bg-white text-gray-950 text-xs sm:text-[13px] font-medium px-4 py-2 rounded-xl hover:bg-white/90 disabled:opacity-35 disabled:cursor-not-allowed transition-all cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>新建对话</span>
          </button>
        </div>

        {/* Mobile Controls */}
        <div className="flex md:hidden items-center gap-2">
          <span className="px-2.5 py-1 rounded-full bg-white/[0.07] border border-white/10 text-xs text-white/85">
            {activeRobot.name} · {activeRobot.sticker}
          </span>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="text-white p-2 relative w-9 h-9 flex items-center justify-center rounded-xl bg-white/[0.06] border border-white/10"
            aria-label={menuOpen ? '关闭菜单' : '打开菜单'}
            aria-expanded={menuOpen}
          >
            <span
              className={`absolute transition-all duration-300 ${
                menuOpen ? 'opacity-100 rotate-0' : 'opacity-0 rotate-90'
              }`}
            >
              <X className="w-4 h-4" />
            </span>
            <span
              className={`absolute transition-all duration-300 ${
                menuOpen ? 'opacity-0 -rotate-90' : 'opacity-100 rotate-0'
              }`}
            >
              <Menu className="w-4 h-4" />
            </span>
          </button>
        </div>
      </header>

      {/* Mobile Backdrop */}
      <div
        onClick={() => setMenuOpen(false)}
        className={`fixed inset-0 z-[54] bg-black/65 backdrop-blur-sm md:hidden transition-opacity duration-300 ${
          menuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        aria-hidden={!menuOpen}
      />

      {/* Mobile Dropdown */}
      <div
        className={`fixed top-16 left-3 right-3 z-[55] rounded-2xl bg-[#12141C]/98 backdrop-blur-xl p-5 border border-white/10 flex flex-col gap-0 md:hidden transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] origin-top shadow-2xl ${
          menuOpen
            ? 'translate-y-0 opacity-100 scale-y-100'
            : '-translate-y-3 opacity-0 scale-y-95 pointer-events-none'
        }`}
        aria-hidden={!menuOpen}
      >
        <p className="text-xs text-white/45 mb-2">切换眼前机器人（各机项目与对话独立）</p>
        {ROBOTS.map((robot, i) => {
          const isSelected = robot.id === activeRobot.id;
          return (
            <button
              key={robot.id}
              type="button"
              disabled={busy}
              onClick={() => {
                onSelectRobot(robot.id);
                setMenuOpen(false);
              }}
              style={{ transitionDelay: menuOpen ? `${50 + i * 35}ms` : '0ms' }}
              className={`py-3.5 border-b border-white/[0.06] text-left flex items-center justify-between transition-all duration-300 ${
                isSelected ? 'text-white font-medium' : 'text-white/65'
              }`}
            >
              <span className="text-sm">
                {robot.name} · {robot.modelLabel}
              </span>
              <span className="text-xs text-white/50">
                {robot.sticker} {isSelected ? '· 当前' : ''}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          disabled={busy || pendingVerify || (workspace.messages.length === 0 && !workspace.activeTask)}
          onClick={() => {
            setMenuOpen(false);
            onNewConversation();
          }}
          className="mt-4 w-full py-2.5 rounded-xl bg-white text-gray-950 text-sm font-medium disabled:opacity-40"
        >
          新建对话
        </button>
      </div>
    </>
  );
}
