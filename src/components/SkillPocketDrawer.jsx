import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, CheckCircle2, X } from 'lucide-react';

export default function SkillPocketDrawer({
  isOpen,
  robot,
  session,
  busy = false,
  onClose,
  onReuseSkill,
  onTeachNew
}) {
  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-30 bg-black/20 backdrop-blur-[2px]"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 300, damping: 32 }}
            className="fixed top-0 right-0 bottom-0 z-40 w-full max-w-md bg-white border-l border-[#EAECE9] shadow-2xl flex flex-col justify-between p-6 sm:p-8"
            aria-label="本领口袋"
          >
            <div className="overflow-y-auto">
              <div className="flex items-start justify-between gap-4 pb-6 border-b border-[#F1F3F1]">
                <div>
                  <p className="text-xs text-[#738273] mb-1">本机独立记录 · 互不串用</p>
                  <h2 className="text-2xl font-medium tracking-tight text-black">
                    {robot.name}的本领口袋
                  </h2>
                  <p className="text-sm text-[#5A635A] mt-1">
                    {robot.modelLabel} · {robot.sticker} · {robot.location}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-9 h-9 rounded-full border border-[#EAECE9] flex items-center justify-center text-[#5A635A] hover:bg-[#FAFBF9] cursor-pointer"
                  aria-label="关闭本领口袋"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {busy && (
                <div className="mt-5 rounded-xl bg-[#FAFBF9] border border-[#DCE4DC] px-3.5 py-2.5 text-xs text-[#5A635A]">
                  当前动作正在进行中，请等待结束或点「停止这次」后再切换本领或重教。
                </div>
              )}

              {/* Newly Taught & Verified Skills */}
              <div className="mt-6">
                <p className="text-xs font-medium text-[#738273] mb-3">
                  现场亲手教会并确认通过的本领（{session.verifiedSkills.length}）
                </p>

                {session.verifiedSkills.length === 0 ? (
                  <div className="rounded-2xl bg-[#FAFBF9] border border-[#EAECE9] p-5 text-sm text-[#5A635A] leading-relaxed">
                    这台{robot.name}目前还没有经过现场确认的送水做法。教完并在桌面确认「放对了」后，就会亮灯收进这里。
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    {session.verifiedSkills.map((skill) => (
                      <div
                        key={skill.id}
                        className="rounded-2xl bg-[#FAFBF9] border border-[#DFE6DF] p-4 flex flex-col gap-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-2.5">
                            <CheckCircle2 className="w-5 h-5 text-[#4D6D47] shrink-0 mt-0.5" />
                            <div>
                              <p className="text-base font-medium text-[#1C2E1E]">
                                送水到「{skill.trayName}」
                              </p>
                              <p className="text-xs text-[#5A635A] mt-0.5">{skill.summary}</p>
                            </div>
                          </div>
                          <span className="text-[11px] text-[#738273] shrink-0">
                            {skill.verifiedAt}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            onReuseSkill(skill.trayId);
                            onClose();
                          }}
                          className="inline-flex items-center justify-center gap-1.5 w-full py-2.5 rounded-xl bg-[#1C2E1E] text-white text-sm font-medium hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed transition-opacity cursor-pointer"
                        >
                          照上次的做一次
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Base Out-of-box Skills */}
              <div className="mt-8">
                <p className="text-xs font-medium text-[#738273] mb-3">原本就会的小动作</p>
                <div className="flex flex-wrap gap-2">
                  {robot.baseSkills.map((item) => (
                    <span
                      key={item}
                      className="px-3.5 py-1.5 rounded-full bg-[#F1F3F1] text-xs text-[#5A635A]"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-5 border-t border-[#F1F3F1]">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  onTeachNew();
                  onClose();
                }}
                className="w-full py-3.5 rounded-full border border-[#1C2E1E] text-[#1C2E1E] text-sm font-medium hover:bg-[#FAFBF9] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                教这台{robot.name}一个新的送水位置
              </button>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
