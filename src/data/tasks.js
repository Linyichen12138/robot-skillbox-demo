export const WATER_TRAYS = [
  {
    id: 'visitor',
    name: '访客盘',
    shape: 'circle',
    shapeLabel: '圆形浅盘',
    sideLabel: '桌面左侧 · 客人位'
  },
  {
    id: 'colleague',
    name: '同事盘',
    shape: 'square',
    shapeLabel: '方形托盘',
    sideLabel: '桌面右侧 · 同事位'
  }
];

export const WATER_DEMO_FRAMES = [
  {
    id: 'pick',
    stepNo: '01',
    title: '拿起瓶子',
    caption: '从起点标记处平稳拿住常温水瓶'
  },
  {
    id: 'move',
    stepNo: '02',
    title: '移向目标盘',
    caption: '平稳移动并保持瓶身直立'
  },
  {
    id: 'place',
    stepNo: '03',
    title: '立着放稳',
    caption: '放进指定盘内并松手撤开'
  }
];

export const TASK_CATALOG = {
  greet: {
    id: 'greet',
    title: '挥手打招呼',
    shortDesc: '抬起手臂向面前来宾微笑致意',
    imageSrc: './images/stage-wave-robot.jpg',
    visualKind: 'gesture',
    requiresTeaching: false,
    supportedRobots: ['songling'],
    precheckHints: [
      '确认眼前机器人前方半米内没有遮挡物',
      '周围人站在安全线外观看即可'
    ],
    runStages: [
      '已收到模拟指令，准备抬手',
      '正在向大家挥手打招呼',
      '动作完成，正在收回手臂'
    ],
    verifyQuestion: '刚才小灵抬手挥手打招呼了吗？',
    verifySuccessLabel: '挥手了，记下这次结果',
    verifyFailLabel: '没做好，稍后再试'
  },
  nod: {
    id: 'nod',
    title: '点头回应',
    shortDesc: '面向来宾稳稳点头示意收到',
    imageSrc: './images/stage-standby.jpg',
    visualKind: 'gesture',
    requiresTeaching: false,
    supportedRobots: ['huichuan'],
    precheckHints: [
      '确认眼前机器人正前方空间畅通',
      '周围人站在桌边安全线外观看'
    ],
    runStages: [
      '已收到模拟指令，准备回应',
      '正在向大家点头示意',
      '动作完成，已回到待命姿态'
    ],
    verifyQuestion: '刚才小汇稳稳点头回应了吗？',
    verifySuccessLabel: '点头了，记下这次结果',
    verifyFailLabel: '没做好，稍后再试'
  },
  'deliver-water': {
    id: 'deliver-water',
    title: '送水到指定盘',
    shortDesc: '从起点拿起常温水瓶，立着放进你指的盘里',
    imageSrc: './images/stage-water-desk.jpg',
    visualKind: 'desk-water',
    requiresTeaching: true,
    supportedRobots: ['songling', 'huichuan'],
    trays: WATER_TRAYS,
    demoFrames: WATER_DEMO_FRAMES,
    practiceStages: [
      { id: 'understand', label: '核对起点与目标盘', detail: '确认水瓶起点和你指认的落点' },
      { id: 'rehearse', label: '生成练习预览', detail: '按目标盘演练三步动作，真机保持静止' },
      { id: 'ready', label: '整理三幅核对画面', detail: '供你肉眼确认理解是否正确' }
    ],
    precheckHints: [
      '确认常温密封水瓶放在起点标记处',
      '确认圆形访客盘与方形同事盘摆放无遮挡',
      '周围人站在桌边安全线外观看'
    ],
    runStages: [
      '已收到模拟指令，准备开始',
      '正在拿起桌上的常温水瓶',
      '正在平稳移向你指定的盘',
      '正在立着放稳并松手撤开'
    ],
    getVerifyQuestion: (tray) =>
      `水瓶立在「${tray ? tray.name : '目标盘'}」里，而且手也松开撤回了吗？`,
    verifySuccessLabel: '放对了，记住这次做法',
    verifyFailLabel: '没放对，调整后重来'
  }
};

export const ROBOTS = [
  {
    id: 'songling',
    name: '小灵',
    modelLabel: '松灵',
    sticker: '贴纸 #01',
    location: '会议室长桌',
    connectionLabel: '模拟演示 · 未连接真机',
    builtinTaskId: 'greet',
    builtinSkillTitle: '挥手打招呼',
    starterPrompts: [
      { label: '跟大家打个招呼', text: '跟大家打个招呼', kind: 'ready' },
      { label: '把这瓶水送过去', text: '把这瓶水送过去', kind: 'teach' }
    ]
  },
  {
    id: 'huichuan',
    name: '小汇',
    modelLabel: '汇川',
    sticker: '贴纸 #02',
    location: '展台演示桌',
    connectionLabel: '模拟演示 · 未连接真机',
    builtinTaskId: 'nod',
    builtinSkillTitle: '点头回应',
    starterPrompts: [
      { label: '向大家点点头', text: '向大家点点头', kind: 'ready' },
      { label: '把桌上的水送到同事盘', text: '把桌上的水送到同事盘', kind: 'teach' }
    ]
  }
];

export const LONG_TERM_PREVIEW = {
  title: '拍一段视频教新活',
  badge: '长期方向 · 即将支持',
  shortDesc: '未来拿手机拍 10 秒动作或扫一下桌面，任意陌生任务都能看一遍就学',
  steps: [
    '手机拍一段你的示范画面，或扫一下真实桌面',
    '系统自动记下物品摆放与你的手部动作',
    '不限于现成示范，直接进入练习并试做新本领'
  ]
};

export const FORBIDDEN_JARGON = [
  'URDF',
  '仿真',
  '数采',
  '遥操',
  'VLA',
  'Pi0.5',
  'MCP',
  'Epoch',
  'Loss',
  'API',
  '坐标系',
  'IK',
  '部署',
  '权重',
  '算法',
  '参数'
];

export function getRobotById(robotId) {
  return ROBOTS.find((r) => r.id === robotId) || null;
}

export function getTaskById(taskId) {
  return TASK_CATALOG[taskId] || null;
}

export function getTrayById(trayId) {
  return WATER_TRAYS.find((t) => t.id === trayId) || null;
}
