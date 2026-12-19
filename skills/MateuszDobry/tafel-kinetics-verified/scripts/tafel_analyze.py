#!/usr/bin/env python3
"""Verified Tafel / polarization-curve analysis.

Fits a library of physical models (Butler-Volmer with/without uncompensated
resistance and mass-transport limit), selects among them, scans classical
Tafel windows for sensitivity, and runs an injected-truth self-check that
measures the real coverage of the reported interval. Writes JSON, Markdown
and a PNG plot.

Example:
  python3 tafel_analyze.py data.csv --reaction her --potential-unit V \
      --current-unit mA --area 0.196 --out results/
"""
from __future__ import annotations

import argparse
import csv
import json
import math
import os
import sys

sys.dont_write_bytecode = True  # the skill folder is read-only at run time

import re
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tafel_core as tc
import tafel_local as tl  # noqa: E402

# Cardinal Tafel slopes as multiples of 2.303RT/F (59.2 mV/dec at 25 C): b = 2.303RT/(alpha_app F)
CARDINAL = {
    "her": {"Tafel (chemical recombination) RDS": 0.5, "Heyrovsky RDS": 2 / 3, "Volmer RDS / first e- transfer": 2.0},
    "oer": {"third step RDS": 0.5, "second e- transfer RDS": 2 / 3, "chemical step after first e- transfer": 1.0,
            "first e- transfer RDS": 2.0},
    "orr": {"high O-adsorbate coverage (Temkin) / chemical step RDS": 1.0, "first e- transfer RDS (Langmuir)": 2.0},
}
CARDINAL["hor"] = CARDINAL["her"]


def load_table(path, e_col=None, j_col=None):
    with open(path, newline="", encoding="utf-8-sig") as fh:
        text = fh.read()
    lines = [ln for ln in text.splitlines() if ln.strip()]
    if not lines:
        sys.exit(f"{path}: the file is empty.")
    try:
        delim = csv.Sniffer().sniff("\n".join(lines[:50]), delimiters=",;\t ").delimiter
    except csv.Error:
        delim = ";" if lines[0].count(";") else ("\t" if "\t" in lines[0] else ",")
    rows = list(csv.reader(lines, delimiter=delim))
    if delim == " ":
        rows = [[c for c in r if c != ""] for r in rows]
    # decimal commas are only possible when the delimiter is not a comma
    comma_dec = delim != "," and any(re.fullmatch(r"\s*-?\d+,\d+([eE][-+]?\d+)?\s*", c) for r in rows[1:20] for c in r)

    def num(c):
        c = c.strip()
        if comma_dec:
            c = c.replace(",", ".")
        return float(c)

    header = None
    try:
        [num(c) for c in rows[0] if c.strip()]
    except ValueError:
        header = [c.strip() for c in rows[0]]
        rows = rows[1:]

    def pick(col, default):
        if col is None:
            return default
        if header and col in header:
            return header.index(col)
        try:
            return int(col)
        except ValueError:
            sys.exit(f"Column '{col}' not found. Columns: {header}")

    ie, ij = pick(e_col, 0), pick(j_col, 1)
    E, I = [], []
    for r in rows:
        try:
            e, i = num(r[ie]), num(r[ij])
        except (ValueError, IndexError):
            continue
        E.append(e)
        I.append(i)
    if len(E) == 0:
        cols = header if header else f"{max(len(r) for r in rows) if rows else 0} unnamed columns"
        sys.exit(f"{path}: no numeric rows found in columns {ie} and {ij} (columns: {cols}). "
                 "Use --e-col / --j-col to pick the potential and current columns.")
    names = (header[ie] if header and ie < len(header) else None, header[ij] if header and ij < len(header) else None)
    return np.array(E, float), np.array(I, float), names


