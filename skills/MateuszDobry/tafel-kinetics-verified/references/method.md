# Method, assumptions and validation

Read this when you need the equations, the meaning of a flag or verdict, or the
validation evidence (for example, to answer a user who asks how the interval was
calibrated).

## 1. Conventions

- Overpotential η > 0 is the magnitude of the driving force: η = |E − E_eq| vs RHE
  (E_eq = 0 V for HER, 1.229 V for OER unless `--eq-potential` is set).
- Current density j > 0 is the magnitude on the reaction branch, in A/cm².
- Points on the other branch, below `--min-eta`, or with zero or non-finite current are dropped.
- Fitting is done in log-current space, so noise is assumed multiplicative
  (constant relative error), which matches potentiostat current ranges.

## 2. Model library

Kinetic current (Butler–Volmer, single step, transfer coefficient α):

  j_k(η_k) = j0 · [exp(α f η_k) − exp(−(1−α) f η_k)], with f = F/RT

Mass-transport limit (Koutecký–Levich): j = j_k / (1 + j_k / j_lim)

Uncompensated resistance (implicit, solved exactly): η_k = η − j · R_u, where j is
the *model* current. For every measured potential the equation η = η_k + R_u·j(η_k)
is solved by safeguarded Newton iteration (vectorised, analytic derivative). Using the
measured, noisy current in the iR term instead would move current noise into the
overpotential (an errors-in-variables bias). At large iR drops that overfits the noise
and favours spurious extra parameters.

Background (capacitive / parasitic) current: j_meas = j + j_b

Potential-dependent transfer coefficient (Marcus-type curvature, first order):
α(η_k) = α + (dα/dη)·(η_k − 0.1 V); α and b of this model refer to η_k = 100 mV.

| model | free parameters |
|---|---|
| BV | α, log j0 |
| BV+R | α, log j0, R_u |
| BV+ML | α, log j0, log j_lim |
| BV+R+ML | α, log j0, R_u, log j_lim |
| BV+B | α, log j0, log j_b |
| BV+R+ML+B | α, log j0, R_u, log j_lim, log j_b |
| BV+R+ML+D | α, log j0, R_u, log j_lim, dα/dη (alternative explanation, see below) |

Tafel slope: b = 2.303 / (α f) (mV/dec). Bounds: α 0.05–3.0 (apparent transfer coefficient; b down to ~20 mV/dec), log j0 −14…0,
log j_lim −4…2, R_u 0–50 Ω·cm², log j_b −14…0.

The drift model never takes part in the BIC weights: a potential-dependent α is
confounded with iR drop and mass transport (all bend the Tafel plot), so it serves
as an alternative explanation. If its BIC is more than 10 below every constant-α
model ("very strong" evidence), the reported interval is widened to cover both
explanations: the constant-α slope with its calibrated interval, and the drift
model's slope at 100 mV. `drift_alternative` and `slope_vs_overpotential` give
the numbers, and a flag explains how to settle the question (independent R_u from
EIS or current interrupt, rotating-disk measurement).

Each model is fitted with bounded trust-region least squares, using an analytic
Jacobian (implicit-function theorem through the iR equation) and several starts;
extended models are seeded from the BV+R+ML fit. The
covariance is (JᵀJ)⁻¹ s², and BIC = n ln(RSS/n) + k ln n. Model weights are
w ∝ exp(−ΔBIC/2). The reported slope comes from the best model. The spread of
slopes across models, weighted by w, is added to the interval.

## 3. Interval calibration (self-check)

1. **Correlated misfit.** The lag-1 autocorrelation ρ of the best model's
   residuals (ordered by η) inflates the nominal interval by √((1+ρ)/(1−ρ)), the
   effective-sample-size correction. Smooth real curves and small unmodelled
   effects produce ρ > 0, and a nominal interval that ignores it is too narrow.
2. **Injected truth.** For up to three models with BIC weight > 0.001 (default 100
   simulations each; the re-fitted pipeline uses the models with weight > 10⁻⁴):
   - simulate `n_sim` curves at the measured potentials from that model's fitted
     parameters. Half of them get Gaussian noise at the observed level. The other half
     get a moving-block bootstrap of the curve's own residuals (block = n/8 points,
     random sign), which keeps their real autocorrelation, heavy tails and any
     structured misfit;
   - re-run the whole pipeline on each (all fits, model selection, nominal CI);
   - record the error against the known slope.
3. **Calibration.** The inflation factor k is the 95th percentile of
   |error| / half-width over all simulations (minimum 1).
   - Final half-width: √((k·hw)² + (1.96·sd_models)²).
   - The point estimate is not shifted: k is a quantile of |error|/half-width and
     already absorbs estimator bias. A bias that is significant (more than half the
     half-width and more than 2.5 standard errors) is reported and marks the result CORRECTED.
   - `self_check.nominal_coverage_of_pipeline` is the fraction of simulations whose
     nominal interval contained the truth: it states honestly how much a plain fit
     can be trusted on this curve.

## 4. Tafel slope plot (local slopes and plateaus)

