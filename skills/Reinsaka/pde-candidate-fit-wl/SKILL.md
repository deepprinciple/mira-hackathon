---
name: pde-candidate-fit-wl
description: >-
  从时空实验/仿真数据（CSV，含 x、t、u 列）反演偏微分方程，或从只有 t、u 两列的 ODE 时间序列发现 du/dt=f(u)：当用户说"方程未知、想从数据里找出可能的 PDE"、"PDE 反演"、"候选方程筛选"、"数据驱动的方程发现"、"我有 (x,t,u) 数据想知道服从什么方程"时使用本技能。流程：数据概况分析 → 向用户确认列角色（哪一列是要拟合的场量 u、哪些列是边界条件、初始条件怎么取）与候选范围 → 在声明的候选库内用弱形式 SINDy 稀疏回归给出全部存活候选方程（而非唯一答案）→ 用 Wolfram NDSolve 逐个前向求解并与实际数据画图对比 → 输出统一排名与中文报告（无 x 列时自动切换 ODE 模式：多项式库 + Michaelis-Menten；支持整段/自动分段与对比图拼接）。需要已激活的 Wolfram Engine/Mathematica 12.3+ 及命令行内核 math。
license: MIT
metadata:
  author: Mira
  version: "1.7.0"
compatibility: >-
  需要已激活的 Wolfram Engine 或 Mathematica 12.3+，命令行内核 `math`（Windows 为 math.exe 或 MathKernel.exe，须在 PATH 中或用安装目录完整路径调用）。纯 CPU；除许可激活外不访问网络。不依赖 wolframscript，不要求 Python。全部脚本非交互，参数经命令行传入，输出只写 --out-dir，绝不写回技能目录。
---

# PDE 候选方程发现与拟合（Wolfram Language 版）

## 概述

用户提供实验/仿真的时空数据 CSV（含 x、t、u 或等价列），方程形式未知。本技能：

1. 分析数据概况（`--profile`）；
2. 由你用 `ask_user` 向用户确认**列角色**（哪一列是要拟合的场量 u、哪些列是边界条件、初始条件怎么取）与候选范围；
3. 在声明的候选库内用弱形式 SINDy 给出**所有存活候选方程**；
4. 用 Wolfram `NDSolveValue` 对每个候选前向求解，与实际数据画图对比；
5. 输出统一排名、中文报告，由你用中文汇报候选集合、推荐方程与不确定性。

**核心原则：不要把任何候选宣称为"唯一真实方程"。** 发现结果仅限于声明的候选库。

## 何时使用

- 用户有 (x, t, u) 时空数据（温度场、浓度场、位移场等），想知道服从什么 PDE；
- 用户想做 PDE 反演 / 方程发现 / 候选方程筛选与对比；
- 用户已知若干候选方程形式，想逐个拟合并比较哪个更符合数据；
- 用户有单变量时间序列（只有 t、u 两列，无空间坐标）：自动进入 ODE 模式 du/dt=f(u)。

## 何时不使用

- 只有单一时刻或单一空间点的数据（没有时空网格）；
- 用户要求候选库之外的任意符号回归（本技能只在声明的候选库内搜索）；
- 数据是纯图像/视频（需先转为网格数据）；
- ODE 只支持自治形式 du/dt=f(u)（多项式 1,u,u²,u³ 与 Michaelis-Menten a·u/(K+u)）；**非自治 ODE（显含 t 或含外部温度等强迫项）与多变量 ODE 系统不支持**。

## 能处理的方程类型（速览）

| 类别 | 形式（在声明的候选库内） |
|---|---|
| 一阶时间 PDE | u_t = f(u, u_x, u_xx, u_xxx, u_xxxx, u², u·u_x, u²·u_x, u³)：热传导、对流-扩散、Burgers、Fisher–KPP、Allen–Cahn、KdV、Kuramoto–Sivashinsky、反应-扩散等 |
| 二阶时间 PDE | u_tt = f(…)，默认库自动含 u_t：波动、电报、Klein–Gordon、阻尼波等 |
| 自治一阶 ODE | du/dt = f(u)（1,u,u²,u³ + Michaelis–Menten）：指数衰减、logistic、Michaelis–Menten 等 |
| 稳态平衡 | u_t≡0 时给空间弱形式 SVD 的平衡关系 0 = Σξᵢfᵢ（系数只到比例） |
| 分段 | 整段 + `--auto-segment` 自动分段，`--stitch-segments` 拼总对比图 |
| 求解边界 | dirichlet / neumann / robin（h 可 fit）；**不支持 periodic** |

