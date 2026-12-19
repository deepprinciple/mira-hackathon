---
name: gnss-odom-loc-eval
description: "评测二维多传感器融合定位：读取含真值的 GNSS／里程计观测 CSV，运行标准卡尔曼滤波与抗差门控卡尔曼滤波，输出定位误差均方根（RMSE）、归一化 NEES 一致性指标、发散诊断和轨迹图（metrics.csv、diagnosis.md、trajectory_*.png）。当用户提供含 t、gt_x、gt_y、gt_vx、gt_vy、odom_vx、odom_vy、gnss_x、gnss_y 列的 CSV，或提到融合定位评测、GNSS／里程计滤波、定位误差分析、NEES／一致性检查、滤波发散诊断时使用。不用于三维 SLAM、视觉惯性里程计原始数据处理或地图构建。"
license: MIT
metadata:
  author: "Bronya-o"
  version: "1.0.0"
compatibility: "需要 Python 3.10+ 及 numpy、pandas、matplotlib（见 requirements.txt）"
---

# 多传感器融合定位评测（gnss-odom-loc-eval）

## 概述

对二维定位的观测序列做两种滤波估计并给出可复现的评测：标准卡尔曼滤波（KF）与抗差门控卡尔曼滤波（robust KF）。同一份数据跑完，直接拿到定位误差（RMSE）、一致性（归一化 NEES）、是否发散的判定和轨迹图，用于判断「这段定位数据能不能信、滤波器有没有失稳、异常值处理有没有必要」。

## 何时使用 / 何时不使用

**何时使用**
- 用户给出带真值的观测 CSV，列为 `t, gt_x, gt_y, gt_vx, gt_vy, odom_vx, odom_vy, gnss_x, gnss_y`。
- 用户要评测融合定位效果：算 RMSE、算 NEES、看滤波是否发散、对比标准 KF 与抗差滤波。
- 用户要复现或比较不同噪声水平／含异常值场景的定位结果。

**何时不使用**
- 三维 SLAM、建图、点云配准；
- 只有原始 IMU 采样（加速度计／陀螺仪原始三轴）而没有速度或位置观测——本技能不做惯导积分；
- 用视觉里程计原始图像或特征点作为输入；
- 数据没有真值（`gt_*` 列）时无法计算误差与 NEES，会明确报错退出。

## 输入

- **文件**：一个或多个 CSV；必需列（单位：米、米／秒、秒）：
  - `t` 时间戳；`gt_x, gt_y` 真值位置；`gt_vx, gt_vy` 真值速度（本技能不把真值当输入，只用于评分）；
  - `odom_vx, odom_vy` 里程计速度观测；`gnss_x, gnss_y` 全局导航卫星系统位置观测。
- **可选参数**（命令行）：
  - `--gnss-sigma` GNSS 位置噪声标准差（米），默认按场景名 `low=0.5 / high=2.0 / outlier=1.2`，否则 1.0；**目录模式忽略此参数、按文件名取默认，只有单文件模式生效**；
  - `--odom-sigma` 里程计速度噪声标准差（米／秒），默认 `low=0.05 / high=0.20 / outlier=0.12`，否则 0.10；**目录模式忽略此参数，只有单文件模式生效**；
  - `--accel-std` 过程噪声（加速度标准差，米／秒²），默认 0.5；
  - `--gate-sigma` 抗差门控阈值（2 维新息马氏距离平方的阈值平方根），默认 4.0；实际按 `maha > gate_sigma²` 比较，4.0 对应 16，χ²(2) 约 99.97% 置信；
  - `--filters` 逗号分隔：`kf`、`robust`，默认两者都跑；
  - `--no-plot` 不生成轨迹图。
- 缺列、行数不足或文件不存在时，脚本打印清楚错误并以非 0 退出码结束。

## 工作流程

1. 确认工作目录并安装依赖（只需一次）：
   ```bash
   pip install -r requirements.txt
   ```
2. 运行评测（在技能根目录下，一条命令跑目录里所有 CSV；目录模式按文件名 low/high/outlier 自动取默认噪声参数，并忽略 `--gnss-sigma/--odom-sigma`）：
   ```bash
   python scripts/loc_eval.py --input ../../data --output ../../outputs
   ```
   也可以只跑单个文件并显式指定噪声参数：
   ```bash
   python scripts/loc_eval.py --input ../../data/outlier.csv --output ../../outputs --gnss-sigma 1.2 --odom-sigma 0.12
   ```
3. 读取 `outputs/metrics.csv` 的数字作答，不要凭感觉编造数值；如需解释指标口径，读取 `references/metrics.md`。
4. 需要展示轨迹时直接引用 `outputs/trajectory_<scenario>.png`。

