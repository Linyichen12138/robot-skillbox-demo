import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const match = html.match(/<script>([\s\S]*?)<\/script>/);
assert.ok(match, 'index.html must contain an inline <script> block');

function loadApp() {
  const timers = new Map();
  let nextTimerId = 1;
  const fakeWindow = {
    matchMedia: () => ({ matches: false })
  };
  const fakeDocument = {
    addEventListener: () => {},
    getElementById: () => null,
    querySelectorAll: () => [],
    body: { dataset: {} }
  };

  const sandbox = {
    window: fakeWindow,
    document: fakeDocument,
    setInterval: (fn, ms) => {
      const id = nextTimerId++;
      timers.set(id, { fn, ms });
      return id;
    },
    clearInterval: (id) => {
      timers.delete(id);
    },
    console,
    Date,
    Math,
    Object,
    Array,
    String,
    Number,
    Boolean,
    URL: { createObjectURL: () => 'blob:mock', revokeObjectURL: () => {} }
  };

  vm.runInNewContext(match[1], sandbox);
  assert.ok(fakeWindow.__SKILLBOX__, '__SKILLBOX__ test hook must be exposed');

  return {
    api: fakeWindow.__SKILLBOX__,
    tickAllIntervals(steps = 10) {
      for (let i = 0; i < steps; i++) {
        for (const [id, t] of [...timers.entries()]) {
          if (timers.has(id)) t.fn();
        }
      }
    },
    activeTimerCount: () => timers.size
  };
}

// 1. Multi-robot concurrent flashing must NOT cancel an earlier robot's timer
{
  const { api, tickAllIntervals, activeTimerCount } = loadApp();
  api.selectRobot('unit-01');
  api.startTaskForCurrentRobot();
  api.confirmDetailsAndPrepare('unit-01');

  api.selectRobot('unit-02');
  api.startTaskForCurrentRobot();
  api.confirmDetailsAndPrepare('unit-02');

  api.advanceBy3Hours(false);
  assert.equal(api.getTask('unit-01').status, 'flashing', 'unit-01 should enter flashing');
  assert.equal(api.getTask('unit-02').status, 'flashing', 'unit-02 should enter flashing concurrently');
  assert.equal(activeTimerCount(), 2, 'each flashing robot must hold its own independent timer');

  tickAllIntervals(6);
  assert.equal(api.getTask('unit-01').status, 'ready', 'unit-01 must finish flashing to ready');
  assert.equal(api.getTask('unit-02').status, 'ready', 'unit-02 must finish flashing to ready');
  assert.equal(api.getTask('unit-01').flashProgress, 100);
  assert.equal(api.getTask('unit-02').flashProgress, 100);
  assert.equal(activeTimerCount(), 0, 'timers must be cleaned up once finished');
}

// 2. Editing a clarifying task's draft prompt must be preserved & locked on confirm
{
  const { api } = loadApp();
  api.selectRobot('unit-01');
  api.startTaskForCurrentRobot();
  api.state.draftPrompts['unit-01'] = '明天上午 9:00 到 10:00，给 VIP 客人端一杯手冲咖啡';
  api.updateTaskParam('unit-01', 'q1', '外带纸杯（带杯套）');
  api.confirmDetailsAndPrepare('unit-01');
  assert.equal(
    api.getTask('unit-01').prompt,
    '明天上午 9:00 到 10:00，给 VIP 客人端一杯手冲咖啡',
    'confirming details must lock the edited prompt text'
  );
  assert.equal(api.getTask('unit-01').params.q1, '外带纸杯（带杯套）');
}