**不支持**：非自治 ODE（显含 t 或外部温度强迫）、二阶 ODE（u_tt=f(u,u_t)）与多变量 ODE 系统、2D/3D PDE、库外任意符号回归。

## 前提与激活

需要已激活的 Wolfram Engine / Mathematica **12.3+**，命令行内核 `math`（Windows 用 `math.exe`，可用完整路径）。**前置检查（每次会话第一次用本技能先做）**：

```bash
math -script <SKILL_DIR>/scripts/pde_candidates.wls --version
```

打印内核版本并以 0 退出即通过。命令不存在 → 告知用户把 Wolfram 安装目录加入 PATH 或用完整路径调用；版本 < 12.3 或未激活 → 如实告知，绝不静默降级或伪造结果。

## 输入与列角色

CSV 含表头与数值数据。**先弄清每一列的角色，再动手**（以下角色对应命令行参数）：

| 角色 | 说明 | 参数 |
|---|---|---|
| 时间 | 必需 | `--t-col`（默认列名 t） |
| 空间 | PDE 必需；ODE 无此列 | `--x-col`（默认 x） |
| **要拟合的场量 u** | 被发现方程的那个通道/列 | `--u-col`（默认 u） |
| **边界条件** | 边界/环境温度等通道（如外部温度、浴温）；或边界类型 | `--boundary-col` + `--bc-types/--bc-values/--bc-model` |
| **初始条件** | 默认取 t=t0 首个时间片/首点 | `--init first-slice\|zero-velocity` |

- 多个数值通道并存时，**只把用户指定的那一列作为 u**；其余列不要默认参与方程发现。
- 有边界/环境通道列时要问清它是不是边界条件；它不进入 ODE 的 du/dt=f(u) 发现（见 ODE 模式）。
- 推荐数据规模：nx ≥ 24、nt ≥ 10 的完整规则网格；不满足时脚本会说明只能做给定方程拟合或需先插值。

## 先问清楚再做（Ask-first，强制）

**脚本本身绝不提问**；追问由你在对话中完成，且**必须用 `ask_user` 工具**。规则：

- 先跑 `--profile`；能从 profile 输出确定的不要问；
- 每题给推荐选项与默认值，尽量一轮问完（≤ 6 个）；
- **用户未回答前，不得擅自假设"哪列是 u、哪些是边界条件、初始条件怎么取"**；
- 用户答"按推荐/你决定"时采用推荐默认，并把假设逐条写进最终报告；
- 若数据不满足发现条件，先如实说明，请用户选择"仅拟合给定方程"或"先插值到规则网格"。

**必问的三个"数据角色"问题**（每批数据都要问）：

1. **要拟合哪个数据列对应的方程？** 即哪一列是场量 u（候选 = profile 的列名/通道名，如 中心 / 内壁 / 外部）；如果同时有多列，只选一列作为本次要拟合的 u（其余列如需用，另行说明角色）。
2. **哪些列是边界条件？** 例如外部温度/环境温度/浴温通道；若没有测量列，则问边界条件类型与取值（Dirichlet / Neumann / Robin；左右边分别是什么；绝热还是对称）。
3. **初始条件怎么取？** 默认取 t=t0 的首个时间片/首点（`--init first-slice`）；二阶时间 u_tt 默认由前两片差分估初速（`--init zero-velocity` 可选）；也可由用户给定数值。

其余问题（按 profile 结果裁剪）：

4. **数据与窗口**：列映射与单位；用哪段 t/x（`--start/--end/--trim/--domain`）；是否平滑（`--smooth`，噪声相对幅度 > 0.5% 时推荐）。
5. **候选范围**：候选库（默认 `1,u,u_x,u_xx,u_xxx,u^2,u*u_x,u^2*u_x,u^3`，可以 `--library` 覆盖，可按需加 `u_xxxx`）；`--max-terms`（默认 3）；`--family first|second|both`。
6. **分段与输出**：是否整段 + 自动分段（`--auto-segment`）；`--top-k`；是否 `--refine`。