## 输出

- `metrics.csv`：每个「场景 × 滤波器」一行，字段：
  `scenario, filter, rmse_xy, nees_norm_mean, nees_norm_max_roll20, err_rms_max_roll20, diverged, first_divergence_t, gnss_rejected, odom_rejected, steps, elapsed_s, gnss_sigma, odom_sigma`
- `diagnosis.md`：按场景汇总体检表与一句结论（自动生成，数字以 `metrics.csv` 为准）。
- `trajectory_<scenario>.png`：真值、原始 GNSS 散点、各滤波器估计轨迹对比图。

## 示例

输入：`data/outlier.csv`（含两段 GNSS 跳变与一段里程计打滑，60 秒、10 Hz、601 行）。

```bash
python scripts/loc_eval.py --input ../../data --output ../../outputs
```

预期输出（同一份数据＋默认参数，参考值）：

| scenario | filter | rmse_xy (m) | nees_norm_mean | diverged | gnss_rejected | odom_rejected |
|---|---|---|---|---|---|---|
| low | kf | 0.160 | 3.571 | 否 | 0 | 0 |
| low | robust | 0.160 | 3.571 | 否 | 0 | 0 |
| high | kf | 0.372 | 1.111 | 否 | 0 | 0 |
| high | robust | 0.388 | 1.262 | 否 | 2 | 0 |
| outlier | kf | 2.641 | 242.166 | 是（16.2 s 起） | 0 | 0 |
| outlier | robust | 0.282 | 1.531 | 否 | 42 | 51 |

可对用户说的话术边界：以上数字只对 `data/` 里的仿真数据与默认参数成立，换数据要重跑，不得复用这组数字。

## 注意事项与已知限制

- **不要在 `gt_*` 上做输入**：脚本内部只把真值用于打分；若你把 `gt_x/gt_y` 当作观测列喂进去会得到虚假的零误差。
- **NEES 归一化**：位置二维的 NEES 除以 2（除以自由度），理论一致值约等于 1。低噪声场景下滤波器对自身过度乐观（low 档均值约 3.57），因此把「发散」定义成**同时**满足「滑动 20 步 NEES 归一化均值 > 5」和「同期位置误差 RMS > 1.0 m」——只有一致性告警但误差仍小于 1 m 时，输出会写成「一致性偏乐观而非发散」，不是发散。
- **阈值性质**：5.0 是经验告警线（一致性下 20 步归一化均值理论约 1、标准差约 0.22；单步归一化值 >5 的 χ²(2) 尾概率约 0.67%）；1.0 m 是按本作品 GNSS σ=0.5–2.0 m 场景尺度设定的工程门限。判据偏保守：会漏早期窗口；也不覆盖「协方差过保守型」失效（误差大而 NEES 不高，不报发散，只能看 RMSE 与误差峰值）。两个阈值目前是脚本常量，未开命令行参数。
- **low 档 NEES≈3.57 的来源**：匀速模型对平滑机动（真值加速度约 0.3 m/s²）的失配，不是实现错——匀速直线真值对照 NEES≈1.4，`accel_std` 0.5→10 仅降至 3.52；绝对误差 0.16 m，判偏乐观非发散。
- **抗差门控**：GNSS 位置与里程计速度分别做新息马氏距离门控——计算 `maha = yᵀ S⁻¹ y`，与 `gate_sigma²`（默认 4.0 即 16，对应 2 维 χ² 分布约 99.97% 置信）比较，超阈值的一组观测在该步被丢弃并计数；两组都被拒时只做预测。门控会带来误杀（如 high 场景误拒 2 步），这是已知代价。
- **异常形态覆盖**：只验证了 GNSS 阶跃跳变（两段）与里程计速度比例打滑（一段）；渐变漂移、平滑多路径、三维或长时序列未覆盖；门控按新息幅值触发，渐变漂移可能延迟或漏检。
- **实现细节**：第 0 帧 NEES 用初始协方差 `(2σ)²`（非后验，只影响 1/601 步）；协方差用简化更新 `P = P_pred − K·P_pred[idx,:]` 加 `0.5(P+Pᵀ)` 对称化，非 Joseph 形式（见 `references/metrics.md`）。
- 依赖版本：见 `requirements.txt`；脚本不访问网络、不读取本机绝对路径，输入输出都通过参数传入。
- 随机种子：数据由 `scripts/make_data.py` 生成（固定种子 101/202/303），重跑可复现。

## 许可与来源

本技能为贝塔松 BITathon 参赛作品，采用 MIT 许可（见 `LICENSE.txt`）；数据为自生成仿真数据，无第三方代码。
