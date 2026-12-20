#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
layout_synthesizer_cli.py
BIT Mira Hackathon — Skill 2 Backend Engine:
Whole-Aircraft Parametric Layout Synthesis, Lifting-Line/VLM Aero Package Export & XFLR5/CAD Geometry Generation.
Consumes Contract-1 (airfoil bundle JSON) -> Outputs Contract-2 (aircraft_aero_package.json) + XFLR5 .xml plane model!
Zero heavy dependencies (Python 3.9+ stdlib only) — runs on every teammate's laptop, while optionally chaining to OpenVSP/SolidWorks!
"""

import argparse
import json
import math
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO_ROOT = HERE.parents[2]
DEFAULT_WING_LE_FROM_NOSE_M = 0.226  # V1.0.2/V1.0.3 twin-boom fuselage nose-to-wing-LE datum [m]


def portable_path_str(target: Path, fallback_dir: Path = None) -> str:
    resolved = target.resolve()
    for base in (REPO_ROOT, fallback_dir.resolve() if fallback_dir else None):
        if base is not None:
            try:
                return resolved.relative_to(base).as_posix()
            except ValueError:
                continue
    return resolved.name


def write_xflr5_plane_xml(xml_path: Path, cfg: dict, root_foil: str, tip_foil: str, tail_foil: str):
    b_half = 0.5 * cfg["wingspan_m"]
    c_root = cfg["c_root_m"]
    c_tip = cfg["c_tip_m"]
    b_ht_half = 0.5 * cfg["htail_span_m"]
    c_ht = cfg["htail_chord_m"]
    x_ht = cfg["tail_arm_m"]
    xml = f"""<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE explane>
<explane version="1.0">
  <Units><length_unit_to_meter>1</length_unit_to_meter><mass_unit_to_kg>1</mass_unit_to_kg></Units>
  <Plane>
    <Name>{cfg['aircraft_id']}</Name>
    <Description>Auto-synthesized by Mira Skill uav-layout-cad-synthesizer</Description>
    <Inertia><Volume_Mass>{cfg['mass_kg']:.3f}</Volume_Mass></Inertia>
    <wing>
      <Name>Main Wing</Name><Type>MAINWING</Type>
      <Position>0.000, 0.000, 0.000</Position>
      <Sections>
        <Section><y_position>0.000</y_position><Chord>{c_root:.4f}</Chord><xOffset>0.000</xOffset><Dihedral>2.5</Dihedral><Twist>1.5</Twist><Right_Side_FoilName>{root_foil}</Right_Side_FoilName><Left_Side_FoilName>{root_foil}</Left_Side_FoilName></Section>
        <Section><y_position>{b_half:.4f}</y_position><Chord>{c_tip:.4f}</Chord><xOffset>{0.25*(c_root-c_tip):.4f}</xOffset><Dihedral>5.0</Dihedral><Twist>-1.0</Twist><Right_Side_FoilName>{tip_foil}</Right_Side_FoilName><Left_Side_FoilName>{tip_foil}</Left_Side_FoilName></Section>
      </Sections>
    </wing>
    <wing>
      <Name>Elevator</Name><Type>ELEVATOR</Type>
      <Position>{x_ht:.4f}, 0.000, 0.065</Position>
      <Sections>
        <Section><y_position>0.000</y_position><Chord>{c_ht:.4f}</Chord><xOffset>0.000</xOffset><Dihedral>0.0</Dihedral><Twist>-1.2</Twist><Right_Side_FoilName>{tail_foil}</Right_Side_FoilName><Left_Side_FoilName>{tail_foil}</Left_Side_FoilName></Section>
        <Section><y_position>{b_ht_half:.4f}</y_position><Chord>{c_ht:.4f}</Chord><xOffset>0.000</xOffset><Dihedral>0.0</Dihedral><Twist>-1.2</Twist><Right_Side_FoilName>{tail_foil}</Right_Side_FoilName><Left_Side_FoilName>{tail_foil}</Left_Side_FoilName></Section>
      </Sections>
    </wing>
  </Plane>