**对话示例（追问轮）**：

> 数据小结：3 个温度通道（中心/内壁/外部），1 s 采样，14:58 后为测量段。请确认：
> 1. 要拟合哪一列作为场量 u？（推荐：中心）
> 2. 哪些列是边界条件？（推荐：外部 = 环境温度边界；内壁可作参考不作 u）
> 3. 初始条件怎么取？（推荐：t=14:58 的首点；从数据取）
> 4. 用整段还是整段+自动分段？（推荐：整段+自动分段）
> 5. 候选库用默认多项式库（max-terms=3）吗？

## 工作流程（可复制命令）

下文 `math` 在 Windows 上可替换为完整路径。`<SKILL_DIR>` 为本技能目录。Windows PowerShell 中含逗号/等号的参数值要加引号（如 `"dirichlet,robin"`、`"h=fit,T=col"`）。

### 第 1 步 数据概况（只读）

```bash
math -script <SKILL_DIR>/scripts/pde_candidates.wls --profile --input data.csv \
  [--x-col .. --t-col .. --u-col ..] [--out-dir out]
```

stdout 输出 JSON：行数、列名与范围、t/x 是否规则网格、采样间隔与缺测、噪声估计、是否有边界/浴温候选列、形态提示、discovery_suitable、建议候选库等。

### 第 2 步 ask_user 追问（见上节，必做）

### 第 3 步 生成所有可能候选方程

```bash
math -script <SKILL_DIR>/scripts/pde_candidates.wls --discover --discover-only \
  --input data.csv --library "1,u,u_x,u_xx,u_xxx,u^2,u*u_x,u^2*u_x,u^3" \
  --family first --max-terms 3 --thresholds "0.02,0.05,0.1,0.2" --folds 5 \
  --out-dir out
```

弱形式 SINDy（紧支撑测试函数 (1-ξ²)⁴ 做分部积分避免数值微分放大噪声）；STLSQ 阈值扫描 + 子集穷举，K 折 CV + BIC 筛选存活候选。输出 `candidates.json`（方程文本、活跃项、系数±近似标准误、CV 误差、R²、条件数、经典方程匹配）。**给出全部存活候选，不只是最优一个。**

### 第 4 步 逐个候选求解并与实际对比

```bash
math -script <SKILL_DIR>/scripts/pde_candidates.wls --solve-all \
  --candidates out/candidates.json --input data.csv \
  --bc-types "dirichlet,dirichlet" [--bc-values "0,0"] \
  [--boundary-col t_ext --bc-model data] [--top-k 6] [--refine] \
  --out-dir out
```

每个候选：初值取 t=t0 首片/首点；边界按用户确认的类型与值（Robin 的 `h` 可 `h=fit` 待拟合；`T_ext` 可用 `--boundary-col` 的通道列经 `--bc-model data|exp|spline|poly|const`）；`NDSolveValue` 前向求解后在观测网格点算 RMSE、rel_RMSE、R²，检测发散/失败；可选 `--refine` 做前向最小二乘精修。

单方程验证：`--solve --equation "u_t = 0.05*u_xx"`（白名单校验，不做任意表达式求值）。
一站式：`--pipeline --spec answers.json`（把用户确认的参数写成 JSON，一次跑完 profile→discover→solve）。

### ODE 模式（只有 t、u 两列时自动启用）

```bash
math -script <SKILL_DIR>/scripts/pde_candidates.wls --profile  --input data.csv --out-dir out
math -script <SKILL_DIR>/scripts/pde_candidates.wls --discover --input data.csv --out-dir out
```

- 弱形式 1D 回归（时间方向紧支撑测试函数，子集穷举 ≤ `--max-terms` 项，K 折 CV + BIC）+ Michaelis–Menten 拟合；
- 初值取数据首点 u(t0)；`NDSolveValue` 前向求解逐个候选并算 rel_RMSE/R²；
- 输出：profile.json（data_type=ode）、candidates.json、candidates_ranked.md、final_report.md、fit_predictions.csv（t,u_data,candidate,u_pred）、overview_ranking.png、candidates/<rank>_ode/{equation.txt,fit_result.json,comparison.png}；
- ODE 模式只支持 `--profile` 与 `--discover`（没有单独 `--solve-all`）。

