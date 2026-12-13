// 机制示意图：按「泳道 + 节点 + 连线」的数据画一张流程图，输出 SVG。零依赖。
// 每个项目的图在 data/workflows.js 的 diagram 字段里；下面这张主图配三条路径的分步演示。
export const PIPELINE = {
  title: '一次「界面适老化评审」在各处分别发生了什么',
  desc: '样本进入本地客户端，先把截图和事实表写进运行目录；接着做规则检索；然后调用模型，默认走本机模型，本机超时才改走远程模型；模型输出进入打分校验；清单和分数交给人工审核；审核通过后导出报告；审核不通过则带着意见退回。',
  lanes: ['本机模型与数据', '本地客户端', '远程模型与服务'],
  nodes: [
    { id: 'store', lane: 0, row: 0, kind: 'store', label: '运行目录' },
    { id: 'local', lane: 0, row: 2, kind: 'model', label: '本机模型' },
    { id: 'remote', lane: 2, row: 2, kind: 'model', label: '远程模型（可选）' },
    { id: 'in', lane: 1, row: 0, label: '样本进入' },
    { id: 'rules', lane: 1, row: 1, label: '规则检索' },
    { id: 'call', lane: 1, row: 2, label: '调用模型' },
    { id: 'check', lane: 1, row: 3, kind: 'check', label: '打分校验' },
    { id: 'human', lane: 1, row: 4, kind: 'human', label: '人工审核' },
    { id: 'out', lane: 1, row: 5, label: '报告导出' },
  ],
  edges: [
    ['in', 'rules'], ['rules', 'call'], ['call', 'check'], ['check', 'human', '清单和分数'], ['human', 'out', '通过'],
    ['in', 'store', '先落盘', 'dash'],
    ['call', 'local', '事实表和条款', '', 'top'], ['local', 'call', '流式输出', '', 'bottom'],
    ['call', 'remote', '本机超时才改走这里', 'dash', 'top'], ['remote', 'call', '输出', 'dash', 'bottom'],
    ['human', 'check', '退回，附意见', 'dash', 'arc'],
  ],
};

// 三条路径。每一步写明走到哪、状态是什么、存下了什么、调了几次模型。
export const PATHS = [
  {
    id: 'normal', name: '正常执行',
    steps: [
      { title: '样本进入', on: ['in', 'store'], edge: ['in', 'store'], status: '排队中', store: '截图、事实表', calls: '0 次',
        text: '截图和事实表写进这次运行自己的目录。从这一刻起，输入有了副本，后面哪一步出事都不用重新截图。' },
      { title: '规则检索', on: ['rules'], edge: ['in', 'rules'], status: '进行中', store: '再加上这次用到的条款', calls: '0 次',
        text: '从规范原文里取出和这一屏有关的条款，存成一个文件。条款是查出来的，不是让模型凭记忆写的。' },
      { title: '调用模型', on: ['call', 'local'], edge: ['call', 'local'], status: '进行中', store: '边收边存', calls: '第 1 次',
        text: '默认走本机模型。模型读事实表和条款，一段一段往外吐，收到多少存多少。' },
      { title: '打分校验', on: ['check'], edge: ['local', 'check'], status: '待审核', store: '问题清单、分数', calls: '第 1 次',
        text: '脚本检查三件事：输出能不能解析、每条问题有没有引用事实表里的原文、召回够不够。分数和清单一块存下。' },
      { title: '人工审核', on: ['human'], edge: ['check', 'human'], status: '待审核', store: '审核意见', calls: '第 1 次',
        text: '审核人看到问题清单和分数，逐条对照截图。没问题，点通过。' },
      { title: '报告导出', on: ['out'], edge: ['human', 'out'], status: '已完成', store: 'issues.json、report.md', calls: '一共 1 次',
        text: '导出问题清单和一页纸报告。全程模型只调用了一次。' },
    ],
  },
  {
    id: 'timeout', name: '模型超时',
    steps: [
      { title: '样本进入', on: ['in', 'store'], edge: ['in', 'store'], status: '排队中', store: '截图、事实表', calls: '0 次', text: '和正常执行一样。' },
      { title: '规则检索', on: ['rules'], edge: ['in', 'rules'], status: '进行中', store: '再加上这次用到的条款', calls: '0 次', text: '和正常执行一样。条款已经存好了。' },
      { title: '调用模型', on: ['call', 'local'], edge: ['call', 'local'], status: '进行中', store: '边收边存', calls: '第 1 次',
        text: '本机模型开始输出。这次给它设了 120 秒的上限。' },
      { title: '到点，停', on: ['call', 'local'], stop: ['local'], status: '超时', store: 'partial.txt：已经收到的 612 个字', calls: '第 1 次，作废',
        text: '120 秒到了，清单还差三分之一没出来。请求被主动中断。已经收到的内容原样存成半个结果，状态记成超时。前面的截图和条款都还在。' },
      { title: '只重跑这一步', on: ['call', 'remote'], edge: ['call', 'remote'], status: '进行中', store: '边收边存', calls: '第 2 次',
        text: '改走远程模型。重跑的只有「调用模型」这一步：截图不重新截，条款不重新查，直接读上一步存下的文件。' },
      { title: '打分校验', on: ['check'], edge: ['call', 'check'], status: '待审核', store: '问题清单、分数', calls: '第 2 次',
        text: '输出完整，校验通过。半个结果也留着，用来对比两个模型差在哪。' },
      { title: '审核并导出', on: ['human', 'out'], edge: ['human', 'out'], status: '已完成', store: 'issues.json、report.md', calls: '一共 2 次',
        text: '审核通过，导出。这次多花了一次模型调用，但没有一步是白做的。' },
    ],
  },
  {
    id: 'returned', name: '人工退回',
    steps: [
      { title: '样本进入', on: ['in', 'store'], edge: ['in', 'store'], status: '排队中', store: '截图、事实表', calls: '0 次', text: '和正常执行一样。' },
      { title: '规则检索', on: ['rules'], edge: ['in', 'rules'], status: '进行中', store: '再加上这次用到的条款', calls: '0 次', text: '和正常执行一样。' },
      { title: '调用模型', on: ['call', 'local'], edge: ['call', 'local'], status: '进行中', store: '边收边存', calls: '第 1 次', text: '本机模型正常输出完。' },
      { title: '打分校验', on: ['check'], edge: ['local', 'check'], status: '待审核', store: '问题清单 v1、分数', calls: '第 1 次',
        text: '格式和引用都对，分数也够了。机器这一关过了。' },
      { title: '审核人退回', on: ['human', 'check'], stop: ['human'], edge: ['human', 'check'], status: '已退回', store: '清单 v1、退回意见', calls: '第 1 次',
        text: '审核人对照截图，发现第 4 条引错了条款。点退回，写一句意见。状态记成已退回，清单 v1 原样留着。' },
      { title: '只改那一条', on: ['check'], status: '进行中', store: '清单 v2', calls: '第 2 次',
        text: '被退回的那一条连同意见交回模型重写，其余几条一个字不动。新结果存成 v2，和 v1 并排放着。' },
      { title: '再审一次', on: ['human'], edge: ['check', 'human'], status: '待审核', store: '清单 v2', calls: '第 2 次', text: '审核人只看改过的那条和两版的差别。这次对了。' },
      { title: '报告导出', on: ['out'], edge: ['human', 'out'], status: '已完成', store: 'issues.json、report.md、v1 和 v2', calls: '一共 2 次',
        text: '导出。两版清单都留着，谁在什么时候改了什么，查得到。' },
    ],
  },
];
