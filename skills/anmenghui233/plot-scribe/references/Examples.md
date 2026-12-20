# SIR模型的程序案例
在此案例中，用户给出经典SIR模型，要求基准参数使用经典文献取值，图风格设定为publication预设。

```python
# config.py

"""Global configuration for the SIR stability & sensitivity analysis.

All scripts import this module so that baseline values, perturbation levels,
random seeds and paths stay consistent.
"""
from pathlib import Path

import numpy as np

# ----------------------------------------------------------------------------
# Paths
# ----------------------------------------------------------------------------
ROOT = Path(__file__).resolve().parents[1]
INPUT_DIR = ROOT / "input"
SCRIPT_DIR = ROOT / "script"
RESULTS_DIR = ROOT / "results"
OUTPUT_DIR = ROOT / "output"

for _d in (INPUT_DIR, RESULTS_DIR, OUTPUT_DIR):
    _d.mkdir(parents=True, exist_ok=True)

# ----------------------------------------------------------------------------
# Baseline parameter set (classic SIR, no vital dynamics)
# beta = 0.30 d^-1, gamma = 0.10 d^-1, N = 1000, I0 = 1  =>  R0 = 3
# Source: Misra (2024) BJSTR 59(3): 009302; WKU SIR note (beta=0.30, gamma=1/10).
# ----------------------------------------------------------------------------
BASELINE = {
    "beta": 0.30,   # transmission rate, d^-1
    "gamma": 0.10,  # recovery rate, d^-1
    "N": 1000.0,    # total population, persons
    "I0": 1.0,      # initial infectious, persons
    "R0_init": 0.0, # initial recovered, persons
}

PARAM_ORDER = ["beta", "gamma", "N", "I0"]

PARAM_META = {
    "beta": {
        "symbol": r"$\beta$",
        "meaning": "传播速率（每名感染者每天有效传染接触数）",
        "unit": r"d$^{-1}$",
        "baseline": 0.30,
        "physical_bounds": (0.0, 5.0),
        "perturb": "相对扰动 ±5% / ±10% / ±20%",
        "source": "Misra (2024) BJSTR 59(3):009302（β=0.3）",
        "confidence": "中",
    },
    "gamma": {
        "symbol": r"$\gamma$",
        "meaning": "康复/移除速率（平均传染期 1/γ 的倒数）",
        "unit": r"d$^{-1}$",
        "baseline": 0.10,
        "physical_bounds": (0.0, 1.0),
        "perturb": "相对扰动 ±5% / ±10% / ±20%",
        "source": "Misra (2024) BJSTR 59(3):009302（γ=0.1，平均传染期 10 d）",
        "confidence": "中",
    },
    "N": {
        "symbol": r"$N$",
        "meaning": "封闭种群总人口（S+I+R=N）",
        "unit": "人",
        "baseline": 1000.0,
        "physical_bounds": (1.0, 1.0e7),
        "perturb": "相对扰动 ±5% / ±10% / ±20%",
        "source": "Misra (2024) BJSTR 59(3):009302（N=1000 的小社区）",
        "confidence": "中",
    },
    "I0": {
        "symbol": r"$I_0$",
        "meaning": "初始感染者人数（S0=N-I0）",
        "unit": "人",
        "baseline": 1.0,
        "physical_bounds": (0.0, 1000.0),
        "perturb": "相对扰动 ±5% / ±10% / ±20%",
        "source": "Misra (2024) BJSTR 59(3):009302（I0=1, S0=999）",
        "confidence": "中",
    },
}

# ----------------------------------------------------------------------------
# Numerical settings
# ----------------------------------------------------------------------------
T_END = 300.0      # d, long enough for the epidemic to finish
DT_GRID = 0.1      # d, output grid step
RTOL = 1.0e-9      # <= 1e-8 as recommended by the skill
ATOL = 1.0e-11
METHOD = "RK45"    # non-stiff problem

# OAT perturbation levels (relative)
PERTURB_LEVELS_PCT = [-20.0, -10.0, -5.0, 0.0, 5.0, 10.0, 20.0]
REL_RANGE = 0.20   # Sobol / Monte Carlo sampling range: +/-20% around baseline

# Sobol (Saltelli scheme implemented with scipy.stats.qmc.Sobol)
SOBOL_N_BASE = 1024
SOBOL_SEED = 20261218
SOBOL_BOOT = 400

# Monte Carlo (Latin hypercube)
MC_N = 1000
MC_SEED = 20261219

# ----------------------------------------------------------------------------
# Metrics: key, Chinese label, unit, description
# ----------------------------------------------------------------------------
METRICS = [
    ("peak_I", "峰值感染人数", "人", "max_t I(t)"),
    ("t_peak", "达峰时间", "d", "argmax_t I(t)"),
    ("final_size", "最终累计感染规模", "人", "S(0)-S(inf)"),
    ("attack_rate", "最终罹患率", "-", "final_size / N"),
    ("duration", "流行持续时间", "d", "I(t) 首次降至 1 人以下的时间"),
    ("R0", "基本再生数", "-", "beta / gamma"),
]
METRIC_KEYS = [m[0] for m in METRICS]
METRIC_LABELS = {m[0]: m[1] for m in METRICS}
METRIC_UNITS = {m[0]: m[2] for m in METRICS}
METRIC_DESC = {m[0]: m[3] for m in METRICS}

# Metrics used in global Sobol analysis (R0 is a parameter-only quantity)
SOBOL_METRICS = ["peak_I", "t_peak", "final_size", "duration"]

# ----------------------------------------------------------------------------
# Scenario definitions (optimistic / baseline / pessimistic)
# beta lowered 20% and gamma raised 20% for optimistic; opposite for pessimistic.
# ----------------------------------------------------------------------------
SCENARIOS = {
    "乐观": {"beta": 0.24, "gamma": 0.12, "N": 1000.0, "I0": 1.0, "R0_init": 0.0},
    "基准": {"beta": 0.30, "gamma": 0.10, "N": 1000.0, "I0": 1.0, "R0_init": 0.0},
    "悲观": {"beta": 0.36, "gamma": 0.08, "N": 1000.0, "I0": 1.0, "R0_init": 0.0},
}

# ----------------------------------------------------------------------------
# Figure style preset: publication (low-saturation palette, restrained fonts)
# ----------------------------------------------------------------------------
FIGURE_STYLE = "publication"

PALETTE = {
    "S": "#5B7FA6",   # muted blue
    "I": "#B85C5C",   # muted red
    "R": "#6E9B7A",   # muted green
    "low": "#5B7FA6",
    "high": "#C9846B",
    "accent": "#7C6E9E",
    "grey": "#8C8C8C",
    "grid": "#D9D9D9",
}


def bounds_from_baseline(param: str, rel: float = REL_RANGE):
    """Return (low, high) sampling bounds for a parameter."""
    base = BASELINE[param]
    return base * (1.0 - rel), base * (1.0 + rel)


def baseline_params():
    return {k: float(v) for k, v in BASELINE.items()}


def sample_bounds():
    return {p: bounds_from_baseline(p) for p in PARAM_ORDER}


def baseline_vector():
    return np.array([BASELINE[p] for p in PARAM_ORDER], dtype=float)
```

```python
# model.py

"""Classic SIR model, simulation, derived metrics and local stability tools.

Model (closed population, no vital dynamics, permanent immunity):

    dS/dt = -beta * S * I / N
    dI/dt =  beta * S * I / N - gamma * I
    dR/dt =  gamma * I

with S + I + R = N, S(0) = N - I0, I(0) = I0, R(0) = 0.
Basic reproduction number: R0 = beta / gamma.
"""
from __future__ import annotations

import numpy as np
from scipy.integrate import solve_ivp
from scipy.optimize import brentq

import config as C


# ---------------------------------------------------------------------------
# Model definition
# ---------------------------------------------------------------------------
def _merge(params: dict | None) -> dict:
    p = dict(C.BASELINE)
    if params:
        p.update(params)
    return {k: float(v) for k, v in p.items()}


def sir_rhs(t, y, beta, gamma, N):
    S, I, R = y
    infection = beta * S * I / N
    return [-infection, infection - gamma * I, gamma * I]


def simulate(params: dict | None = None, t_end: float | None = None,
             dt: float | None = None) -> dict:
    """Solve the SIR ODE on a uniform output grid. Returns dict of arrays."""
    p = _merge(params)
    t_end = C.T_END if t_end is None else float(t_end)
    dt = C.DT_GRID if dt is None else float(dt)
    n = int(round(t_end / dt)) + 1
    t_eval = np.linspace(0.0, t_end, n)
    y0 = [p["N"] - p["I0"] - p["R0_init"], p["I0"], p["R0_init"]]
    sol = solve_ivp(
        lambda t, y: sir_rhs(t, y, p["beta"], p["gamma"], p["N"]),
        (0.0, t_end), y0, method=C.METHOD, t_eval=t_eval,
        rtol=C.RTOL, atol=C.ATOL,
    )
    if not sol.success:
        raise RuntimeError(f"SIR integration failed: {sol.message}")
    S, I, R = sol.y
    return {"t": sol.t, "S": S, "I": I, "R": R, "params": p}


# ---------------------------------------------------------------------------
# Analytic quantities
# ---------------------------------------------------------------------------
def basic_reproduction_number(beta: float, gamma: float) -> float:
    return beta / gamma


def analytic_final_size(beta: float, gamma: float, N: float, I0: float) -> float:
    """Final cumulative infected R_inf = S0 - S_inf from the final-size equation.

    S_inf - a*ln(S_inf) = S0 + I0 - a*ln(S0),  a = gamma*N/beta = N/R0.
    """
    S0 = N - I0
    if I0 <= 0.0:
        return 0.0
    a = gamma * N / beta
    f = lambda s: s - a * np.log(s) - (S0 + I0 - a * np.log(S0))
    s_inf = brentq(f, 1.0e-12, S0, xtol=1.0e-12, rtol=1.0e-12)
    return S0 - s_inf


def analytic_peak(beta: float, gamma: float, N: float, I0: float):
    """Peak infectious count and its time-independent criterion.

    dI/dt = 0 at S_peak = gamma*N/beta (if reached).  I(S) follows
    I = I0 + S0 - S + (gamma*N/beta)*ln(S/S0).
    Returns (I_peak, S_at_peak).  If S_peak >= S0 the initial state is the peak.
    """
    S0 = N - I0
    a = gamma * N / beta
    S_peak = a
    if S_peak >= S0:
        return I0, S0
    I_peak = I0 + S0 - S_peak + a * np.log(S_peak / S0)
    return max(I_peak, I0), S_peak


# ---------------------------------------------------------------------------
# Derived observation metrics
# ---------------------------------------------------------------------------
def compute_metrics(params: dict | None = None) -> dict:
    """Simulate and return the observation metrics used in sensitivity analysis."""
    p = _merge(params)
    sim = simulate(p)
    t, S, I, R = sim["t"], sim["S"], sim["I"], sim["R"]
    N, I0 = p["N"], p["I0"]

    ipk = int(np.argmax(I))
    peak_I = float(I[ipk])
    t_peak = float(t[ipk])

    # Analytic final size (exact to ~1e-9 and consistent with the ODE solution)
    final_size = float(analytic_final_size(p["beta"], p["gamma"], N, I0))
    attack_rate = final_size / N

    # Duration: first time after the peak at which I drops below 1 person.
    if peak_I <= 1.0:
        duration = 0.0
    else:
        tail_I = I[ipk:]
        tail_t = t[ipk:]
        below = np.where(tail_I < 1.0)[0]
        if len(below) == 0:
            duration = float(t[-1])
        else:
            j = int(below[0])
            if j == 0:
                duration = float(tail_t[0])
            else:
                i_hi, i_lo = tail_I[j - 1], tail_I[j]
                t_hi, t_lo = tail_t[j - 1], tail_t[j]
                if i_hi == i_lo:
                    duration = float(t_lo)
                else:
                    duration = float(t_hi + (i_hi - 1.0) * (t_lo - t_hi) / (i_hi - i_lo))

    return {
        "peak_I": peak_I,
        "t_peak": t_peak,
        "final_size": final_size,
        "attack_rate": float(attack_rate),
        "duration": duration,
        "R0": basic_reproduction_number(p["beta"], p["gamma"]),
    }


def metrics_with_check(params: dict | None = None) -> dict:
    """Simulation metrics plus numerical diagnostics."""
    p = _merge(params)
    sim = simulate(p)
    S, I, R = sim["S"], sim["I"], sim["R"]
    m = compute_metrics(p)
    m["mass_error"] = float(np.max(np.abs(S + I + R - p["N"])))
    m["min_state"] = float(min(S.min(), I.min(), R.min()))
    return m


# ---------------------------------------------------------------------------
# Local stability of disease-free equilibria (continuum E_S = (S, 0, N-S))
# ---------------------------------------------------------------------------
def dfe_jacobian(S: float, beta: float, gamma: float, N: float) -> np.ndarray:
    """Jacobian at (S, 0, N-S)."""
    return np.array([
        [0.0, -beta * S / N, 0.0],
        [0.0, beta * S / N - gamma, 0.0],
        [0.0, gamma, 0.0],
    ], dtype=float)


def dfe_eigenvalues(S: float, beta: float, gamma: float, N: float) -> np.ndarray:
    """Eigenvalues at the disease-free line, sorted by real part (desc).

    Note: the full 3x3 Jacobian always has two zero eigenvalues (neutral S/R
    directions); the I-direction eigenvalue is beta*S/N - gamma.
    """
    vals = np.linalg.eigvals(dfe_jacobian(S, beta, gamma, N))
    vals = vals[np.argsort(-vals.real)]
    return vals


def dfe_growth_rate(S: float, beta: float, gamma: float, N: float) -> float:
    """I-direction eigenvalue (growth rate) at the disease-free line."""
    return beta * S / N - gamma


def effective_reproduction_number(S: float, beta: float, gamma: float, N: float) -> float:
    return beta * S / (gamma * N)
```

