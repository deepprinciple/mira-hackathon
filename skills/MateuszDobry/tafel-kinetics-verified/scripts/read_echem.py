#!/usr/bin/env python3
"""Convert potentiostat exports to a clean two-column CSV (E_V, I_A) for tafel_analyze.py.

Supported: generic CSV/TXT (comma, semicolon, tab, space; decimal comma),
BioLogic EC-Lab text export (.mpt / .txt with "Nb header lines"),
Gamry .DTA (CURVE table). Prints the detected columns and units.

Examples:
  python3 read_echem.py lsv.mpt --out curve.csv
  python3 read_echem.py run.DTA --out curve.csv
  python3 read_echem.py data.csv --e-col "E (V vs RHE)" --i-col "j (mA/cm2)" --out curve.csv
Then: python3 tafel_analyze.py curve.csv --potential-unit V --current-unit A ...
"""
from __future__ import annotations

import argparse
import csv
import io
import re
import sys

import numpy as np

E_PATTERNS = [r"^ewe", r"^e\b", r"^e[\s_(/]", r"potential", r"^vf\b", r"^v[\s_(/]", r"^v$", r"^ecell", r"^we\(1\)\.potential"]
I_PATTERNS = [r"^<i>", r"^i\b", r"^i[\s_(/]", r"current", r"^im\b", r"^j[\s_(/]", r"^j$", r"^control/"]
UNIT_SCALE_E = {"v": 1.0, "mv": 1e-3}
UNIT_SCALE_I = {"a": 1.0, "ma": 1e-3, "ua": 1e-6, "µa": 1e-6, "μa": 1e-6, "na": 1e-9}


def _num(s):
    s = s.strip().replace("\u2212", "-")
    if re.fullmatch(r"[-+]?\d+,\d+([eE][-+]?\d+)?", s):
        s = s.replace(",", ".")
    return float(s)


def _unit(name, table):
    m = re.search(r"[/(\[]\s*([a-zA-Zµμ]+)", name) or re.search(r"_([a-zA-Zµμ]+)(?:_?cm2)?$", name)
    if not m:
        return None
    return table.get(m.group(1).lower().replace("cm2", ""))


def _pick(header, patterns, forced):
    if forced is not None:
        if forced in header:
            return header.index(forced)
        return int(forced)
    low = [h.strip().lower() for h in header]
    for p in patterns:
        for i, h in enumerate(low):
            if re.search(p, h):
                return i
    return None


def read_generic(text):
    lines = [ln for ln in text.splitlines() if ln.strip()]
    if not lines:
        sys.exit("The file is empty.")
    sample = "\n".join(lines[:50])
    semis = [ln.count(";") for ln in lines[:50]]
    if "\t" in sample:
        delim = "\t"
    elif min(semis) >= 1 and len(set(semis)) == 1:
        delim = ";"          # same number of semicolons on every line: semicolon-separated (decimal commas possible)
    else:
        delim = ";" if sample.count(";") > sample.count(",") else ","
    if delim == "," and re.search(r"\d,\d", sample) and ";" not in sample and "\t" not in sample:
        # could be decimal comma with space separation
        if len(lines[-1].split(",")) == 2 and " " in lines[-1]:
            delim = " "
    rows = list(csv.reader(io.StringIO("\n".join(lines)), delimiter=delim))
    if delim == " ":
        rows = [[c for c in r if c] for r in rows]
    header, data = None, []
    for r in rows:
        try:
            # keep column positions: an empty cell becomes NaN instead of shifting the columns
            data.append([_num(c) if c.strip() != "" else float("nan") for c in r])
        except ValueError:
            if not data:
                header = [c.strip() for c in r]
            continue
    if not data:
        sys.exit("No numeric rows found in the file.")
    width = max(len(r) for r in data)
    arr = np.full((len(data), width), np.nan)
    for k, r in enumerate(data):
        arr[k, :len(r)] = r
    if header is None or len(header) < width:
        header = (header or []) + [f"col{i}" for i in range(len(header or []), width)]
    return header[:width], arr


