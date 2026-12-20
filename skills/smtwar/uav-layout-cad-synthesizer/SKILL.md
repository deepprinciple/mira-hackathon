---
name: uav-layout-cad-synthesizer
description: 'Turn a Contract-1 airfoil bundle plus mission requirements into a whole-aircraft layout: reference wing area from the stall-speed ceiling, aspect ratio, tail volume coefficients, center of gravity and static margin, full stability and control derivatives, mass and inertia estimates, an XFLR5 3D plane XML and a CATIA/SolidWorks parameter table, all written as a Contract-2 aerodynamic package JSON. Use when a fixed-wing UAV or model aircraft needs sizing and static stability checks before 6-DOF simulation, flight-control tuning or CAD modelling.'
description_zh: '承接上游 Contract-1 可制造翼型数据包与任务指标（起飞总重、巡航空速、失速速度上限、目标静稳定裕度），完成机翼面积与展弦比反算、尾容系数与重心配平、静动导数与质量惯量综合，并导出 XFLR5 整机三维模型 XML 与 CATIA/SolidWorks 建模参数表，输出下游仿真直连的 Contract-2 气动惯量数据包。'
license: MIT
metadata:
  author: smtwar
  version: "2.0.0"
---

# uav-layout-cad-synthesizer

## 1. 概述

打通"二维翼型选优"与"三维六自由度仿真 / CAD 结构建模"之间的断层：依据失速速度上限反算参考翼面积，按尾容系数确定平垂尾尺寸，解出重心与中性点位置，输出一份可直接被下游仿真与飞控调参消费的整机气动惯量数据包，并附带 XFLR5 整机模型与 CAD 参数表。

脚本仅依赖 Python 标准库，无第三方依赖，因此不需要 `requirements.txt`。

## 2. 何时使用

- 已有可制造的根/梢翼型（Contract-1），需要据此确定机翼面积、展弦比、尾翼尺寸与重心；
- 需要在进入仿真前完成静稳定性判定（纵向静稳定、静稳定裕度、航向静稳定）；
- 需要导出 XFLR5 三维模型 XML 以便做进一步气动分析，或导出参数表供 CAD 建模；
- 需要一份可复现、可审计的整机气动数据包（Contract-2）。

## 3. 何时不使用

- 尚未确定翼型——先用 `uav-airfoil-mfg-selector` 产出 Contract-1；
- 需要结构强度、颤振、气动弹性分析——本技能只做总体气动与质量惯量估算；
- 需要真实风洞或 CFD 结论——导数为工程估算与经验关系式，方案阶段可用，详细设计需复核；
- 需要三维零件级 CAD 建模——本技能输出的是参数表与 XFLR5 模型，不生成零件装配体。

## 4. 目录结构

```
SKILL.md
scripts/layout_synthesizer_cli.py    # 唯一入口，非交互 CLI
```

## 5. 输入（命令行参数）

| 参数 | 必填 | 含义 |
| --- | --- | --- |
| `--airfoil-bundle` | **是** | 上游 Contract-1 翼型数据包 JSON 路径 |
| `--aircraft-id` | 否 | 机型标识，写入输出与导出文件名 |
| `--mass-kg` | 否 | 起飞总重，kg，默认 3.8 |
| `--wingspan-m` | 否 | 翼展，m，默认 1.75 |
| `--cruise-speed-mps` | 否 | 巡航空速，m/s，默认 14.5 |
| `--max-stall-speed-mps` | 否 | 失速速度上限，m/s，默认 9.2 |
| `--static-margin-target` | 否 | 目标静稳定裕度（无量纲），默认 0.105 |
| `--n-motors` | 否 | 推进电机数（双尾撑默认 2） |
| `--wing-le-from-nose-m` | 否 | 机翼平均气动弦前缘相对机头基准的 x 偏移，m |
| `--out` | **是** | 输出 Contract-2 JSON 路径（XFLR5 XML 写在同级目录） |

脚本以命令行参数为准，不读取任何本机私有路径；**不要把 `--out` 指向 Skill 自己的目录**。

## 6. 工作流程

