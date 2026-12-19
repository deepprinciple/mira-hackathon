"""Core models, fitting and self-check for polarization-curve (Tafel) analysis.

All internal quantities: overpotential eta in V (positive, magnitude of the
driving force), current density j in A/cm2 (positive magnitude).
"""
from __future__ import annotations

import math
import warnings
from dataclasses import dataclass, field

import numpy as np
from scipy.optimize import brentq, least_squares
from scipy import stats

F = 96485.332
R = 8.314462


def f_const(T: float) -> float:
    return F / (R * T)


# --------------------------------------------------------------------------
# Models
# --------------------------------------------------------------------------
# Parameter vector (natural units): alpha, log10 j0 [A/cm2], log10 jlim [A/cm2], Ru [ohm cm2],
# log10 jb [A/cm2] (potential-independent background: capacitive charging / parasitic current)
MODELS = {
    "BV": {"label": "Butler-Volmer", "free": ("alpha", "lj0")},
    "BV+R": {"label": "Butler-Volmer + uncompensated resistance", "free": ("alpha", "lj0", "Ru")},
    "BV+ML": {"label": "Butler-Volmer + mass-transport limit", "free": ("alpha", "lj0", "ljl")},
    "BV+R+ML": {"label": "Butler-Volmer + resistance + mass-transport limit", "free": ("alpha", "lj0", "Ru", "ljl")},
    "BV+B": {"label": "Butler-Volmer + background current", "free": ("alpha", "lj0", "ljb")},
    "BV+R+ML+B": {"label": "Butler-Volmer + resistance + mass transport + background", "free": ("alpha", "lj0", "Ru", "ljl", "ljb")},
    "BV+R+ML+D": {"label": "Butler-Volmer with potential-dependent alpha (Marcus-type curvature) + resistance + mass transport",
                  "free": ("alpha", "lj0", "Ru", "ljl", "dal")},
}
ETA_REF = 0.1  # V; alpha (and the Tafel slope) of drift models refer to this kinetic overpotential

BOUNDS = {"alpha": (0.05, 3.0), "lj0": (-14.0, 0.0), "ljl": (-4.0, 2.0), "Ru": (0.0, 50.0), "ljb": (-14.0, 0.0), "dal": (-3.0, 3.0)}


def kinetic_current(eta_k, alpha, j0, jlim, f, dal=None):
    """Kinetic + Koutecky-Levich current for a kinetic overpotential eta_k (V).
    dal: d(alpha)/d(eta) in 1/V (linear Marcus-type potential dependence around ETA_REF)."""
    if dal:
        alpha = np.clip(alpha + dal * (eta_k - ETA_REF), 0.05, 3.0)
    x1 = np.clip(alpha * f * eta_k, -700, 700)
    x2 = np.clip(-(1 - alpha) * f * eta_k, -700, 700)
    jk = j0 * (np.exp(x1) - np.exp(x2))
    if jlim is None:
        return jk
    return jk / (1.0 + np.abs(jk) / jlim)


def full_params(model, p):
    d = {"alpha": None, "lj0": None, "ljl": None, "Ru": 0.0, "ljb": None, "dal": None}
    for name, val in zip(MODELS[model]["free"], p):
        d[name] = float(val)
    return d


def _jtot(x, d, f):
    """Total model current (A/cm2) at kinetic overpotential x (V)."""
    jl = None if d.get("ljl") is None else 10 ** d["ljl"]
    jt = kinetic_current(x, d["alpha"], 10 ** d["lj0"], jl, f, d.get("dal"))
    if d.get("ljb") is not None:
        jt = jt + 10 ** d["ljb"]
    return jt


def _jtot_deriv(x, d, f):
    """Total model current and its derivative d j / d x (analytic)."""
    a0, j0 = d["alpha"], 10 ** d["lj0"]
    dal = d.get("dal") or 0.0
    if dal:
        a = np.clip(a0 + dal * (x - ETA_REF), 0.05, 3.0)
        da = np.where((a0 + dal * (x - ETA_REF) > 0.05) & (a0 + dal * (x - ETA_REF) < 3.0), dal, 0.0)
    else:
        a, da = a0, 0.0
    e1 = np.exp(np.clip(a * f * x, -700, 700))
    e2 = np.exp(np.clip(-(1 - a) * f * x, -700, 700))
    jk = j0 * (e1 - e2)
    djk = j0 * (e1 * f * (a + da * x) + e2 * f * (1 - a - da * x))
    if d.get("ljl") is not None:
        jl = 10 ** d["ljl"]
        den = 1.0 + np.abs(jk) / jl
        jt, dj = jk / den, djk / den ** 2
    else:
        jt, dj = jk, djk
    if d.get("ljb") is not None:
        jt = jt + 10 ** d["ljb"]
    return jt, dj


