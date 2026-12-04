export const ROBOTS = [
  {
    id: 'songling',
    name: '小灵',
    modelLabel: '松灵',
    sticker: '机身贴纸 #01',
    location: '会议室长桌',
    accentTint: '#1C2E1E',
    greeting: '嗨，我是小灵。我目前只会打招呼，还不会把水送到指定盘里，要现在教我吗？',
    baseSkills: ['挥手打招呼']
  },
  {
    id: 'huichuan',
    name: '小汇',
    modelLabel: '汇川',
    sticker: '机身贴纸 #02',
    location: '展台演示桌',
    accentTint: '#253D2C',
    greeting: '嗨，我是小汇。我目前只会点点头，还不会把桌上的水送到盘里，要现在教我吗？',
    baseSkills: ['点头回应']
  }
];

export const TRAYS = [
  {
    id: 'visitor',
    name: '访客盘',
    shape: 'circle',
    shapeLabel: '圆形浅盘',
    positionLabel: '桌面左侧 · 客人落座区',
    shortDesc: '圆形盘 · 客人位'
  },
  {
    id: 'colleague',
    name: '同事盘',
    shape: 'square',
    shapeLabel: '方形托盘',
    positionLabel: '桌面右侧 · 主位办公区',
    shortDesc: '方形盘 · 同事位'
  }
];

export const DEMO_FRAMES = [
  {
    id: 'pick',
    stepNo: '01',
    title: '拿起瓶子',
    caption: '从起点标记处稳稳拿住常温水瓶'
  },
  {
    id: 'move',
    stepNo: '02',
    title: '移到盘里',
    caption: '平稳移动并保持瓶身直立'
  },
  {
    id: 'place',
    stepNo: '03',
    title: '立着放好',
    caption: '稳稳放进指定盘并松手撤开'
  }
];

export const PRACTICE_STAGES = [
  {
    id: 'understand',
    label: '看懂你的要求',
    detail: '核对水瓶起点与目标落点'
  },
  {
    id: 'rehearse',
    label: '虚拟练功房练习',
    detail: '按你指的盘反复试放，真机保持静止'
  },
  {
    id: 'check',
    label: '生成练习画面',
    detail: '整理 3 幅关键画面交给你肉眼核对'
  }
];

export const LIVE_RUN_STAGES = [
  '已收到指令，准备开始',
  '正在拿起桌上的水瓶',
  '正在平稳移向目标盘',
  '正在立着放稳并松手撤开'
];

export const LONG_TERM_PREVIEW = {
  title: '拍一段视频教它',
  badge: '长期方向 · 即将支持',
  shortDesc: '未来拿手机拍 10 秒动作或扫一下桌面，机器人看一遍就能学全新的活',
  roadmapSteps: [
    '手机随手拍一段你的示范视频，或扫一下真实桌面',
    '系统自动记住桌上的物品摆放与你的手部动作',
    '不用挑现成示范，也能直接进入练功房学会新本领'
  ]
};

export const NAV_STEPS = [
  { id: 'home', label: '认领设备' },
  { id: 'teach', label: '教它做' },
  { id: 'learn', label: '看它学' },
  { id: 'use', label: '现场试' }
];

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
  return ROBOTS.find((item) => item.id === robotId) || null;
}

export function getTrayById(trayId) {
  return TRAYS.find((item) => item.id === trayId) || null;
}

export function getRobotHomeGreeting(robot, session) {
  const skills = session && Array.isArray(session.verifiedSkills) ? session.verifiedSkills : [];
  if (skills.length === 0) {
    return robot.greeting;
  }
  const trayNames = skills.map((item) => `「${item.trayName}」`).join('、');
  return `嗨，我是${robot.name}。我已经记住把水送到${trayNames}的做法了，可以直接照上次的做一次，也可以继续教我新位置。`;
}
