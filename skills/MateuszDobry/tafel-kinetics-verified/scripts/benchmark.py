#!/usr/bin/env python3
"""Benchmark: injected-truth polarization curves, incl. model mismatch.

Compares (1) this skill, (2) the common best-R2 80 mV window, (3) a classical
user-chosen window (a random 1-decade window, as in skills that ask the user
for the 'linear region'). Writes a CSV and a JSON summary.

  python3 scripts/benchmark.py --n 150 --out bench_out   (about 25 min on 1 CPU)
"""
import argparse
import json
import os
import sys

sys.dont_write_bytecode = True  # the skill folder is read-only at run time
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import tafel_core as tc  # noqa: E402
import tafel_analyze as ta  # noqa: E402

F = tc.f_const(298.15)


def make_curve(rng, kind):
    """Return eta, j, true slope (mV/dec), true j0 (mA/cm2), scenario params."""
    alpha = rng.uniform(0.3, 0.7)
    lj0 = rng.uniform(-6.5, -2.5)
    jl = 10 ** rng.uniform(-1.6, -0.4)
    Ru = rng.uniform(0.0, 3.0)
    noise = rng.uniform(0.005, 0.03)
    eta = np.linspace(0.005, rng.uniform(0.3, 0.55), int(rng.integers(30, 90)))
    d = {"alpha": alpha, "lj0": lj0, "ljl": np.log10(jl), "Ru": Ru}
    if kind == "clean":
        d.update(Ru=0.0, ljl=None)
    elif kind == "no_ml":
        d.update(ljl=None)
    j = tc.forward_current(eta, d, F)
    info = {"kind": kind}
    if kind == "background":  # capacitive / parasitic current, not in the model library
        jb = 10 ** lj0 * rng.uniform(0.5, 3.0)
        j = j + jb
        info["jb"] = jb
    if kind == "alpha_drift":  # potential-dependent transfer coefficient (not in the library)
        dad = rng.uniform(-0.25, 0.25)
        eta_k = eta.copy()
        for _ in range(30):  # fixed-point on iR
            a_eff = np.clip(alpha + dad * eta_k, 0.15, 0.85)
            jk = 10 ** lj0 * (np.exp(a_eff * F * eta_k) - np.exp(-(1 - a_eff) * F * eta_k))
            j = jk / (1 + jk / jl)
            eta_k = eta - j * Ru
        mid = (eta_k > 0.04) & (eta_k < 0.15)
        alpha = float(np.mean(np.clip(alpha + dad * eta_k[mid], 0.15, 0.85))) if mid.any() else alpha
        info["dalpha_deta"] = dad
    j = j * np.exp(rng.normal(0, noise, size=j.size))
    ok = np.isfinite(j) & (j > 0)
    b_true = 2.302585 / (alpha * F) * 1000
    return eta[ok], j[ok], b_true, 10 ** lj0 * 1000, info


