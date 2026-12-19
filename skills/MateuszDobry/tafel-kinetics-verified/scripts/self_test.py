#!/usr/bin/env python3
"""Self-test with injected truth (run: python3 scripts/self_test.py; about 1 min). Each test injects a known truth."""
import os
import subprocess
import sys

sys.dont_write_bytecode = True  # the skill folder is read-only at run time
import tempfile
import json

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPTS = HERE
sys.path.insert(0, SCRIPTS)
import tafel_core as tc  # noqa: E402
import tafel_analyze as ta  # noqa: E402

F = tc.f_const(298.15)


def curve(d, n=60, eta_max=0.4, noise=0.01, seed=0):
    rng = np.random.default_rng(seed)
    eta = np.linspace(0.005, eta_max, n)
    j = tc.forward_current(eta, d, F) * np.exp(rng.normal(0, noise, n))
    return eta, j


def b_of(alpha):
    return 2.302585 / (alpha * F) * 1000


def check(name, cond, msg=""):
    print(("PASS " if cond else "FAIL ") + name + (f"  {msg}" if msg else ""))
    return bool(cond)


def test_forward_iR_consistency():
    d = {"alpha": 0.5, "lj0": -3.0, "ljl": None, "Ru": 2.0, "ljb": None}
    eta = np.linspace(0.01, 0.4, 20)
    j = tc.forward_current(eta, d, F)
    r = tc.residuals("BV+R", [0.5, -3.0, 2.0], eta, j, F)
    return check("forward/residual iR consistency", np.max(np.abs(r)) < 1e-8, f"max|r|={np.max(np.abs(r)):.1e}")


def test_clean_bv():
    eta, j = curve({"alpha": 0.5, "lj0": -6.0, "ljl": None, "Ru": 0.0, "ljb": None})
    r = ta.analyze(eta, j, n_sim=15)
    b = r["tafel_slope_mV_dec"]
    t = b_of(0.5)
    return check("clean BV covered and VERIFIED/CORRECTED", b["ci95"][0] <= t <= b["ci95"][1] and r["verdict"] != "UNRELIABLE",
                 f"truth {t:.1f}, got {b['value']:.1f} {b['ci95']}, {r['verdict']}")


def test_ir_and_transport():
    eta, j = curve({"alpha": 0.5, "lj0": -3.0, "ljl": np.log10(0.158), "Ru": 1.5, "ljb": None}, n=70, eta_max=0.45)
    r = ta.analyze(eta, j, n_sim=15)
    b = r["tafel_slope_mV_dec"]
    t = b_of(0.5)
    ok = b["ci95"][0] <= t <= b["ci95"][1]
    ok &= any("resistance" in f for f in r["flags"]) and any("Mass-transport" in f for f in r["flags"])
    return check("iR + mass transport recovered and flagged", ok, f"truth {t:.1f}, got {b['value']:.1f} {b['ci95']}")


def test_background():
    eta, j = curve({"alpha": 0.45, "lj0": -5.0, "ljl": None, "Ru": 0.5, "ljb": -4.6}, n=70, eta_max=0.4, seed=3)
    r = ta.analyze(eta, j, n_sim=15)
    b = r["tafel_slope_mV_dec"]
    t = b_of(0.45)
    return check("background current handled", b["ci95"][0] <= t <= b["ci95"][1], f"truth {t:.1f}, got {b['value']:.1f} {b['ci95']} model {r['selected_model']}")


def test_too_narrow_range():
    rng = np.random.default_rng(1)
    eta = np.linspace(0.10, 0.13, 25)
    j = tc.forward_current(eta, {"alpha": 0.5, "lj0": -3.0, "ljl": None, "Ru": 0.0, "ljb": None}, F) * np.exp(rng.normal(0, 0.01, 25))
    r = ta.analyze(eta, j, n_sim=10)
    return check("less than half a decade -> UNRELIABLE", r["verdict"] == "UNRELIABLE", f"span {r['data']['current_span_decades']:.2f} dec, {r['verdict']}")


def test_cli_end_to_end():
    with tempfile.TemporaryDirectory() as td:
        csvp = os.path.join(td, "c.csv")
        subprocess.run([sys.executable, os.path.join(SCRIPTS, "read_echem.py"),
                        os.path.join(HERE, "..", "assets", "fixtures", "her_eclab.mpt"), "--out", csvp], check=True, capture_output=True)
        out = os.path.join(td, "o")
        subprocess.run([sys.executable, os.path.join(SCRIPTS, "tafel_analyze.py"), csvp, "--current-unit", "A",
                        "--area", "0.0707", "--n-sim", "10", "--out", out], check=True, capture_output=True)
        res = json.load(open(os.path.join(out, "tafel_result.json")))
        files = all(os.path.exists(os.path.join(out, f)) for f in ("tafel_report.md", "tafel_plot.png"))
        b = res["tafel_slope_mV_dec"]
        return check("CLI: EC-Lab .mpt -> report (truth 107.6)", files and b["ci95"][0] <= 107.6 <= b["ci95"][1],
                     f"{b['value']:.1f} {b['ci95']}")


if __name__ == "__main__":
    tests = [test_forward_iR_consistency, test_clean_bv, test_ir_and_transport, test_background,
             test_too_narrow_range, test_cli_end_to_end]
    results = [t() for t in tests]
    print(f"{sum(results)}/{len(results)} passed")
    sys.exit(0 if all(results) else 1)
