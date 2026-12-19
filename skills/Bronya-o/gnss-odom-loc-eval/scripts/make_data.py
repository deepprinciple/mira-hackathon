"""生成「多传感器融合定位评测」三档仿真数据（公开可用、无需外部数据集）。

运行：
    F:\\Anaconda3\\python.exe F:\\贝塔松\\scripts\\make_data.py

输出：
    F:\\贝塔松\\data\\low.csv / high.csv / outlier.csv
    F:\\贝塔松\\data\\params.json

CSV 列：t（秒）, gt_x, gt_y（真值位置，米）, gt_vx, gt_vy（真值速度，米/秒）,
        odom_vx, odom_vy（里程计速度，米/秒）, gnss_x, gnss_y（GNSS 位置，米）

三档场景：
    low     低噪声   GNSS 标准差 0.5 m，里程计速度标准差 0.05 m/s
    high    高噪声   GNSS 标准差 2.0 m，里程计速度标准差 0.20 m/s
    outlier 异常值   在 high 与 low 之间的底噪上叠加：两段 GNSS 跳变 + 一段里程计打滑
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd

HERE = Path(__file__).resolve().parent
DATA_DIR = HERE.parent / "data"

DURATION_S = 60.0
DT_S = 0.1  # 10 Hz，601 行


def truth_velocity(t: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """真值速度：平滑变化、含转向和加减速的二维运动（米/秒）。"""
    vx = 3.0 * np.cos(0.09 * t) + 0.4 * np.sin(0.31 * t)
    vy = 2.2 * np.sin(0.13 * t) - 0.3 * np.cos(0.27 * t)
    return vx, vy


SCENARIOS: dict[str, dict] = {
    "low": {
        "seed": 101,
        "gnss_sigma_m": 0.5,
        "odom_sigma_mps": 0.05,
        "gnss_jumps": [],
        "odom_slip": [],
        "note": "低噪声：GNSS 定位直接可用，里程计速度较准",
    },
    "high": {
        "seed": 202,
        "gnss_sigma_m": 2.0,
        "odom_sigma_mps": 0.20,
        "gnss_jumps": [],
        "odom_slip": [],
        "note": "高噪声：GNSS 抖动大，需滤波融合压低误差",
    },
    "outlier": {
        "seed": 303,
        "gnss_sigma_m": 1.2,
        "odom_sigma_mps": 0.12,
        "gnss_jumps": [
            {"start_s": 15.0, "end_s": 17.0, "dx_m": 12.0, "dy_m": -8.0},
            {"start_s": 40.0, "end_s": 42.0, "dx_m": -9.0, "dy_m": 10.0},
        ],
        "odom_slip": [{"start_s": 25.0, "end_s": 30.0, "scale": 1.8}],
        "note": "异常值：两段 GNSS 跳变 + 一段里程计打滑（速度放大 1.8 倍）",
    },
}


def build_one(name: str, cfg: dict) -> pd.DataFrame:
    rng = np.random.default_rng(cfg["seed"])
    t = np.arange(0.0, DURATION_S + DT_S / 2, DT_S)
    vx_true, vy_true = truth_velocity(t)
    x_true = np.cumsum(vx_true) * DT_S
    y_true = np.cumsum(vy_true) * DT_S
    # 起点归零，便于读图
    x_true -= x_true[0]
    y_true -= y_true[0]

    odom_vx = vx_true + rng.normal(0.0, cfg["odom_sigma_mps"], size=t.size)
    odom_vy = vy_true + rng.normal(0.0, cfg["odom_sigma_mps"], size=t.size)
    for slip in cfg["odom_slip"]:
        mask = (t >= slip["start_s"]) & (t <= slip["end_s"])
        odom_vx[mask] *= slip["scale"]
        odom_vy[mask] *= slip["scale"]

    gnss_x = x_true + rng.normal(0.0, cfg["gnss_sigma_m"], size=t.size)
    gnss_y = y_true + rng.normal(0.0, cfg["gnss_sigma_m"], size=t.size)
    for jump in cfg["gnss_jumps"]:
        mask = (t >= jump["start_s"]) & (t <= jump["end_s"])
        gnss_x[mask] += jump["dx_m"]
        gnss_y[mask] += jump["dy_m"]

    return pd.DataFrame(
        {
            "t": np.round(t, 3),
            "gt_x": np.round(x_true, 3),
            "gt_y": np.round(y_true, 3),
            "gt_vx": np.round(vx_true, 3),
            "gt_vy": np.round(vy_true, 3),
            "odom_vx": np.round(odom_vx, 3),
            "odom_vy": np.round(odom_vy, 3),
            "gnss_x": np.round(gnss_x, 3),
            "gnss_y": np.round(gnss_y, 3),
        }
    )


def main() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    meta: dict[str, dict] = {}
    for name, cfg in SCENARIOS.items():
        df = build_one(name, cfg)
        path = DATA_DIR / f"{name}.csv"
        df.to_csv(path, index=False, encoding="utf-8")
        meta[name] = {
            "csv": str(path),
            "rows": int(len(df)),
            "duration_s": DURATION_S,
            "sample_hz": round(1.0 / DT_S, 1),
            **{k: v for k, v in cfg.items() if k != "seed"},
            "seed": cfg["seed"],
        }
        print(f"[ok] {path}  rows={len(df)}  x_range=({df.gt_x.min():.1f}, {df.gt_x.max():.1f}) m")
    (DATA_DIR / "params.json").write_text(
        json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"[ok] {DATA_DIR / 'params.json'}")


if __name__ == "__main__":
    main()
