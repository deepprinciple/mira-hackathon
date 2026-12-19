---
name: tafel-kinetics-verified
description: "Self-verifying Tafel / polarization-curve analysis for HER, HOR, OER, ORR and other electrocatalytic reactions. Outputs the Tafel slope and exchange current density j0 with a calibrated 95% interval, fitted uncompensated resistance and mass-transport limit, a VERIFIED / CORRECTED / UNRELIABLE verdict with plain-language flags, a JSON result, a Markdown report and a PNG plot. Use when the user provides LSV, polarization, steady-state i-V or Tafel data (CSV, TXT, EC-Lab .mpt, Gamry .DTA) or asks for a Tafel slope, j0, transfer coefficient, rate-determining step, iR effects, or to compare catalysts or check a reported Tafel slope. It fits physical models instead of picking a linear window, then re-runs the full analysis on simulated curves with known truth to measure and fix the real coverage of its interval. Not for EIS, CV peak analysis, corrosion (two-branch) fitting or battery cycling data."
description_zh: "可自我验证的 Tafel/极化曲线分析（HER、HOR、OER、ORR 等电催化反应）。输出 Tafel 斜率与交换电流密度 j0 及校准后的 95% 置信区间、未补偿电阻与传质极限、VERIFIED/CORRECTED/UNRELIABLE 结论与警示、JSON 结果、Markdown 报告和 PNG 图。用户提供 LSV/极化曲线/Tafel 数据（CSV、TXT、EC-Lab .mpt、Gamry .DTA），或询问 Tafel 斜率、j0、速率决定步骤、iR 影响、催化剂比较时使用。不用于 EIS、CV 峰分析、腐蚀双支拟合或电池循环数据。"
license: MIT
compatibility: "Python 3.10+ with numpy, scipy, matplotlib (preinstalled in most sandboxes). Fully offline, no network access. Typical runtime 1-20 s per curve."
metadata:
  author: MateuszDobry
  version: "1.2.4"
  team: MikroBober
---

# Verified Tafel analysis / 可自我验证的 Tafel 分析

## Overview

Choosing a "linear Tafel region" by eye or by the best R² is the most common source
of wrong Tafel slopes: uncompensated resistance, mass-transport limits and
background (capacitive) current bend the Tafel plot, and a linear fit then returns
a tight but wrong confidence interval. This skill fits physical models instead of
picking a window, and then **checks its own answer**: it simulates curves with
known truth from every plausible fitted model, re-runs the complete pipeline, and
measures and corrects how often its interval really contains the truth.

## When to use

- The user gives a polarization curve / LSV / Tafel data and wants b (mV/dec), j0, alpha or a mechanism statement.
- The user asks whether a Tafel slope (theirs or from a paper) is trustworthy, or wants iR / mass-transport effects quantified.
- Comparing catalysts by Tafel slope or j0.

## When not to use

- Impedance (EIS), CV peak analysis, battery cycling or GITT data: use the matching skill.
- Corrosion curves where both anodic and cathodic branches must be fitted together (mixed potential): out of scope.

## Inputs

| Input | Required | Meaning | Default |
|---|---|---|---|
| data file | yes | CSV/TXT (any delimiter, decimal comma OK), EC-Lab `.mpt`, Gamry `.DTA` | — |
| reaction | yes | `her`, `hor`, `oer`, `orr` (sets E_eq vs RHE and branch) or `custom` with `--eq-potential` and `--branch cathodic/anodic` | `her` |
| potential scale | yes | offset in V to convert to RHE (`--ref-offset`), or data already vs RHE | `0` |
| electrode area | for j0 | cm²; omit if the current column is already a density | none |
| units | if not in header | potential V/mV, current A/mA/uA | V, mA |
| known Ru, iR fraction | no | only if the user asks to subtract a known resistance | none |
| already iR-compensated? | if known | potentiostat compensation: pass `--ru-max (1 − fraction) × R × area` (Ω·cm²) so the fit cannot blame curvature on a resistance that is not there | none |

If the reference conversion or the area cannot be inferred and the user wants j0
or a comparison with literature, ask the user before continuing. Do not guess.

## Workflow

1. Dependencies are normally preinstalled. Only if an import fails:
   `pip install -r <SKILL_DIR>/requirements.txt`
