# 字段与选图

普通 UTF-8 CSV、TSV，或 XLSX 首张工作表（无公式、无错误单元格）。上限 5 MB，首行 1–80 个唯一非空列名，2–10,000 行非空记录，表格内空白为缺失。问卷一行一人，纵向数据先经确认整理成同一行按时间顺序放多列。请用原始列名，不把派生评分或编码含义当作已知。

## 自有数据的最小映射

用户：“这是一份模拟的课程反馈，按学院画资源、反馈、总体三道同向五级题。”会话工作区内保存为 `mapping.json`：

```json
{
  "title": "课程体验评价",
  "titleEn": "Course experience",
  "simulated": true,
  "group": "学院",
  "items": ["资源", "反馈", "总体"],
  "words": [["理工", "理工", "STEM"], ["人文", "人文", "Humanities"], ["资源", "资源", "Resources"], ["反馈", "反馈", "Feedback"], ["总体", "总体", "Overall"]]
}
```

- 必填 `title` 和 `simulated`（模拟为 true，非模拟为 false）。选填 `titleEn`、`words`（每项为原文、中文短名、英文短名；原文可以是列名或组名）。不改原始数据。标题和显示名宜简短，避免题号剥离后重名。未提供译名时保留原文。
- 仅填写实际使用的角色，省略不适用的键。`group` 为分类列，最多 8 类。`items` 为 1–8 个同向 1–5 整数列，每列至少两个有效值。90、99、负数或文本不能自行当作缺失。若需重编码或反向计分，先确认题本，在副本上转换并记录规则。
- `x`、`y` 分别为主、副数值列。`stages` 为 2–4 列同单位阶段，按时间先后排列。仅每周天数 0–7 的追踪数据可加 `weekly: true`。`matrix` 为 2–6 列有变异的数值变量。标识列不得作分析变量。

## 根据研究问题选图

| 目的 | 映射与选项 | 读图提醒 |
|---|---|---|
| 组间分布 | `group`、`x`；`--panels box`，各组有至少 4 个非恒定观测可用 `rain` | 雨云等峰高，不能用面积推断组人数 |
| 关系或联合分布 | `x`、`y`；`--panels scatter` 或 `hex` | 只纳入两列均有效的行，六边形显示频数 |
| 五级量表 | `items`，可加 `group`；`--template ratings` | 高分为 4–5 分；总体分母按题，热图按组和题，不能都用总 N |
| 构成、排行、两指标及比例 | `group`、`items`、同单位非负 `x` 和 `y`；`--template campus`，或 `poster` 竖版 | 象形图优先末期每周 5–7 天率，未指定周频率则用第一题高分率；镜像柱按组内完整配对计算 |
| 任务评分和差异 | `group`、`items`、非负 `x`；`--template tasks` | 扇图基于首题，极坐标柱长表示组均值 |
| 配对变化 | `stages`；`--panels paircdf,change`，可加 `group` | 所选各期完整，每组至少两条；区间为末减初配对差的均值 ± 1.96 × 样本标准差 / √n，等权、假定独立，未校正聚类 |
| 周频率追踪 | `stages`、`weekly: true`；`--template semester`，可加 `group` | 0–1、2–4、5–7 天分层；所有阶段都有效才入流向图 |
| 使用追踪 | `group`、`x`、`items`、`stages`、`weekly: true`；`--template tracking` | 各组连续指标应适合显示密度 |
| 变量结构 | `matrix`；`--template structure` | 使用完整行，行数大于变量数，需两个有变异的主成分，标准化后做 PCA；等高线不是置信区间 |
| 学习表现 | `group`、`x`、`y`、`stages`；`--template performance` | 分布、联合频数和完整配对分析可用不同分母 |

模板英文代号也可以换为中文模板名。若用户指定单图或自己组合，则用 `--panels` 取代模板默认面板。只有模拟案例使用内置研究标题。自有数据请按问题填写标题，例如 `{"title":"各班成绩分布","simulated":false,"group":"班级","x":"成绩"}` 搭配 `--panels box`。需要图解风格用 `--style story`，论文版用 `--style journal`。

## 已给出的结果表（不是逐人数据）

只映射 `title`、`simulated` 和必要的显示名，并显式选择图形。以下用原始表头识别，不拟合模型、不估算输入区间。

- `term,estimate,lower,upper`：`--panels forest` 或 `coef`，2–10 条，区间包含点估计。
- `period,estimate,lower,upper`：`--panels event`，2–12 个唯一相对时期。
- `source,target,estimate`：`--panels sem`，2–7 条已估计路径，最多 5 个节点，不支持回路。
- `item,importance,performance`：`--panels ipa`，2–10 个项目。
