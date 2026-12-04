import { useState } from 'react';
import { NAV_STEPS, ROBOTS } from '../data/demoData.js';
import {
  canAccessLearnStep,
  hasPendingVerification,
  isDeviceBusy,
  isPracticeValidForSelection
} from '../state/sessionStore.js';

export default function Navbar({
  activeRobot,
  session,
  onNavigate,
  onSelectRobot,
  onOpenPocket
}) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const busy = isDeviceBusy(session);

  const canEnterStep = (stepId) => {
    if (busy) return false;
    if (stepId === 'home' || stepId === 'teach') return true;
    if (stepId === 'learn') return canAccessLearnStep(session);
    if (stepId === 'use') {
      return isPracticeValidForSelection(session) || hasPendingVerification(session);
    }
    return false;
  };

  const activeNavId = session.step === 'verify' ? 'use' : session.step;
  const learnedCount = session.verifiedSkills.length;

  const handleNavClick = (stepId) => {
    if (!canEnterStep(stepId)) return;
    onNavigate(stepId);
    setIsMobileMenuOpen(false);
  };

  return (
    <>
      <header className="fixed top-0 inset-x-0 z-20 px-5 sm:px-8 py-4 sm:py-5 flex flex-row justify-between items-center bg-white/90 backdrop-blur-md border-b border-[#F1F3F1]">
        {/* Left: Brand */}
        <button
          type="button"
          onClick={() => handleNavClick('home')}
          disabled={busy}
          className="flex flex-row items-center gap-2.5 text-left group disabled:cursor-not-allowed"
          aria-label="回到 SkillBox 首页"
        >
          <span className="text-[21px] sm:text-[26px] tracking-tight text-black font-medium select-none">
            SkillBox&reg;
          </span>
          <span
            aria-hidden="true"
            className="text-[24px] sm:text-[29px] text-[#1C2E1E] select-none tracking-[-0.02em] font-medium leading-none mb-0.5 transition-transform duration-300 group-hover:rotate-45"
          >
            &#10033;
          </span>
          <span className="hidden lg:inline-block ml-2 pl-3 border-l border-[#EAECE9] text-sm text-[#738273] font-normal">
            教机器人做事
          </span>
        </button>

        {/* Center: Desktop Step Navigation */}
        <nav className="hidden md:flex flex-row items-center text-[17px] lg:text-[19px] text-black" aria-label="教学进度">
          {NAV_STEPS.map((item, idx) => {
            const isCurrent = activeNavId === item.id;
            const enabled = canEnterStep(item.id);
            return (
              <span key={item.id} className="inline-flex items-center">
                <button
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  disabled={!enabled}
                  className={`transition-opacity ${
                    isCurrent
                      ? 'text-[#1C2E1E] font-medium underline underline-offset-8 decoration-[#1C2E1E] decoration-2'
                      : enabled
                        ? 'text-black/70 hover:opacity-60 cursor-pointer'
                        : 'text-[#738273]/40 cursor-not-allowed'
                  }`}
                >
                  {item.label}
                </button>
                {idx < NAV_STEPS.length - 1 && (
                  <span className="opacity-35 select-none">,&nbsp;&nbsp;</span>
                )}
              </span>
            );
          })}
        </nav>

        {/* Right: Desktop Pocket Trigger */}
        <div className="hidden md:flex items-center gap-5">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FAFBF9] border border-[#EAECE9] text-xs text-[#5A635A]">
            <span className="w-2 h-2 rounded-full bg-[#4D6D47]" aria-hidden="true" />
            {activeRobot.name} · {activeRobot.modelLabel}
          </span>
          <button
            type="button"
            onClick={onOpenPocket}
            className="text-[17px] lg:text-[19px] text-black underline underline-offset-4 hover:opacity-60 transition-opacity cursor-pointer"
          >
            本领口袋{learnedCount > 0 ? ` (${learnedCount})` : ''}
          </button>
        </div>

        {/* Mobile Menu Button */}
        <button
          type="button"
          onClick={() => setIsMobileMenuOpen((prev) => !prev)}
          className="md:hidden w-10 h-10 flex flex-col justify-center items-center gap-[5px]"
          aria-label={isMobileMenuOpen ? '关闭菜单' : '打开菜单'}
          aria-expanded={isMobileMenuOpen}
        >
          <span
            className={`w-6 h-[2px] bg-black transition-all duration-300 ${
              isMobileMenuOpen ? 'rotate-45 translate-y-[7px]' : ''
            }`}
          />
          <span
            className={`w-6 h-[2px] bg-black transition-all duration-300 ${
              isMobileMenuOpen ? 'opacity-0' : ''
            }`}
          />
          <span
            className={`w-6 h-[2px] bg-black transition-all duration-300 ${
              isMobileMenuOpen ? '-rotate-45 -translate-y-[7px]' : ''
            }`}
          />
        </button>
      </header>

      {/* Mobile Fullscreen Navigation Overlay */}
      <div
        className={`md:hidden fixed inset-0 z-[19] bg-white/95 backdrop-blur-sm pt-24 px-6 pb-10 flex flex-col justify-between transition-opacity duration-300 ${
          isMobileMenuOpen
            ? 'opacity-100 pointer-events-auto'
            : 'opacity-0 pointer-events-none'
        }`}
        aria-hidden={!isMobileMenuOpen}
      >
        <div>
          <p className="text-xs uppercase tracking-wider text-[#738273] mb-4">当前教学进度</p>
          <div className="flex flex-col gap-4">
            {NAV_STEPS.map((item) => {
              const isCurrent = activeNavId === item.id;
              const enabled = canEnterStep(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  disabled={!enabled}
                  className={`text-left text-3xl tracking-tight py-1 ${
                    isCurrent
                      ? 'text-[#1C2E1E] font-medium'
                      : enabled
                        ? 'text-black/75'
                        : 'text-[#738273]/40'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="mt-10 pt-6 border-t border-[#F1F3F1]">
            <p className="text-xs text-[#738273] mb-3">切换眼前设备</p>
            <div className="flex flex-wrap gap-2">
              {ROBOTS.map((robot) => {
                const isSelected = robot.id === activeRobot.id;
                return (
                  <button
                    key={robot.id}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      onSelectRobot(robot.id);
                      setIsMobileMenuOpen(false);
                    }}
                    className={`px-4 py-2 rounded-full text-sm transition-colors ${
                      isSelected
                        ? 'bg-[#1C2E1E] text-white'
                        : 'bg-white text-[#1C2E1E] border border-[#E5E9E5]'
                    }`}
                  >
                    {robot.name} · {robot.modelLabel}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setIsMobileMenuOpen(false);
            onOpenPocket();
          }}
          className="w-full py-3.5 rounded-full bg-[#FAFBF9] border border-[#EAECE9] text-[#1C2E1E] text-base font-medium"
        >
          打开「{activeRobot.name}」的本领口袋（已学会 {learnedCount} 项）
        </button>
      </div>
    </>
  );
}