2. Data pasted in the message: write them unchanged to a two-column CSV (potential, current) and go to step 3.
   If the current is already a density (e.g. mA/cm²), use `--current-unit mA` and omit `--area`.
   Instrument files: convert first (it prints the columns and units it detected; check them):
   ```bash
   python <SKILL_DIR>/scripts/read_echem.py lsv.mpt --out curve.csv
   ```
   Use `--e-col/--i-col` and `--e-unit/--i-unit` if the detection is wrong. Binary `.mpr`: ask the user for a text export.
   Units and reference electrode: when `--potential-unit` is not given, a column name with "mV" is read as mV.
   A potential column named vs Ag/AgCl, SCE, Hg/HgO, MSE, SHE or NHE is refused until `--ref-offset` is given.
   A column that is a current (not a density) without `--area` is accepted but flagged (j0 is then per electrode).
   Optional sanity check of the installation (about 1 min): `python <SKILL_DIR>/scripts/self_test.py`
3. Run the analysis (non-interactive, writes to `--out`):
   ```bash
   python <SKILL_DIR>/scripts/tafel_analyze.py curve.csv --reaction her \
       --potential-unit V --current-unit A --area 0.196 --ref-offset 0.0 --out tafel_out
   ```
   If the metadata say the data were already iR-compensated (e.g. 90% of R = 3.4 Ω on 0.196 cm²), add
   `--ru-max 0.067` (= 0.1 × 3.4 × 0.196). Without it, the fit may attribute real curvature to resistance.
   Options: `--e-col/--j-col` (name or index), `--reaction her|hor|oer|orr|custom`, `--eq-potential`, `--branch`,
   `--ir-known-ru R --ir-correct 0.85`, `--min-eta 0.003` (V), `--temperature` (K),
   `--n-sim 100` (self-check depth; 30 for a quick look), `--seed`.
4. Report from the script's last printed lines (`region: ...` and `FINAL ...`) and `final_answer` in
   `tafel_out/tafel_result.json`. These already hold b and j0 with calibrated 95% CIs, the basis
   (model or plateau), the measured E / j range and the number of points. **Run the script once.
   Do not refit by hand, re-derive the plateau or j0, inspect the scripts, or replace the calibrated
   interval with a narrower one** from another fit. Re-run only if an input setting (units, reaction,
   `--ru-max`) was wrong.
5. Show `tafel_out/tafel_plot.png` and summarise `tafel_out/tafel_report.md` (see Reporting).

For the model equations, the self-check algorithm, the thresholds behind each flag
and the validation results, read `references/method.md`.

## Outputs

- `tafel_result.json`: all numbers (fields below).
- `tafel_report.md`: human-readable summary with flags.
- `tafel_plot.png`: data, selected model, final slope and verdict.

| JSON field | meaning |
|---|---|
| `verdict` | VERIFIED / CORRECTED / UNRELIABLE |
| `tafel_slope_mV_dec` | final value and calibrated 95% CI |
| `tafel_slope_nominal_best_model` | uncalibrated fit interval (transparency only, never report as final) |
| `j0_mA_cm2`, `log10_j0_A_cm2` | exchange current density, calibrated CI |
| `alpha`, `Ru_uncompensated_ohm_cm2`, `jlim_mA_cm2` | fitted physics |
| `model_weights_BIC`, `model_slopes_mV_dec` | model comparison |
| `self_check` | interval inflation factor, real coverage of the nominal interval, bias, per-model results |
| `residual_autocorrelation` | correlated-misfit correction applied to the interval |
| `window_sensitivity` | slope range over all classical windows spanning at least 1 decade |
| `slope_consistency` | slope in the lower vs upper half of the range (curved Tafel plot detector) |
| `local_tafel_slopes` | Tafel slope plot: local slope after model-based corrections, and its plateaus (slope, 95% CI, overpotential range, decades) |
| `final_answer` | the numbers to report, already chosen: basis, b with 95% CI, j0 with 95% CI, η range, other Tafel regions. Use these directly; do not re-derive them |
| `recommended_report` | `model` or `plateaus`: which result to present (see Reporting) |
| `drift_alternative`, `slope_vs_overpotential` | set when a potential-dependent α fits much better; the interval then spans both explanations |
| `flags` | plain-language warnings |

## Reporting

Always give the Tafel slope with its calibrated 95% CI, j0 with CI, the selected
model, the verdict, and every flag in plain language.

