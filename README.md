# 适老化产品手册

一本给交互设计师用的适老化证据手册。每个数字和每条规定都标了出处、核验日期和核验程度，没核到的直接写「没核到」。

线上地址：https://wulinjun007.github.io/age-friendly-atlas/

## 里面有什么

| 页面 | 内容 |
| --- | --- |
| `index.html` | 可调年龄和手抖的模拟器、对比度计算器、人口数据、工信部规范与 WCAG 2.2 逐条对照、九个政策节点、十个最常见的坑（带改前改后）、两段自制演示视频、GitHub 50 个设计系统榜单、本站体检报告 |
| `workflow.html` | 为「界面适老化评审」选型的 20 个自动化工作台：排名总表、每个项目的流程图、正常执行 / 模型超时 / 人工退回三条路径的分步演示、可复制的运行命令、真实试跑记录 |
| `audit.html` | 七个第一性原理问题、二十个思维模型逐个核对本站的结论、二十三条风险与检查办法、修改记录 |
| `sources.html` | 全部出处：已核验原文 / 部分核验分开标，另有「没有核到的」清单 |

## 怎么看

零依赖、零构建。直接打开 `index.html` 就能用，或者起一个静态服务器：

```bash
python3 -m http.server 8765
# 打开 http://127.0.0.1:8765/
```

## 自己核一遍

```bash
# 对比度算法的回归测试（12 个取自 WCAG 公式的用例）
node tests/contrast.test.mjs

# 无障碍与性能体检：需要本机装了 Chrome，axe-core 放到任意路径
node tools/audit-local.mjs /path/to/axe.min.js http://127.0.0.1:8765/index.html
```

试跑那一节用的脚本在 `tools/trial/`：`shoot.mjs` 从页面截出样本与事实表，`prompt.mjs` 生成提示词，`llm.mjs` 发请求并记录用时与用量，`score.mjs` 对照标准答案打分。样本、标准答案与运行记录都在 `trial/` 下，可以直接复现。

试跑工作台（LangGraph 的三条路径，需要 Python 3.12）：

```bash
uv venv --python 3.12 .venv && uv pip install langgraph langgraph-checkpoint-sqlite
.venv/bin/python tools/trial/langgraph_resume.py
# 打印正常执行 / 模型超时 / 人工退回三个场景里每个节点各跑了几次
```

重新渲染两段视频：

```bash
# tools/render.html 是一个逐帧渲染页，用无头 Chrome 取帧后交给 ffmpeg
node tools/capture.mjs http://127.0.0.1:8765/tools/render.html eyes 8 30 /tmp/frames-eyes
ffmpeg -framerate 30 -i /tmp/frames-eyes/%04d.png -c:v libx264 -pix_fmt yuv420p assets/media/eyes.mp4
```

## 数据从哪来

- 人口数据：国家统计局 2023、2024、2025 年统计公报与第七次全国人口普查公报第五号。原始 CSV 在 `data/` 下，图表由 `data/population.js` 渲染。
- 规范条款：工信部两份适老化通用设计规范（工信厅信管函〔2021〕67号附件）、WCAG 2.2 正式推荐标准、Apple HIG。逐条对照在 `data/standards.js`。
- 设计系统榜单：2026 年 12 月 13 日的 GitHub API 快照，`data/tables.js` 由 `scripts/build-tables.py` 生成。
- 工作台榜单：60 个候选仓库的元数据加 24 份 README 通读，评分理由写在每个项目里，数据在 `data/workbench.js`。

## 许可

文字与自制图表以 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.zh-hans) 共享，代码以 MIT 发布。第三方照片、截图归原作者，出处见 `sources.html`。

## 已知的不足

- 没有一个 60 岁以上的人参与过这本手册。这是结构性的缺陷，写在 `audit.html` 里。
- 模拟器的生理参数是示意值，不是医学结论。
- 首页在手机上有将近三万像素高，对老人并不友好，它的读者是设计师。