**自治性提醒（重要）**：ODE 模式只拟合 **自治** du/dt=f(u)。若数据另有环境/边界通道（如"外部"温度）且它在窗口内明显变化，或过程有相变平台/操作段，则自治假设可能不成立，段内拟合会差。此时：
- 应在 ask_user 中让用户确认该列是否是边界条件，并说明本技能不做含 T_ext 的非自治方程发现；
- 建议缩短窗口、避开相变/操作段，或把结果只当"局部经验式"；
- 汇报时要说明是"数据/假设问题"而非"搜索失败"。

### 分段处理（可选，做了就必须拼总图）

数据跨多个物理阶段（平台/拐点/突变，整段不能由单个候选方程描述）时，可切成若干窗口分别发现与求解（每段一个 `--out-dir`）。**凡做了分段，最后必须把各段对比图拼接成一张最终总对比图。**

**（a）自动分段（ODE 数据）**

```bash
math -script <SKILL_DIR>/scripts/pde_candidates.wls --auto-segment \
  --input data.csv --out-dir segout [--max-segments 4] [--min-seg-len 15]
```

分段线性最小二乘 + BIC 选段数 → 输出 `seg1.csv`…`segK.csv`（每段 t 从 0 起）与 `segments.json`（t0/t1/n），日志打印段边界。

**（b）逐段发现与求解**：对 segK.csv 逐个 `--discover --out-dir out_segK`。

**（c）拼总对比图**

```bash
math -script <SKILL_DIR>/scripts/pde_candidates.wls --stitch-segments \
  --segments "seg1 <段1 t 范围>=<段1输出目录>;seg2 <段2 t 范围>=<段2输出目录>;..." \
  --out-dir out
```

- `--segments` 每项 `段名=该段输出目录`（目录内有 `candidates/<rank>_*/comparison.png` + `fit_result.json`）；
- 每段自动选**该段首选候选**（`status=ok` 且 `rel_rmse` 最小）的对比图（没有 ok 候选才退到 rank 最小的有图候选）；
- 输出 `comparison_segments.png`（每幅子图标注段名 + 该段首选方程）与 `comparison_segments.md`；
- 汇报必须给出这张总对比图。

**数据预处理**：同一 CSV 把多次记录拼在一起（跨小时/跨天的 t 断层）→ 先用 `--start/--end` 截目标时段；缺秒需线性插值成规则网格；同秒多条取均值。

### 第 5 步 汇报

读 `final_report.md` 与 `candidates_ranked.md`，用中文回复用户：按排名列出**全部候选方程**（方程、系数±近似标准误、CV 误差、前向 RMSE/R²、是否发散）、推荐首选与理由、**列角色与边界/初值假设**（用户确认的逐条写）、哪些候选无法区分或参数不可辨识、仍存在的风险；交付文件路径一并给出。

## 输出（均在 --out-dir）

```
out/
├── profile.json / candidates.json / candidates_ranked.md
├── final_report.md                  # 中文总报告（含用户确认的假设）
├── fit_predictions.csv              # x,t,candidate,u_data,u_pred 长表
├── overview_ranking.png / comparison_candidates.png
└── candidates/<rank>_<slug>/{equation.txt, fit_result.json, comparison.png, field_heatmap.png}
```

分段时另有 `comparison_segments.png` / `comparison_segments.md`。图中文字用英文（中文字体不可靠），报告用中文。

## 完整示例

### 示例 1：合成对流-扩散数据（真方程 u_t = 0.02 u_xx − 0.3 u_x）

```bash
math -script <SKILL_DIR>/scripts/pde_candidates.wls --profile --input assets/example_advdiff.csv
# 2. ask_user：确认 u 列、边界（两边 Dirichlet 取数据边缘）、初值、候选库、family=first、max-terms=3
math -script <SKILL_DIR>/scripts/pde_candidates.wls --discover --discover-only \
  --input assets/example_advdiff.csv --family first --max-terms 3 --out-dir out
math -script <SKILL_DIR>/scripts/pde_candidates.wls --solve-all \
  --candidates out/candidates.json --input assets/example_advdiff.csv \
  --bc-types "dirichlet,dirichlet" --top-k 4 --out-dir out
```

