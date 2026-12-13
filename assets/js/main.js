// 入口：只初始化页面上存在的模块
import { initCore, $ } from './core.js';
import { initSim } from './sim.js';
import { initContrast } from './contrast.js';
import { initCharts } from './charts.js';
import { initMatrix } from './matrix.js';
import { initTables } from './tables.js';
import { initFlow } from './flow.js';

initCore();
if ($('#lens')) initSim();
if ($('#contrast')) initContrast();
if ($('[data-chart]')) initCharts();
if ($('[data-matrix]')) initMatrix();
if ($('[data-table]')) initTables();
if ($('[data-flow]')) initFlow();