1. 读取 Contract-1，确认上游翼型已存在，并记录来源文件名；
2. 由失速速度上限与总重反算参考翼面积，确定展弦比、根梢弦长与平均气动弦；
3. 按尾容系数确定平尾/垂尾展长与弦长、尾臂长度；
4. 解算重心位置与中性点，输出静稳定裕度，并判定纵向静稳定（$C_{m\alpha} < 0$）与航向静稳定（$C_{n\beta} > 0$）；
5. 估算质量惯量张量、推进系统静推力与螺旋桨参数；
6. 给出全迎角一维极曲线（$C_L, C_D, C_m$）与全套静动导数（含符号约定）；
7. 写出 XFLR5 整机三维模型 XML、CATIA/SolidWorks 参数表与 Contract-2 JSON，并在标准输出打印摘要 JSON。

## 7. 输出

**Contract-2 JSON**（`schema_version: mira.uav.aero_package.v1`）：

- `aircraft_id`、`source_airfoil_bundle`；
- `cad_and_xflr5_exports`：`xflr5_plane_xml` 文件名与 `catia_solidworks_params`（翼面积、展弦比、根梢弦长、MAC、尾臂、平尾展长与弦长、重心位置、静稳定裕度等建模参数）；
- `geometry`：`S_ref_m2`、`b_wingspan_m`、`c_mac_m`；
- `mass_inertia`：总重、重心、绕三轴惯量与惯性积；
- `propulsion`：参考动压速度、配平速度、电机数、最大静推力、螺旋桨直径与桨臂；
- `aero_1d_polars`：全迎角 $C_L / C_D / C_m$；
- `derivatives`：符号约定 + $C_{L\alpha}, C_{m\alpha}, C_{Y\beta}, C_{l\beta}, C_{n\beta}, C_{Lq}, C_{L\dot\alpha}, C_{mq}, C_{m\dot\alpha}, C_{lp}, C_{lr}, C_{np}, C_{nr}$ 及舵面效率项；
- `verification_summary`：估算失速速度、巡航速度、失速裕度比、巡航升阻比、静稳定裕度、纵向/航向稳定性布尔判定。

**XFLR5 模型**：`<aircraft-id>_XFLR5_Model.xml`（可直接导入 XFLR5 做三维分析）。

## 8. 完整示例

```bash
python scripts/layout_synthesizer_cli.py \
  --airfoil-bundle ./out/contract1.json \
  --aircraft-id Demo_UAV_Iter01 \
  --mass-kg 3.8 \
  --wingspan-m 1.75 \
  --cruise-speed-mps 14.5 \
  --max-stall-speed-mps 9.5 \
  --static-margin-target 0.105 \
  --out ./out/contract2.json
```

标准输出（真实运行结果）：

```json
{
  "status": "OK",
  "aircraft_id": "Demo_UAV_Iter01",
  "S_ref_m2": 0.535,
  "stall_speed_mps": 9.39,
  "cruise_L_over_D": 11.83,
  "static_margin_pct": 10.5,
  "xcg_from_nose_m": 0.3439,
  "CL_alphadot": 1.8562,
  "Cm_alphadot": -4.4179,
  "xflr5_xml": "Demo_UAV_Iter01_XFLR5_Model.xml",
  "output_contract2_json": "contract2.json"
}
```

产物：

```
out/contract2.json
out/Demo_UAV_Iter01_XFLR5_Model.xml
```

判读：失速速度 9.39 m/s ≤ 上限 9.5 m/s，失速裕度比 1.544 ≥ 1.35，静稳定裕度 10.5% 落在 8%~13% 推荐区间，纵向与航向均判定稳定，可放行给下游飞行仿真与飞控调参；若 `longitudinal_stable` 或 `directional_stable` 为 `false`，或失速速度超限，必须回到翼型/总体参数重新迭代，**不得把不稳定布局交给飞控调参**。

## 9. 注意事项与已知限制

- 静动导数由工程估算与经验关系式给出，用于方案阶段与仿真初值，详细设计需用 CFD、风洞或飞行试验复核；
- 质量惯量为按几何与质量分布估算的结果，实际装机后应以称重与摆测数据替换；
- 极曲线在失速迎角之后按经验模型延拓，不可用于失速后动态分析；
- 上游 Contract-1 必须来自可制造翼型，若其 `gate_passed` 为 `false`，应先回到翼型选型阶段；
- 脚本不联网、不依赖本机私有软件，输出位置完全由 `--out` 决定。