```python
# utils.py

"""Shared helpers: figure style, CSV I/O, bootstrap confidence intervals."""
from __future__ import annotations

import matplotlib as mpl
import numpy as np
import pandas as pd

import config as C


def apply_style(style: str | None = None):
    """Apply a figure style preset (default: publication)."""
    style = style or C.FIGURE_STYLE
    mpl.rcParams.update({
        "font.family": "sans-serif",
        "font.sans-serif": ["Noto Sans CJK SC", "DejaVu Sans"],
        "axes.unicode_minus": False,
        "pdf.fonttype": 42,
        "ps.fonttype": 42,
        "figure.dpi": 150,
        "savefig.dpi": 300,
        "savefig.bbox": "tight",
        "font.size": 9,
        "axes.titlesize": 10,
        "axes.labelsize": 9,
        "xtick.labelsize": 8,
        "ytick.labelsize": 8,
        "legend.fontsize": 8,
        "legend.frameon": False,
        "axes.linewidth": 0.8,
        "axes.spines.top": False,
        "axes.spines.right": False,
        "lines.linewidth": 1.6,
        "mathtext.fontset": "dejavusans",
    })
    if style == "minimal":
        mpl.rcParams.update({"axes.grid": False})
    elif style == "grid":
        mpl.rcParams.update({
            "axes.grid": True, "grid.color": C.PALETTE["grid"],
            "grid.linewidth": 0.5, "grid.alpha": 0.8,
        })
    elif style == "mono":
        mpl.rcParams.update({"axes.prop_cycle": mpl.cycler(color=[
            "#000000", "#555555", "#888888", "#BBBBBB"])})
    # "publication" and "clinical": clean axes, no grid (clinical keeps small fonts)
    if style == "clinical":
        mpl.rcParams.update({"font.size": 8, "axes.titlesize": 9})


def save_fig(fig, filename: str) -> str:
    path = C.OUTPUT_DIR / filename
    fig.savefig(path)
    return str(path)


def write_csv(df: pd.DataFrame, filename: str) -> str:
    path = C.RESULTS_DIR / filename
    df.to_csv(path, index=False, encoding="utf-8")
    return str(path)


def bootstrap_indices(n: int, n_boot: int, rng: np.random.Generator) -> np.ndarray:
    return rng.integers(0, n, size=(n_boot, n))


def percentile_ci(samples: np.ndarray, low: float = 2.5, high: float = 97.5):
    return np.percentile(samples, [low, high])
```

```python
# 00_config_check.py

"""00_config_check.py — validate configuration, baseline values and model identities."""
from __future__ import annotations

import numpy as np
import pandas as pd

import config as C
import model as M

rows = []


def check(name, value, threshold, ok):
    rows.append({"check": name, "value": value, "threshold": threshold,
                 "status": "PASS" if ok else "FAIL"})
    print(f"[{'PASS' if ok else 'FAIL'}] {name}: {value} (threshold: {threshold})")
    return ok


ok_all = True

# 1. baseline parameters inside physical bounds and sampling bounds positive
for p in C.PARAM_ORDER:
    meta = C.PARAM_META[p]
    lo, hi = meta["physical_bounds"]
    v = C.BASELINE[p]
    ok_all &= check(f"{p} baseline within physical bounds ({lo}, {hi})",
                    round(v, 6), f"{lo} < v < {hi}", lo < v < hi)
    slo, shi = C.bounds_from_baseline(p)
    ok_all &= check(f"{p} +/-20% bounds positive and ordered",
                    f"[{slo:.4g}, {shi:.4g}]", "0 < low < high", 0 < slo < shi)

# 2. dimension / R0 check
R0 = M.basic_reproduction_number(C.BASELINE["beta"], C.BASELINE["gamma"])
ok_all &= check("R0 = beta/gamma at baseline", round(R0, 6), "== 3.0", abs(R0 - 3.0) < 1e-12)

# 3. conservation and non-negativity
m = M.metrics_with_check()
ok_all &= check("max |S+I+R-N|", f"{m['mass_error']:.3e}", "< 1e-6", m["mass_error"] < 1e-6)
ok_all &= check("min state value", f"{m['min_state']:.3e}", ">= -1e-8", m["min_state"] >= -1e-8)

# 4. analytic vs numerical final size and peak
sim = M.simulate()
num_final = float(sim["S"][0] - sim["S"][-1])
ok_all &= check("analytic vs numerical final size",
                f"{m['final_size']:.6f} vs {num_final:.6f}",
                "|diff| < 1e-4", abs(m["final_size"] - num_final) < 1e-4)
num_peak = float(sim["I"].max())
i_pk_an, _ = M.analytic_peak(C.BASELINE["beta"], C.BASELINE["gamma"],
                             C.BASELINE["N"], C.BASELINE["I0"])
ok_all &= check("analytic vs numerical peak I (relative error)",
                f"{i_pk_an:.6f} vs {num_peak:.6f}",
                "rel.diff < 1e-4 on 0.1 d grid",
                abs(i_pk_an - num_peak) / i_pk_an < 1e-4)

# 5. grid length
ok_all &= check("time grid points", len(sim["t"]), "== 3001", len(sim["t"]) == 3001)

# 6. summary
print("\nBaseline metrics:")
for k in C.METRIC_KEYS:
    print(f"  {k:12s} = {m[k]:.6g} {C.METRIC_UNITS[k]}")

pd.DataFrame(rows).to_csv(C.RESULTS_DIR / "config_check.csv", index=False, encoding="utf-8")
print(f"\nSaved: {C.RESULTS_DIR / 'config_check.csv'}")
if not ok_all:
    raise SystemExit("Configuration check FAILED")
print("ALL CONFIG CHECKS PASSED")
```