### 示例 2：Robin 边界 + 边界通道（h 待拟合）

```bash
math -script <SKILL_DIR>/scripts/pde_candidates.wls --discover \
  --input robin.csv --boundary-col t_ext --bc-model data \
  --bc-types "neumann,robin" --bc-values "0,h=fit,T=col" --family first --top-k 4 --out-dir out_robin
```

## 注意事项与限制

**模型与发现**
- 只发现**声明候选库内**的模型，不保证唯一真方程；库外项不会被发现；
- 噪声/稀疏网格/缺边界信息会使候选变多或参数不可辨识；条件数大（>1e6）可信度低；1–2% 噪声下可能有小幅伪项；前向 rel_RMSE 与系数标准误是主判据；
- 系数标准误为局部线性化近似；结果不得外推到数据范围之外；
- 发现细节由脚本自动处理并在日志/报告写明：阈值扫描、等价复检、显著性剪枝、CV 差时 max-terms 自动 +1、**二阶时间族默认库自动含 u_t**、**默认库 CV 差时自动扩库**（一阶族补 u_xxxx）、稳态数据用空间弱形式 SVD 给平衡关系；**"首选"取规范代表**（rel_RMSE 在最优 5% 内并列时，按 classic 非空 → 项数少 → 含 u_xx → 条件数小 择优，而不是只看 CV），**不要往 SKILL 里写个别案例的结果**；
- 稳态（时间上完全不变）数据：`--discover` 给稳态平衡关系（`family=steady_state`，系数只定到比例），不是时间演化方程，需说明。

**求解**
- 求解阶段边界只支持 `dirichlet|neumann|robin`，**不支持 periodic**；周期数据的发现照常，求解需近似边界（四阶方程常因边界条件不足失败）；
- 候选含 u_xxx/u_xxxx 时前向 NDSolve 可能挂起（TimeConstrained 无效）→ 用 `--skip-third-order` 跳过这类候选，或手工抽出候选再 `--solve-all`；
- 若候选含 u_xx 且系数为负且无 u_xxxx 抵消 → 判 `illposed` 跳过（提示加 u_xxxx 或换 family second）；
- 含三/四阶导数的候选会自动补端点通量边界（日志注明）；
- `--family second`（u_tt）需要初始速度（默认前两片差分）；
- `--bc-values` 用 `;` 分隔两侧，每侧 `h=...,T=...`；
- 表达式/候选库只接受白名单词汇。

**分段与数据**
- 分段必拼总对比图（`--stitch-segments`，选每段首选候选的图）；
- 时间断层（跨小时/跨天）先 `--start/--end` 截取；缺秒先插值；同秒多条取均值；
- 温度类实验的常见非自治来源：环境/边界通道变化、相变平台、加料/操作段。

**拟合差的归因顺序**（汇报时先讲清原因，再给结论）
1. 段内受时变强迫（边界通道变化/相变/操作段）→ 自治假设不成立；
2. 变化幅度小或处于平台 → |du/dt| 与噪声同量级，R² 低是数据所限；
3. 候选库缺项 → 加项（如 u_xxxx）或换 family/family第二；
4. 前向求解失败多来自拟合的 f(u) 在初值处方向/大小不对（如高 u 端拟合差）。

## 排错速查

| 现象 | 原因与处理 |
|---|---|
| `math: command not found` | 把 Wolfram 安装目录加 PATH 或用完整路径 |
| 非 0 退出 + "需要 Wolfram 12.3 或更高版本" | 升级 Wolfram Engine/Mathematica |
| 非 0 退出 + "找不到所需列" | 用 --x-col/--t-col/--u-col 指定实际列名 |
| 非 0 退出 + "网格不规则/缺测/太稀疏" | 先插值补齐，或用 --solve 仅拟合给定方程 |
| 非 0 退出 + "候选库包含不支持的项" | 只用允许的项名（见 --help） |
| 退出码 2 + "所有候选前向求解均失败" | 边界/初值设置不合理，重新追问用户 |
| 图中中文方框 | 正常现象；图内用英文标签，中文说明在报告里 |

更多方法细节见 `references/candidate-method.md`。