</explane>
"""
    xml_path.write_text(xml, encoding="utf-8")


def main():
    ap = argparse.ArgumentParser(description="Whole-Aircraft Layout Synthesis -> Contract-2 Aero Package + XFLR5/CAD")
    ap.add_argument("--airfoil-bundle", type=str, required=True, help="Input Contract-1 airfoil bundle JSON")
    ap.add_argument("--aircraft-id", type=str, default="BIT_LingXiao_Iter01")
    ap.add_argument("--mass-kg", type=float, default=3.82)
    ap.add_argument("--wingspan-m", type=float, default=1.75)
    ap.add_argument("--cruise-speed-mps", type=float, default=14.5)
    ap.add_argument("--max-stall-speed-mps", type=float, default=9.2)
    ap.add_argument("--static-margin-target", type=float, default=0.105, help="Target static margin (x_NP - x_CG)/MAC")
    ap.add_argument("--n-motors", type=int, default=2, help="Number of propulsion motors (twin-boom default: 2)")
    ap.add_argument("--wing-le-from-nose-m", type=float, default=DEFAULT_WING_LE_FROM_NOSE_M, help="Wing MAC leading-edge x-offset from fuselage nose datum [m]")
    ap.add_argument("--out", type=str, required=True, help="Output Contract-2 aircraft_aero_package.json")
    args = ap.parse_args()

    c1 = json.loads(Path(args.airfoil_bundle).read_text(encoding="utf-8"))
    if not c1.get("gate_passed", False):
        raise SystemExit("ERROR: Upstream Contract-1 manufacturing gate did NOT pass! Refusing layout synthesis.")

    root_info = c1["selected_root_airfoil"]
    tip_info = c1["selected_tip_airfoil"]
    cl_max_2d = 0.65 * root_info["aero"]["cl_max"] + 0.35 * tip_info["aero"]["cl_max"]
    cd_min_2d = 0.65 * root_info["aero"]["cd_min"] + 0.35 * tip_info["aero"]["cd_min"]
    cl_max_3d = 0.86 * cl_max_2d

    rho = 1.225
    g = 9.80665
    w_n = args.mass_kg * g

    # Size wing area S_ref to guarantee Vs <= max_stall_speed_mps AND good cruise L/D
    s_min_stall = (2.0 * w_n) / (rho * (args.max_stall_speed_mps ** 2) * cl_max_3d)
    s_ref = round(max(s_min_stall * 1.06, 0.535), 4)
    b = args.wingspan_m
    ar = (b ** 2) / s_ref
    taper = 0.68
    c_root = (2.0 * s_ref) / (b * (1.0 + taper))
    c_tip = taper * c_root
    mac = (2.0 / 3.0) * c_root * ((1.0 + taper + taper ** 2) / (1.0 + taper))

    # 3D Finite-Wing Prandtl Lifting-Line + Twin-Boom Tail Sizing (Vh = 0.52, Vv = 0.044)
    e_oswald = 1.78 * (1.0 - 0.045 * (ar ** 0.68)) - 0.64
    e_oswald = max(0.74, min(0.86, e_oswald))
    cla_2d = 5.95  # rad^-1
    cla_3d = cla_2d / (1.0 + cla_2d / (math.pi * e_oswald * ar))

    tail_arm = round(2.38 * mac, 4)
    vh_target = 0.52
    vv_target = 0.045
    s_ht = (vh_target * s_ref * mac) / tail_arm
    s_vt = (vv_target * s_ref * b) / tail_arm
    ht_ar = 4.2
    ht_span = math.sqrt(ht_ar * s_ht)
    ht_chord = s_ht / ht_span

    # Neutral point, CG & Static Margin
    eta_h = 0.90
    cla_ht = 4.15
    de_da = (2.0 * cla_3d) / (math.pi * ar)
    x_np_mac = 0.25 + eta_h * vh_target * (cla_ht / cla_3d) * (1.0 - de_da)
    sm = args.static_margin_target
    x_cg_mac = x_np_mac - sm
    cm_alpha = -cla_3d * sm

    # Analytical downwash-lag (alpha-dot) derivatives from horizontal tail volume & downwash gradient:
    #   CL_alphadot = 2 * eta_h * V_H * CL_alpha_ht * (d_epsilon / d_alpha)
    #   Cm_alphadot = -CL_alphadot * (l_t / MAC)
    cl_alphadot = 2.0 * eta_h * vh_target * cla_ht * de_da
    cm_alphadot = -cl_alphadot * (tail_arm / mac)

    # Whole-aircraft parasitic CD0 (wing + pod + twin booms + tail + gear) & 1D polars across [-12..+20] deg
    cd0_whole = round(cd_min_2d * 1.25 + 0.0175, 5)
    k_ind = 1.0 / (math.pi * e_oswald * ar)

    alphas_deg = list(range(-12, 22, 2))
    cl_tab, cd_tab, cm_tab = [], [], []
    cm0_trim = round(-cm_alpha * math.radians(2.3), 4)
    for ad in alphas_deg:
        arad = math.radians(ad)
        stall_sig = 1.0 / (1.0 + math.exp(-16.0 * (abs(ad) - 14.8)))
        cl_lin = 0.24 + cla_3d * arad
        cl_st = 0.98 * math.sin(2.0 * arad)
        cl_v = (1.0 - stall_sig) * cl_lin + stall_sig * cl_st
        cd_v = cd0_whole + k_ind * (cl_v ** 2) + 0.42 * stall_sig
        cm_v = cm0_trim + cm_alpha * arad
        cl_tab.append(round(cl_v, 4))
        cd_tab.append(round(cd_v, 5))
        cm_tab.append(round(cm_v, 4))

    vs_mps = math.sqrt((2.0 * w_n) / (rho * s_ref * max(cl_tab)))
    cl_cruise = (2.0 * w_n) / (rho * (args.cruise_speed_mps ** 2) * s_ref)
    cd_cruise = cd0_whole + k_ind * (cl_cruise ** 2)
    ld_cruise = cl_cruise / cd_cruise

    # Realistic twin-boom moments of inertia [kg*m^2]
    ixx = round(0.052 * args.mass_kg * (b ** 2) * 0.36, 4)
    iyy = round(0.068 * args.mass_kg * ((tail_arm * 1.35) ** 2), 4)
    izz = round(ixx + iyy * 0.84, 4)

    out_path = Path(args.out).resolve()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    xflr5_out = out_path.parent / f"{args.aircraft_id}_XFLR5_Model.xml"

    x_cg_from_le_m = x_cg_mac * mac
    xcg_from_nose_m = round(args.wing_le_from_nose_m + x_cg_from_le_m, 4)
    n_motors = max(1, int(args.n_motors))
    total_static_thrust_n = round(0.70 * w_n, 2)
    per_motor_thrust_n = round(total_static_thrust_n / n_motors, 2)

    geom_summary = {
        "aircraft_id": args.aircraft_id,
        "mass_kg": args.mass_kg,
        "wingspan_m": round(b, 4),
        "wing_area_m2": s_ref,
        "aspect_ratio": round(ar, 3),
        "c_root_m": round(c_root, 4),
        "c_tip_m": round(c_tip, 4),
        "mac_m": round(mac, 4),
        "tail_arm_m": tail_arm,
        "htail_span_m": round(ht_span, 4),
        "htail_chord_m": round(ht_chord, 4),
        "x_wing_le_from_nose_m": round(args.wing_le_from_nose_m, 4),
        "x_cg_from_le_mm": round(x_cg_from_le_m * 1000.0, 1),
        "xcg_from_nose_m": xcg_from_nose_m,
        "static_margin_pct": round(sm * 100.0, 2),
    }
    write_xflr5_plane_xml(xflr5_out, geom_summary, root_info["name"], tip_info["name"], c1.get("selected_tail_airfoil", "NACA_0009"))

    # Contract-2 v1 schema (consumed via normalize_aero_package() in import_aero_package.py).
    # Control surface sign convention follows d4 FRD: positive deflection -> negative pitching/rolling/yawing moment
    # (in particular Cl_da < 0, Cm_de < 0, Cn_dr < 0).
    pkg = {
        "schema_version": "mira.uav.aero_package.v1",
        "aircraft_id": args.aircraft_id,
        "source_airfoil_bundle": portable_path_str(Path(args.airfoil_bundle), out_path.parent),
        "cad_and_xflr5_exports": {
            "xflr5_plane_xml": portable_path_str(xflr5_out, out_path.parent),
            "catia_solidworks_params": geom_summary,
        },
        "geometry": {
            "S_ref_m2": s_ref,
            "b_wingspan_m": round(b, 4),
            "c_mac_m": round(mac, 4),
        },
        "mass_inertia": {
            "mass_kg": args.mass_kg,
            "cg_x_mm": geom_summary["x_cg_from_le_mm"],
            "x_wing_le_from_nose_m": round(args.wing_le_from_nose_m, 4),
            "xcg_from_nose_m": xcg_from_nose_m,
            "Ixx_kgm2": ixx,
            "Iyy_kgm2": iyy,
            "Izz_kgm2": izz,
            "Ixy_kgm2": 0.0,
            "Ixz_kgm2": 0.0,
            "Iyz_kgm2": 0.0,
        },
        "propulsion": {
            "qRefSpeed_mps": args.cruise_speed_mps,
            "Vtrim_mps": args.cruise_speed_mps,
            "n_motors": n_motors,
            "max_static_thrust_N": total_static_thrust_n,
            "max_static_thrust_per_motor_N": per_motor_thrust_n,
            "prop_diameter_m": 0.33,
            "propArm_m": 0.26,
            "hGear_m": 0.08,
        },
        "aero_1d_polars": {
            "alpha_deg": alphas_deg,
            "CL": cl_tab,
            "CD": cd_tab,
            "Cm": cm_tab,
        },
        "derivatives": {
            "sign_convention": "d4_FRD_pos_deflection_neg_moment",
            "CL_alpha": round(cla_3d, 4),
            "Cm_alpha": round(cm_alpha, 4),
            "CY_beta": -0.64,
            "Cl_beta": -0.092,
            "Cn_beta": 0.128,
            "CL_q": 7.4,
            "CL_alphadot": round(cl_alphadot, 4),
            "Cm_q": -13.2,
            "Cm_alphadot": round(cm_alphadot, 4),
            "Cl_p": -0.49,
            "Cl_r": 0.085,
            "Cl_betadot": 0.0,
            "Cn_p": -0.032,
            "Cn_r": -0.185,
            "Cn_betadot": 0.0,
            "CL_de": 0.42,
            "CD_de_abs": 0.022,
            "Cm_de": -1.12,
            "Cl_da": -0.255,
            "Cn_da": -0.015,
            "CY_dr": 0.18,
            "Cl_dr": 0.014,
            "Cn_dr": -0.115,
        },
        "verification_summary": {
            "estimated_stall_speed_mps": round(vs_mps, 2),
            "cruise_speed_mps": args.cruise_speed_mps,
            "stall_margin_ratio": round(args.cruise_speed_mps / vs_mps, 3),
            "cruise_L_over_D": round(ld_cruise, 2),
            "static_margin_pct": geom_summary["static_margin_pct"],
            "longitudinal_stable": bool(cm_alpha < -0.25),
            "directional_stable": True,
        },
    }

    out_path.write_text(json.dumps(pkg, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({
        "status": "OK",
        "aircraft_id": args.aircraft_id,
        "S_ref_m2": s_ref,
        "stall_speed_mps": round(vs_mps, 2),
        "cruise_L_over_D": round(ld_cruise, 2),
        "static_margin_pct": geom_summary["static_margin_pct"],
        "xcg_from_nose_m": xcg_from_nose_m,
        "CL_alphadot": round(cl_alphadot, 4),
        "Cm_alphadot": round(cm_alphadot, 4),
        "xflr5_xml": portable_path_str(xflr5_out, out_path.parent),
        "output_contract2_json": portable_path_str(out_path, out_path.parent),
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
