/**
 * Local multi-phrasing intent parser for the general-purpose robot chat workbench.
 * Strictly deterministic, zero external network calls, zero hallucinations.
 */

const VISITOR_KEYWORDS = ['访客盘', '访客', '客人盘', '客人', '圆盘', '圆形', '左边', '左侧'];
const COLLEAGUE_KEYWORDS = ['同事盘', '同事', '主位', '方盘', '方形', '右边', '右侧'];
const NEGATION_PREFIXES = ['不要', '别', '不是', '不放', '别放', '不用', '不送', '排除'];

function findMentionedTrays(text) {
  const hasVisitor = VISITOR_KEYWORDS.some((kw) => text.includes(kw));
  const hasColleague = COLLEAGUE_KEYWORDS.some((kw) => text.includes(kw));
  return { hasVisitor, hasColleague };
}

function isTrayNegated(text, keywords) {
  for (const kw of keywords) {
    const idx = text.indexOf(kw);
    if (idx === -1) continue;
    const windowBefore = text.slice(Math.max(0, idx - 6), idx);
    if (NEGATION_PREFIXES.some((neg) => windowBefore.includes(neg))) {
      return true;
    }
  }
  return false;
}

export function extractTrayDirective(rawText) {
  const clean = String(rawText || '').trim();
  if (!clean) return { chosenTray: null, excludedTray: null };

  const { hasVisitor, hasColleague } = findMentionedTrays(clean);
  const visitorNegated = hasVisitor && isTrayNegated(clean, VISITOR_KEYWORDS);
  const colleagueNegated = hasColleague && isTrayNegated(clean, COLLEAGUE_KEYWORDS);

  // Both mentioned: e.g., "不要放访客盘，放同事盘"
  if (hasVisitor && hasColleague) {
    if (visitorNegated && !colleagueNegated) {
      return { chosenTray: 'colleague', excludedTray: 'visitor' };
    }
    if (colleagueNegated && !visitorNegated) {
      return { chosenTray: 'visitor', excludedTray: 'colleague' };
    }
    return { chosenTray: null, excludedTray: null };
  }

  if (hasVisitor) {
    return visitorNegated
      ? { chosenTray: null, excludedTray: 'visitor' }
      : { chosenTray: 'visitor', excludedTray: null };
  }

  if (hasColleague) {
    return colleagueNegated
      ? { chosenTray: null, excludedTray: 'colleague' }
      : { chosenTray: 'colleague', excludedTray: null };
  }

  return { chosenTray: null, excludedTray: null };
}