// 3. Per-task service window gating: unit-04 (09:30-11:30) must NOT execute at 09:00
{
  const { api } = loadApp();
  api.selectRobot('unit-01');
  api.startTaskForCurrentRobot();
  api.confirmDetailsAndPrepare('unit-01');

  api.selectRobot('unit-04');
  api.startTaskForCurrentRobot();
  api.confirmDetailsAndPrepare('unit-04');

  api.advanceBy3Hours(true);
  assert.equal(api.getTask('unit-01').status, 'ready');
  assert.equal(api.getTask('unit-04').status, 'ready');

  // Jump to unit-01's 09:00 window
  api.selectRobot('unit-01');
  api.jumpToServiceWindow();
  assert.equal(api.formatClock(api.state.simNowMs), '12月5日 09:00');
  assert.equal(api.getTask('unit-01').status, 'executing', 'unit-01 should execute at 09:00');
  assert.equal(api.getTask('unit-04').status, 'ready', 'unit-04 (09:30-11:30) must NOT execute early at 09:00');

  // Now jump to unit-04's 09:30 window
  api.selectRobot('unit-04');
  api.jumpToServiceWindow();
  assert.equal(api.formatClock(api.state.simNowMs), '12月5日 09:30');
  assert.equal(api.getTask('unit-04').status, 'executing', 'unit-04 should execute once clock enters 09:30');
}

// 4. Non-coffee robot (unit-03) uses its own non-coffee scenario questions & wording
{
  const { api } = loadApp();
  api.selectRobot('unit-03');
  api.startTaskForCurrentRobot();
  const task3 = api.getTask('unit-03');
  const sc3 = api.getScenario(task3.scenarioId);
  const combined = [
    sc3.title,
    sc3.activeVerb,
    sc3.doneVerb,
    ...sc3.questions.map((q) => q.label + q.options.join(''))
  ].join(' ');
  assert.equal(combined.includes('咖啡'), false, 'unit-03 meeting delivery scenario must not leak coffee wording');
}

// 5. Parameter writes are strictly blocked once flashing/ready/executing/completed; reedit resets to clarifying
{
  const { api } = loadApp();
  api.selectRobot('unit-01');
  api.startTaskForCurrentRobot();
  api.confirmDetailsAndPrepare('unit-01');
  api.advanceBy3Hours(true);
  assert.equal(api.getTask('unit-01').status, 'ready');
  assert.equal(api.canEditTaskParams(api.getTask('unit-01')), false, 'ready task cannot silently mutate params');

  api.updateTaskParam('unit-01', 'q1', '外带纸杯（带杯套）');
  assert.equal(api.getTask('unit-01').params.q1, '陶瓷杯（配托盘）', 'write must be rejected while ready');

  // Reopen for reedit forces re-clarify & re-flash
  api.reopenTaskForReedit('unit-01');
  assert.equal(api.getTask('unit-01').status, 'clarifying');
  assert.equal(api.getTask('unit-01').flashProgress, 0);
  api.updateTaskParam('unit-01', 'q1', '外带纸杯（带杯套）');
  api.confirmDetailsAndPrepare('unit-01');
  api.advanceBy3Hours(true);
  api.jumpToServiceWindow();
  assert.equal(api.getTask('unit-01').status, 'executing');
  assert.equal(api.canEditTaskParams(api.getTask('unit-01')), false);

  api.updateTaskParam('unit-01', 'q1', '双层玻璃杯');
  assert.equal(api.getTask('unit-01').params.q1, '外带纸杯（带杯套）', 'write must be rejected while executing');
}

// 6. Monotonic forward clock: task created on Day 2 09:00 must flash on Day 2 12:00 (never backwards to Day 1)
{
  const { api } = loadApp();
  api.jumpToServiceWindow(); // jumps to 12/05 09:00
  assert.equal(api.formatClock(api.state.simNowMs), '12月5日 09:00');

  api.selectRobot('unit-01');
  api.startTaskForCurrentRobot();
  api.confirmDetailsAndPrepare('unit-01');
  const task = api.getTask('unit-01');
  assert.equal(api.formatClock(task.createdAtMs), '12月5日 09:00');
  assert.equal(api.formatClock(task.serviceStartMs), '12月6日 09:00', 'service window must be next day relative to creation');

  api.advanceBy3Hours(true);
  assert.equal(api.formatClock(api.state.simNowMs), '12月5日 12:00', 'advance 3h must always move forward');
  assert.ok(task.flashedAtMs >= task.createdAtMs, 'flashedAtMs must never precede createdAtMs');
  assert.equal(api.formatClock(task.flashedAtMs), '12月5日 12:00');
}