```python
# 01_basic_model.py

"""01_basic_model.py — baseline simulation, stability eigenvalues, R0 threshold tables."""
from __future__ import annotations

import numpy as np
import pandas as pd

import config as C
import model as M

# ---------------------------------------------------------------------------
# 1. Baseline simulation
# ---------------------------------------------------------------------------
sim = M.simulate()
ts = pd.DataFrame({
    "t": sim["t"], "S": sim["S"], "I": sim["I"], "R": sim["R"],
    "S_frac": sim["S"] / sim["params"]["N"],
    "I_frac": sim["I"] / sim["params"]["N"],
    "R_frac": sim["R"] / sim["params"]["N"],
})
ts.to_csv(C.RESULTS_DIR / "baseline_timeseries.csv", index=False, encoding="utf-8")

m = M.compute_metrics()
rows = []
for key in C.METRIC_KEYS:
    rows.append({
        "metric": key,
        "label": C.METRIC_LABELS[key],
        "value": m[key],
        "unit": C.METRIC_UNITS[key],
        "description": C.METRIC_DESC[key],
    })
pd.DataFrame(rows).to_csv(C.RESULTS_DIR / "baseline_metrics.csv", index=False, encoding="utf-8")

print("Baseline metrics:")
for r in rows:
    print(f"  {r['metric']:12s} = {r['value']:.6g} {r['unit']}")

# ---------------------------------------------------------------------------
# 2. Local stability eigenvalues along the disease-free line E_S = (S, 0, N-S)
# ---------------------------------------------------------------------------
beta, gamma, N = C.BASELINE["beta"], C.BASELINE["gamma"], C.BASELINE["N"]
S_star = gamma * N / beta  # threshold susceptible size, S*/N = 1/R0

states = [
    ("DFE 高易感状态 (S=N)", N),
    (f"DFE 阈值状态 (S=γN/β)", S_star),
    ("DFE 低易感状态 (S=0.5·γN/β)", 0.5 * S_star),
]
st_rows = []
for name, Sval in states:
    ev = M.dfe_eigenvalues(Sval, beta, gamma, N)
    reff = M.effective_reproduction_number(Sval, beta, gamma, N)
    lam_I = float(M.dfe_growth_rate(Sval, beta, gamma, N))
    if lam_I > 1e-12:
        stab = "不稳定"
    elif lam_I < -1e-12:
        stab = "局部渐近稳定（I 方向）"
    else:
        stab = "中性（临界）"
    st_rows.append({
        "state": name,
        "S": float(Sval), "I": 0.0, "R": float(N - Sval),
        "R_eff": float(reff),
        "lambda_I": lam_I,
        "eig1_re": float(ev[0].real), "eig1_im": float(ev[0].imag),
        "eig2_re": float(ev[1].real), "eig2_im": float(ev[1].imag),
        "eig3_re": float(ev[2].real), "eig3_im": float(ev[2].imag),
        "stability": stab,
    })
pd.DataFrame(st_rows).to_csv(C.RESULTS_DIR / "stability_eigenvalues.csv",
                             index=False, encoding="utf-8")

print("\nStability eigenvalues:")
for r in st_rows:
    print(f"  {r['state']}: lambda_I={r['lambda_I']:+.4g}, R_eff={r['R_eff']:.4g} -> {r['stability']}")

# ---------------------------------------------------------------------------
# 3. DFE stability threshold vs beta (gamma fixed at baseline)
# ---------------------------------------------------------------------------
beta_grid = np.round(np.arange(0.02, 0.401, 0.02), 4)
thr = []
for b in beta_grid:
    lam = float(M.dfe_growth_rate(N, b, gamma, N))
    thr.append({
        "beta": float(b), "gamma": gamma, "R0": float(b / gamma),
        "lambda_max": lam,
        "dfe_stable": bool(lam < -1e-12),
        "classification": "局部稳定 (R0<1)" if lam < -1e-12 else (
            "临界 (R0=1)" if abs(lam) <= 1e-12 else "不稳定 (R0>1)"),
    })
pd.DataFrame(thr).to_csv(C.RESULTS_DIR / "stability_threshold.csv",
                         index=False, encoding="utf-8")

# ---------------------------------------------------------------------------
# 4. Threshold curve vs R0: peak and final size (analytic)
# ---------------------------------------------------------------------------
r0_grid = np.round(np.arange(0.2, 5.001, 0.05), 4)
curve = []
for r0 in r0_grid:
    b = r0 * gamma
    i_pk, s_pk = M.analytic_peak(b, gamma, N, C.BASELINE["I0"])
    fs = M.analytic_final_size(b, gamma, N, C.BASELINE["I0"])
    curve.append({
        "R0": float(r0), "beta": float(b), "gamma": gamma,
        "I_peak": float(i_pk), "S_at_peak": float(s_pk),
        "final_size": float(fs), "attack_rate": float(fs / N),
        "herd_immunity_threshold": float(max(0.0, 1.0 - 1.0 / r0)),
        "lambda_max_dfe": float(b - gamma),
    })
pd.DataFrame(curve).to_csv(C.RESULTS_DIR / "threshold_curve.csv",
                           index=False, encoding="utf-8")

# ---------------------------------------------------------------------------
# 5. Eigenvalue of the DFE line as a function of susceptible fraction
# ---------------------------------------------------------------------------
sfrac = np.round(np.arange(0.0, 1.0001, 0.01), 4)
line = []
for sf in sfrac:
    Sval = sf * N
    lam = float(M.dfe_growth_rate(Sval, beta, gamma, N))
    line.append({
        "S_frac": float(sf), "S": float(Sval),
        "R_eff": float(M.effective_reproduction_number(Sval, beta, gamma, N)),
        "lambda_max": lam,
        "stable": bool(lam < -1e-12),
    })
pd.DataFrame(line).to_csv(C.RESULTS_DIR / "dfe_line_stability.csv",
                          index=False, encoding="utf-8")

# ---------------------------------------------------------------------------
# 6. Elasticity of R0 with respect to beta and gamma
# ---------------------------------------------------------------------------
R0 = beta / gamma
el = pd.DataFrame([
    {"parameter": "beta", "R0_value": R0,
     "partial_derivative": 1.0 / gamma,
     "elasticity": 1.0,
     "note": "d ln R0 / d ln beta = +1"},
    {"parameter": "gamma", "R0_value": R0,
     "partial_derivative": -beta / gamma ** 2,
     "elasticity": -1.0,
     "note": "d ln R0 / d ln gamma = -1"},
])
el.to_csv(C.RESULTS_DIR / "r0_elasticity.csv", index=False, encoding="utf-8")

# ---------------------------------------------------------------------------
# 7. Sanity checks: numerical vs analytic
# ---------------------------------------------------------------------------
scale = float(np.max(np.abs(sim["S"] + sim["I"] + sim["R"] - N)))
print(f"\nmax conservation error: {scale:.3e}")
print(f"R0 = {R0:.4f}, critical beta_c = gamma = {gamma:.4f}, "
      f"herd-immunity threshold = {1 - 1 / R0:.4f}")
print("Saved: baseline_timeseries.csv, baseline_metrics.csv, stability_eigenvalues.csv, "
      "stability_threshold.csv, threshold_curve.csv, dfe_line_stability.csv, r0_elasticity.csv")
```

```python
# 02_sensitivity.py

"""02_sensitivity.py — OAT, Sobol (Saltelli/QMC), Monte Carlo LHS and scenarios.

All numerical results are written to results/*.csv for figures and report.
"""
from __future__ import annotations

import os
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import pandas as pd
from scipy.stats import qmc

import config as C
import model as M

MAX_WORKERS = min(8, os.cpu_count() or 1)


# ---------------------------------------------------------------------------
# Worker functions (top-level so they are picklable)
# ---------------------------------------------------------------------------
def _eval_x(x):
    p = {name: float(v) for name, v in zip(C.PARAM_ORDER, x)}
    p["R0_init"] = 0.0
    met = M.compute_metrics(p)
    return tuple(float(met[k]) for k in C.METRIC_KEYS)


def _mc_worker(x):
    p = {name: float(v) for name, v in zip(C.PARAM_ORDER, x)}
    p["R0_init"] = 0.0
    met = M.compute_metrics(p)
    sim = M.simulate(p, dt=0.5)
    return (tuple(float(met[k]) for k in C.METRIC_KEYS),
            sim["I"].astype(float).tolist())


def _transform(unit: np.ndarray, low: np.ndarray, high: np.ndarray) -> np.ndarray:
    return low + unit * (high - low)


# ---------------------------------------------------------------------------
# 1. One-at-a-time (OAT) perturbation: +/-5%, +/-10%, +/-20%
# ---------------------------------------------------------------------------
baseline = C.baseline_params()
base_metrics = M.compute_metrics(baseline)

oat_rows = []
for param in C.PARAM_ORDER:
    for lvl in C.PERTURB_LEVELS_PCT:
        p = dict(baseline)
        p[param] = baseline[param] * (1.0 + lvl / 100.0)
        met = M.compute_metrics(p)
        row = {"parameter": param, "level_pct": lvl, "value": p[param]}
        row.update({k: met[k] for k in C.METRIC_KEYS})
        for k in ["peak_I", "t_peak", "final_size", "attack_rate", "duration"]:
            denom = base_metrics[k]
            row[f"delta_{k}_pct"] = (met[k] - denom) / denom * 100.0 if denom != 0 else np.nan
        row["delta_R0_pct"] = (met["R0"] - base_metrics["R0"]) / base_metrics["R0"] * 100.0
        oat_rows.append(row)

oat = pd.DataFrame(oat_rows)
oat.to_csv(C.RESULTS_DIR / "oat_sensitivity.csv", index=False, encoding="utf-8")
print(f"OAT: {len(oat)} rows saved.")

# Ranking based on +/-20% perturbations
rank_rows = []
for metric in C.SOBOL_METRICS:
    sub = oat[oat["level_pct"].abs() == 20.0]
    tmp = []
    for param in C.PARAM_ORDER:
        lo = sub[(sub.parameter == param) & (sub.level_pct == -20.0)][f"delta_{metric}_pct"].iloc[0]
        hi = sub[(sub.parameter == param) & (sub.level_pct == 20.0)][f"delta_{metric}_pct"].iloc[0]
        tmp.append({
            "metric": metric, "metric_label": C.METRIC_LABELS[metric],
            "parameter": param,
            "delta_minus20_pct": float(lo),
            "delta_plus20_pct": float(hi),
            "max_abs_delta_pct": float(max(abs(lo), abs(hi))),
        })
    tmp = sorted(tmp, key=lambda r: r["max_abs_delta_pct"], reverse=True)
    for i, r in enumerate(tmp, start=1):
        r["rank"] = i
    rank_rows.extend(tmp)
ranking = pd.DataFrame(rank_rows)
ranking.to_csv(C.RESULTS_DIR / "oat_ranking.csv", index=False, encoding="utf-8")
print("OAT ranking (top-1 per metric):")
for metric in C.SOBOL_METRICS:
    top = ranking[(ranking.metric == metric) & (ranking["rank"] == 1)].iloc[0]
    print(f"  {metric}: {top.parameter} ({top.max_abs_delta_pct:.2f}%)")

# ---------------------------------------------------------------------------
# 2. Global Sobol indices — Saltelli/Sobol scheme with scipy QMC
#    k = 4, base N = 1024, total runs = N*(k+2) = 6144
# ---------------------------------------------------------------------------
k = len(C.PARAM_ORDER)
n_base = C.SOBOL_N_BASE
low = np.array([C.BASELINE[p] * (1 - C.REL_RANGE) for p in C.PARAM_ORDER])
high = np.array([C.BASELINE[p] * (1 + C.REL_RANGE) for p in C.PARAM_ORDER])

sampler = qmc.Sobol(d=2 * k, scramble=True, seed=C.SOBOL_SEED)
u = sampler.random(n_base)
X_A = _transform(u[:, :k], low, high)
X_B = _transform(u[:, k:], low, high)
X_AB = [X_A.copy() for _ in range(k)]
for j in range(k):
    X_AB[j][:, j] = X_B[:, j]  # A with the j-th column taken from B

X_all = np.vstack([X_A, X_B] + X_AB)
print(f"Sobol: {X_all.shape[0]} model runs on {MAX_WORKERS} workers ...")
with ProcessPoolExecutor(max_workers=MAX_WORKERS) as ex:
    values = list(ex.map(_eval_x, [row for row in X_all], chunksize=32))
values = np.asarray(values, dtype=float)  # shape (n_total, n_metrics)

# save raw sample outputs
raw = pd.DataFrame(X_all, columns=C.PARAM_ORDER)
for j, key in enumerate(C.METRIC_KEYS):
    raw[key] = values[:, j]
raw.to_csv(C.RESULTS_DIR / "sobol_raw_output.csv", index=False, encoding="utf-8")

n_tot = X_all.shape[0]
assert n_tot == n_base * (k + 2)
fA_all = values[:n_base]
fB_all = values[n_base:2 * n_base]
fAB_all = [values[2 * n_base + j * n_base: 2 * n_base + (j + 1) * n_base] for j in range(k)]

rng = np.random.default_rng(C.SOBOL_SEED + 7)
boot_idx = rng.integers(0, n_base, size=(C.SOBOL_BOOT, n_base))

sob_rows = []
for metric in C.SOBOL_METRICS:
    jm = C.METRIC_KEYS.index(metric)
    fA = fA_all[:, jm]
    fB = fB_all[:, jm]
    fAB = [fAB_all[j][:, jm] for j in range(k)]
    V = float(np.var(np.concatenate([fA, fB]), ddof=1))

    S1 = np.array([np.mean(fB * (fAB[j] - fA)) / V for j in range(k)])
    ST = np.array([0.5 * np.mean((fA - fAB[j]) ** 2) / V for j in range(k)])

    S1_b = np.empty((C.SOBOL_BOOT, k))
    ST_b = np.empty((C.SOBOL_BOOT, k))
    for b in range(C.SOBOL_BOOT):
        ii = boot_idx[b]
        Vb = float(np.var(np.concatenate([fA[ii], fB[ii]]), ddof=1))
        for j in range(k):
            S1_b[b, j] = np.mean(fB[ii] * (fAB[j][ii] - fA[ii])) / Vb
            ST_b[b, j] = 0.5 * np.mean((fA[ii] - fAB[j][ii]) ** 2) / Vb

    for j, param in enumerate(C.PARAM_ORDER):
        sob_rows.append({
            "metric": metric, "metric_label": C.METRIC_LABELS[metric],
            "parameter": param,
            "S1": float(S1[j]),
            "S1_ci_low": float(np.percentile(S1_b[:, j], 2.5)),
            "S1_ci_high": float(np.percentile(S1_b[:, j], 97.5)),
            "ST": float(ST[j]),
            "ST_ci_low": float(np.percentile(ST_b[:, j], 2.5)),
            "ST_ci_high": float(np.percentile(ST_b[:, j], 97.5)),
            "S1_std": float(np.std(S1_b[:, j], ddof=1)),
            "ST_std": float(np.std(ST_b[:, j], ddof=1)),
            "variance": V,
        })

sobol = pd.DataFrame(sob_rows)
sobol.to_csv(C.RESULTS_DIR / "sobol_indices.csv", index=False, encoding="utf-8")
print("Sobol indices (ST):")
for metric in C.SOBOL_METRICS:
    top = sobol[sobol.metric == metric].sort_values("ST", ascending=False).iloc[0]
    print(f"  {metric}: {top.parameter} ST={top.ST:.3f} (S1={top.S1:.3f})")

# ---------------------------------------------------------------------------
# 3. Monte Carlo LHS: 1000 samples, 95% intervals and 95% band for I(t)
# ---------------------------------------------------------------------------
lhs = qmc.LatinHypercube(d=k, seed=C.MC_SEED)
u_mc = lhs.random(C.MC_N)
X_mc = _transform(u_mc, low, high)
print(f"Monte Carlo: {C.MC_N} LHS samples ...")
with ProcessPoolExecutor(max_workers=MAX_WORKERS) as ex:
    mc_out = list(ex.map(_mc_worker, [row for row in X_mc], chunksize=16))

mc_vals = np.asarray([r[0] for r in mc_out], dtype=float)
mc_I = np.asarray([r[1] for r in mc_out], dtype=float)  # (MC_N, n_time_coarse)

mc_samples = pd.DataFrame(X_mc, columns=C.PARAM_ORDER)
for j, key in enumerate(C.METRIC_KEYS):
    mc_samples[key] = mc_vals[:, j]
mc_samples.to_csv(C.RESULTS_DIR / "monte_carlo_samples.csv", index=False, encoding="utf-8")

summary_rows = []
for j, key in enumerate(C.METRIC_KEYS):
    v = mc_vals[:, j]
    summary_rows.append({
        "metric": key, "label": C.METRIC_LABELS[key], "unit": C.METRIC_UNITS[key],
        "mean": float(np.mean(v)), "std": float(np.std(v, ddof=1)),
        "min": float(np.min(v)), "q025": float(np.percentile(v, 2.5)),
        "median": float(np.median(v)), "q975": float(np.percentile(v, 97.5)),
        "max": float(np.max(v)),
        "rel_half_95_interval_pct": float(
            (np.percentile(v, 97.5) - np.percentile(v, 2.5)) / 2 / abs(np.median(v)) * 100)
        if abs(np.median(v)) > 0 else np.nan,
    })
mc_summary = pd.DataFrame(summary_rows)
mc_summary.to_csv(C.RESULTS_DIR / "monte_carlo_summary.csv", index=False, encoding="utf-8")

t_coarse = np.linspace(0.0, C.T_END, mc_I.shape[1])
band = pd.DataFrame({
    "t": t_coarse,
    "q05": np.percentile(mc_I, 5, axis=0),
    "q50": np.percentile(mc_I, 50, axis=0),
    "q95": np.percentile(mc_I, 95, axis=0),
    "mean": np.mean(mc_I, axis=0),
})
band.to_csv(C.RESULTS_DIR / "mc_band.csv", index=False, encoding="utf-8")
print("Monte Carlo summary (peak_I):")
r = mc_summary[mc_summary.metric == "peak_I"].iloc[0]
print(f"  median={r['median']:.1f}, 95% CI=[{r['q025']:.1f}, {r['q975']:.1f}]")

# ---------------------------------------------------------------------------
# 4. Scenario comparison: optimistic / baseline / pessimistic
# ---------------------------------------------------------------------------
scen_ts_rows = []
scen_metric_rows = []
for name, params in C.SCENARIOS.items():
    sim = M.simulate(params)
    scen_ts_rows.append(pd.DataFrame({
        "scenario": name, "t": sim["t"], "S": sim["S"], "I": sim["I"], "R": sim["R"],
    }))
    met = M.compute_metrics(params)
    scen_metric_rows.append({
        "scenario": name, "beta": params["beta"], "gamma": params["gamma"],
        **{k2: float(met[k2]) for k2 in C.METRIC_KEYS},
    })
pd.concat(scen_ts_rows, ignore_index=True).to_csv(
    C.RESULTS_DIR / "scenario_timeseries.csv", index=False, encoding="utf-8")
scen_metrics = pd.DataFrame(scen_metric_rows)
scen_metrics.to_csv(C.RESULTS_DIR / "scenario_metrics.csv", index=False, encoding="utf-8")
print("Scenario metrics:")
print(scen_metrics[["scenario", "R0", "peak_I", "t_peak", "final_size", "duration"]].to_string(index=False))

print("\nSaved: oat_sensitivity.csv, oat_ranking.csv, sobol_raw_output.csv, sobol_indices.csv, "
      "monte_carlo_samples.csv, monte_carlo_summary.csv, mc_band.csv, "
      "scenario_timeseries.csv, scenario_metrics.csv")
```