- If `recommended_report` is `plateaus`, the curve has no single kinetic slope (real
  catalysts often show two Tafel regions). Lead with the plateau slope(s), each with
  its 95% CI and overpotential range, e.g. "59.6 mV/dec [58.8, 60.5] at 277–333 mV and
  81.1 mV/dec at 341–412 mV". Give the global-model slope only as a secondary number.
  Show the right panel of `tafel_plot.png` (Tafel slope plot). Each plateau also carries its own j0
  (the plateau line extrapolated to η = 0, with CI and number of extrapolated decades); `final_answer`
  already holds the b and j0 to report, plus the measured region (`E_range_V`, `j_measured_mA_cm2`,
  `n_raw_points`) to quote when asked which region was used. The script's last printed lines
  (`region: ...` and `FINAL ...`) are the answer.
- If it is `model`, the plateau confirms the model slope; say so.
- If `final_answer.reliable` is false (verdict UNRELIABLE and no kinetic plateau), say that this curve gives no
  reliable Tafel slope and do not quote b as a result. If the basis is a plateau while the verdict is UNRELIABLE,
  give the plateau value only together with its region and the verdict: the plateau interval is not calibrated
  by the self-check and is too narrow (it covered the local true slope in 4 of 9 benchmark drift curves), so call it
  a lower bound on the uncertainty (`final_answer.note`).

Then:

- **VERIFIED**: the self-check confirmed the interval; state the result normally.
- **CORRECTED**: the self-check found under-coverage or estimator bias and widened the interval; say so and give the calibrated interval, never the nominal one.
- **UNRELIABLE**: the data cannot support a single Tafel slope (too few decades, potential-dependent slope, very wide interval). Report the range (`slope_consistency.b_low_mV` / `b_high_mV`, window range) and say which measurement would fix it (wider current range, iR compensation, electrode rotation, slower scan, more points at low overpotential).
- If `drift_alternative` is set, say that curvature from iR/transport and a potential-dependent transfer coefficient cannot be told apart in this curve, give both slopes, and recommend an independent Ru measurement (EIS) or RDE.
- Mechanism: use only the cardinal values listed in `mechanism_note` (exact multiples of 2.303RT/F: HER/HOR 29.6/39.4/118.3, OER also 59.2, ORR 59.2/118.3 mV/dec at 25 °C). If none lies inside the interval, say that a single rate-determining step cannot be assigned.
- If the user quotes a literature slope, compare it with the CI and the classical-window range, and explain a difference by the flags (iR, window choice, transport).

## Example

**User:** "Here is my HER LSV in 0.5 M H2SO4 (E vs RHE in V, current in A, 3 mm glassy-carbon disk, 0.0707 cm², not iR-compensated). What is the Tafel slope and j0? Is it Volmer-limited?"

**Run:**
```bash
python <SKILL_DIR>/scripts/tafel_analyze.py <SKILL_DIR>/assets/example_her.csv \
    --reaction her --current-unit A --area 0.0707 --out tafel_out
```

**Printed:** `VERIFIED: b = 107.31 mV/dec [106.31, 108.31]; model BV+R+ML; report basis: model; results in tafel_out/`

**Report to the user:** Tafel slope 107 mV/dec (95% CI 106–108), j0 = 0.50 mA/cm² (0.495–0.506),
uncompensated resistance about 2.0 Ω·cm² and a mass-transport limit at high current
were detected and modelled; the local Tafel-slope plateau confirms the model slope.
The self-check showed that the plain fit covers the truth about 91% of the time, so the
interval was widened slightly (×1.06).
Classical 1-decade linear windows on this curve give anything from 99 to 274 mV/dec,
so a hand-picked "linear region" is not reliable here. 118.3 mV/dec (Volmer, α = 0.5) lies outside the
interval: the data do not support a pure Volmer-limited mechanism; mixed control is more likely.
(This example file is simulated with b = 107.6 mV/dec, j0 = 0.50 mA/cm², Ru = 2.0 Ω·cm²; the truth is in `assets/fixtures/truth.txt`.)

## Notes and limits

- For RDE data (ORR), use the polarization curve at one rotation rate; the mass-transport term handles the diffusion limit. Steady-state or slow-scan data are assumed. Fast scans add capacitive current; this is partly modelled (background term) and flagged.
- One reaction branch at a time; points of the opposite sign or on the wrong side of the equilibrium potential are dropped automatically. Check the printed point count.
- If the potentiostat already applied iR compensation, say so in the report; a residual Ru near zero is then expected.
- Cardinal slopes are scaled by T/298.15 when `--temperature` is given.
- j0 extrapolated more than 2 decades below the lowest measured current is flagged as order-of-magnitude only.