def check_header_units(names, a):
    """Refuse silent unit / reference mistakes that the header reveals; return extra flags."""
    flags = []
    en, jn = [(n or "").lower().replace(" ", "") for n in names]
    if a.potential_unit is None:
        a.potential_unit = "mV" if re.search(r"(^|[^a-z])mv", en) else "V"
    elif a.potential_unit == "V" and re.search(r"(^|[^a-z])mv", en):
        sys.exit(f"The potential column is named '{names[0]}' (mV) but --potential-unit V was given.")
    refs = {"agcl": "Ag/AgCl", "sce": "SCE", "hgo": "Hg/HgO", "mse": "Hg/Hg2SO4", "she": "SHE", "nhe": "NHE"}
    for key, name in refs.items():
        if key in en and "rhe" not in en and a.ref_offset is None:
            sys.exit(f"The potential column '{names[0]}' looks like a potential vs {name}, not vs RHE. "
                     f"Give --ref-offset (V added to convert to RHE, e.g. E_RHE = E_{name} + offset) "
                     "or rename the column if it is already vs RHE.")
    if a.ref_offset is None:
        a.ref_offset = 0.0
    density = any(k in jn for k in ("cm2", "cm^2", "cm-2", "/cm", "density")) or re.match(r"j(_|\(|\[|$)", jn) is not None
    current = re.match(r"(i|current)(_|\(|\[|$)", jn) is not None and not density
    if current and not a.area:
        flags.append(f"The current column '{names[1]}' looks like a current, not a current density, and no --area was given: "
                     "j0 is then per electrode, not per cm2.")
    return flags


REACTIONS = {  # equilibrium potential vs RHE (V), branch
    "her": (0.0, "cathodic"), "hor": (0.0, "anodic"),
    "oer": (1.229, "anodic"), "orr": (1.229, "cathodic"),
}


def prepare(E, I, args):
    """Convert to RHE, optional iR subtraction, keep the reaction branch; returns eta (V) and |j| (A/cm2)."""
    E = np.asarray(E, float) * (1e-3 if args.potential_unit == "mV" else 1.0)
    scale = {"A": 1.0, "mA": 1e-3, "uA": 1e-6}[args.current_unit]
    I = np.asarray(I, float) * scale                      # signed current (A, or A/cm2 if already a density)
    j = I / args.area if args.area else I                 # signed current density, A/cm2
    E = E + args.ref_offset                               # to RHE
    if args.ir_known_ru is not None and args.ir_correct:
        # E_true = E_meas - I*Ru (signed); Ru in ohm with --area, in ohm cm2 when I is already a density
        E = E - I * args.ir_known_ru * args.ir_correct
    eq_default, branch = REACTIONS.get(args.reaction, (args.eq_potential, args.branch))
    eq = args.eq_potential if args.eq_potential is not None else eq_default
    if args.branch:
        branch = args.branch
    if branch == "cathodic":
        keep = (E < eq) & (j < 0) if np.any(j < 0) else (E < eq)
    else:
        keep = (E > eq) & (j > 0) if np.any(j > 0) else (E > eq)
    eta = np.abs(E - eq)
    jm = np.abs(j)
    keep &= np.isfinite(eta) & np.isfinite(jm) & (jm > 0) & (eta >= args.min_eta)
    o = np.argsort(eta[keep], kind="stable")
    return eta[keep][o], jm[keep][o]