def solve_current(eta, d, f, x0=None, iters=50, return_x=False):
    """Model current at measured overpotentials eta, solving eta = x + j(x)*Ru for the
    kinetic overpotential x (vectorised, safeguarded Newton with bisection bracket [0, eta])."""
    eta = np.asarray(eta, float)
    Ru = d.get("Ru") or 0.0
    if Ru <= 1e-9:
        return (_jtot(eta, d, f), eta) if return_x else _jtot(eta, d, f)
    lo, hi = np.zeros_like(eta), eta.copy()
    x = np.clip(x0 if x0 is not None else eta * 0.5, 0.0, eta)
    for _ in range(iters):
        jt, dj = _jtot_deriv(x, d, f)
        h = x + Ru * jt - eta
        lo = np.where(h < 0, x, lo)
        hi = np.where(h > 0, x, hi)
        if np.max(np.abs(h)) < 1e-13:
            break
        xn = x - h / (1.0 + Ru * dj)
        bad = ~np.isfinite(xn) | (xn < lo) | (xn > hi)
        x = np.where(bad, 0.5 * (lo + hi), xn)
    return (_jtot(x, d, f), x) if return_x else _jtot(x, d, f)


def jacobian(model, p, eta, j, f):
    """Analytic Jacobian of residuals() (implicit-function theorem for the iR equation)."""
    d = full_params(model, p)
    Ru = d["Ru"] or 0.0
    x0 = np.clip(eta - j * Ru, 0.0, eta) if Ru else None
    jt, x = solve_current(eta, d, f, x0=x0, return_x=True)
    a0, j0 = d["alpha"], 10 ** d["lj0"]
    dal = d.get("dal") or 0.0
    a = np.clip(a0 + dal * (x - ETA_REF), 0.05, 3.0) if dal else a0
    e1 = np.exp(np.clip(a * f * x, -700, 700))
    e2 = np.exp(np.clip(-(1 - a) * f * x, -700, 700))
    jk = j0 * (e1 - e2)
    djk_da = j0 * f * x * (e1 - e2)
    if d.get("ljl") is not None:
        jl = 10 ** d["ljl"]
        g = 1.0 / (1.0 + jk / jl) ** 2          # d jf / d jk
        djf_dljl = np.log(10) * jl * jk ** 2 / (jl + jk) ** 2
    else:
        g = 1.0
        djf_dljl = None
    _, jx = _jtot_deriv(x, d, f)
    den = 1.0 + Ru * jx
    cols = []
    for name in MODELS[model]["free"]:
        if name == "alpha":
            dj = g * djk_da
        elif name == "lj0":
            dj = g * jk * np.log(10)
        elif name == "dal":
            dj = g * djk_da * (x - ETA_REF)
        elif name == "ljl":
            dj = djf_dljl
        elif name == "ljb":
            dj = np.full_like(x, np.log(10) * 10 ** d["ljb"])
        elif name == "Ru":
            dj = np.zeros_like(x)
        if name == "Ru":
            dxdth = -jt / den
        else:
            dxdth = -Ru * dj / den
        cols.append((dj + jx * dxdth) / np.clip(jt, 1e-300, None))
    return np.column_stack(cols)


def residuals(model, p, eta, j, f):
    """Log-residuals of the measured current against the model current, with the iR drop
    solved implicitly for the model current (measurement noise is in the current only)."""
    d = full_params(model, p)
    x0 = np.clip(eta - j * d["Ru"], 0.0, eta) if d["Ru"] else None
    jm = solve_current(eta, d, f, x0=x0)
    return np.log(np.clip(jm, 1e-300, None)) - np.log(j)