Real polarization curves often have more than one Tafel region (coverage changes,
pre-catalytic redox, a change of the rate-determining step). Following the Tafel
slope plot practice (van der Heijden et al., ACS Energy Lett. 2024), the skill
computes the local slope d(η_k)/d(log10 j) along the whole curve after removing,
with the fitted model, the residual iR drop, the background current, the
Koutecký–Levich limit (points above 0.8 j_lim are dropped) and the back reaction
(j/(1 − e^(−fη_k))). The profile is binned at 0.02 decade and smoothed by local
regression over ±0.15 decade.

A plateau is a contiguous run in which the local slope stays within ±10 % of its
median, spanning at least 0.4 decade and 8 points. Its slope is an OLS fit of η_k
against log10 j over the run. The 95% CI combines three parts: the t-interval
inflated for residual autocorrelation, and the change in slope when either edge is
moved inward by 15 % of the points.

If the longest plateau and the global model slope disagree (beyond their combined
half-widths), or the verdict is UNRELIABLE, `recommended_report` = `plateaus`.

`--ru-max` bounds the residual resistance when the potentiostat already applied iR
compensation. On published data this is essential: an unbounded fit may explain a
genuine change of slope with a resistance that does not exist.

## 5. Diagnostics, flags and verdict

- **Window sensitivity.** All contiguous windows spanning at least 1 decade are fitted by
  linear η vs log j. If their slopes vary by more than 20%, the result depends on
  window choice, and a hand-picked slope from this curve is unreliable.
- **Slope consistency.** α and log j0 are refitted separately on the lower and upper
  half of the points, with R_u, j_lim and j_b frozen at the full-fit values.
  - The halves are flagged as inconsistent if they differ by more than 8% and
    either z > 3 or the runs test fails.
  - Inconsistent halves mean the Tafel plot is curved: the mechanism or the
    transfer coefficient changes with potential, or something unmodelled is present.
- **Runs test.** A Wald–Wolfowitz test on residual signs ordered by η. p < 10⁻³
  is flagged; p < 10⁻⁴ counts as systematic misfit.
- **Other flags.**
  - R_u detected: BIC weight of models with R > 0.5.
  - Mass transport detected: BIC weight of models with ML > 0.5.
  - Background current dominates the low-η points: BIC weight of models with B > 0.5.
  - j0 extrapolated more than 2 decades below the lowest measured current.
- **Verdict.**
  - UNRELIABLE if any of: relative half-width > 30%, k > 5, a curved Tafel plot,
    or a current span < 0.5 decade.
  - VERIFIED if all of: k ≤ 1.5, no significant bias, model spread small,
    autocorrelation inflation < 1.5, and no strongly preferred drift alternative.
  - CORRECTED otherwise.

## 6. Mechanism note

Cardinal slopes are computed exactly as multiples of 2.303RT/F (59.2 mV/dec at
25 °C): HER/HOR 118.3 (Volmer or first electron transfer, α = 0.5), 39.4 (Heyrovsky)
and 29.6 mV/dec (Tafel recombination); OER additionally 59.2; ORR 59.2 and 118.3.
They scale with temperature. Only cardinal values inside the final
interval are mentioned. Slopes between cardinal values often mean mixed control,
coverage effects or artefacts, so a single step should not be forced.

## 7. Validation

**Real-noise benchmark.** The standard benchmark adds noise from our own generator. To test
the method on noise we did not make, a second benchmark replaces it with segments of the
high-frequency residuals of six published LSV curves (Savitzky–Golay detrended, rescaled to
the scenario's noise level; lag-1 ρ from −0.31 to 0.88). On 150 such curves the residual
bootstrap in the self-check raised coverage from 85% to 90% (silent failures from 15% to
10%); best-R² and 1-decade windows have 85% and 78% silent failures. On the standard
benchmark the change is within one curve in 150 (91% → 90% coverage).


The benchmark script `scripts/benchmark.py` generates curves with known truth in five
scenarios:
- clean BV;
- BV with R_u;
- BV with R_u and j_lim;
- BV with a constant background current;
- a potential-dependent α, which the model library does not contain.

Each scenario varies α, j0, j_lim, R_u, noise and range. On every curve it
compares this skill with:
- the "most linear 80 mV window" (best R²), which is what an unguided analyst or
  agent typically does;
- a randomly chosen classical window spanning 1 decade, which is what a
  user-chosen linear region amounts to.

Results are written to `benchmark_summary.json`. Main metrics:
- median absolute error;
- real 95% CI coverage;
- **silent failure rate**: a confident answer (not UNRELIABLE) whose interval
  misses the truth.

See the project test report for the numbers of the current version.

**Plateau interval under UNRELIABLE.** We checked the plateau CI against the local true slope on the 9 distinct
benchmark curves with a potential-dependent transfer coefficient where a plateau was reported (script
`plat_cov.py`): it covered the truth in 4 of 9 (|err|/half-width median 1.0, max 3.8). Nine curves are too few to
calibrate an inflation factor without overfitting, so the skill does not widen it; it labels the interval as a
lower bound on the uncertainty instead.