// 7. Strict gate: jumping to service window while clarifying or preparing never executes
{
  const { api } = loadApp();
  api.selectRobot('unit-01');
  api.startTaskForCurrentRobot();
  api.jumpToServiceWindow();
  assert.equal(api.getTask('unit-01').status, 'clarifying', 'unconfirmed task must never execute');

  api.resetDemo();
  api.selectRobot('unit-01');
  api.startTaskForCurrentRobot();
  api.confirmDetailsAndPrepare('unit-01');
  api.jumpToServiceWindow();
  assert.equal(api.getTask('unit-01').status, 'preparing', 'un-flashed task must never execute even when clock reaches service window');
}

// 8. Reset clears all running flash timers
{
  const { api, activeTimerCount } = loadApp();
  api.selectRobot('unit-01');
  api.startTaskForCurrentRobot();
  api.confirmDetailsAndPrepare('unit-01');
  api.advanceBy3Hours(false);
  assert.equal(activeTimerCount(), 1);
  api.resetDemo();
  assert.equal(activeTimerCount(), 0, 'resetDemo must clear all active flash timers');
}

// 9. Jumping past an earlier ready robot's window settles it as completed (and unready task as missed)
{
  const { api } = loadApp();
  // unit-01 (09:00-10:00) ready, unit-02 (10:30-11:00) still clarifying, unit-03 (14:00-15:00) ready
  api.selectRobot('unit-01');
  api.startTaskForCurrentRobot();
  api.confirmDetailsAndPrepare('unit-01');

  api.selectRobot('unit-02');
  api.startTaskForCurrentRobot(); // stays clarifying

  api.selectRobot('unit-03');
  api.startTaskForCurrentRobot();
  api.confirmDetailsAndPrepare('unit-03');

  api.advanceBy3Hours(true);
  assert.equal(api.getTask('unit-01').status, 'ready');
  assert.equal(api.getTask('unit-03').status, 'ready');

  // Jump straight to unit-03's 14:00 window (crossing unit-01 09:00-10:00 and unit-02 10:30-11:00)
  api.selectRobot('unit-03');
  api.jumpToServiceWindow();
  assert.equal(api.formatClock(api.state.simNowMs), '12月5日 14:00');
  assert.equal(api.getTask('unit-03').status, 'executing');
  assert.equal(api.getTask('unit-01').status, 'completed', 'ready unit-01 crossed past 10:00 must settle as completed');
  assert.equal(api.formatClock(api.getTask('unit-01').completedAtMs), '12月5日 10:00');
  assert.equal(api.getTask('unit-02').status, 'clarifying', 'unconfirmed unit-02 must never execute');
  assert.equal(api.getTask('unit-02').missedWindow, true, 'unconfirmed unit-02 crossed past 11:00 must mark missedWindow');
}

// 10. Custom footage is strictly isolated per robot
{
  const { api } = loadApp();
  api.selectRobot('unit-01');
  api.startTaskForCurrentRobot();
  api.confirmDetailsAndPrepare('unit-01');

  api.selectRobot('unit-04');
  api.startTaskForCurrentRobot();
  api.confirmDetailsAndPrepare('unit-04');

  api.advanceBy3Hours(true);
  api.selectRobot('unit-01');
  api.jumpToServiceWindow();
  api.setTaskFootage('unit-01', { url: 'blob:coffee', type: 'image', name: 'coffee.jpg' });

  api.selectRobot('unit-04');
  api.jumpToServiceWindow();
  const hero1 = api.renderDarkExecutionHero(api.getTask('unit-01'));
  const hero4 = api.renderDarkExecutionHero(api.getTask('unit-04'));
  assert.ok(hero1.includes('blob:coffee'), 'unit-01 hero should show its uploaded footage');
  assert.equal(hero4.includes('blob:coffee'), false, 'unit-04 hero must NOT inherit unit-01 footage');
}