def classical_user_window(rng, eta, j):
    wins = tc.window_scan(eta, j, min_decades=1.0, min_points=5, min_eta=0.02)
    if not wins:
        return np.nan, np.nan
    w = wins[int(rng.integers(len(wins)))]
    from scipy import stats
    o = np.argsort(eta)
    x, y = np.log10(j[o])[w["i"]:w["k"]], eta[o][w["i"]:w["k"]]
    sl = stats.linregress(x, y)
    t = stats.t.ppf(0.975, len(x) - 2)
    return sl.slope * 1000, t * sl.stderr * 1000


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--n", type=int, default=200)
    p.add_argument("--n-sim", type=int, default=20)
    p.add_argument("--seed", type=int, default=2026)
    p.add_argument("--out", default="bench_out")
    a = p.parse_args()
    rng = np.random.default_rng(a.seed)
    kinds = ["clean", "no_ml", "full", "background", "alpha_drift"]
    rows = []
    t0 = time.time()
    for i in range(a.n):
        kind = kinds[i % len(kinds)]
        eta, j, bt, j0t, info = make_curve(rng, kind)
        if len(eta) < 12:
            continue
        res = ta.analyze(eta, j, n_sim=a.n_sim, seed=i)
        res.pop("_fits", None)
        b = res["tafel_slope_mV_dec"]
        nb, nhw = tc.naive_best_r2(eta, j)
        cb, chw = classical_user_window(rng, eta, j)
        rows.append({
            "i": i, "kind": kind, "b_true": bt, "j0_true": j0t,
            "skill_b": b["value"], "skill_lo": b["ci95"][0], "skill_hi": b["ci95"][1], "verdict": res["verdict"],
            "skill_nominal_lo": res["tafel_slope_nominal_best_model"]["ci95"][0],
            "skill_nominal_hi": res["tafel_slope_nominal_best_model"]["ci95"][1],
            "skill_j0": res["j0_mA_cm2"]["value"], "skill_j0_lo": res["j0_mA_cm2"]["ci95"][0], "skill_j0_hi": res["j0_mA_cm2"]["ci95"][1],
            "naive_b": nb, "naive_hw": nhw, "classical_b": cb, "classical_hw": chw,
        })
        if (i + 1) % 20 == 0:
            print(f"{i+1}/{a.n} curves, {time.time()-t0:.0f}s", flush=True)
    os.makedirs(a.out, exist_ok=True)
    import csv
    with open(os.path.join(a.out, "benchmark_rows.csv"), "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)

    def summarize(sub):
        bt = np.array([r["b_true"] for r in sub])
        out = {}
        for name, b, lo, hi in (
            ("skill", [r["skill_b"] for r in sub], [r["skill_lo"] for r in sub], [r["skill_hi"] for r in sub]),
            ("skill_without_selfcheck", [r["skill_b"] for r in sub], [r["skill_nominal_lo"] for r in sub], [r["skill_nominal_hi"] for r in sub]),
            ("naive_best_r2", [r["naive_b"] for r in sub], [r["naive_b"] - r["naive_hw"] for r in sub], [r["naive_b"] + r["naive_hw"] for r in sub]),
            ("classical_window", [r["classical_b"] for r in sub], [r["classical_b"] - r["classical_hw"] for r in sub], [r["classical_b"] + r["classical_hw"] for r in sub]),
        ):
            b, lo, hi = map(np.array, (b, lo, hi))
            ok = np.isfinite(b)
            err = np.abs(b[ok] / bt[ok] - 1) * 100
            cov = (lo[ok] <= bt[ok]) & (bt[ok] <= hi[ok])
            trusted = np.ones(len(sub), bool)
            if name.startswith("skill") and name == "skill":
                trusted = np.array([r["verdict"] != "UNRELIABLE" for r in sub])
            cov_all = (lo <= bt) & (bt <= hi)
            out_extra = {"silent_failure_rate": float(np.mean(trusted & ~cov_all & ok)),
                         "flagged_unreliable": float(np.mean(~trusted)),
                         "coverage_when_trusted": float(np.mean(cov_all[trusted & ok])) if (trusted & ok).any() else float("nan")}
            out[name] = {"n": int(ok.sum()), **out_extra, "median_abs_err_pct": float(np.median(err)),
                         "p90_abs_err_pct": float(np.percentile(err, 90)),
                         "share_err_gt_10pct": float(np.mean(err > 10)),
                         "ci95_coverage": float(np.mean(cov)),
                         "median_ci_halfwidth_pct": float(np.median((hi[ok] - lo[ok]) / 2 / bt[ok] * 100))}
        jt = np.array([r["j0_true"] for r in sub])
        jl, jh = np.array([r["skill_j0_lo"] for r in sub]), np.array([r["skill_j0_hi"] for r in sub])
        out["skill"]["j0_ci95_coverage"] = float(np.mean((jl <= jt) & (jt <= jh)))
        out["verdicts"] = {v: int(sum(r["verdict"] == v for r in sub)) for v in ("VERIFIED", "CORRECTED", "UNRELIABLE")}
        return out

    summary = {"all": summarize(rows)}
    for k in kinds:
        sub = [r for r in rows if r["kind"] == k]
        if sub:
            summary[k] = summarize(sub)
    summary["n_curves"] = len(rows)
    summary["seconds"] = time.time() - t0
    with open(os.path.join(a.out, "benchmark_summary.json"), "w") as fh:
        json.dump(summary, fh, indent=2)
    print(json.dumps(summary["all"], indent=2))


if __name__ == "__main__":
    main()