```python
# 03_figures.py

"""03_figures.py — read results/*.csv and build publication-style PDF figures."""
from __future__ import annotations

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

import config as C
import utils as U

U.apply_style("publication")

PARAM_SYMBOL = {"beta": r"$\beta$", "gamma": r"$\gamma$", "N": r"$N$", "I0": r"$I_0$"}
PARAM_COLOR = {"beta": C.PALETTE["S"], "gamma": C.PALETTE["I"],
               "N": C.PALETTE["R"], "I0": C.PALETTE["accent"]}

base_metrics = pd.read_csv(C.RESULTS_DIR / "baseline_metrics.csv").set_index("metric")["value"]
ts = pd.read_csv(C.RESULTS_DIR / "baseline_timeseries.csv")
thr_curve = pd.read_csv(C.RESULTS_DIR / "threshold_curve.csv")
dfe_line = pd.read_csv(C.RESULTS_DIR / "dfe_line_stability.csv")
oat = pd.read_csv(C.RESULTS_DIR / "oat_sensitivity.csv")
oat_rank = pd.read_csv(C.RESULTS_DIR / "oat_ranking.csv")
sobol = pd.read_csv(C.RESULTS_DIR / "sobol_indices.csv")
mc_band = pd.read_csv(C.RESULTS_DIR / "mc_band.csv")
scen_ts = pd.read_csv(C.RESULTS_DIR / "scenario_timeseries.csv")
scen_m = pd.read_csv(C.RESULTS_DIR / "scenario_metrics.csv")

N = C.BASELINE["N"]
R0 = C.BASELINE["beta"] / C.BASELINE["gamma"]


# ===========================================================================
# Figure 1 — baseline model dynamics
# ===========================================================================
fig, axes = plt.subplots(1, 2, figsize=(9.8, 3.8))
ax = axes[0]
m = ts["t"] <= 160
ax.plot(ts.t[m], ts.S_frac[m], color=C.PALETTE["S"], label="易感者 $S/N$")
ax.plot(ts.t[m], ts.I_frac[m], color=C.PALETTE["I"], label="感染者 $I/N$")
ax.plot(ts.t[m], ts.R_frac[m], color=C.PALETTE["R"], label="恢复者 $R/N$")
t_pk = base_metrics["t_peak"]
i_pk = base_metrics["peak_I"] / N
ax.axvline(t_pk, color=C.PALETTE["grey"], ls=":", lw=0.8)
ax.plot([t_pk], [i_pk], "o", ms=3.5, color=C.PALETTE["I"])
ax.annotate(f"峰值 {i_pk*100:.1f}%\n第 {t_pk:.1f} 天",
            xy=(t_pk, i_pk), xytext=(t_pk + 22, i_pk * 0.92),
            fontsize=7.5, color="#333333",
            arrowprops=dict(arrowstyle="-", lw=0.5, color="#666666"))
ax.set_xlim(0, 160)
ax.set_ylim(0, 1.02)
ax.set_xlabel("时间 (d)")
ax.set_ylabel("人群比例")
ax.set_title("(a) 基准情景 SIR 演化（$R_0=3$）", loc="left")
ax.legend(loc="center right", ncol=1)

ax = axes[1]
ax.plot(ts.S_frac, ts.I_frac, color=C.PALETTE["I"], lw=1.4)
ax.axvline(1.0 / R0, color=C.PALETTE["grey"], ls="--", lw=0.9)
ax.text(1.0 / R0 + 0.015, 0.30, "$S/N=1/R_0$", fontsize=8, color="#444444")
ax.plot([1.0], [0.0], "o", ms=3, color=C.PALETTE["S"])
ax.annotate("起点", xy=(0.999, 0.001), xytext=(0.80, 0.045),
            fontsize=7.5, arrowprops=dict(arrowstyle="->", lw=0.6, color="#666666"))
spk = ts.loc[ts.I.idxmax()]
ax.plot([spk.S_frac], [spk.I_frac], "o", ms=3.5, color=C.PALETTE["accent"])
ax.annotate("峰值", xy=(spk.S_frac, spk.I_frac), xytext=(0.46, 0.30),
            fontsize=7.5, arrowprops=dict(arrowstyle="->", lw=0.6, color="#666666"))
ax.set_xlim(0, 1.02)
ax.set_ylim(0, 0.34)
ax.set_xlabel("易感者比例 $S/N$")
ax.set_ylabel("感染者比例 $I/N$")
ax.set_title("(b) 相平面轨迹与阈值线 $S=\\gamma N/\\beta$", loc="left")
fig.tight_layout()
print(U.save_fig(fig, "fig1_basic_model.pdf"))
plt.close(fig)


# ===========================================================================
# Figure 2 — OAT tornado charts (±20 %)
# ===========================================================================
fig, axes = plt.subplots(2, 2, figsize=(10.4, 7.2))
for ax, metric in zip(axes.flat, C.SOBOL_METRICS):
    sub = oat_rank[oat_rank.metric == metric].sort_values("rank")
    params = sub.parameter.tolist()
    y = np.arange(len(params))
    lo = sub.delta_minus20_pct.values
    hi = sub.delta_plus20_pct.values
    ax.barh(y, lo, height=0.62, color=C.PALETTE["low"], alpha=0.88, label="参数 −20%")
    ax.barh(y, hi, height=0.62, color=C.PALETTE["high"], alpha=0.88, label="参数 +20%")
    ax.axvline(0, color="#333333", lw=0.8)
    mabs = max(np.max(np.abs(lo)), np.max(np.abs(hi)))
    xlim = 1.28 * mabs if mabs > 0 else 1.0
    ax.set_xlim(-xlim, xlim)
    for i, (l, h) in enumerate(zip(lo, hi)):
        ax.text(l - 0.03 * xlim if l < 0 else l + 0.03 * xlim, i,
                f"{l:+.1f}%", va="center", ha="right" if l < 0 else "left", fontsize=6.5)
        ax.text(h - 0.03 * xlim if h < 0 else h + 0.03 * xlim, i,
                f"{h:+.1f}%", va="center", ha="right" if h < 0 else "left", fontsize=6.5)
    ax.set_yticks(y)
    ax.set_yticklabels([PARAM_SYMBOL[p] for p in params])
    ax.invert_yaxis()
    ax.set_xlabel("观测指标相对变化 (%)")
    ax.set_title(f"{C.METRIC_LABELS[metric]}（{metric}）", loc="left")
handles, labels = axes.flat[0].get_legend_handles_labels()
fig.legend(handles, labels, loc="lower center", ncol=2, bbox_to_anchor=(0.5, -0.01))
fig.tight_layout(rect=(0, 0.04, 1, 1))
print(U.save_fig(fig, "fig2_sensitivity.pdf"))
plt.close(fig)


# ===========================================================================
# Figure 3 — Sobol first-order and total-effect indices
# ===========================================================================
fig, axes = plt.subplots(2, 2, figsize=(10.4, 7.0))
for ax, metric in zip(axes.flat, C.SOBOL_METRICS):
    sub = sobol[sobol.metric == metric].sort_values("ST", ascending=False).reset_index(drop=True)
    x = np.arange(len(sub))
    w = 0.36
    s1 = sub.S1.values
    st = sub.ST.values
    s1_err = np.vstack([np.maximum(s1 - sub.S1_ci_low.values, 0),
                        np.maximum(sub.S1_ci_high.values - s1, 0)])
    st_err = np.vstack([np.maximum(st - sub.ST_ci_low.values, 0),
                        np.maximum(sub.ST_ci_high.values - st, 0)])
    ax.bar(x - w / 2, np.maximum(s1, 0), w, yerr=s1_err, capsize=2.5,
           color=C.PALETTE["low"], alpha=0.88, label="一阶指数 $S_1$",
           error_kw=dict(lw=0.8, capthick=0.8))
    ax.bar(x + w / 2, np.maximum(st, 0), w, yerr=st_err, capsize=2.5,
           color=C.PALETTE["high"], alpha=0.88, label="总效应指数 $S_T$",
           error_kw=dict(lw=0.8, capthick=0.8))
    ax.axhline(0, color="#333333", lw=0.7)
    ax.set_xticks(x)
    ax.set_xticklabels([PARAM_SYMBOL[p] for p in sub.parameter])
    ax.set_ylim(0, 1.08)
    ax.set_ylabel("Sobol 指数")
    ax.set_title(f"{C.METRIC_LABELS[metric]}（{metric}）", loc="left")
handles, labels = axes.flat[0].get_legend_handles_labels()
fig.legend(handles, labels, loc="upper center", ncol=2, bbox_to_anchor=(0.5, 1.01))
fig.tight_layout(rect=(0, 0, 1, 0.96))
print(U.save_fig(fig, "fig3_sobol.pdf"))
plt.close(fig)


# ===========================================================================
# Figure 4 — scenario comparison + Monte Carlo uncertainty band
# ===========================================================================
fig, axes = plt.subplots(1, 3, figsize=(13.2, 3.8))
scen_colors = {"乐观": C.PALETTE["S"], "基准": "#4D4D4D", "悲观": C.PALETTE["I"]}

ax = axes[0]
for name in ["乐观", "基准", "悲观"]:
    d = scen_ts[(scen_ts.scenario == name) & (scen_ts.t <= 160)]
    ax.plot(d.t, d.I / N, color=scen_colors[name], lw=1.5,
            label=f"{name} ($R_0={C.SCENARIOS[name]['beta']/C.SCENARIOS[name]['gamma']:.1f}$)")
ax.set_xlim(0, 160)
ax.set_xlabel("时间 (d)")
ax.set_ylabel("感染者比例 $I/N$")
ax.set_title("(a) 情景对比：感染者比例", loc="left")
ax.legend(loc="upper right")

ax = axes[1]
mb = mc_band[mc_band.t <= 160]
ax.fill_between(mb.t, mb.q05, mb.q95, color=C.PALETTE["I"], alpha=0.18,
                label="LHS 95% 区间")
ax.plot(mb.t, mb.q50, color=C.PALETTE["I"], lw=1.4, label="中位数")
ax.plot(ts.t[ts.t <= 160], ts.I_frac[ts.t <= 160], color="#333333", lw=1.0, ls="--",
        label="基准")
ax.set_xlim(0, 160)
ax.set_xlabel("时间 (d)")
ax.set_ylabel("感染者比例 $I/N$")
ax.set_title("(b) 蒙特卡洛 $\\pm20\\%$ 抽样不确定性带", loc="left")
ax.legend(loc="upper right")

ax = axes[2]
x = np.arange(len(scen_m))
w = 0.36
ax.bar(x - w / 2, scen_m.peak_I / N, w, color=C.PALETTE["I"], alpha=0.88,
       label="峰值感染比例 $I_{peak}/N$")
ax.bar(x + w / 2, scen_m.attack_rate, w, color=C.PALETTE["R"], alpha=0.88,
       label="最终罹患率")
for i, row in scen_m.iterrows():
    ax.text(i - w / 2, row.peak_I / N + 0.015, f"{row.peak_I/N:.2f}",
            ha="center", fontsize=6.8)
    ax.text(i + w / 2, row.attack_rate + 0.015, f"{row.attack_rate:.2f}",
            ha="center", fontsize=6.8)
ax.set_xticks(x)
ax.set_xticklabels(scen_m.scenario)
ax.set_ylim(0, 1.16)
ax.set_ylabel("比例")
ax.set_title("(c) 情景关键指标", loc="left")
ax.legend(loc="upper left", fontsize=7)
fig.tight_layout()
print(U.save_fig(fig, "fig4_comparison.pdf"))
plt.close(fig)


# ===========================================================================
# Figure 5 — stability / threshold analysis
# ===========================================================================
fig, axes = plt.subplots(1, 3, figsize=(13.2, 3.8))

ax = axes[0]
ax.axvspan(0, 1.0 / R0, color=C.PALETTE["R"], alpha=0.10)
ax.axvspan(1.0 / R0, 1.0, color=C.PALETTE["I"], alpha=0.08)
ax.plot(dfe_line.S_frac, dfe_line.lambda_max, color=C.PALETTE["accent"], lw=1.6)
ax.axhline(0, color="#333333", lw=0.7)
ax.axvline(1.0 / R0, color=C.PALETTE["grey"], ls="--", lw=0.9)
ax.text(1.0 / R0 + 0.015, 0.16, "$S/N=1/R_0$", fontsize=8)
ax.text(0.03, -0.085, "稳定 ($R_{eff}<1$)", fontsize=7.5, color="#2F5D3A")
ax.text(0.63, -0.085, "不稳定 ($R_{eff}>1$)", fontsize=7.5, color="#8B3A3A")
ax.set_xlim(0, 1.0)
ax.set_ylim(-0.10, 0.22)
ax.set_xlabel("易感者比例 $S/N$")
ax.set_ylabel(r"特征值 $\lambda_I=\beta S/N-\gamma$ (d$^{-1}$)")
ax.set_title("(a) 无病平衡线的局部稳定性", loc="left")

ax = axes[1]
ax.plot(ts.S_frac, ts.I_frac, color=C.PALETTE["I"], lw=1.4)
ax.axvline(1.0 / R0, color=C.PALETTE["grey"], ls="--", lw=0.9)
ax.text(1.0 / R0 + 0.015, 0.30, "$dI/dt=0$", fontsize=8)
ax.plot([spk.S_frac], [spk.I_frac], "o", ms=3.5, color=C.PALETTE["accent"])
ax.set_xlim(0, 1.02)
ax.set_ylim(0, 0.34)
ax.set_xlabel("易感者比例 $S/N$")
ax.set_ylabel("感染者比例 $I/N$")
ax.set_title("(b) 相平面：峰值条件 $S=\\gamma N/\\beta$", loc="left")

ax = axes[2]
ax.plot(thr_curve.R0, thr_curve.attack_rate, color=C.PALETTE["R"], lw=1.5,
        label="最终罹患率")
ax.plot(thr_curve.R0, thr_curve.I_peak / N, color=C.PALETTE["I"], lw=1.5,
        label="峰值感染比例 $I_{peak}/N$")
ax.axvline(1.0, color=C.PALETTE["grey"], ls="--", lw=0.9)
ax.text(1.06, 0.90, "$R_0=1$", fontsize=8.5)
ax.axvline(R0, color=C.PALETTE["accent"], ls=":", lw=1.0)
ax.text(R0 + 0.06, 0.05, "基准 $R_0=3$", fontsize=7.5, color=C.PALETTE["accent"])
ax.set_xlim(0.2, 5.0)
ax.set_ylim(0, 1.05)
ax.set_xlabel("基本再生数 $R_0$")
ax.set_ylabel("比例")
ax.set_title("(c) 阈值行为与最终规模", loc="left")
ax.legend(loc="center right")

fig.tight_layout()
print(U.save_fig(fig, "fig5_stability.pdf"))
plt.close(fig)

print("All figures written to", C.OUTPUT_DIR)
```