def forward_current(eta_meas, d, f):
    """Simulate the current at measured overpotentials (implicit iR equation)."""
    d = dict(d)
    d.setdefault("ljb", None)
    d.setdefault("dal", None)
    out = solve_current(np.asarray(eta_meas, float), d, f)
    out[~np.isfinite(out)] = np.nan
    return out


@dataclass
class Fit:
    model: str
    p: np.ndarray
    cov: np.ndarray | None
    rss: float
    n: int
    bic: float
    ok: bool
    d: dict = field(default_factory=dict)

    @property
    def k(self):
        return len(self.p)

    def tafel_slope_mV(self, f):
        return 2.302585 / (self.d["alpha"] * f) * 1000.0

    def slope_se_mV(self, f):
        if self.cov is None:
            return float("nan")
        i = MODELS[self.model]["free"].index("alpha")
        sa = math.sqrt(max(self.cov[i, i], 0.0))
        return self.tafel_slope_mV(f) * sa / self.d["alpha"]

    def lj0_se(self):
        if self.cov is None:
            return float("nan")
        i = MODELS[self.model]["free"].index("lj0")
        return math.sqrt(max(self.cov[i, i], 0.0))


def _starts(model, eta, j, f):
    # rough initial guesses from the data
    lj = np.log10(j)
    starts = []
    o = np.argsort(eta, kind="stable")
    e_s, lj_s = eta[o], lj[o]
    k = max(len(e_s) // 3, 3)
    try:  # data-driven start from the middle third of the curve
        bl = np.polyfit(lj_s[k:2 * k], e_s[k:2 * k], 1)[0]
        a_data = float(np.clip(2.302585 / (bl * f), 0.1, 2.9)) if bl > 0 else 0.5
    except Exception:
        a_data = 0.5
    for a in (0.3, 0.5, 0.7, 1.5, a_data):
        b = 2.302585 / (a * f)
        lj0 = float(np.median(lj - eta / b))
        base = {"alpha": a, "lj0": np.clip(lj0, -13, -0.5), "Ru": 0.5, "ljl": float(np.max(lj)) + 0.3,
                "ljb": float(np.clip(np.min(lj) - 0.3, -13.5, -0.5)), "dal": 0.0}
        starts.append([base[n] for n in MODELS[model]["free"]])
    if "dal" in MODELS[model]["free"]:
        for dv in (-0.5, 0.5):
            s = list(starts[1])
            s[MODELS[model]["free"].index("dal")] = dv
            starts.append(s)
    if "ljb" in MODELS[model]["free"]:
        for off in (-1.5, 0.0):
            s = list(starts[1])
            s[MODELS[model]["free"].index("ljb")] = float(np.clip(np.min(lj) + off, -13.5, -0.5))
            starts.append(s)
    if "Ru" in MODELS[model]["free"]:
        for ru in (0.05, 2.0, 8.0):
            s = list(starts[1])
            s[MODELS[model]["free"].index("Ru")] = ru
            starts.append(s)
    return starts


def fit_model(model, eta, j, f, seeds=None):
    names = MODELS[model]["free"]
    lo = [BOUNDS[n][0] for n in names]
    hi = [BOUNDS[n][1] for n in names]
    best = None
    starts = [list(x) for x in seeds] if seeds else _starts(model, eta, j, f)
    for s in starts:
        s = np.clip(s, np.array(lo) + 1e-9, np.array(hi) - 1e-9)
        try:
            with warnings.catch_warnings():
                warnings.simplefilter("ignore")
                r = least_squares(lambda p: residuals(model, p, eta, j, f), s, bounds=(lo, hi),
                                  jac=lambda p: jacobian(model, p, eta, j, f),
                                  x_scale="jac", method="trf", max_nfev=4000)
        except Exception:
            continue
        if best is None or r.cost < best.cost:
            best = r
    n = len(eta)
    if best is None:
        return Fit(model, np.full(len(names), np.nan), None, np.inf, n, np.inf, False)
    rss = 2 * best.cost
    k = len(names)
    dof = max(n - k, 1)
    s2 = rss / dof
    try:
        J = best.jac
        cov = np.linalg.pinv(J.T @ J) * s2
    except Exception:
        cov = None
    bic = n * math.log(max(rss / n, 1e-300)) + k * math.log(n)
    fit = Fit(model, best.x, cov, rss, n, bic, bool(best.success))
    fit.d = full_params(model, best.x)
    return fit


DRIFT_DBIC = 10.0  # "very strong" evidence (Kass & Raftery) required before a curved Tafel plot is accepted


def _seed_from(d, model):
    base = {"alpha": d["alpha"], "lj0": d["lj0"], "Ru": d.get("Ru") or 0.3,
            "ljl": d.get("ljl") if d.get("ljl") is not None else d["lj0"] + 4.0,
            "ljb": d.get("ljb") if d.get("ljb") is not None else d["lj0"] - 1.0,
            "dal": d.get("dal") or 0.0}
    return [base[n] for n in MODELS[model]["free"]]


def fit_all(eta, j, f, models=None, init=None):
    """Fit every model. Extended models (+B, +D) are seeded from the BV+R+ML fit (and from
    `init`, e.g. the generator parameters in the self-check) to keep the search cheap.
    Drift models (+D) never enter the BIC weights (see analyze)."""
    models = models or list(MODELS)
    fits = {}
    order = [m for m in models if not (m.endswith("+B") or m.endswith("+D"))] + \
            [m for m in models if m.endswith("+B") or m.endswith("+D")]
    for m in order:
        seeds = None
        if init is not None:
            seeds = [_seed_from(init, m)]
        if m.endswith("+B") or m.endswith("+D"):
            ref = fits.get("BV+R+ML") if "R" in m else fits.get("BV")
            extra = [_seed_from(ref.d, m)] if ref is not None and ref.ok else []
            seeds = (seeds or []) + extra
            if m.endswith("+D") and extra:
                for dv in (-0.5, 0.5):
                    sd = dict(ref.d, dal=dv)
                    seeds.append(_seed_from(sd, m))
            if m.endswith("+B") and extra:
                sd = dict(ref.d, ljb=float(np.log10(np.min(j))))
                seeds.append(_seed_from(sd, m))
            if not seeds:
                seeds = None
        elif init is not None:
            seeds = seeds + _starts(m, eta, j, f)[:1]
        fits[m] = fit_model(m, eta, j, f, seeds=seeds)
    base = [m for m in models if not m.endswith("+D")]
    active = list(base)
    bics = np.array([fits[m].bic for m in active])
    w = np.exp(-0.5 * (bics - np.nanmin(bics)))
    w = w / np.nansum(w)
    weights = {m: 0.0 for m in models}
    weights.update({m: float(wi) for m, wi in zip(active, w)})
    best = active[int(np.nanargmin(bics))]
    return fits, weights, best


# --------------------------------------------------------------------------
# Classical Tafel-window analysis (sensitivity, and the naive baseline)
# --------------------------------------------------------------------------
def window_scan(eta, j, min_decades=1.0, min_points=5, min_eta=0.0):
    """Linear fits eta = a + b log10 j over all contiguous windows spanning >= min_decades."""
    order = np.argsort(eta, kind="stable")
    e, lj = eta[order], np.log10(j[order])
    res = []
    n = len(e)
    for i in range(n):
        if e[i] < min_eta:
            continue
        for k in range(i + min_points, n + 1):
            span = lj[k - 1] - lj[i]
            if span < min_decades:
                continue
            x, y = lj[i:k], e[i:k]
            sl = stats.linregress(x, y)
            res.append({"i": i, "k": k, "b_mV": sl.slope * 1000, "r2": sl.rvalue ** 2,
                        "lj0": -sl.intercept / sl.slope if sl.slope else np.nan,
                        "eta_lo": float(e[i]), "eta_hi": float(e[k - 1]), "decades": float(span)})
            break  # shortest window from this start that reaches the span
    return res


def naive_best_r2(eta, j, width_V=0.08, min_points=5):
    """What an unguided analyst/agent typically does: most linear fixed-width window."""
    order = np.argsort(eta, kind="stable")
    e, lj = eta[order], np.log10(j[order])
    best = None
    for lo in np.arange(e.min(), e.max() - width_V, 0.005):
        m = (e >= lo) & (e <= lo + width_V)
        if m.sum() < min_points:
            continue
        sl = stats.linregress(lj[m], e[m])
        if best is None or sl.rvalue ** 2 > best[0]:
            t = stats.t.ppf(0.975, m.sum() - 2)
            best = (sl.rvalue ** 2, sl.slope * 1000, t * sl.stderr * 1000)
    if best is None:
        return float("nan"), float("nan")
    return best[1], best[2]


# --------------------------------------------------------------------------
# Self-check by injected truth
# --------------------------------------------------------------------------
def nominal_ci(fit, f, level=0.95):
    t = stats.t.ppf(0.5 + level / 2, max(fit.n - fit.k, 1))
    b = fit.tafel_slope_mV(f)
    return b, t * fit.slope_se_mV(f)


def pipeline_estimate(eta, j, f, models=None, init=None):
    fits, w, best = fit_all(eta, j, f, models, init=init)
    b, hw = nominal_ci(fits[best], f)
    return b, hw, best, fits, w


def self_check(eta, j, f, fits, weights, n_sim=40, seed=0, models=None, max_rivals=3):
    """Simulate data from every plausible fitted model, rerun the whole pipeline,
    and measure bias and real coverage of the nominal 95% interval."""
    rng = np.random.default_rng(seed)
    if models is None:
        # pipeline restricted to models that are plausible for these data (drift models do not
        # affect the nominal interval and are evaluated separately in analyze)
        models = [m for m in weights if weights[m] > 1e-4 and not m.endswith("+D")]
    ranked = sorted(weights, key=lambda m: -weights[m])
    gens = [m for m in ranked if weights[m] > 1e-3 and fits[m].ok][:max_rivals]
    if not gens:
        gens = ranked[:1]
    out = {}
    all_err, all_hw = [], []
    for g in gens:
        fg = fits[g]
        sigma = math.sqrt(fg.rss / max(fg.n - fg.k, 1))
        b_true = fg.tafel_slope_mV(f)
        jclean = forward_current(eta, fg.d, f)
        # noise for the simulations: half Gaussian, half a moving-block bootstrap of this curve's own
        # residuals (keeps their real autocorrelation, heavy tails and any structured misfit)
        o = np.argsort(eta, kind="stable")
        with np.errstate(divide="ignore", invalid="ignore"):
            res_o = (np.log(j) - np.log(np.clip(jclean, 1e-300, None)))[o]
        res_o = res_o[np.isfinite(res_o)]
        res_o = res_o - res_o.mean() if len(res_o) else res_o
        blk = max(3, len(res_o) // 8)
        errs, hws, picks = [], [], []
        for isim in range(n_sim):
            if isim % 2 == 1 and len(res_o) >= 2 * blk:
                nb = int(math.ceil(len(eta) / blk))
                starts = rng.integers(0, len(res_o) - blk + 1, size=nb)
                seg = np.concatenate([res_o[s0:s0 + blk] for s0 in starts])[:len(eta)]
                if rng.random() < 0.5:
                    seg = -seg
                noise = np.empty(len(eta)); noise[o] = seg
            else:
                noise = rng.normal(0, sigma, size=len(eta))
            js = jclean * np.exp(noise)
            ok = np.isfinite(js) & (js > 0)
            if ok.sum() < 8:
                continue
            b_hat, hw, best, _, _ = pipeline_estimate(eta[ok], js[ok], f, models, init=fg.d)
            if not np.isfinite(b_hat):
                continue
            errs.append(b_hat - b_true)
            hws.append(hw if np.isfinite(hw) else np.inf)
            picks.append(best)
        errs, hws = np.array(errs), np.array(hws)
        cover = float(np.mean(np.abs(errs) <= hws)) if len(errs) else float("nan")
        out[g] = {"weight": weights[g], "b_true_mV": b_true, "n": int(len(errs)),
                  "bias_mV": float(np.median(errs)) if len(errs) else float("nan"),
                  "bias_se_mV": float(1.2533 * np.std(errs) / math.sqrt(len(errs))) if len(errs) > 1 else float("nan"),
                  "coverage": cover,
                  "model_picked_correctly": float(np.mean(np.array(picks) == g)) if picks else float("nan")}
        all_err += list(errs)
        all_hw += list(hws)
    all_err, all_hw = np.array(all_err), np.array(all_hw)
    # inflation factor so that 95% of |err| <= k * halfwidth
    with np.errstate(divide="ignore", invalid="ignore"):
        ratio = np.abs(all_err) / all_hw
    ratio = ratio[np.isfinite(ratio)]
    kfac = float(np.quantile(ratio, 0.95)) if len(ratio) else float("nan")
    return {"generators": out, "inflation_factor": max(kfac, 1.0) if np.isfinite(kfac) else float("nan"),
            "pooled_coverage": float(np.mean(ratio <= 1.0)) if len(ratio) else float("nan")}


def slope_consistency(eta, j, f, fit):
    """Refit only alpha and log j0 on the lower and upper half of the overpotential range,
    with the nuisance terms (Ru, jlim, background) frozen at the full-fit values.
    A real single Tafel slope gives the same alpha in both halves; a curved Tafel plot
    (potential-dependent mechanism or transfer coefficient, unmodelled artefacts) does not."""
    o = np.argsort(eta, kind="stable")
    e, jj = eta[o], j[o]
    h = len(e) // 2
    if h < 8:
        return None
    base = dict(fit.d)

    def res(p, ee, jv):
        d = dict(base, alpha=p[0], lj0=p[1])
        eta_k = ee - jv * d["Ru"]
        jl = None if d["ljl"] is None else 10 ** d["ljl"]
        jm = kinetic_current(eta_k, d["alpha"], 10 ** d["lj0"], jl, f, d.get("dal"))
        if d.get("ljb") is not None:
            jm = jm + 10 ** d["ljb"]
        return np.log(np.clip(jm, 1e-300, None)) - np.log(jv)

    out = []
    for sl in (slice(0, h), slice(h, None)):
        ee, jv = e[sl], jj[sl]
        try:
            with warnings.catch_warnings():
                warnings.simplefilter("ignore")
                r = least_squares(res, [base["alpha"], base["lj0"]], args=(ee, jv),
                                  bounds=([0.05, -14.0], [3.0, 0.0]), x_scale="jac", method="trf")
        except Exception:
            return None
        s2 = 2 * r.cost / max(len(ee) - 2, 1)
        cov = np.linalg.pinv(r.jac.T @ r.jac) * s2
        out.append((r.x[0], math.sqrt(max(cov[0, 0], 0.0))))
    (a1, s1), (a2, s2) = out
    z = abs(a1 - a2) / math.sqrt(s1 ** 2 + s2 ** 2 + 1e-30)
    bl, bh = 2.302585 / (a1 * f) * 1000, 2.302585 / (a2 * f) * 1000
    return {"b_low_mV": bl, "b_high_mV": bh, "eta_split_mV": float(e[h] * 1000),
            "z": float(z), "rel_diff": float(abs(a1 - a2) / ((a1 + a2) / 2))}


def residual_runs(eta, j, f, fit):
    """Wald-Wolfowitz runs test on residual signs ordered by eta (systematic misfit detector)."""
    r = residuals(fit.model, fit.p, eta[np.argsort(eta, kind="stable")], j[np.argsort(eta, kind="stable")], f)
    sgn = r > 0
    n1, n2 = int(sgn.sum()), int((~sgn).sum())
    if n1 == 0 or n2 == 0:
        return 0.0
    runs = 1 + int(np.sum(sgn[1:] != sgn[:-1]))
    mu = 2 * n1 * n2 / (n1 + n2) + 1
    var = 2 * n1 * n2 * (2 * n1 * n2 - n1 - n2) / ((n1 + n2) ** 2 * (n1 + n2 - 1))
    zr = (runs - mu) / math.sqrt(max(var, 1e-12))
    return float(stats.norm.cdf(zr))  # small p = too few runs = systematic misfit


def residual_ar1(eta, j, f, fit):
    """Lag-1 autocorrelation of residuals ordered by eta and the matching variance inflation
    sqrt((1+rho)/(1-rho)) (effective-sample-size correction for correlated misfit/noise)."""
    o = np.argsort(eta, kind="stable")
    r = residuals(fit.model, fit.p, eta[o], j[o], f)
    r = r - r.mean()
    den = float(np.sum(r * r))
    if den <= 0 or len(r) < 6:
        return 0.0, 1.0
    rho = float(np.sum(r[1:] * r[:-1]) / den)
    rho_c = min(max(rho, 0.0), 0.98)
    return rho, float(min(math.sqrt((1 + rho_c) / (1 - rho_c)), 10.0))