def analyze(eta, j, T=298.15, n_sim=100, seed=0, min_decades=1.0, reaction="her", ru_max=None):
    f = tc.f_const(T)
    if ru_max is not None:
        tc.BOUNDS["Ru"] = (0.0, max(float(ru_max), 1e-6))
    fits, weights, best = tc.fit_all(eta, j, f)
    b_best, hw_best = tc.nominal_ci(fits[best], f)
    rho, ar_infl = tc.residual_ar1(eta, j, f, fits[best])
    hw_best_nominal = hw_best
    hw_best = hw_best * ar_infl
    # model averaging
    bs = np.array([fits[m].tafel_slope_mV(f) for m in fits])
    ws = np.array([weights[m] for m in fits])
    ok = np.isfinite(bs)
    b_avg = float(np.sum(bs[ok] * ws[ok]) / np.sum(ws[ok]))
    sd_models = float(math.sqrt(np.sum(ws[ok] * (bs[ok] - b_avg) ** 2) / np.sum(ws[ok])))
    # self-check
    sc = tc.self_check(eta, j, f, fits, weights, n_sim=n_sim, seed=seed)
    kfac = sc["inflation_factor"] if np.isfinite(sc["inflation_factor"]) else 10.0
    gen_best = sc["generators"].get(best, {})
    bias = gen_best.get("bias_mV", 0.0) if np.isfinite(gen_best.get("bias_mV", np.nan)) else 0.0
    hw_final = math.sqrt((kfac * hw_best) ** 2 + (1.96 * sd_models) ** 2)
    b_final = b_best
    # The inflation factor (95% quantile of |error|/half-width) already absorbs estimator bias,
    # so the point estimate is not shifted; a significant bias is reported and marks the result CORRECTED.
    bias_se = gen_best.get("bias_se_mV", np.inf)
    corrected = bool(abs(bias) > 0.5 * hw_final and abs(bias) > 2.5 * bias_se)
    # j0
    fb = fits[best]
    lj0, lj0_se = fb.d["lj0"], fb.lj0_se()
    j0_extrap_dec = float(np.log10(j.min()) - lj0)
    # windows
    wins = tc.window_scan(eta, j, min_decades=min_decades, min_points=5, min_eta=0.02)
    wb = np.array([w["b_mV"] for w in wins]) if wins else np.array([])
    span = float(np.log10(j.max()) - np.log10(j.min()))
    flags = []
    if span < min_decades:
        flags.append(f"Data span only {span:.2f} decades of current (< {min_decades}); Tafel slope poorly constrained.")
    wR = sum(w for m, w in weights.items() if "R" in m.replace("BV", ""))
    wML = sum(w for m, w in weights.items() if "ML" in m)
    wB = sum(w for m, w in weights.items() if m.endswith("+B"))
    slope_vs_eta = None
    drift_alt = None
    base_bic = min(fits[m].bic for m in fits if not m.endswith("+D"))
    fD = fits.get("BV+R+ML+D")
    if fD is not None and fD.ok and fD.bic < base_bic - tc.DRIFT_DBIC:
        fd = fD.d
        ek = eta - j * fd["Ru"]
        grid = np.quantile(ek[ek > 0.02], [0.1, 0.5, 0.9]) if np.any(ek > 0.02) else np.array([])
        slope_vs_eta = [{"eta_k_mV": float(e * 1000),
                         "b_mV_dec": float(2.302585 / (np.clip(fd["alpha"] + fd["dal"] * (e - tc.ETA_REF), 0.05, 3.0) * f) * 1000)}
                        for e in grid]
        bD, hwD = tc.nominal_ci(fD, f)
        drift_alt = {"delta_bic": float(base_bic - fD.bic), "b_mV_dec_at_100mV": float(bD), "halfwidth_mV": float(kfac * hwD)}
    lo, hi = b_final - hw_final, b_final + hw_final
    if drift_alt:
        lo = min(lo, drift_alt["b_mV_dec_at_100mV"] - drift_alt["halfwidth_mV"])
        hi = max(hi, drift_alt["b_mV_dec_at_100mV"] + drift_alt["halfwidth_mV"])
        rng_txt = ", ".join(f"{x['b_mV_dec']:.0f} at {x['eta_k_mV']:.0f} mV" for x in (slope_vs_eta or []))
        flags.append(f"Curvature is ambiguous: a potential-dependent transfer coefficient (Marcus-type) fits much better "
                     f"(dBIC = {drift_alt['delta_bic']:.0f}) and gives b = {drift_alt['b_mV_dec_at_100mV']:.0f} mV/dec at 100 mV "
                     f"(b vs iR-free overpotential: {rng_txt}), while the constant-alpha model gives {b_final:.0f}. "
                     "The interval spans both explanations; measure Ru independently (EIS / current interrupt) or use RDE to decide.")
    hw_eff = (hi - lo) / 2
    # verdict
    rel = hw_eff / b_final if b_final > 0 else np.inf
    cons = tc.slope_consistency(eta, j, f, fb)
    runs_p = tc.residual_runs(eta, j, f, fb)
    misfit = runs_p < 1e-4
    curved = bool(cons and cons["rel_diff"] > 0.08 and (cons["z"] > 3 or misfit))
    if curved:
        flags.append(f"Tafel slope is potential-dependent: {cons['b_low_mV']:.0f} mV/dec below and {cons['b_high_mV']:.0f} mV/dec above "
                     f"{cons['eta_split_mV']:.0f} mV (z = {cons['z']:.1f}). A single slope is not a valid summary; report the range or the potential it refers to.")
    if runs_p < 1e-3:
        flags.append(f"Residuals of the best model are systematically structured (runs test p = {runs_p:.1e}); some physics is not captured.")
    if wB > 0.5:
        flags.append("A potential-independent background current (capacitive/parasitic) dominates the low-overpotential points; low-current data are not kinetic.")
    if wR > 0.5 and fb.d["Ru"] > 0:
        flags.append(f"Uncompensated resistance detected (Ru = {fb.d['Ru']:.3g} ohm cm2); raw-curve slopes are biased.")
    if wML > 0.5 and fb.d.get("ljl") is not None and j.max() / 10 ** fb.d["ljl"] > 0.05:
        flags.append("Mass-transport limitation detected at high current; high-current points are not kinetic.")
    if j0_extrap_dec > 2:
        flags.append(f"j0 is extrapolated {j0_extrap_dec:.1f} decades below the lowest measured current; treat as order-of-magnitude.")
    if len(wb) and (wb.max() - wb.min()) > 0.2 * b_final:
        flags.append(f"Classical Tafel windows spanning >= {min_decades} decade give b from {wb.min():.0f} to {wb.max():.0f} mV/dec: window choice matters.")
    if rel > 0.3 or kfac > 5 or curved or span < 0.5:
        verdict = "UNRELIABLE"
    elif kfac <= 1.5 and not corrected and sd_models < 0.5 * hw_best + 1e-9 and ar_infl < 1.5 and not drift_alt:
        verdict = "VERIFIED"
    else:
        verdict = "CORRECTED"
    card = CARDINAL.get(reaction, {})
    unit = 2.302585 / f * 1000  # 2.303RT/F in mV/dec
    cardinal_in = [f"{k} ({v * unit:.1f})" for k, v in card.items() if lo <= v * unit <= hi]
    # local Tafel-slope plot (plateaus of d eta / d log j after model-based corrections)
    loc = tl.tafel_slope_plot(eta, j, fb.d, f)
    plats = loc.get("plateaus", [])
    recommended = "model"
    if plats:
        p0 = plats[0]
        hw_p = (p0["ci95"][1] - p0["ci95"][0]) / 2
        agree = abs(p0["b_mV_dec"] - b_final) <= math.sqrt(hw_p ** 2 + ((hi - lo) / 2) ** 2)
        if not agree or verdict == "UNRELIABLE":
            recommended = "plateaus"
            flags.append("The global model slope and the local Tafel-slope plateau(s) disagree: the curve is not described by one "
                         "kinetic slope. Report the plateau slope(s) with their overpotential ranges: " +
                         "; ".join(f"{p['b_mV_dec']:.1f} [{p['ci95'][0]:.1f}, {p['ci95'][1]:.1f}] mV/dec at "
                                   f"{p['eta_k_mV'][0]:.0f}-{p['eta_k_mV'][1]:.0f} mV ({p['decades']:.2f} dec)" for p in plats[:3]))
        if len(plats) > 1:
            slopes_txt = ", ".join("%.0f" % p["b_mV_dec"] for p in plats[:3])
            flags.append(f"{len(plats)} distinct Tafel regions found; slopes {slopes_txt} mV/dec.")
    else:
        flags.append("No local-slope plateau spanning >= 0.4 decade after corrections; a Tafel slope of this curve is not well defined.")
    # ready-to-report answer, so the agent does not need to re-derive anything
    if recommended == "plateaus":
        p0 = plats[0]
        answer = {"basis": "plateau (longest kinetic region of the Tafel slope plot)",
                  "b_mV_dec": {"value": p0["b_mV_dec"], "ci95": p0["ci95"]},
                  "j0_mA_cm2": {"value": p0["j0_mA_cm2"]["value"], "ci95": p0["j0_mA_cm2"]["ci95"]},
                  "eta_k_range_mV": p0["eta_k_mV"], "decades": p0["decades"],
                  "other_regions": [{"b_mV_dec": p["b_mV_dec"], "ci95": p["ci95"], "eta_k_mV": p["eta_k_mV"]} for p in plats[1:3]]}
    else:
        answer = {"basis": "global model (confirmed by the local Tafel-slope plateau)" if plats else "global model",
                  "b_mV_dec": {"value": b_final, "ci95": [lo, hi]},
                  "j0_mA_cm2": {"value": 10 ** lj0 * 1000,
                                "ci95": [10 ** (lj0 - 1.96 * kfac * ar_infl * lj0_se) * 1000, 10 ** (lj0 + 1.96 * kfac * ar_infl * lj0_se) * 1000]}}

    return {
        "verdict": verdict,
        "tafel_slope_mV_dec": {"value": b_final, "ci95": [max(lo, 0.0), hi]},
        "tafel_slope_nominal_best_model": {"value": b_best, "ci95": [b_best - hw_best_nominal, b_best + hw_best_nominal]},
        "residual_autocorrelation": {"rho_lag1": rho, "interval_inflation": ar_infl},
        "alpha": fb.d["alpha"],
        "log10_j0_A_cm2": {"value": lj0, "ci95": [lj0 - 1.96 * kfac * ar_infl * lj0_se, lj0 + 1.96 * kfac * ar_infl * lj0_se]},
        "j0_mA_cm2": {"value": 10 ** lj0 * 1000, "ci95": [10 ** (lj0 - 1.96 * kfac * ar_infl * lj0_se) * 1000, 10 ** (lj0 + 1.96 * kfac * ar_infl * lj0_se) * 1000]},
        "Ru_uncompensated_ohm_cm2": fb.d["Ru"],
        "jlim_mA_cm2": None if fb.d["ljl"] is None else 10 ** fb.d["ljl"] * 1000,
        "selected_model": best,
        "model_weights_BIC": weights,
        "model_slopes_mV_dec": {m: fits[m].tafel_slope_mV(f) for m in fits},
        "self_check": {"inflation_factor": kfac, "nominal_coverage_of_pipeline": sc["pooled_coverage"],
                       "bias_mV_dec": bias, "bias_corrected": corrected, "bias_note": "point estimate not shifted; bias is covered by the calibrated interval", "generators": sc["generators"]},
        "window_sensitivity": {"n_windows": int(len(wb)), "b_min": float(wb.min()) if len(wb) else None,
                               "b_max": float(wb.max()) if len(wb) else None, "min_decades": min_decades},
        "data": {"n_points": int(len(eta)), "eta_range_mV": [float(eta.min() * 1000), float(eta.max() * 1000)],
                 "current_span_decades": span},
        "mechanism_note": ("Cardinal slopes inside the interval: " + ", ".join(cardinal_in)) if cardinal_in else
                          ("No cardinal slope (" + "/".join(f"{v * unit:.1f}" for v in card.values()) + " mV/dec) lies inside the interval; do not force a single-step assignment.") if card else "No mechanism table for this reaction.",
        "slope_consistency": cons,
        "slope_vs_overpotential": slope_vs_eta,
        "drift_alternative": drift_alt,
        "final_answer": answer,
        "local_tafel_slopes": {"plateaus": plats, "profile": loc.get("profile"),
                               "method": "Tafel slope plot: local d(eta_k)/d(log10 j) after removing fitted residual iR, background, transport limit and back reaction; plateaus = runs within +-10% spanning >= 0.4 decade"},
        "recommended_report": recommended,
        "residual_runs_p": runs_p,
        "flags": flags,
        "_fits": fits,
    }