export function parseUserMessage(rawText, { robot, activeTask }) {
  const text = String(rawText || '').trim();
  if (!text) {
    return { type: 'empty' };
  }

  // 1. Status / progress inquiry
  if (
    ['进度', '哪一步', '怎么样了', '好了吗', '在做吗', '状态'].some((kw) =>
      text.includes(kw)
    )
  ) {
    return { type: 'ask_status' };
  }

  // 2. Ask capabilities ("你会什么 / 它会什么")
  if (
    ['你会什么', '它会什么', '能做什么', '会干嘛', '本领', '技能'].some((kw) =>
      text.includes(kw)
    )
  ) {
    return { type: 'ask_capabilities' };
  }

  // 3. Cancel / reset current task intent (never triggers motion)
  if (
    ['算了', '取消', '不做了', '先不用', '换一件事', '重头开始'].some((kw) =>
      text.includes(kw)
    )
  ) {
    return { type: 'cancel_task' };
  }

  const mentionsBottleOrDrinkingWater = [
    '水瓶',
    '瓶子',
    '矿泉水',
    '瓶装水',
    '饮用水',
    '瓶水',
    '送水',
    '递水',
    '拿水',
    '端水',
    '这水',
    '那水'
  ].some((kw) => text.includes(kw));
  const mentionsNonDeliveryWater = ['浇水', '烧水', '开水', '热水', '冷水', '拖水', '擦水', '漏水', '放水', '洗', '绿植', '花'].some(
    (kw) => text.includes(kw)
  );
  const mentionsDeliverVerb = ['送', '放', '递', '拿给', '端给', '移到', '摆到', '过去'].some(
    (kw) => text.includes(kw)
  );
  const { chosenTray, excludedTray } = extractTrayDirective(text);
  const mentionsWater =
    !mentionsNonDeliveryWater &&
    (mentionsBottleOrDrinkingWater ||
      (text.includes('水') && (mentionsDeliverVerb || Boolean(chosenTray))));
  const mentionsOtherObject = ['咖啡', '茶', '奶茶', '手机', '文件', '书', '椅子', '桌子', '杯子', '零件', '快递', '饭'].some(
    (kw) => text.includes(kw)
  );

  // Whether current active water task is still editable/in-progress (NOT finished or stopped)
  const isWaterTaskActiveAndEditable = Boolean(
    activeTask &&
      activeTask.taskId === 'deliver-water' &&
      [
        'clarify_scope',
        'need_tray',
        'ready_to_practice',
        'practicing',
        'practice_ready',
        'ready_to_run'
      ].includes(activeTask.stage)
  );

  // 4. Explicit unfamiliar object (e.g., "把咖啡送到同事盘") must NEVER be hijacked into deliver-water
  if (mentionsOtherObject && !mentionsWater) {
    return {
      type: 'unsupported',
      userText: text
    };
  }

  // 5. Handle negation exclusion during an editable deliver-water task (e.g., "不要放访客盘")
  if (isWaterTaskActiveAndEditable && excludedTray && !chosenTray) {
    return {
      type: 'exclude_tray',
      excludedTray
    };
  }

  // 6. Contextual tray selection or mid-flow correction ONLY when deliver-water is active & editable
  if (isWaterTaskActiveAndEditable && chosenTray && !mentionsWater) {
    return {
      type: 'select_or_change_tray',
      trayId: chosenTray,
      isCorrection: Boolean(activeTask.targetTray && activeTask.targetTray !== chosenTray)
    };
  }

  // 7. Contextual shortcut: user says "换成另一个 / 换一盘" while deliver-water is active & editable
  if (
    isWaterTaskActiveAndEditable &&
    activeTask.targetTray &&
    ['换', '改', '另一', '换个盘', '换一盘', '对面'].some((kw) => text.includes(kw)) &&
    ['另一', '换个盘', '换一盘', '对面'].some((kw) => text.includes(kw))
  ) {
    const otherTray = activeTask.targetTray === 'visitor' ? 'colleague' : 'visitor';
    return {
      type: 'select_or_change_tray',
      trayId: otherTray,
      isCorrection: true
    };
  }

  // 8. Built-in greeting gestures (greet for Songling / nod for Huichuan) with negation check
  const waveKeywords = ['打招呼', '打个招呼', '挥手', '招手', '问好', 'hello', '嗨'];
  const nodKeywords = ['点头', '点点头', '示意', '回应一下'];
  const lowerText = text.toLowerCase();
  const asksWave = waveKeywords.some((kw) => lowerText.includes(kw));
  const asksNod = nodKeywords.some((kw) => text.includes(kw));

  if (asksWave || asksNod) {
    const waveNegated = asksWave && isTrayNegated(lowerText, waveKeywords);
    const nodNegated = asksNod && isTrayNegated(text, nodKeywords);
    if (waveNegated || nodNegated) {
      return {
        type: 'negate_builtin_gesture',
        requestedLabel: waveNegated ? '挥手打招呼' : '点头回应'
      };
    }
    if (robot.builtinTaskId === 'greet' && asksWave) {
      return { type: 'request_task', taskId: 'greet' };
    }
    if (robot.builtinTaskId === 'nod' && asksNod) {
      return { type: 'request_task', taskId: 'nod' };
    }
    return {
      type: 'robot_mismatch_gesture',
      requestedLabel: asksWave ? '挥手打招呼' : '点头回应'
    };
  }

  // 9. Explicit water task request (fresh request OR post-completion reuse!)
  if (mentionsWater) {
    const mentionsDeliver = ['送', '放', '递', '拿给', '端给', '移到', '摆到', '过去'].some(
      (kw) => text.includes(kw)
    );
    const mentionsPickOnly = ['拿起来', '拿起', '抓起', '抓一下', '夹起'].some((kw) =>
      text.includes(kw)
    );

    if (chosenTray) {
      // If user is mid-correction on an editable water task AND specifies a different tray with "换/改"
      if (
        isWaterTaskActiveAndEditable &&
        activeTask.targetTray &&
        activeTask.targetTray !== chosenTray &&
        ['换', '改'].some((kw) => text.includes(kw))
      ) {
        return {
          type: 'select_or_change_tray',
          trayId: chosenTray,
          isCorrection: true
        };
      }
      return {
        type: 'request_task',
        taskId: 'deliver-water',
        trayId: chosenTray
      };
    }

    if (excludedTray) {
      return {
        type: 'exclude_tray',
        excludedTray
      };
    }

    if (mentionsDeliver) {
      return {
        type: 'request_task',
        taskId: 'deliver-water',
        trayId: null
      };
    }

    if (mentionsPickOnly) {
      return {
        type: 'clarify_pick_vs_deliver'
      };
    }

    return {
      type: 'request_task',
      taskId: 'deliver-water',
      trayId: null
    };
  }

  // 10. Anything else (including mentioning a tray name outside an active water task) -> honest unsupported
  return {
    type: 'unsupported',
    userText: text
  };
}
