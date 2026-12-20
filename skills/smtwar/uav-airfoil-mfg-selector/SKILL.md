---
name: uav-airfoil-mfg-selector
description: 'Select fixed-wing UAV root and tip airfoils from a multi-Reynolds polar library and apply a CST trailing-edge wedge so the section can actually be built, then gate the result on manufacturing constraints (carbon spar tube clearance at 30% chord, minimum trailing-edge thickness, heat-shrink film concavity). Outputs a Contract-1 airfoil bundle JSON plus manufacturing-ready Selig .dat files. Use when a UAV or model-aircraft wing needs an airfoil chosen for a given cruise speed, chord and target lift coefficient under a real fabrication process such as 3D printing, laser-cut balsa ribs with film, or CNC foam.'
description_zh: '根据巡航空速、弦长、目标升力系数与制造工艺（3D打印、激光切木肋热缩蒙皮、CNC泡沫复材），从多雷诺数极曲线翼型库中优选根/梢翼型，并用 CST 后缘楔形加厚保证可加工性，同时执行可制造性门禁（30%弦长处主梁碳管净空、后缘最小厚度、下翼面凹度蒙皮贴合）。输出 Contract-1 翼型数据包 JSON 与可制造的 Selig .dat 坐标文件。'
license: MIT
metadata:
  author: smtwar
  version: "2.0.0"
---

# uav-airfoil-mfg-selector

## 1. 概述

纯气动优选常会选出**后缘薄如刀片（无法 3D 打印或脱模）、最大厚度装不下主梁碳管、或下翼面强内凹导致热缩蒙皮悬空脱胶**的"纸面高升阻比翼型"。本技能把**多雷诺数气动极曲线寻优**与**真实工艺约束门禁**合并为一步可复现闭环：输入任务与工艺参数，输出可直接交给总体布局与结构建模的翼型数据包。

脚本仅依赖 Python 标准库，无第三方依赖，因此不需要 `requirements.txt`。

## 2. 何时使用

- 需要为固定翼无人机/航模按巡航空速、弦长、目标升力系数挑选根翼型与梢翼型；
- 需要在选型时就把主梁碳管外径、后缘最小加工厚度、蒙皮贴合度等工艺约束一起判定；
- 需要输出可制造（后缘已加厚）的 `.dat` 坐标文件，供下游 CAD、3D 打印切片或 XFLR5 建模使用；
- 需要一个可复现、可审计的选型记录（JSON 中保留全部候选的评分与门禁明细）。

## 3. 何时不使用

- 需要真实风洞或 CFD 验证的气动结论——本技能的极曲线来自 XFLR5 多雷诺数计算，仅用于方案阶段筛选；
- 需要生成翼型库之外的新翼型族（本技能只在已有库上做选优与后缘 CST 加厚，不做自由形状优化）；
- 需要结构强度、颤振、疲劳校核——本技能只做几何可制造性判据。

## 4. 目录结构

```
SKILL.md
scripts/airfoil_selector_cli.py          # 唯一入口，非交互 CLI
assets/airfoil_library/*.dat             # Selig 格式翼型坐标
assets/airfoil_library/*_polars_multiRe.csv  # 多雷诺数极曲线（XFLR5 导出）
```

## 5. 输入（命令行参数）

| 参数 | 必填 | 含义 |
| --- | --- | --- |
| `--cruise-speed` | 否 | 巡航空速，m/s，默认 14.5 |
| `--chord-mm` | 否 | 平均弦长，mm，默认 314 |
| `--spar-diam-mm` | 否 | 主梁碳管外径，mm，默认 18 |
| `--skin-wall-mm` | 否 | 蒙皮/壁厚，mm，默认 2.4 |
| `--min-te-mm` | 否 | 后缘最小加工厚度，mm，默认 1.2 |
| `--target-cl` | 否 | 巡航目标升力系数，默认 0.58 |
| `--mfg-method` | 否 | 工艺：`3D_PRINT_ASA` / `LASER_BALSA_FILM` / `CNC_FOAM_COMPOSITE` |
| `--out` | **是** | 输出 Contract-1 JSON 路径（同时在其同级目录写出两个 `.dat`） |

脚本以自身位置定位 `assets/airfoil_library`，因此可以在任意工作目录调用；**不要把 `--out` 指向 Skill 自己的目录**。

## 6. 工作流程

