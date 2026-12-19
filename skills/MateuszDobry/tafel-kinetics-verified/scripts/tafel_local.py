"""Tafel slope plot (local slope) and plateau detection.

Following the "Tafel slope plot" practice (van der Heijden et al., ACS Energy Lett. 2024):
instead of picking one visually straight segment, compute the local slope
b(j) = d eta / d log10 j along the curve and look for plateaus. The data are first
corrected with the fitted nuisance terms of the physical model (residual iR drop,
background current, Koutecky-Levich transport limit, back reaction), so that a
plateau reflects the kinetics and not the artefacts.
"""
from __future__ import annotations

import math

import numpy as np
from scipy import stats


def corrected_curve(eta, j, d, f, min_eta_k=0.010):
    """Return (eta_k, log10 j_tafel, keep-mask) after model-based corrections."""
    Ru = d.get("Ru") or 0.0
    jf = j - (10 ** d["ljb"] if d.get("ljb") is not None else 0.0)
    ok = jf > 0
    if d.get("ljl") is not None:
        jl = 10 ** d["ljl"]
        ok &= jf < 0.8 * jl                     # stay well below the limiting current
        jk = np.where(ok, jf / np.clip(1 - jf / jl, 1e-12, None), np.nan)
    else:
        jk = np.where(ok, jf, np.nan)
    eta_k = eta - j * Ru
    ok &= eta_k > min_eta_k
    back = 1.0 - np.exp(-f * np.clip(eta_k, 1e-9, None))   # remove the reverse reaction
    jt = np.where(ok, jk / back, np.nan)
    ok &= np.isfinite(jt) & (jt > 0)
    return eta_k, np.log10(np.where(ok, jt, 1.0)), ok


def local_slopes(x, y, half_width_dec=0.15, min_points=5):
    """Local slope dy/dx (mV/dec) by moving linear regression in log j (x sorted)."""
    b = np.full(len(x), np.nan)
    for i in range(len(x)):
        m = np.abs(x - x[i]) <= half_width_dec
        if m.sum() >= min_points and np.ptp(x[m]) > 0.05:
            b[i] = np.polyfit(x[m], y[m], 1)[0] * 1000
    return b


def _ols(x, y):
    sl = stats.linregress(x, y)
    n = len(x)
    r = y - (sl.intercept + sl.slope * x)
    rr = r - r.mean()
    rho = float(np.sum(rr[1:] * rr[:-1]) / max(np.sum(rr * rr), 1e-30)) if n > 3 else 0.0
    infl = math.sqrt((1 + min(max(rho, 0), 0.98)) / (1 - min(max(rho, 0), 0.98)))
    t = stats.t.ppf(0.975, max(n - 2, 1))
    return sl.slope * 1000, t * sl.stderr * 1000 * infl, sl.intercept, rho


def _plateau_j0(xs, ys):
    """Extrapolate the plateau line eta_k = c + b (x - xm) to eta_k = 0.
    Returns (log10 j0, half-width of 95% CI) with AR inflation; centred fit keeps c and b uncorrelated."""
    xm = float(xs.mean())
    sl = stats.linregress(xs - xm, ys)
    n = len(xs)
    r = ys - (sl.intercept + sl.slope * (xs - xm))
    rr = r - r.mean()
    rho = float(np.sum(rr[1:] * rr[:-1]) / max(np.sum(rr * rr), 1e-30)) if n > 3 else 0.0
    rho = min(max(rho, 0.0), 0.98)
    infl = math.sqrt((1 + rho) / (1 - rho))
    s2 = float(np.sum(r * r) / max(n - 2, 1))
    var_c = s2 / n
    var_b = sl.stderr ** 2
    c, b = sl.intercept, sl.slope
    lj0 = xm - c / b
    se = math.sqrt(var_c / b ** 2 + c ** 2 * var_b / b ** 4) * infl
    return float(lj0), float(stats.t.ppf(0.975, max(n - 2, 1)) * se)


