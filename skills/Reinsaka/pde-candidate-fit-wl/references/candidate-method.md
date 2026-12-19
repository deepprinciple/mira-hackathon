# 候选方程发现方法说明（references/candidate-method.md）

本文件解释 `scripts/pde_candidates.wls` 的方法、参数含义与报错表，供需要深入调整的 Agent 阅读。

## 1. 候选库

默认候选库（右端项词汇表）：

| 项 | 含义 | 弱形式处理 |
|---|---|---|
| `1` | 常数源项 | ∫∫ φ |
| `u` | 线性反应/阻尼 | ∫∫ u φ |
| `u_x` | 对流 | −∫∫ u ∂xφ |
| `u_xx` | 扩散 | +∫∫ u ∂xxφ |
| `u_xxx` | 三阶色散 | −∫∫ u ∂xxxφ |
| `u_xxxx` | 四阶超扩散/稳定项（KS 型，需显式加入 --library） | +∫∫ u ∂xxxxφ |
| `u^2`, `u^3` | 非线性反应 | ∫∫ u²φ, ∫∫ u³φ |
| `u*u_x` | 非线性对流（Burgers 型） | −½∫∫ u² ∂xφ |
| `u^2*u_x` | 高阶非线性对流 | −⅓∫∫ u³ ∂xφ |
| `u_t` | 阻尼项（仅 `--family second` 时允许出现在右端） | −∫∫ u ∂tφ |

- `--family first`：目标为 u_t；`--family second`：目标为 u_tt（波动/电报/Klein-Gordon 型）；`both` 两族都跑。
- `--library "..."` 或 `--library-file file`（每行或逗号分隔）可覆盖；不在上表中的项直接报错退出（白名单，不做任意表达式求值）。

## 2. 弱形式 SINDy

1. **测试函数**：φ(x,t) = (1−ξx²)⁵·(1−ξt²)⁵ 的紧支撑"bump"，ξ 为到中心点的归一化距离。支撑半宽取 {7, 11, 15} 个网格步（网格较小时自适应收缩），中心点均匀铺满区域内部。实测：宽度 <7 的行会显著放大噪声，故不用。
2. **分部积分**：所有含导数的项把导数转移到测试函数上（上表符号即分部积分结果），对数据只做乘积求和，从不做数值微分——这是抗噪的关键。
3. **积分**：规则网格上矩形求和 × dx·dt。要求规则网格；不规则或缺测会报错退出（建议先插值）。
4. **候选生成**：STLSQ（迭代阈值最小二乘，列归一化后按 `--thresholds` 扫描）收集支持集；同时在库内穷举 ≤ `--max-terms` 项的全部子集（>2000 个子集时退化为 ≤2 项 + STLSQ 支持集）。
5. **评分与存活**：每个支持集做 K 折交叉验证（`--folds`，行随机划分，`--seed` 固定），记录 CV 误差、R²、BIC、条件数、系数±近似标准误（局部线性化）。**存活判据：BIC 与最优者之差 ≤ 10（强证据窗口）或为 STLSQ 幸存者。** 按 CV 误差 + BIC 排序。
6. `--smooth`：发现前对数据做 7×7 高斯卷积（σ=1.5 格）。实测 1.5% 噪声下能把 u_xx 系数从严重偏低恢复到接近真值，但可能引入小幅度伪对流/伪反应项——这些会在前向求解阶段被区分，并在报告中体现不确定性。

## 3. 前向求解与对比

- 初值：t=t0 首个时间切片三次插值（`--init first-slice`）；二阶方程初始速度取前两个时间片差分（或 `--init zero-velocity`）。
- 边界（`--bc-types "左,右"`，每边 `dirichlet|neumann|robin`）：
  - Dirichlet：`--bc-values` 给常数，或缺省/"edge" 取数据边缘时间序列插值，或 "col" 取边界通道列；
  - Neumann：常数通量，或缺省由数据一阶差分估计；
  - Robin：`h=<数|fit>,T=<数|col|edge>`，符号约定为 ∂u/∂n = h(T_ext − u)（左边 n=−x，右边 n=+x）。`h=fit` 时在对数网格 + 三分法上搜索使前向 rel_RMSE 最小的 h。
  - 边界通道列经 `--bc-model data|exp|spline|poly|const` 变成 T_ext(t)：data=线性插值、spline=样条、poly=三次多项式、exp=指数 a+b·e^(ct)、const=均值。
