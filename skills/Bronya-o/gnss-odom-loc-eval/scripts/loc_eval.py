#!/usr/bin/env python3
"""gnss-odom-loc-eval：二维多传感器融合定位的滤波、评测与诊断脚本。

用法示例：
    python scripts/loc_eval.py --input ../../data --output ../../outputs
    python scripts/loc_eval.py --input ../../data/outlier.csv --output ../../outputs --gnss-sigma 1.2 --odom-sigma 0.12
    python scripts/loc_eval.py --help
"""

from __future__ import annotations

import argparse
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

REQUIRED_COLUMNS = [
    "t",
    "gt_x",
    "gt_y",
    "gt_vx",
    "gt_vy",
    "odom_vx",
    "odom_vy",
    "gnss_x",
    "gnss_y",
]
DEFAULT_SIGMAS: dict[str, tuple[float, float]] = {
    "low": (0.5, 0.05),
    "high": (2.0, 0.20),
    "outlier": (1.2, 0.12),
}
NEES_WINDOW = 20
NEES_ALARM = 5.0
ERR_ALARM_M = 1.0


def _roll_mean(values: np.ndarray, window: int) -> np.ndarray:
    s = pd.Series(values)
    return s.rolling(window, min_periods=window).mean().to_numpy()


def _run_filter(
    df: pd.DataFrame,
    gnss_sigma: float,
    odom_sigma: float,
    accel_std: float,
    gate_sigma: float,
    robust: bool,
) -> dict:
    t = df["t"].to_numpy(dtype=float)
    gt = df[["gt_x", "gt_y"]].to_numpy(dtype=float)
    z_all = df[["gnss_x", "gnss_y", "odom_vx", "odom_vy"]].to_numpy(dtype=float)

    r_diag = np.array([gnss_sigma**2, gnss_sigma**2, odom_sigma**2, odom_sigma**2], dtype=float)
    R_full = np.diag(r_diag)
    I4 = np.eye(4)

    x = z_all[0].copy()
    P = np.diag(np.array([(2 * gnss_sigma) ** 2, (2 * gnss_sigma) ** 2, (2 * odom_sigma) ** 2, (2 * odom_sigma) ** 2]))
    p0 = P[:2, :2].copy()

    n = len(df)
    est = np.zeros((n, 2), dtype=float)
    nees_norm = np.zeros(n, dtype=float)
    est[0] = x[:2]
    e0 = est[0] - gt[0]
    try:
        inv0 = np.linalg.inv(p0 + np.eye(2) * 1e-9)
        nees_norm[0] = float(min(e0 @ inv0 @ e0 / 2.0, 1e6))
    except np.linalg.LinAlgError:
        nees_norm[0] = 1e6

    n_gnss_rej = 0
    n_odom_rej = 0
    gate_sq = gate_sigma**2

    for k in range(1, n):
        dt = t[k] - t[k - 1]
        if dt <= 0:
            dt = 1e-3
        F = np.array(
            [[1.0, 0.0, dt, 0.0], [0.0, 1.0, 0.0, dt], [0.0, 0.0, 1.0, 0.0], [0.0, 0.0, 0.0, 1.0]]
        )
        G = np.array([[0.5 * dt * dt, 0.0], [0.0, 0.5 * dt * dt], [dt, 0.0], [0.0, dt]])
        Q = (accel_std**2) * (G @ G.T)

        x_pred = F @ x
        P_pred = F @ P @ F.T + Q
        P_pred = 0.5 * (P_pred + P_pred.T)

        z = z_all[k]
        y = z - x_pred

        if robust:
            S_pos = P_pred[:2, :2] + R_full[:2, :2]
            S_vel = P_pred[2:, 2:] + R_full[2:, 2:]
            try:
                maha_pos = float(y[:2] @ np.linalg.solve(S_pos, y[:2]))
                maha_vel = float(y[2:] @ np.linalg.solve(S_vel, y[2:]))
            except np.linalg.LinAlgError:
                maha_pos = maha_vel = 0.0
            accept_pos = maha_pos <= gate_sq
            accept_vel = maha_vel <= gate_sq
            n_gnss_rej += int(not accept_pos)
            n_odom_rej += int(not accept_vel)

            if accept_pos and accept_vel:
                idx = [0, 1, 2, 3]
            elif accept_pos:
                idx = [0, 1]
            elif accept_vel:
                idx = [2, 3]
            else:
                idx = []

            if idx:
                P_m = P_pred[np.ix_(idx, idx)]
                S = P_m + R_full[np.ix_(idx, idx)]
                K = P_pred[:, idx] @ np.linalg.inv(S)
                x = x_pred + K @ y[idx]
                P = P_pred - K @ P_pred[idx, :]
                P = 0.5 * (P + P.T)
            else:
                x, P = x_pred, P_pred
        else:
            S = P_pred + R_full
            K = P_pred @ np.linalg.inv(S)
            x = x_pred + K @ y
            P = (I4 - K) @ P_pred
            P = 0.5 * (P + P.T)

        est[k] = x[:2]
        e = est[k] - gt[k]
        P_pos = P[:2, :2]
        try:
            nees = float(e @ np.linalg.solve(P_pos + np.eye(2) * 1e-9, e))
        except np.linalg.LinAlgError:
            nees = 1e6
        nees_norm[k] = float(np.clip(nees / 2.0, 0.0, 1e6))

    ex = est[:, 0] - gt[:, 0]
    ey = est[:, 1] - gt[:, 1]
    rmse = float(np.sqrt(np.mean(ex**2 + ey**2)))
    roll = _roll_mean(nees_norm, NEES_WINDOW)
    err_roll = np.sqrt(
        pd.Series(ex**2 + ey**2).rolling(NEES_WINDOW, min_periods=NEES_WINDOW).mean().to_numpy()
    )
    finite = np.isfinite(roll) & np.isfinite(err_roll)
    roll_max = float(np.nanmax(roll)) if finite.any() else 0.0
    err_roll_max = float(np.nanmax(err_roll)) if finite.any() else 0.0
    alarm = finite & (roll > NEES_ALARM) & (err_roll > ERR_ALARM_M)
    over = np.where(alarm)[0]
    diverged = bool(over.size > 0)
    first_div = float(t[over[0]]) if diverged else float("nan")

    return {
        "est": est,
        "rmse_xy": rmse,
        "nees_norm_mean": float(np.mean(nees_norm)),
        "nees_norm_max_roll20": roll_max,
        "err_rms_max_roll20": err_roll_max,
        "diverged": diverged,
        "first_divergence_t": first_div,
        "gnss_rejected": n_gnss_rej,
        "odom_rejected": n_odom_rej,
        "steps": n,
    }