def write_outputs(res, eta, j, outdir, T=298.15):
    os.makedirs(outdir, exist_ok=True)
    fits = res.pop("_fits")
    with open(os.path.join(outdir, "tafel_result.json"), "w") as fh:
        json.dump(res, fh, indent=2, default=float)
    b = res["tafel_slope_mV_dec"]
    j0 = res["j0_mA_cm2"]
    lines = [
        "# Verified Tafel analysis",
        "",
        f"**Verdict: {res['verdict']}**",
        "",
        f"- Tafel slope b = **{b['value']:.1f} mV/dec**, 95% CI [{b['ci95'][0]:.1f}, {b['ci95'][1]:.1f}] (includes model-choice and self-check calibration)",
        f"- Exchange current density j0 = {j0['value']:.3g} mA/cm2, 95% CI [{j0['ci95'][0]:.3g}, {j0['ci95'][1]:.3g}]",
        f"- Selected model: {res['selected_model']} (BIC weights: " + ", ".join(f"{m} {w:.2f}" for m, w in res['model_weights_BIC'].items()) + ")",
        f"- Uncompensated resistance in model: {res['Ru_uncompensated_ohm_cm2']:.3g} ohm cm2",
        f"- Self-check: nominal interval of the pipeline covered the injected truth in {res['self_check']['nominal_coverage_of_pipeline']*100:.0f}% of simulations; interval widened x{res['self_check']['inflation_factor']:.2f}" + (f"; estimator bias {res['self_check']['bias_mV_dec']:+.1f} mV/dec absorbed in the interval" if res['self_check']['bias_corrected'] else ""),
        f"- Classical windows (>= {res['window_sensitivity']['min_decades']} decade): b from {res['window_sensitivity']['b_min']:.0f} to {res['window_sensitivity']['b_max']:.0f} mV/dec over {res['window_sensitivity']['n_windows']} windows" if res['window_sensitivity']['n_windows'] else "- Classical windows: none span the required decades",
        f"- {res['mechanism_note']}",
        f"- Recommended basis for reporting: **{res['recommended_report']}**",
    ] + [f"- Local Tafel-slope plateau: {p['b_mV_dec']:.1f} mV/dec [{p['ci95'][0]:.1f}, {p['ci95'][1]:.1f}] at eta_k {p['eta_k_mV'][0]:.0f}-{p['eta_k_mV'][1]:.0f} mV ({p['decades']:.2f} dec, {p['n_points']} pts)" for p in res['local_tafel_slopes']['plateaus'][:3]] + [
        f"- **Final answer ({res['final_answer']['basis']})**: b = {res['final_answer']['b_mV_dec']['value']:.2f} mV/dec "
        f"[{res['final_answer']['b_mV_dec']['ci95'][0]:.2f}, {res['final_answer']['b_mV_dec']['ci95'][1]:.2f}]" +
        (f"; j0 = {res['final_answer']['j0_mA_cm2']['value']:.3g} mA/cm2 [{res['final_answer']['j0_mA_cm2']['ci95'][0]:.3g}, {res['final_answer']['j0_mA_cm2']['ci95'][1]:.3g}]" if 'j0_mA_cm2' in res['final_answer'] else "")] + [
        "",
        "## Flags",
        "",
    ] + ([f"- {x}" for x in res["flags"]] or ["- none"])
    with open(os.path.join(outdir, "tafel_report.md"), "w") as fh:
        fh.write("\n".join(lines) + "\n")
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        f = tc.f_const(T)
        fig, (ax, ax2) = plt.subplots(1, 2, figsize=(10.5, 4.2))
        ax.plot(np.log10(j * 1000), eta * 1000, "o", ms=3, color="0.3", label="data")
        bm = res["selected_model"]
        jm = tc.forward_current(eta, fits[bm].d, f)
        ax.plot(np.log10(jm * 1000), eta * 1000, "-", color="tab:blue", label=f"model {bm}")
        ax.set_xlabel("log10 |j| (mA/cm2)")
        ax.set_ylabel("overpotential (mV)")
        ax.set_title(f"b = {b['value']:.1f} [{b['ci95'][0]:.1f}, {b['ci95'][1]:.1f}] mV/dec - {res['verdict']}")
        ax.legend(frameon=False)
        prof = res["local_tafel_slopes"].get("profile")
        if prof:
            xs = np.array(prof["log10_j_tafel_A_cm2"]) + 3
            bl = np.array([np.nan if v is None else v for v in prof["b_local_mV_dec"]], float)
            ax2.plot(xs, bl, ".", color="0.35", ms=4, label="local slope (corrected)")
            for k, pz in enumerate(res["local_tafel_slopes"]["plateaus"][:3]):
                x0, x1 = np.array(pz["log10_j_tafel_A_cm2"]) + 3
                ax2.axvspan(x0, x1, color=("tab:orange", "tab:green", "tab:purple")[k], alpha=0.15)
                ax2.hlines(pz["b_mV_dec"], x0, x1, color=("tab:orange", "tab:green", "tab:purple")[k], lw=2,
                           label=f"plateau {pz['b_mV_dec']:.1f} mV/dec")
            ax2.set_xlabel("log10 j_kinetic (mA/cm2)")
            ax2.set_ylabel("local Tafel slope (mV/dec)")
            fin = bl[np.isfinite(bl)]
            if len(fin):
                ax2.set_ylim(0, min(float(np.percentile(fin, 95)) * 1.4, 400))
            ax2.set_title("Tafel slope plot")
            ax2.legend(frameon=False, fontsize=8)
        fig.tight_layout()
        fig.savefig(os.path.join(outdir, "tafel_plot.png"), dpi=150)
        plt.close(fig)
    except Exception as exc:  # plotting is optional
        print(f"plot skipped: {exc}", file=sys.stderr)


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("data", help="CSV/TXT with potential and current columns")
    p.add_argument("--e-col", default=None, help="potential column name or 0-based index (default 0)")
    p.add_argument("--j-col", default=None, help="current column name or 0-based index (default 1)")
    p.add_argument("--potential-unit", choices=["V", "mV"], default=None, help="default: from the column name (mV if it says mV), else V")
    p.add_argument("--current-unit", choices=["A", "mA", "uA"], default="mA")
    p.add_argument("--area", type=float, default=None, help="electrode area in cm2 (omit if current is already a density)")
    p.add_argument("--ref-offset", type=float, default=None, help="V added to convert the potential to RHE (required when the column says Ag/AgCl, SCE, Hg/HgO ...)")
    p.add_argument("--reaction", choices=["her", "hor", "oer", "orr", "custom"], default="her",
                   help="sets the equilibrium potential vs RHE and the branch (custom: give --eq-potential and --branch)")
    p.add_argument("--eq-potential", type=float, default=None, help="override equilibrium potential vs RHE (V)")
    p.add_argument("--branch", choices=["cathodic", "anodic"], default=None, help="override the current branch")
    p.add_argument("--ir-known-ru", type=float, default=None, help="known Ru in ohm (with --area) or ohm cm2")
    p.add_argument("--ir-correct", type=float, default=0.0, help="fraction of known Ru to subtract before fitting (0-1)")
    p.add_argument("--ru-max", type=float, default=None,
                   help="upper bound for the residual (uncompensated) resistance in ohm cm2, e.g. (1 - compensated fraction) x R x area when the potentiostat already applied iR compensation")
    p.add_argument("--min-eta", type=float, default=0.003, help="ignore points below this overpotential (V)")
    p.add_argument("--temperature", type=float, default=298.15)
    p.add_argument("--n-sim", type=int, default=100, help="self-check simulations per plausible model")
    p.add_argument("--seed", type=int, default=0)
    p.add_argument("--out", default="tafel_out")
    a = p.parse_args(argv)
    E, I, names = load_table(a.data, a.e_col, a.j_col)
    extra_flags = check_header_units(names, a)
    if a.potential_unit == "V" and np.nanmax(np.abs(E)) > 5:
        sys.exit(f"Column '{names[0] or 0}' (used as the potential) has values up to {np.nanmax(np.abs(E)):.0f}. "
                 "If it is in mV use --potential-unit mV; if it is not the potential column (e.g. an index) pick the "
                 "right columns with --e-col / --j-col.")
    eta, j = prepare(E, I, a)
    if len(eta) < 10:
        sys.exit("Fewer than 10 usable points on the reaction branch; check --reaction, sign and units.")
    if a.reaction == "custom" and (a.eq_potential is None or a.branch is None):
        sys.exit("--reaction custom needs --eq-potential and --branch.")
    res = analyze(eta, j, T=a.temperature, n_sim=a.n_sim, seed=a.seed, reaction=a.reaction, ru_max=a.ru_max)
    res["flags"] = extra_flags + res["flags"]
    res["input"] = {"file": os.path.basename(a.data), "potential_unit": a.potential_unit, "current_unit": a.current_unit, "reaction": a.reaction, "area_cm2": a.area,
                    "ref_offset_V": a.ref_offset, "ir_known_ru": a.ir_known_ru, "ir_correct": a.ir_correct,
                    "n_points_used": int(len(eta))}
    # measured potential range of each plateau (in the same scale as the input, RHE after --ref-offset)
    eq_default, branch = REACTIONS.get(a.reaction, (a.eq_potential, a.branch))
    eq = a.eq_potential if a.eq_potential is not None else eq_default
    branch = a.branch or branch
    sgn = -1.0 if branch == "cathodic" else 1.0
    for pz in res["local_tafel_slopes"]["plateaus"]:
        if "eta_measured_mV" in pz:
            e1, e2 = (eq + sgn * v / 1000 for v in pz["eta_measured_mV"])
            pz["E_range_V"] = [min(e1, e2), max(e1, e2)]
    fa = res["final_answer"]
    if res["recommended_report"] == "plateaus" and res["local_tafel_slopes"]["plateaus"]:
        p0 = res["local_tafel_slopes"]["plateaus"][0]
        for k in ("E_range_V", "eta_measured_mV", "j_measured_mA_cm2", "n_raw_points"):
            if k in p0:
                fa[k] = p0[k]
    else:
        # the global model is fitted to every point of the branch
        e1, e2 = (eq + sgn * v for v in (float(eta.min()), float(eta.max())))
        fa["E_range_V"] = [min(e1, e2), max(e1, e2)]
        fa["eta_measured_mV"] = [float(eta.min() * 1000), float(eta.max() * 1000)]
        fa["j_measured_mA_cm2"] = [float(j.min() * 1000), float(j.max() * 1000)]
        fa["n_raw_points"] = int(len(eta))
        fa["region_note"] = "global model uses the whole reaction branch; the confirming plateau is in local_tafel_slopes" if res["local_tafel_slopes"]["plateaus"] else "global model uses the whole reaction branch"
    # intervals of a positive quantity cannot go below zero
    for blk in (fa.get("b_mV_dec"), fa.get("j0_mA_cm2")):
        if blk and "ci95" in blk:
            blk["ci95"] = [max(0.0, blk["ci95"][0]), blk["ci95"][1]]
    fa["reliable"] = not (res["verdict"] == "UNRELIABLE" and res["recommended_report"] != "plateaus")
    if res["recommended_report"] == "plateaus" and res["verdict"] == "UNRELIABLE":
        fa["note"] = ("global model UNRELIABLE; the plateau slope and CI describe only the stated region and are not "
                      "calibrated by the self-check (on benchmark curves with a potential-dependent slope the plateau CI covered the "
                      "local true slope in only 4 of 9 cases, so treat it as a lower bound on the uncertainty); "
                      "report them with that region and the verdict")
    write_outputs(res, eta, j, a.out, T=a.temperature)
    b = res["tafel_slope_mV_dec"]
    print(f"{res['verdict']}: b = {b['value']:.2f} mV/dec [{b['ci95'][0]:.2f}, {b['ci95'][1]:.2f}]; "
          f"model {res['selected_model']}; report basis: {res['recommended_report']}; results in {a.out}/")
    for pz in res["local_tafel_slopes"]["plateaus"][:3]:
        jz = pz["j0_mA_cm2"]
        print(f"  plateau: {pz['b_mV_dec']:.2f} mV/dec [{pz['ci95'][0]:.2f}, {pz['ci95'][1]:.2f}] at eta_k "
              f"{pz['eta_k_mV'][0]:.0f}-{pz['eta_k_mV'][1]:.0f} mV ({pz['decades']:.2f} dec); "
              f"j0 {jz['value']:.3g} [{jz['ci95'][0]:.3g}, {jz['ci95'][1]:.3g}] mA/cm2")
    fa = res["final_answer"]
    if "E_range_V" in fa:
        print(f"  region: E {fa['E_range_V'][0]:.4f} to {fa['E_range_V'][1]:.4f} V, |j| {fa['j_measured_mA_cm2'][0]:.3g}-{fa['j_measured_mA_cm2'][1]:.3g} mA/cm2, {fa['n_raw_points']} measured points")
    if not fa["reliable"]:
        print("FINAL: no reliable Tafel slope for this curve (UNRELIABLE, no kinetic plateau); do not quote a single b.")
    else:
      print(f"FINAL ({fa['basis']}): b = {fa['b_mV_dec']['value']:.2f} [{fa['b_mV_dec']['ci95'][0]:.2f}, {fa['b_mV_dec']['ci95'][1]:.2f}] mV/dec" +
          (f"; j0 = {fa['j0_mA_cm2']['value']:.3g} [{fa['j0_mA_cm2']['ci95'][0]:.3g}, {fa['j0_mA_cm2']['ci95'][1]:.3g}] mA/cm2" if "j0_mA_cm2" in fa else ""))


if __name__ == "__main__":
    main()