// 11. Manual completion records actual click timestamp (not future window end)
{
  const { api } = loadApp();
  api.selectRobot('unit-01');
  api.startTaskForCurrentRobot();
  api.confirmDetailsAndPrepare('unit-01');
  api.advanceBy3Hours(true);
  api.jumpToServiceWindow(); // 12/05 09:00
  api.completeExecution('unit-01');
  assert.equal(api.formatClock(api.getTask('unit-01').completedAtMs), '12月5日 09:00');
  const hero = api.renderDarkExecutionHero(api.getTask('unit-01'));
  assert.ok(hero.includes('12月5日 09:00'), 'manual completion hero must display actual completion time 09:00');
  assert.equal(hero.includes('SERVICE COMPLETED · 12月5日 10:00'), false);
}

// 12. Assign view status banner reflects ready/executing/completed accurately (never stuck on "云端正在处理")
{
  const { api } = loadApp();
  api.selectRobot('unit-01');
  api.startTaskForCurrentRobot();
  api.confirmDetailsAndPrepare('unit-01');
  api.advanceBy3Hours(true);
  api.jumpToServiceWindow();
  const execBanner = api.renderAssignStatusBanner(api.ROBOTS[0], api.getTask('unit-01'));
  assert.equal(execBanner.includes('云端正在'), false, 'executing banner must not say cloud is processing');
  assert.ok(execBanner.includes('查看实时执行画面'));

  api.completeExecution('unit-01');
  const doneBanner = api.renderAssignStatusBanner(api.ROBOTS[0], api.getTask('unit-01'));
  assert.equal(doneBanner.includes('云端正在'), false, 'completed banner must not say cloud is processing');
  assert.ok(doneBanner.includes('查看执行结果'));
}

// 13. Custom time range in prompt (e.g. "明天 8:00 到 8:30") drives bound window and execution
{
  const { api } = loadApp();
  api.selectRobot('unit-01');
  api.state.draftPrompts['unit-01'] = '明天 8:00 到 8:30，给客人端咖啡';
  api.startTaskForCurrentRobot();
  api.confirmDetailsAndPrepare('unit-01');
  const task = api.getTask('unit-01');
  assert.equal(api.formatClock(task.serviceStartMs), '12月5日 08:00');
  assert.equal(api.formatClock(task.serviceEndMs), '12月5日 08:30');

  api.advanceBy3Hours(true);
  api.jumpToServiceWindow();
  assert.equal(api.formatClock(api.state.simNowMs), '12月5日 08:00');
  assert.equal(api.getTask('unit-01').status, 'executing', 'custom 08:00-08:30 window must execute at 08:00');
}

// 14. Confirming when < 3h remains before original window auto-shifts to next feasible day
{
  const { api } = loadApp();
  api.selectRobot('unit-01');
  api.startTaskForCurrentRobot(); // created 12/04 14:00, original window 12/05 09:00-10:00
  // Push clock to 12/05 08:00 (only 1h before 09:00, insufficient for 3h training)
  api.state.simNowMs = Date.UTC(2026, 11, 5, 8, 0);
  api.confirmDetailsAndPrepare('unit-01');
  const task = api.getTask('unit-01');
  assert.ok(task.serviceStartMs >= task.readyAtMs, 'confirmed window must always allow >= 3h preparation');
  assert.equal(api.formatClock(task.serviceStartMs), '12月6日 09:00');
}

// 15. Preparing task that missed its window can reopen for rescheduling
{
  const { api } = loadApp();
  api.selectRobot('unit-01');
  api.startTaskForCurrentRobot();
  api.confirmDetailsAndPrepare('unit-01'); // preparing for 12/05 09:00

  api.selectRobot('unit-03');
  api.startTaskForCurrentRobot();
  api.confirmDetailsAndPrepare('unit-03');
  // Jump straight to 12/05 14:00 without flashing unit-01 -> unit-01 missedWindow=true while preparing
  api.jumpToServiceWindow();
  assert.equal(api.getTask('unit-01').status, 'preparing');
  assert.equal(api.getTask('unit-01').missedWindow, true);

  api.reopenTaskForReedit('unit-01');
  assert.equal(api.getTask('unit-01').status, 'clarifying', 'missed preparing task must be reopenable');
  assert.equal(api.getTask('unit-01').missedWindow, false);
  assert.equal(api.formatClock(api.getTask('unit-01').serviceStartMs), '12月6日 09:00');
}

console.log('ALL 15 STATE GUARD TESTS PASSED');