1. 由巡航空速与弦长计算特征雷诺数，作为极曲线插值基准；
2. 遍历翼型库中每个候选：读取坐标与多雷诺数极曲线，取巡航升阻比、最大升阻比、最大升力系数、最小阻力系数、巡航力矩、失速迎角；
3. 对每个候选执行 CST 后缘楔形加厚，使后缘厚度不低于工艺下限；
4. 几何评估：30% 弦长处厚度、后缘厚度、下翼面凹度；
5. 制造门禁三项判定：`spar_clearance_passed`（30% 厚度 ≥ 碳管外径 + 2×壁厚）、`te_thickness_passed`（后缘厚度 ≥ 下限）、`film_concavity_passed`（下翼面凹度满足蒙皮贴合）；三者全通过才 `overall_mfg_feasible = true`；
6. 按综合评分排序：得分最高者为根翼型；梢翼型取与根不同且通过门禁的最高分候选；尾翼固定使用对称翼型 `NACA_0009`；
7. 写出根/梢两个可制造坐标文件（文件名形如 `<翼型名>_mfg_ready.dat`）与 Contract-1 JSON，并在标准输出打印摘要 JSON。

若库中没有任何可用机翼候选（例如翼型库缺失），脚本打印明确错误并以非 0 退出码结束。

## 7. 输出

**Contract-1 JSON**（`schema_version: mira.uav.airfoil_bundle.v1`）：

- `mission_inputs`：输入回显与计算得到的雷诺数；
- `selected_root_airfoil` / `selected_tip_airfoil`：`name`、`dat_file`、`aero`（`ld_max`、`ld_at_cruise`、`cl_max`、`cd_min`、`cm_cruise`、`alpha_cruise_deg`、`alpha_stall_deg`）、`manufacturing_audit`（`thickness_at_30pct_mm`、`required_spar_plus_wall_mm`、`spar_clearance_passed`、`te_thickness_after_cst_wedge_mm`、`cst_te_wedge_added_ratio`、`te_thickness_passed`、`film_concavity_passed`、`overall_mfg_feasible`）；
- `selected_tail_airfoil`：尾翼翼型名；
- `candidate_ranking`：全部候选的评分与门禁明细；
- `gate_passed`：根翼型是否通过制造门禁。

**坐标文件**：`<根翼型>_mfg_ready.dat`、`<梢翼型>_mfg_ready.dat`（Selig 格式，首行为翼型名）。

## 8. 完整示例

```bash
python scripts/airfoil_selector_cli.py \
  --cruise-speed 14.5 \
  --chord-mm 314 \
  --spar-diam-mm 18 \
  --min-te-mm 1.2 \
  --target-cl 0.58 \
  --mfg-method 3D_PRINT_ASA \
  --out ./out/contract1.json
```

标准输出（真实运行结果）：

```json
{
  "status": "OK",
  "gate_passed": true,
  "selected_root": "C01_CLARKY_FLAT",
  "selected_tip": "A01_CST_t091_c59",
  "reynolds": 301523.0,
  "ld_at_cruise": 83.63,
  "spar_thickness_mm": 36.86,
  "te_thickness_mm": 2.47,
  "output_json": "out/contract1.json"
}
```

产物（写在 `--out` 同级目录）：

```
out/contract1.json
out/C01_CLARKY_FLAT_mfg_ready.dat
out/A01_CST_t091_c59_mfg_ready.dat
```

判读：`gate_passed = true` 表示根翼型 30% 弦长处厚度 36.86 mm ≥ 主梁需求 22.8 mm（18 mm 碳管 + 2×2.4 mm 壁厚），后缘加厚后 2.47 mm ≥ 1.2 mm 下限，可放行给下游总体布局；若为 `false`，必须暂停并要求用户加大翼根弦长、减小碳管直径或改用双梁结构，**不得把造不出来的翼型放行**。

## 9. 数据出处与许可

- `NACA_0009.dat` 为公开的 NACA 四位数翼型坐标，属公有领域；
- 其余翼型坐标由本团队用 CST 参数化方法生成，极曲线 CSV 由 XFLR5 多雷诺数计算导出，均为本项目自有数据，可随 Skill 再分发；
- 脚本不访问外部网络，不发送任何数据。

## 10. 注意事项与已知限制

- 翼型库规模有限（3 个机翼候选 + 对称尾翼），库中缺少极曲线的坐标文件会被自动跳过；
- 气动数据为 XFLR5 计算结果，方案阶段可用，进入详细设计前需 CFD 或风洞复核；
- 制造门禁是几何判据，不包含强度、刚度与颤振；
- 极曲线 CSV 与 `.dat` 需成对存在且命名对应，改库时请保持 `<翼型名>.dat` + `<翼型名>_polars_multiRe.csv` 的约定；
- 脚本不联网、不写 Skill 自身目录，输出位置完全由 `--out` 决定。