def _load_csv(path: Path) -> pd.DataFrame:
    df = pd.read_csv(path)
    missing = [c for c in REQUIRED_COLUMNS if c not in df.columns]
    if missing:
        raise ValueError(f"{path.name} 缺少必需列: {missing}；需要列: {REQUIRED_COLUMNS}")
    if len(df) < 2:
        raise ValueError(f"{path.name} 行数不足（至少 2 行），无法评测")
    return df


def _plot_trajectory(df: pd.DataFrame, results: dict[str, dict], scenario: str, out_png: Path) -> None:
    fig, ax = plt.subplots(figsize=(7.2, 6.0), dpi=150)
    ax.plot(df["gt_x"], df["gt_y"], color="#111111", lw=2.0, label="Ground truth")
    ax.scatter(df["gnss_x"], df["gnss_y"], s=5, color="#9e9e9e", alpha=0.35, label="GNSS raw")
    styles = {"kf": ("#1f77b4", "-"), "robust": ("#d62728", "--")}
    labels = {"kf": "KF (standard)", "robust": "KF (robust gating)"}
    for fname, res in results.items():
        color, ls = styles.get(fname, ("#2ca02c", "-."))
        ax.plot(res["est"][:, 0], res["est"][:, 1], color=color, lw=1.5, ls=ls, label=labels.get(fname, fname))
    ax.set_title(f"Localization trajectory - {scenario}")
    ax.set_xlabel("x (m)")
    ax.set_ylabel("y (m)")
    ax.set_aspect("equal", adjustable="datalim")
    ax.grid(alpha=0.25)
    ax.legend(loc="best", fontsize=8)
    fig.tight_layout()
    fig.savefig(out_png)
    plt.close(fig)


def _update_metrics_csv(metrics_path: Path, new_rows: list[dict]) -> pd.DataFrame:
    new_df = pd.DataFrame(new_rows)
    if metrics_path.exists():
        old = pd.read_csv(metrics_path)
        old = old[~old["scenario"].isin(new_df["scenario"].unique())]
        combined = pd.concat([old, new_df], ignore_index=True)
    else:
        combined = new_df
    order = {"low": 0, "high": 1, "outlier": 2}
    combined["_o"] = combined["scenario"].map(lambda s: order.get(s, 99))
    combined = combined.sort_values(["_o", "scenario", "filter"]).drop(columns="_o")
    combined.to_csv(metrics_path, index=False, encoding="utf-8")
    return combined