def read_mpt(text):
    m = re.search(r"Nb header lines\s*:\s*(\d+)", text)
    lines = text.splitlines()
    if m:
        n = int(m.group(1))
        header = lines[n - 1].split("\t")
        body = lines[n:]
    else:
        return read_generic(text)
    data = []
    for ln in body:
        parts = [p for p in ln.split("\t")]
        try:
            data.append([_num(p) for p in parts if p.strip() != ""])
        except ValueError:
            continue
    width = min(len(r) for r in data)
    header = [h.strip() for h in header if h.strip() != ""][:width]
    return header, np.array([r[:width] for r in data])


def read_dta(text):
    lines = text.splitlines()
    idx = [i for i, ln in enumerate(lines) if re.match(r"^CURVE\d*\t+TABLE", ln)]
    if not idx:
        raise ValueError("No CURVE TABLE found in .DTA file")
    i0 = idx[0]
    header = [h.strip() for h in lines[i0 + 1].split("\t")]
    data = []
    for ln in lines[i0 + 3:]:
        if not ln.startswith("\t"):
            if data:
                break
            continue
        row = []
        for c in ln.split("\t"):
            try:
                row.append(_num(c))
            except ValueError:
                row.append(np.nan)
        data.append(row)
    width = min(len(r) for r in data)
    arr = np.array([r[:width] for r in data], dtype=float)
    header = header[:width]
    # Gamry: Vf in V, Im in A
    return [("Vf/V" if h == "Vf" else "Im/A" if h == "Im" else h) for h in header], arr


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("file")
    p.add_argument("--e-col", default=None, help="potential column (name or 0-based index)")
    p.add_argument("--i-col", default=None, help="current column (name or 0-based index)")
    p.add_argument("--e-unit", choices=["V", "mV"], default=None, help="override detected potential unit")
    p.add_argument("--i-unit", choices=["A", "mA", "uA", "nA"], default=None, help="override detected current unit")
    p.add_argument("--cycle", type=int, default=None, help="keep only this cycle number (if a 'cycle number' column exists)")
    p.add_argument("--out", default="curve.csv")
    a = p.parse_args(argv)
    raw = open(a.file, "rb").read()
    for enc in ("utf-8-sig", "latin-1"):
        try:
            text = raw.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    low = a.file.lower()
    if low.endswith(".mpr"):
        sys.exit("Binary EC-Lab .mpr: export it as text (.mpt) in EC-Lab (File > Export as text) and rerun.")
    if low.endswith(".dta"):
        header, arr = read_dta(text)
    elif "Nb header lines" in text[:2000]:
        header, arr = read_mpt(text)
    else:
        header, arr = read_generic(text)
    ie = _pick(header, E_PATTERNS, a.e_col)
    ii = _pick(header, I_PATTERNS, a.i_col)
    if ie is None or ii is None or ie == ii:
        ie, ii = 0, 1
    if a.cycle is not None:
        ic = _pick(header, [r"cycle"], None)
        if ic is not None:
            arr = arr[arr[:, ic] == a.cycle]
    es = {"V": 1.0, "mV": 1e-3}[a.e_unit] if a.e_unit else (_unit(header[ie], UNIT_SCALE_E) or 1.0)
    is_ = {"A": 1.0, "mA": 1e-3, "uA": 1e-6, "nA": 1e-9}[a.i_unit] if a.i_unit else (_unit(header[ii], UNIT_SCALE_I) or 1e-3)
    E = arr[:, ie] * es
    I = arr[:, ii] * is_
    ok = np.isfinite(E) & np.isfinite(I)
    with open(a.out, "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["E_V", "I_A"])
        for e, i in zip(E[ok], I[ok]):
            w.writerow([f"{e:.6g}", f"{i:.6g}"])
    print(f"columns: {header}")
    print(f"potential <- '{header[ie]}' x{es:g} V ; current <- '{header[ii]}' x{is_:g} A ; {int(ok.sum())} points -> {a.out}")
    if not a.i_unit and _unit(header[ii], UNIT_SCALE_I) is None:
        print("WARNING: current unit not found in header; assumed mA. Use --i-unit to override.")
    if "cm" in header[ii].lower():
        print("NOTE: current column looks like a density (per cm2); run tafel_analyze.py without --area.")


if __name__ == "__main__":
    main()