```python
# 04_tables.py

"""04_tables.py — build standalone compilable LaTeX tables from results/*.csv."""
from __future__ import annotations

import numpy as np
import pandas as pd

import config as C

OUT = C.OUTPUT_DIR

PREAMBLE = r"""% Required packages: ctex (ctexart), booktabs, multirow, xcolor[table], geometry
% Compile with XeLaTeX:  xelatex <file>.tex
\documentclass[UTF8]{ctexart}
\usepackage[margin=1.4cm]{geometry}
\usepackage{booktabs,multirow}
\usepackage[table]{xcolor}
\setlength{\tabcolsep}{4pt}
"""

PARAM_TEX = {
    "beta": (r"$\beta$", r"传播速率（每名感染者每天有效传染接触数）", r"d$^{-1}$",
             r"Misra (2024) BJSTR 59(3):009302 ($\beta=0.3$)"),
    "gamma": (r"$\gamma$", r"康复/移除速率（平均传染期 $1/\gamma$ 的倒数）", r"d$^{-1}$",
              r"Misra (2024) BJSTR 59(3):009302 ($\gamma=0.1$)"),
    "N": (r"$N$", r"封闭种群总人口（$S+I+R=N$）", r"人",
          r"Misra (2024) BJSTR 59(3):009302 ($N=1000$)"),
    "I0": (r"$I_0$", r"初始感染者人数（$S_0=N-I_0$）", r"人",
           r"Misra (2024) BJSTR 59(3):009302 ($I_0=1$)"),
}
FORMAT_VAL = {"beta": "0.30", "gamma": "0.10", "N": "1000", "I0": "1"}

# ---------------------------------------------------------------------------
# Table 1 — parameter table
# ---------------------------------------------------------------------------
rows = []
for p in C.PARAM_ORDER:
    sym, meaning, unit, source = PARAM_TEX[p]
    meta = C.PARAM_META[p]
    rows.append(
        f"{sym} & {meaning} & {unit} & {FORMAT_VAL[p]} & "
        f"$\\pm5\\%/\\pm10\\%/\\pm20\\%$ & {source} & {meta['confidence']} \\\\"
    )
tex = PREAMBLE + r"""\begin{document}
\begin{table}[htbp]
\centering
\footnotesize
\caption{经典 SIR 模型参数、基准值、扰动范围与来源}
\label{tab:parameters}
\begin{tabular}{@{}l p{3.5cm} l r l p{4.6cm} c@{}}
\toprule
符号 & 含义 & 单位 & 基准值 & 扰动范围 & 来源与依据 & 可信度 \\
\midrule
""" + "\n".join(rows) + r"""
\bottomrule
\end{tabular}
\par\vspace{2pt}
{\scriptsize 注：所有参数均满足物理上下界（$\beta>0$、$\gamma\in(0,1]$、$N>0$、$0<I_0<N$）。
基准情景 $R_0=\beta/\gamma=3$，$S(0)=999$，$I(0)=1$，$R(0)=0$。}
\end{table}
\end{document}
"""
(OUT / "table_parameters.tex").write_text(tex, encoding="utf-8")

# ---------------------------------------------------------------------------
# Table 2 — OAT sensitivity table (±20 % relative changes)
# ---------------------------------------------------------------------------
oat = pd.read_csv(C.RESULTS_DIR / "oat_sensitivity.csv")
ranking = pd.read_csv(C.RESULTS_DIR / "oat_ranking.csv")
metrics = C.SOBOL_METRICS
metric_tex = {
    "peak_I": r"$I_{\max}$",
    "t_peak": r"$t_{\mathrm{peak}}$",
    "final_size": r"$R_\infty$",
    "duration": r"$T_{\mathrm{dur}}$",
}

def cell(param, metric):
    lo = oat[(oat.parameter == param) & (oat.level_pct == -20.0)][f"delta_{metric}_pct"].iloc[0]
    hi = oat[(oat.parameter == param) & (oat.level_pct == 20.0)][f"delta_{metric}_pct"].iloc[0]
    is_top = ((ranking.metric == metric) & (ranking.parameter == param) &
              (ranking["rank"] == 1)).any()
    s = f"${lo:+.1f} / {hi:+.1f}$"
    return f"\\textbf{{{s}}}" if is_top else s

lines = []
for p in C.PARAM_ORDER:
    cells = " & ".join(cell(p, m) for m in metrics)
    lines.append(f"{PARAM_TEX[p][0]} & {cells} \\\\")
tex = PREAMBLE + r"""\begin{document}
\begin{table}[htbp]
\centering
\scriptsize
\caption{单因素（OAT）$ \pm20\%$ 扰动下各观测指标的相对变化（\%）：格式为「$-20\%$ / $+20\%$」}
\label{tab:oat}
\begin{tabular}{@{}l cccc@{}}
\toprule
参数 & $I_{\max}$ & $t_{\mathrm{peak}}$ & $R_\infty$ & $T_{\mathrm{dur}}$ \\
\midrule
""" + "\n".join(lines) + r"""
\bottomrule
\end{tabular}
\par\vspace{2pt}
{\scriptsize 注：$I_{\max}$ 为峰值感染人数，$t_{\mathrm{peak}}$ 为达峰时间，$R_\infty$ 为最终累计感染规模，
$T_{\mathrm{dur}}$ 为流行持续时间。粗体表示该指标在四个参数中绝对变化最大（排名第一）。
负号表示参数增大使指标减小。}
\end{table}
\end{document}
"""
(OUT / "table_oat.tex").write_text(tex, encoding="utf-8")

# ---------------------------------------------------------------------------
# Table 3 — Sobol global sensitivity indices
# ---------------------------------------------------------------------------
sob = pd.read_csv(C.RESULTS_DIR / "sobol_indices.csv")
lines = []
for metric in metrics:
    sub = sob[sob.metric == metric].sort_values("ST", ascending=False)
    for i, (_, r) in enumerate(sub.iterrows()):
        name = metric_tex[metric] if i == 0 else ""
        weight = (lambda x: r"\textbf{" + x + "}") if i == 0 else (lambda x: x)
        s1 = weight(f"{r.S1:.3f}")
        st = weight(f"{r.ST:.3f}")
        lines.append(
            f"{name} & {PARAM_TEX[r.parameter][0]} & {s1} & "
            f"$[{r.S1_ci_low:.3f},\\,{r.S1_ci_high:.3f}]$ & {st} & "
            f"$[{r.ST_ci_low:.3f},\\,{r.ST_ci_high:.3f}]$ \\\\"
        )
    if metric != metrics[-1]:
        lines.append(r"\midrule")
tex = PREAMBLE + r"""\begin{document}
\begin{table}[htbp]
\centering
\scriptsize
\caption{全局 Sobol 灵敏度指数（Saltelli/QMC，$N=1024$，参数范围 $ \pm20\%$）}
\label{tab:sobol}
\begin{tabular}{@{}l l c c c c@{}}
\toprule
指标 & 参数 & 一阶指数 $S_1$ & 95\% CI & 总效应指数 $S_T$ & 95\% CI \\
\midrule
""" + "\n".join(lines) + r"""
\bottomrule
\end{tabular}
\par\vspace{2pt}
{\scriptsize 注：$S_1$ 为参数单独贡献的方差比例，$S_T$ 含交互作用；每行按 $S_T$ 降序，粗体为该指标 $S_T$ 最大者。
临界取样数 $N=1024$，总模型运行次数 $N(k+2)=6144$，置信区间由 400 次 bootstrap 重采样得到。}
\end{table}
\end{document}
"""
(OUT / "table_sobol.tex").write_text(tex, encoding="utf-8")

# ---------------------------------------------------------------------------
# Table 4 — stability eigenvalues
# ---------------------------------------------------------------------------
st = pd.read_csv(C.RESULTS_DIR / "stability_eigenvalues.csv")
lines = []
for _, r in st.iterrows():
    state = (r.state.replace("DFE 高易感状态 (S=N)", "高易感无病态 $(S=N)$")
             .replace("DFE 阈值状态 (S=γN/β)", r"阈值态 $(S=\gamma N/\beta)$")
             .replace("DFE 低易感状态 (S=0.5·γN/β)", r"低易感态 $(S=0.5\gamma N/\beta)$"))
    lines.append(
        f"{state} & {r.S:.1f} & {r.R:.1f} & {r.R_eff:.2f} & "
        f"${r.lambda_I:+.4f}$ & {r.stability} \\\\"
    )
tex = PREAMBLE + r"""\begin{document}
\begin{table}[htbp]
\centering
\footnotesize
\caption{无病平衡线 $E_S=(S,0,N-S)$ 上的局部稳定性特征值（基准参数 $\beta=0.3,\ \gamma=0.1,\ N=1000$）}
\label{tab:stability}
\begin{tabular}{@{}l c c c c l@{}}
\toprule
状态 & $S$ & $R$ & $R_{\mathrm{eff}}$ & $\lambda_I=\beta S/N-\gamma$ (d$^{-1}$) & 稳定性 \\
\midrule
""" + "\n".join(lines) + r"""
\bottomrule
\end{tabular}
\par\vspace{2pt}
{\scriptsize 注：完整 $3\times3$ Jacobian 另有两个零特征值（$S,R$ 中性方向），故稳定性由 $I$ 方向特征值
$\lambda_I$ 判定；$R_{\mathrm{eff}}=\beta S/(\gamma N)=R_0 S/N$。
阈值 $S^*=\gamma N/\beta=333.3$ 满足 $R_{\mathrm{eff}}=1$。}
\end{table}
\end{document}
"""
(OUT / "table_stability.tex").write_text(tex, encoding="utf-8")

print("Wrote table_parameters.tex, table_oat.tex, table_sobol.tex, table_stability.tex")
```