- 指标：观测网格上的 RMSE、rel_RMSE（RMSE/数据极差）、R²；`max|u_pred| > 20×max|u_data|` 判为发散；`NDSolveValue` 未返回插值函数判为失败。失败/发散如实写入 fit_result.json 与报告，绝不伪造结果。
- `--refine`：以稀疏回归系数为初值，PrincipalAxis 法最小化前向 rel_RMSE（每次迭代一次前向求解，较慢）。

## 4. 主要参数

| 参数 | 默认 | 说明 |
|---|---|---|
| `--library` / `--library-file` | 9 项默认库 | 候选词汇表（白名单内） |
| `--family` | first | first / second / both |
| `--max-terms` | 3 | 每个候选最多项数 |
| `--thresholds` | 0.02,0.05,0.1,0.2 | STLSQ 阈值扫描（列归一化空间） |
| `--folds` | 5 | K 折交叉验证 |
| `--smooth` | 关 | 发现前高斯平滑 |
| `--top-k` | 6 | 前向求解的候选数上限 |
| `--refine` | 关 | 前向最小二乘精修系数 |
| `--seed` | 1 | CV 划分随机种子 |
| `--start/--end/--trim/--domain` | 全量 | 时间窗/切片裁剪/空间窗 |
| `--init` | first-slice | 初值方式 |
| `--out-dir` | pde_out | 输出目录（绝不写回技能目录） |

## 5. 报错表

| 退出码 | 信息 | 含义与处理 |
|---|---|---|
| 1 | 找不到输入文件 | 检查 `--input` 路径 |
| 1 | CSV 读取失败或内容为空 | 文件不是有效 CSV 或只有表头 |
| 1 | 找不到所需列 | 用 `--x-col/--t-col/--u-col` 指定 |
| 1 | 网格不规则/存在缺测/太稀疏 | 先插值补齐，或 `--solve` 仅拟合给定方程 |
| 1 | 候选库包含不支持的项 | 只用白名单项 |
| 1 | --equation 含不允许的字符/项 | 方程右侧只允许库词汇与数值系数 |
| 1 | 需要 Wolfram 12.3 或更高版本 | 升级内核 |
| 1 | 指数模型拟合边界通道失败 | 换 `--bc-model data|spline|poly|const` |
| 2 | 所有候选前向求解均失败 / 未稳定成功 | 边界/初值不合理；报告中有逐候选状态 |

## 6. ODE 模式（v1.2 新增）

CSV 无 x 列、只有 t、u 列时自动切换（也适用 `--discover` / `--profile`）。

- 候选库：多项式 {1, u, u², u³}（子集穷举 ≤ `--max-terms` 项，弱形式 1D 回归 + K 折 CV + BIC）；
  另加 Michaelis–Menten 特式 u_t = a·u/(K+u)（K 网格 10^[-2,2] + 三分细化，两参数）。
- 初值：数据首点 u(t0)；无边界条件（ODE 初值问题）。
- 输出：同 PDE，但 comparison.png 为 u(t) 曲线对比；candidates/<rank>_ode/。
- 限制：只支持自治标量 ODE；非自治（显含 t）或多变量系统不在范围内。
- 典型结果（04 号 Michaelis–Menten 数据）：u_t = 1.2000·u/(K+u), K=0.4999，rel_RMSE≈1e-5。

## 7. v1.2 其它修订

- 等价复检：最优候选含 u_x → 去掉 u_x 重发现；无空间导数 → 仅用含空间导数项重发现；
  通过 cv ≤ max(10·最优CV, 1e-2) 的候选以 alt_equiv 标记并入（行波/驻波退化，如 Burgers、KdV、wave）。
- 不适定守卫：u_xx 系数<0 且无 u_xxxx → 状态 illposed，不调用 NDSolve。
- 显著性剪枝：|coef| < 2·SE 的项剪掉并重拟合（多重迭代）。
- `--bc-values` 支持 `;` 分隔两侧（每侧 `h=...,T=...`）；连续 `k=v` 也可自动分组。
- final_report 的"推荐首选"改为按前向 rel_RMSE 最小者（不再是发现阶段排第 1 者）。