def _write_diagnosis(metrics: pd.DataFrame, out_md: Path) -> None:
    lines = [
        "# 定位评测诊断（自动生成）",
        "",
        "> 由 `scripts/loc_eval.py` 根据 `metrics.csv` 生成；数字以 `metrics.csv` 为准，请勿手改。",
        "> 口径：RMSE_xy = sqrt(mean(ex^2+ey^2))（米）；NEES 归一化 = 位置 NEES / 2，理论一致值 ≈ 1；",
        f"> 发散判定：滑动 {NEES_WINDOW} 步 NEES 归一化均值 > {NEES_ALARM} 且同期位置误差 RMS > {ERR_ALARM_M} m（同时满足才判发散）。",
        "",
    ]
    for scen, g in metrics.groupby("scenario", sort=False):
        lines.append(f"## 场景 `{scen}`")
        lines.append("")
        lines.append("| 滤波器 | RMSE_xy (m) | NEES 归一化均值 | 滑动20步 NEES 最大 | 滑动20步误差 RMS 最大 (m) | 发散 | 首次发散时刻 (s) | GNSS 拒绝步 | 里程计拒绝步 |")
        lines.append("|---|---|---|---|---|---|---|---|---|")
        for _, r in g.iterrows():
            div = "是" if bool(r["diverged"]) else "否"
            fdt = "-" if pd.isna(r["first_divergence_t"]) else f"{float(r['first_divergence_t']):.1f}"
            lines.append(
                f"| {r['filter']} | {r['rmse_xy']:.3f} | {r['nees_norm_mean']:.3f} | "
                f"{r['nees_norm_max_roll20']:.3f} | {r['err_rms_max_roll20']:.3f} | {div} | {fdt} | "
                f"{int(r['gnss_rejected'])} | {int(r['odom_rejected'])} |"
            )
        lines.append("")
        if {"kf", "robust"} <= set(g["filter"]):
            kf = g[g["filter"] == "kf"].iloc[0]
            rb = g[g["filter"] == "robust"].iloc[0]
            diff = 100.0 * (rb["rmse_xy"] - kf["rmse_xy"]) / kf["rmse_xy"] if kf["rmse_xy"] > 0 else 0.0
            lines.append(
                f"- 相对标准 KF，抗差版本的 RMSE 变化 {diff:+.2f}%，NEES 归一化均值 {kf['nees_norm_mean']:.3f} → "
                f"{rb['nees_norm_mean']:.3f}，发散判定 {('是' if kf['diverged'] else '否')} → {('是' if rb['diverged'] else '否')}。"
            )
        if bool(g["diverged"].any()):
            for _, r in g[g["diverged"]].iterrows():
                lines.append(f"- `{r['filter']}` 在 t = {float(r['first_divergence_t']):.1f} s 起满足发散判据。")
        for _, r in g[~g["diverged"] & (g["nees_norm_max_roll20"] > NEES_ALARM)].iterrows():
            lines.append(
                f"- `{r['filter']}` 滚动 NEES 最大 {r['nees_norm_max_roll20']:.2f} 超过 {NEES_ALARM}，"
                f"但同期误差 RMS 最大仅 {r['err_rms_max_roll20']:.2f} m（≤ {ERR_ALARM_M} m），判为一致性偏乐观而非发散。"
            )
        if not bool(g["diverged"].any()) and not (g["nees_norm_max_roll20"] > NEES_ALARM).any():
            lines.append("- 所有滤波器滚动 NEES 与误差均未达到发散判据。")
        lines.append("")
    out_md.write_text("\n".join(lines), encoding="utf-8")


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(
        prog="loc_eval.py",
        description="二维多传感器融合定位评测：读带真值的观测 CSV，跑卡尔曼滤波（标准 / 抗差门控），输出指标、诊断与轨迹图。",
    )
    p.add_argument("--input", required=True, help="一个 CSV 文件，或包含多个 CSV 的目录（目录模式按 low/high/outlier 取默认噪声参数）")
    p.add_argument("--output", required=True, help="输出目录（不存在会自动创建）")
    p.add_argument("--scenario", default=None, help="单文件模式下的场景名（默认取文件名）")
    p.add_argument("--gnss-sigma", type=float, default=None, help="GNSS 位置噪声标准差（米）；单文件模式有效，默认按场景名取值")
    p.add_argument("--odom-sigma", type=float, default=None, help="里程计速度噪声标准差（米/秒）；单文件模式有效，默认按场景名取值")
    p.add_argument("--accel-std", type=float, default=0.5, help="过程噪声（加速度标准差，米/秒^2），默认 0.5")
    p.add_argument("--gate-sigma", type=float, default=4.0, help="抗差门控阈值（2 维新息马氏距离平方阈值平方根，默认 4.0，即阈值平方 16，χ²₂ 置信约 99.97%%）")
    p.add_argument("--filters", default="kf,robust", help="要跑的滤波器，逗号分隔：kf,robust（默认两者都跑）")
    p.add_argument("--no-plot", action="store_true", help="不生成轨迹图")
    return p.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    in_path = Path(args.input).expanduser().resolve()
    out_dir = Path(args.output).expanduser().resolve()
    filters = [f.strip().lower() for f in args.filters.split(",") if f.strip()]
    bad = [f for f in filters if f not in ("kf", "robust")]
    if bad or not filters:
        print(f"[错误] --filters 只支持 kf,robust，收到: {args.filters}", file=sys.stderr)
        return 2
    if not in_path.exists():
        print(f"[错误] 输入不存在: {in_path}", file=sys.stderr)
        return 2

    out_dir.mkdir(parents=True, exist_ok=True)

    if in_path.is_dir():
        jobs = []
        for csv in sorted(in_path.glob("*.csv")):
            gs, os_ = DEFAULT_SIGMAS.get(csv.stem, (1.0, 0.10))
            jobs.append((csv, csv.stem, gs, os_))
        if not jobs:
            print(f"[错误] 目录下没有 CSV: {in_path}", file=sys.stderr)
            return 2
    else:
        gs_def, os_def = DEFAULT_SIGMAS.get(in_path.stem, (1.0, 0.10))
        jobs = [
            (
                in_path,
                args.scenario or in_path.stem,
                args.gnss_sigma if args.gnss_sigma is not None else gs_def,
                args.odom_sigma if args.odom_sigma is not None else os_def,
            )
        ]

    rows: list[dict] = []
    for csv_path, scenario, gnss_sigma, odom_sigma in jobs:
        try:
            df = _load_csv(csv_path)
        except Exception as exc:  # noqa: BLE001
            print(f"[错误] 读取 {csv_path} 失败: {exc}", file=sys.stderr)
            return 3

        scen_results: dict[str, dict] = {}
        for fname in filters:
            t0 = time.perf_counter()
            res = _run_filter(
                df,
                gnss_sigma=gnss_sigma,
                odom_sigma=odom_sigma,
                accel_std=args.accel_std,
                gate_sigma=args.gate_sigma,
                robust=(fname == "robust"),
            )
            elapsed = time.perf_counter() - t0
            scen_results[fname] = res
            rows.append(
                {
                    "scenario": scenario,
                    "filter": fname,
                    "rmse_xy": round(res["rmse_xy"], 4),
                    "nees_norm_mean": round(res["nees_norm_mean"], 4),
                    "nees_norm_max_roll20": round(res["nees_norm_max_roll20"], 4),
                    "err_rms_max_roll20": round(res["err_rms_max_roll20"], 4),
                    "diverged": res["diverged"],
                    "first_divergence_t": (
                        round(res["first_divergence_t"], 2) if np.isfinite(res["first_divergence_t"]) else np.nan
                    ),
                    "gnss_rejected": res["gnss_rejected"],
                    "odom_rejected": res["odom_rejected"],
                    "steps": res["steps"],
                    "elapsed_s": round(elapsed, 4),
                    "gnss_sigma": gnss_sigma,
                    "odom_sigma": odom_sigma,
                }
            )
            print(
                f"[ok] {scenario:8s} {fname:6s} rmse={res['rmse_xy']:.3f} m  "
                f"nees_norm={res['nees_norm_mean']:.3f}  diverged={res['diverged']}  "
                f"gnss_rej={res['gnss_rejected']}  odom_rej={res['odom_rejected']}  elapsed={elapsed:.3f}s"
            )

        if not args.no_plot:
            _plot_trajectory(df, scen_results, scenario, out_dir / f"trajectory_{scenario}.png")

    combined = _update_metrics_csv(out_dir / "metrics.csv", rows)
    _write_diagnosis(combined, out_dir / "diagnosis.md")
    print(f"[ok] metrics:   {out_dir / 'metrics.csv'}")
    print(f"[ok] diagnosis: {out_dir / 'diagnosis.md'}")
    if not args.no_plot:
        print(f"[ok] 轨迹图:    {out_dir / 'trajectory_*.png'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