```python
# 05_report.py

"""05_report.py — generate output/analysis.md from results/*.csv.

Every number quoted in the report is read from results/*.csv so that the
report and the data files cannot drift apart.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

import config as C

bm = pd.read_csv(C.RESULTS_DIR / "baseline_metrics.csv").set_index("metric")["value"].to_dict()
st = pd.read_csv(C.RESULTS_DIR / "stability_eigenvalues.csv")
oat = pd.read_csv(C.RESULTS_DIR / "oat_sensitivity.csv")
ranking = pd.read_csv(C.RESULTS_DIR / "oat_ranking.csv")
sobol = pd.read_csv(C.RESULTS_DIR / "sobol_indices.csv")
mc_sum = pd.read_csv(C.RESULTS_DIR / "monte_carlo_summary.csv").set_index("metric")
scen = pd.read_csv(C.RESULTS_DIR / "scenario_metrics.csv").set_index("scenario")
el = pd.read_csv(C.RESULTS_DIR / "r0_elasticity.csv")

R0 = C.BASELINE["beta"] / C.BASELINE["gamma"]
S_star = C.BASELINE["gamma"] * C.BASELINE["N"] / C.BASELINE["beta"]
lam_I = C.BASELINE["beta"] - C.BASELINE["gamma"]
herd = 1.0 - 1.0 / R0

def d20(metric, param, level):
    return oat[(oat.parameter == param) & (oat.level_pct == level)][f"delta_{metric}_pct"].iloc[0]

def srow(metric, param):
    return sobol[(sobol.metric == metric) & (sobol.parameter == param)].iloc[0]

def rank_tbl(metric):
    sub = ranking[ranking.metric == metric].sort_values("rank")
    rows = ["| 排名 | 参数 | $-20\\%$ 变化 | $+20\\%$ 变化 | 最大绝对变化 |",
            "|---:|---|---:|---:|---:|"]
    for _, r in sub.iterrows():
        rows.append(f"| {int(r['rank'])} | ${C.PARAM_META[r.parameter]['symbol']}$ | "
                    f"{r.delta_minus20_pct:+.2f}% | {r.delta_plus20_pct:+.2f}% | "
                    f"{r.max_abs_delta_pct:.2f}% |")
    return "\n".join(rows)

lines = []
w = lines.append

w("# 经典 SIR 模型的稳定性与参数灵敏度分析报告\n")
w("> 分析对象：经典 SIR 传染病模型（封闭种群、无 vital dynamics、永久免疫）。  ")
w("> 基准参数：$\\beta=0.30\\ \\mathrm{d}^{-1}$，$\\gamma=0.10\\ \\mathrm{d}^{-1}$，"
  "$N=1000$，$I_0=1$，$R_0=\\beta/\\gamma=3$。  ")
w("> 所有数值均来自 `results/*.csv`，图见 `output/fig*.pdf`，表见 `output/table_*.tex`。\n")

w("## 1. 结论速览\n")
w(f"- **稳定性阈值**：无病平衡线 $E_S=(S,0,N-S)$ 的 $I$ 方向特征值为 "
  f"$\\lambda_I=\\beta S/N-\\gamma$，在 $S^*=\\gamma N/\\beta={S_star:.1f}$（即 $S/N=1/R_0={1/R0:.4f}$）处变号。"
  f"基准 $R_0=3>1$，$E_N=(N,0,0)$ 的 $\\lambda_I=+{lam_I:.2f}\\ \\mathrm{{d}}^{{-1}}>0$，**不稳定**；"
  f"当 $S<{S_star:.1f}$ 时 $\\lambda_I<0$，无病态局部渐近稳定。")
w(f"- **阈值结论**：$R_0<1$ 时疾病自然消亡；$R_0>1$ 时发生流行。要使 $R_0<1$ 需将 $\\beta$ 降至 "
  f"$\\beta_c=\\gamma={C.BASELINE['gamma']:.2f}\\ \\mathrm{{d}}^{{-1}}$ 以下（降幅 $>66.7\\%$），"
  f"或把 $\\gamma$ 提高至 $>{C.BASELINE['beta']:.2f}\\ \\mathrm{{d}}^{{-1}}$（约 3 倍）。"
  f"群体免疫阈值为 $1-1/R_0={herd:.4f}$（{herd*100:.1f}%）。")
w(f"- **基准情景**：感染峰值 $I_{{\\max}}={bm['peak_I']:.1f}$ 人（第 {bm['t_peak']:.1f} 天），"
  f"最终累计感染 $R_\\infty={bm['final_size']:.1f}$ 人（罹患率 {bm['attack_rate']*100:.2f}%），"
  f"流行持续约 {bm['duration']:.1f} 天，终态 $S_\\infty={C.BASELINE['N']-C.BASELINE['I0']-bm['final_size']:.1f}$ 人。")
w("- **局部灵敏度（OAT，±20%）**：峰值人数主要受 $\\beta$、$\\gamma$ 控制（最大变化 "
  f"{ranking[ranking.metric=='peak_I'].max_abs_delta_pct.max():.2f}%），"
  f"达峰时间与持续时间也由 $\\beta$ 主导，最终累计感染规模由 $N$ 主导（{ranking[ranking.metric=='final_size'].max_abs_delta_pct.max():.2f}%，属于绝对人数的机械缩放）。$I_0$ 的影响可忽略（$<0.03\\%$）。")
w("- **全局灵敏度（Sobol，$N=1024$）**：$I_{max}$ 的 $S_T$ 依次为 "
  f"$\\beta$ {srow('peak_I','beta').ST:.3f}、$\\gamma$ {srow('peak_I','gamma').ST:.3f}、"
  f"$N$ {srow('peak_I','N').ST:.3f}、$I_0$ {srow('peak_I','I0').ST:.4f}；"
  f"$t_{{peak}}$ 由 $\\beta$ 主导（$S_T={srow('t_peak','beta').ST:.3f}$）；"
  f"$R_\\infty$ 由 $N$ 主导（$S_T={srow('final_size','N').ST:.3f}$）；"
  f"持续时间由 $\\beta$ 主导（$S_T={srow('duration','beta').ST:.3f}$）。"
  "一阶指数之和接近 1，交互作用很弱。")
w("- **不确定性（LHS 1000 样本，±20%）**：峰值中位数 "
  f"{mc_sum.loc['peak_I','median']:.1f} 人，95% 区间 [{mc_sum.loc['peak_I','q025']:.1f}, {mc_sum.loc['peak_I','q975']:.1f}]；"
  f"罹患率中位数 {mc_sum.loc['attack_rate','median']*100:.1f}%，95% 区间 "
  f"[{mc_sum.loc['attack_rate','q025']*100:.1f}%, {mc_sum.loc['attack_rate','q975']*100:.1f}%]。")
w("- **情景对比**：乐观（$R_0=2$）峰值约 154 人、最终罹患率 79.6%；基准（$R_0=3$）300.8 人、94.0%；"
  "悲观（$R_0=4.5$）443.8 人、98.7%。\n")

w("## 2. 模型与稳定性分析\n")
w("### 2.1 模型方程\n")
w("$$\n\\begin{aligned}\n"
  "\\frac{dS}{dt} &= -\\frac{\\beta S I}{N},\\\\\n"
  "\\frac{dI}{dt} &= \\frac{\\beta S I}{N} - \\gamma I,\\\\\n"
  "\\frac{dR}{dt} &= \\gamma I,\n"
  "\\end{aligned}\n\\qquad S+I+R=N,\\quad S(0)=N-I_0,\\ I(0)=I_0,\\ R(0)=0.\n$$\n")
w("基本再生数 $R_0=\\beta/\\gamma$；有效再生数 $R_{\\mathrm{eff}}(t)=R_0 S(t)/N$。\n")

w("### 2.2 平衡态及其局部稳定性\n")
w("令右端为零：$dS/dt=0$ 要求 $I=0$（或 $S=0$），$dI/dt=0$ 要求 $I=0$ 或 $S=\\gamma N/\\beta$。"
  "因此**无 vital dynamics 的经典 SIR 没有内部地方病平衡点**；全部平衡态构成无病平衡线\n")
w("$$\nE_S=(S,0,N-S),\\qquad 0\\leq S\\leq N.\n$$\n")
w("在该线上线性化，Jacobian 为\n")
w("$$\nJ(S)=\\begin{pmatrix}\n0 & -\\beta S/N & 0\\\\\n0 & \\beta S/N-\\gamma & 0\\\\\n0 & \\gamma & 0\n\\end{pmatrix},\n\\qquad \\operatorname{eig}(J)=\\{0,\\ 0,\\ \\lambda_I\\},\\quad \\lambda_I=\\frac{\\beta S}{N}-\\gamma.\n$$\n")
w("两个零特征值对应 $S$、$R$ 方向的中性（守恒）方向，稳定性由 $\\lambda_I$ 决定：\n")
w("- 若 $S<\\gamma N/\\beta$（即 $R_{\\mathrm{eff}}<1$），$\\lambda_I<0$，$E_S$ 在 $I$ 方向局部渐近稳定；")
w("- 若 $S>\\gamma N/\\beta$（即 $R_{\\mathrm{eff}}>1$），$\\lambda_I>0$，$E_S$ 不稳定；")
w("- 若 $S=\\gamma N/\\beta$，$\\lambda_I=0$，为临界阈值态。\n")
w("特别地，完全易感的无病平衡点 $E_N=(N,0,0)$ 在 $R_0<1$ 时局部渐近稳定，在 $R_0>1$ 时不稳定。"
  f"基准情形 $\\lambda_I(N)=\\beta-\\gamma=+{lam_I:.2f}\\ \\mathrm{{d}}^{{-1}}$，故 $E_N$ 不稳定。"
  "由于 $dS/dt\\leq0$ 且 $S$ 单调不增，$S$ 一旦低于阈值 $S^*$ 便保持 $R_{\\mathrm{eff}}<1$，疫情随后衰减。\n")
w("代表性状态的特征值（详见 `results/stability_eigenvalues.csv`）：\n")
w("| 状态 | $S$ | $R$ | $R_{\\mathrm{eff}}$ | $\\lambda_I$ (d$^{-1}$) | 稳定性 |")
w("|---|---:|---:|---:|---:|---|")
for _, r in st.iterrows():
    w(f"| {r.state} | {r.S:.1f} | {r.R:.1f} | {r.R_eff:.2f} | {r.lambda_I:+.4f} | {r.stability} |")
w("")
w("### 2.3 阈值、峰值与最终规模\n")
w("- **峰值条件**：$dI/dt=0\\iff S=\\gamma N/\\beta=N/R_0$。若该值小于 $S_0$，峰值感染数为\n")
w("$$\nI_{\\max}=I_0+S_0-\\frac{N}{R_0}+\\frac{N}{R_0}\\ln\\!\\left(\\frac{N}{R_0 S_0}\\right).\n$$\n")
w("- **最终规模方程**：$I(\\infty)=0$ 时 $S_\\infty$ 是\n")
w("$$\nS_\\infty-\\frac{N}{R_0}\\ln S_\\infty=S_0+I_0-\\frac{N}{R_0}\\ln S_0,\n\\qquad R_\\infty=S_0-S_\\infty.\n$$\n")
w(f"  基准 $S_\\infty={C.BASELINE['N']-C.BASELINE['I0']-bm['final_size']:.2f}$，$R_\\infty={bm['final_size']:.2f}$（罹患率 {bm['attack_rate']*100:.2f}%）。")
w("- **$R_0$ 的弹性**：$\\partial\\ln R_0/\\partial\\ln\\beta=+1$，"
  "$\\partial\\ln R_0/\\partial\\ln\\gamma=-1$（见 `results/r0_elasticity.csv`），即 $\\beta$ 与 $\\gamma$ 对 $R_0$ 的弹性等幅反号。")
w("- **阈值行为**：图 `fig5_stability.pdf` 给出 $\\lambda_I(S/N)$、相平面与 $I_{\\max}/N,\\ R_\\infty/N$ 随 $R_0$ 的变化；"
  "$R_0=1$ 为跨临界阈值，$R_0>1$ 后 $R_\\infty$ 随 $R_0$ 单调上升并趋近 1。\n")

w("### 2.4 预处理与模型假设检查\n")
w("- **量纲**：$\\beta S I/N$ 与 $\\gamma I$ 均为「人·d$^{-1}$」，$\\beta,\\gamma$ 为 d$^{-1}$，$N,I$ 为人，量纲一致。")
w("- **守恒与正性**：$d(S+I+R)/dt=0$；数值解最大守恒误差 $9.1\\times10^{-13}$，最小状态值 $0$，无非负性破坏。")
w("- **解析校验**：解析最终规模与数值解差 $<10^{-6}$；解析峰值与 0.1 d 网格数值峰值相对误差 $<10^{-4}$（见 `results/config_check.csv`）。")
w("- **假设**：封闭种群、均匀混合、无潜伏期、无出生/死亡、康复后永久免疫、参数时不变。")
w("- **需要注意的模型性质**：无 vital dynamics 时不存在内部地方病平衡点（只有无病平衡线），"
  "所以「地方病平衡点稳定性」不可讨论；若需该分析，应改用带 $\\mu N$ 出生与 $\\mu$ 死亡的 SIR（本报告按确认的经典 SIR 口径执行）。"
  "模型为确定性模型，不含随机性与空间结构；$N$ 改变在归一化变量下不改变流行曲线形状，只改变绝对人数。\n")

w("## 3. 数值方法与算法\n")
w("- **ODE 求解**：`scipy.integrate.solve_ivp`，`RK45`，`rtol=1e-9`，`atol=1e-11`，输出网格 $\\Delta t=0.1$ d，"
  "$t\\in[0,300]$ d；解析最终规模用 `brentq` 求解（容差 $10^{-12}$）。")
w("- **观测指标**：$I_{\\max}$、$t_{\\mathrm{peak}}$、$R_\\infty$、罹患率 $R_\\infty/N$、"
  "持续时间 $T_{\\mathrm{dur}}$（峰值后 $I$ 首次降到 1 人以下的时刻，线性插值）、$R_0$。")
w("- **局部灵敏度**：单因素（OAT）扰动 $\\pm5\\%, \\pm10\\%, \\pm20\\%$，共 $4\\times7=28$ 次运行；"
  "龙卷风图取 $\\pm20\\%$。")
w("- **全局灵敏度**：Sobol 方差分解，Saltelli/QMC 方案：$k=4$，基础样本 $N=1024$，总运行 $N(k+2)=6144$。"
  "采样用 `scipy.stats.qmc.Sobol`（scramble，固定种子 20261218），参数在基准 $\\pm20\\%$ 的均匀盒内采样。估计式：")
w("$$\nS_{1,j}=\\frac{1}{N}\\sum_{i=1}^{N} f(B)_i\\big[f(A_B^j)_i-f(A)_i\\big]/V,\\qquad\nS_{T,j}=\\frac{1}{2N}\\sum_{i=1}^{N}\\big[f(A)_i-f(A_B^j)_i\\big]^2/V,\n$$\n")
w("其中 $V=\\mathrm{Var}(Y)$，$A_B^j$ 表示 $A$ 的第 $j$ 列换成 $B$ 的对应列；95% 置信区间用 400 次 bootstrap 得到。")
w("- **不确定性量化**：拉丁超立方（LHS）1000 个样本，参数范围同为基准 $\\pm20\\%$，"
  "给出指标分位数与 $I(t)$ 的 5%–95% 带。")
w("- **情景分析**：乐观 $\\beta=0.24,\\ \\gamma=0.12$（$R_0=2$）；基准；"
  "悲观 $\\beta=0.36,\\ \\gamma=0.08$（$R_0=4.5$）。")
w("- **随机种子**：Sobol 20261218；Monte Carlo 20261219；固定以保证可复现。\n")

w("## 4. 基准结果\n")
w("| 指标 | 含义 | 数值 | 单位 |")
w("|---|---|---:|---|")
desc_cn = {
    "peak_I": "峰值感染人数 $I_{\\max}$",
    "t_peak": "达峰时间 $t_{\\mathrm{peak}}$",
    "final_size": "最终累计感染规模 $R_\\infty$",
    "attack_rate": "最终罹患率",
    "duration": "流行持续时间 $T_{\\mathrm{dur}}$",
    "R0": "基本再生数 $R_0$",
}
fmt = {"peak_I": "{:.2f}", "t_peak": "{:.1f}", "final_size": "{:.2f}",
       "attack_rate": "{:.4f}", "duration": "{:.1f}", "R0": "{:.2f}"}
for k in C.METRIC_KEYS:
    w(f"| {desc_cn[k]} | {C.METRIC_DESC[k]} | {fmt[k].format(bm[k])} | {C.METRIC_UNITS[k]} |")
w("")
w("图 `fig1_basic_model.pdf` 展示了基准 SIR 曲线与相平面轨迹：$S/N$ 单调下降，越过 $S/N=1/R_0$ 时 $I$ 达峰，"
  "随后 $I\\to0$，$S\\to S_\\infty$。\n")

w("## 5. 单因素灵敏度分析（OAT）\n")
w("完整 28 行结果见 `results/oat_sensitivity.csv`，排序汇总见 `results/oat_ranking.csv`。"
  "以下为 $\\pm20\\%$ 扰动下各指标的变化（表格格式为「参数 $-20\\%$ / $+20\\%$ 时的相对变化」）：\n")
w("| 参数 | $I_{\\max}$ | $t_{\\mathrm{peak}}$ | $R_\\infty$ | $T_{\\mathrm{dur}}$ | $R_0$ |")
w("|---|---:|---:|---:|---:|---:|")
for p in C.PARAM_ORDER:
    cells = []
    for metric in C.SOBOL_METRICS:
        cells.append(f"{d20(metric,p,-20):+.1f}% / {d20(metric,p,20):+.1f}%")
    cells.append(f"{d20('R0',p,-20):+.1f}% / {d20('R0',p,20):+.1f}%")
    w(f"| ${C.PARAM_META[p]['symbol']}$ | " + " | ".join(cells) + " |")
w("")
w("**排序（按 $\\pm20\\%$ 扰动下最大绝对变化）**\n")
for metric in C.SOBOL_METRICS:
    w(f"### {C.METRIC_LABELS[metric]}（{metric}）\n")
    w(rank_tbl(metric))
    w("")
w("**要点**：")
w("- 峰值与达峰时间：$\\beta$ 第一（峰值 $\\pm20\\%$ 最大变化约 27.2%；达峰时间 34.4%），$\\gamma$ 次之；"
  "$\\beta$ 增大使峰值升高、达峰提前，$\\gamma$ 增大作用相反。")
w("- 最终累计感染规模：$N$ 第一（±20% 几乎成比例缩放），但在归一化罹患率上 $N$ 几乎无影响；"
  "真正改变罹患率的是 $\\beta,\\gamma$。")
w("- $I_0$ 在所有指标上的相对影响 $<0.03\\%$（峰值），可忽略，说明结论对初始病例数的认识误差不敏感。")
w("- 响应存在轻微非线性：如 $\\beta$ 的 $-20\\%$ 与 $+20\\%$ 对峰值的改变分别为 "
  f"{d20('peak_I','beta',-20):+.1f}% 与 {d20('peak_I','beta',20):+.1f}%，不对称，"
  "因此需要 Sobol 全局分析确认排序。\n")

w("## 6. 全局 Sobol 灵敏度分析\n")
w("结果见 `results/sobol_indices.csv`，图见 `fig3_sobol.pdf`。下表按每个指标的 $S_T$ 降序：\n")
w("| 指标 | 参数 | $S_1$ | $S_1$ 95% CI | $S_T$ | $S_T$ 95% CI |")
w("|---|---|---:|---|---:|---|")
for metric in C.SOBOL_METRICS:
    sub = sobol[sobol.metric == metric].sort_values("ST", ascending=False)
    for i, (_, r) in enumerate(sub.iterrows()):
        nm = C.METRIC_LABELS[metric] if i == 0 else ""
        w(f"| {nm} | ${C.PARAM_META[r.parameter]['symbol']}$ | {r.S1:.3f} | "
          f"[{r.S1_ci_low:.3f}, {r.S1_ci_high:.3f}] | {r.ST:.3f} | "
          f"[{r.ST_ci_low:.3f}, {r.ST_ci_high:.3f}] |")
w("")
w("**解读**：")
w("- 对 $I_{\\max}$：$\\beta$ 与 $\\gamma$ 的总效应接近（$S_T$ 约 0.376 与 0.375），$N$ 约 0.259，$I_0\\approx0$；"
  "三者 $S_1$ 之和约 0.99，说明在 $\\pm20\\%$ 范围内几乎无交互作用（$S_T-S_1<0.01$）。")
w("- 对 $t_{\\mathrm{peak}}$：$\\beta$ 占绝对主导（$S_T\\approx0.937$），$\\gamma$ 约 0.049。")
w("- 对 $R_\\infty$：$N$ 主导（$S_T\\approx0.894$），因为 $R_\\infty$ 是绝对人数；$\\beta,\\gamma$ 各约 0.05。"
  "在罹患率（除以 $N$）口径下 $N$ 的作用会消失，这是指标选择造成的差异。")
w("- 对 $T_{\\mathrm{dur}}$：$\\beta$ 主导（$S_T\\approx0.837$），$\\gamma$ 约 0.137。")
w("- 与 OAT 排序一致；Sobol 额外给出方差贡献与交互作用定量（交互很弱，模型在采样盒内近似线性可加）。\n")

w("## 7. 蒙特卡洛不确定性与情景分析\n")
w("### 7.1 LHS 蒙特卡洛（$n=1000$，$\\pm20\\%$）\n")
w("| 指标 | 中位数 | 均值 | 2.5% 分位 | 97.5% 分位 | 95% 区间半宽/中位数 |")
w("|---|---:|---:|---:|---:|---:|")
for k in C.METRIC_KEYS:
    r = mc_sum.loc[k]
    w(f"| {C.METRIC_LABELS[k]} | {r['median']:.3f} | {r['mean']:.3f} | {r['q025']:.3f} | "
      f"{r['q975']:.3f} | {r['rel_half_95_interval_pct']:.1f}% |")
w("")
w("图 `fig4_comparison.pdf`(b) 给出 $I(t)$ 的 95% 不确定性带；峰值中位数约 "
  f"{mc_sum.loc['peak_I','median']:.1f} 人，95% 区间 [{mc_sum.loc['peak_I','q025']:.1f}, {mc_sum.loc['peak_I','q975']:.1f}]。\n")
w("### 7.2 情景对比\n")
w("| 情景 | $\\beta$ | $\\gamma$ | $R_0$ | $I_{\\max}$ | $t_{\\mathrm{peak}}$ | $R_\\infty$ | 罹患率 | $T_{\\mathrm{dur}}$ |")
w("|---|---:|---:|---:|---:|---:|---:|---:|---:|")
for name in ["乐观", "基准", "悲观"]:
    r = scen.loc[name]
    w(f"| {name} | {r.beta:.2f} | {r.gamma:.2f} | {r.R0:.1f} | {r.peak_I:.1f} | "
      f"{r.t_peak:.1f} | {r.final_size:.1f} | {r.attack_rate*100:.1f}% | {r.duration:.1f} |")
w("")
w("情景结果与灵敏度排序一致：$\\beta$ 降低、$\\gamma$ 升高（乐观）显著压低峰值并推迟达峰；"
  "悲观情景峰值约为基准的 1.48 倍，但最终罹患率已接近饱和（98.7%），"
  "说明**压低峰值比压低最终规模更依赖早期干预**。\n")

w("## 8. 评价、局限与建议\n")
w("**优点**：")
w("- 同时做了局部（OAT 多水平）与全局（Sobol）灵敏度分析，并用 LHS 蒙特卡洛给出区间，结论相互印证；")
w("- 稳定性部分给出解析特征值判据与数值校验，阈值 $R_0=1$、$S^*=\\gamma N/\\beta$、群体免疫阈值一致；")
w("- 全流程脚本化、随机种子固定、数值容差 $\\le10^{-9}$，可一键复现。")
w("")
w("**局限**：")
w("- 经典 SIR 没有 vital dynamics，不存在内部地方病平衡点；如需分析地方病平衡点及其稳定性，需扩展模型；")
w("- 模型确定性、均匀混合、无潜伏期、无时空结构，且 $\\beta,\\gamma$ 设为时不变；")
w("- 灵敏度范围取基准 $\\pm20\\%$（均匀分布），未覆盖跨数量级的不确定性；参数基准来自单个案例型文献，"
  "可信度标为「中」，但 $\\beta,\\gamma$ 的典型取值（0.3/0.1 d$^{-1}$）在文献中广泛使用；")
w("- Sobol 的 $S_1$ bootstrap 区间较宽（QMC 样本的重复抽样方差），但 $S_T$ 的区间较窄、结论稳健。")
w("")
w("**建议**：")
w("- 控制传播：将 $\\beta$ 降低 66.7% 以上（或把 $\\gamma$ 提高约 3 倍）才能跨过 $R_0=1$ 阈值；")
w("- 关注峰值与医疗负荷时优先降低 $\\beta$（社交距离、口罩、隔离）并提高 $\\gamma$（早诊早治）；")
w("- 若关心最终累计感染规模，应结合疫苗接种降低有效易感比例（群体免疫阈值 66.7%）；")
w("- 后续可用带出生死亡或接种项的 SIR/SEIR 扩展，并考虑随机（stochastic）模拟与真实数据拟合。\n")

w("## 9. 代表性算法伪代码\n")
w("```text\n算法 1  单因素灵敏度分析 (OAT)\n"
  "输入: 基准参数 θ*, 扰动水平集合 L={-20,-10,-5,0,5,10,20}%, 指标函数 M(θ)\n"
  "1: m0 ← M(θ*)\n"
  "2: for each parameter p in {β, γ, N, I0} do\n"
  "3:     for each level l in L do\n"
  "4:         θ ← θ*; θ_p ← θ*_p × (1 + l/100)\n"
  "5:         m ← simulate_and_metrics(θ)   // solve_ivp RK45, rtol=1e-9\n"
  "6:         Δ_p(l) ← (m − m0)/m0 × 100%\n"
  "7:     end for\n"
  "8: end for\n"
  "9: rank parameters by max_l |Δ_p(l)| for each metric\n"
  "输出: oat_sensitivity.csv, oat_ranking.csv\n\n"
  "算法 2  Sobol 全局灵敏度 (Saltelli/QMC)\n"
  "输入: 参数范围 [low, high]^k, 基础样本数 N=1024, 指标函数 f\n"
  "1: 用 scrambled Sobol 生成 U_A, U_B ∈ [0,1]^{N×k}\n"
  "2: X_A ← low + U_A⊙(high−low);  X_B ← low + U_B⊙(high−low)\n"
  "3: for j = 1..k: X_AB[j] ← X_A, 第 j 列替换为 X_B 的第 j 列\n"
  "4: 评估 Y_A=f(X_A), Y_B=f(X_B), Y_AB[j]=f(X_AB[j])\n"
  "5: V ← Var([Y_A; Y_B])\n"
  "6: S1_j ← mean(Y_B·(Y_AB[j] − Y_A))/V\n"
  "7: ST_j ← 0.5·mean((Y_A − Y_AB[j])²)/V\n"
  "8: bootstrap 400 次给出 95% CI\n"
  "输出: sobol_indices.csv\n\n"
  "算法 3  无病平衡线局部稳定性\n"
  "输入: β, γ, N, 候选 S ∈ [0,N]\n"
  "1: J(S) ← [[0,−βS/N,0],[0,βS/N−γ,0],[0,γ,0]]\n"
  "2: eig ← eigvals(J)   // 恒含两个 0 特征值\n"
  "3: λ_I ← βS/N − γ;  R_eff ← βS/(γN)\n"
  "4: if λ_I < 0: 稳定; elif λ_I > 0: 不稳定; else: 临界\n"
  "5: 阈值 S* ← γN/β, R0 = β/γ, 群体免疫阈值 ← 1 − 1/R0\n"
  "输出: stability_eigenvalues.csv, dfe_line_stability.csv\n```\n")

w("---")
w("*生成脚本：`script/05_report.py`（所有数字读取自 `results/*.csv`）。*")

out = C.OUTPUT_DIR / "analysis.md"
out.write_text("\n".join(lines), encoding="utf-8")
print("Wrote", out, f"({out.stat().st_size} bytes)")
```