def find_plateaus(x, y, bl, tol=0.10, min_decades=0.4, min_points=8):
    """Greedy segmentation of the local-slope profile into plateaus where b stays within
    +-tol of the segment median. Returns plateaus sorted by span (longest first)."""
    idx = np.where(np.isfinite(bl))[0]
    plateaus, used = [], np.zeros(len(x), bool)
    while True:
        best = None
        free = [i for i in idx if not used[i]]
        for a_pos, a in enumerate(free):
            seg = [a]
            for c in free[a_pos + 1:]:
                if c != seg[-1] + 1:
                    break
                cand = seg + [c]
                med = np.median(bl[cand])
                if np.all(np.abs(bl[cand] - med) <= tol * med):
                    seg = cand
                else:
                    break
            span = x[seg[-1]] - x[seg[0]]
            if len(seg) >= min_points and span >= min_decades and (best is None or span > best[1]):
                best = (seg, span)
        if best is None:
            break
        seg = best[0]
        used[seg[0]:seg[-1] + 1] = True
        plateaus.append(seg)
    out = []
    for seg in plateaus:
        i0, i1 = seg[0], seg[-1]
        xs, ys = x[i0:i1 + 1], y[i0:i1 + 1]
        b, hw, a, rho = _ols(xs, ys)
        # edge sensitivity: shrink each side by ~15% of the span
        k = max(1, int(0.15 * len(xs)))
        alt = []
        for s0, s1 in ((k, 0), (0, k), (k, k)):
            xx, yy = xs[s0:len(xs) - s1], ys[s0:len(ys) - s1]
            if len(xx) >= 5:
                alt.append(_ols(xx, yy)[0])
        edge = float(np.max(np.abs(np.array(alt) - b))) if alt else 0.0
        hw_tot = math.sqrt(hw ** 2 + edge ** 2)
        lj0, lj0_hw = _plateau_j0(xs, ys)
        alt0 = []
        for s0, s1 in ((k, 0), (0, k), (k, k)):
            xx, yy = xs[s0:len(xs) - s1], ys[s0:len(ys) - s1]
            if len(xx) >= 5:
                alt0.append(_plateau_j0(xx, yy)[0])
        edge0 = float(np.max(np.abs(np.array(alt0) - lj0))) if alt0 else 0.0
        lj0_hw = math.sqrt(lj0_hw ** 2 + edge0 ** 2)
        out.append({"b_mV_dec": float(b), "ci95": [float(b - hw_tot), float(b + hw_tot)],
                    "decades": float(x[i1] - x[i0]), "n_points": int(i1 - i0 + 1),
                    "eta_k_mV": [float(ys[0] * 1000), float(ys[-1] * 1000)],
                    "log10_j_tafel_A_cm2": [float(xs[0]), float(xs[-1])],
                    "edge_sensitivity_mV": edge, "residual_rho": rho,
                    "j0_mA_cm2": {"value": float(10 ** lj0 * 1000),
                                  "ci95": [float(10 ** (lj0 - lj0_hw) * 1000), float(10 ** (lj0 + lj0_hw) * 1000)],
                                  "extrapolated_decades": float(xs[0] - lj0),
                                  "note": "extrapolation of this plateau line to eta_k = 0 (background-, iR-, back-reaction-corrected)"}})
    out.sort(key=lambda p: -p["decades"])
    return out


def tafel_slope_plot(eta, j, d, f):
    """Full local-slope analysis. Returns dict with profile and plateaus."""
    eta_k, lj, ok = corrected_curve(eta, j, d, f)
    o = np.argsort(lj[ok], kind="stable")
    x, y = lj[ok][o], eta_k[ok][o]
    if len(x) < 10:
        return {"plateaus": [], "profile": None, "note": "too few corrected points"}
    # bin to ~0.02 decade so dense potentiostat exports do not dominate the search
    edges = np.arange(x[0], x[-1] + 0.02, 0.02)
    if len(x) > 1.5 * len(edges):
        k = np.digitize(x, edges)
        xb = np.array([x[k == u].mean() for u in np.unique(k)])
        yb = np.array([y[k == u].mean() for u in np.unique(k)])
        x, y = xb, yb
    bl = local_slopes(x, y)
    pl = find_plateaus(x, y, bl)
    # map each plateau back to the measured (uncorrected) points it covers
    lj_ok = np.where(ok, lj, np.nan)
    for pz in pl:
        lo_, hi_ = pz["log10_j_tafel_A_cm2"]
        m = ok & (lj_ok >= lo_ - 1e-9) & (lj_ok <= hi_ + 1e-9)
        if m.any():
            pz["eta_measured_mV"] = [float(eta[m].min() * 1000), float(eta[m].max() * 1000)]
            pz["j_measured_mA_cm2"] = [float(j[m].min() * 1000), float(j[m].max() * 1000)]
            pz["n_raw_points"] = int(m.sum())
    step = max(1, len(x) // 120)
    return {"plateaus": pl,
            "profile": {"log10_j_tafel_A_cm2": x[::step].tolist(), "eta_k_V": y[::step].tolist(),
                        "b_local_mV_dec": [None if not np.isfinite(v) else float(v) for v in bl[::step]]},
            "_x": x, "_y": y, "_b": bl}
