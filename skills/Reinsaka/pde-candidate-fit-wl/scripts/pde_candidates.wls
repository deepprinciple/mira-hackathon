(* ========================================================================= *)
(* pde_candidates.wls \:2014 PDE candidate discovery & fitting (weak-form SINDy)  *)
(* Invoked via: math -script pde_candidates.wls <command> [options]          *)
(* All human-facing strings are Chinese; file must stay ASCII (use \:xxxx).  *)
(* ========================================================================= *)

$CharacterEncoding = "UTF8";

(* ---------------- basic utilities ---------------- *)

die[msg_String, code_Integer:1] := (
  WriteString[$Output, "\:9519\:8bef: " <> msg <> "\n"];
  Exit[code]
);

$quiet = False;
note[msg_String] := If[!$quiet, WriteString[$Output, "[pde] " <> msg <> "\n"]];

ensureDir[d_String] := If[!DirectoryQ[d], CreateDirectory[d, CreateIntermediateDirectories -> True]];

jsonSafe[e_] := e /. {
    Missing[___] -> Null, Indeterminate -> Null, $Failed -> Null,
    Infinity -> "Infinity", DirectedInfinity[-1] -> "-Infinity",
    ComplexInfinity -> Null
  };
toJSON[e_] := ExportString[jsonSafe[e], "JSON"];

fmtN[v_?NumericQ] := Module[{x = N[v], e, m},
  Which[
    x == 0., "0",
    1.*^-4 <= Abs[x] < 1.*^6,
    StringTrim@ToString@NumberForm[x, {10, 6}, ExponentFunction -> (Null &)],
    True,
    e = Floor[Log10[Abs[x]]]; m = x/10.^e;
    StringTrim@ToString@NumberForm[m, {5, 4}, ExponentFunction -> (Null &)] <>
      "e" <> ToString[e]]];
fmtT[v_?NumericQ] := StringTrim@ToString@NumberForm[N[v], {8, 4}, ExponentFunction -> (Null &)];

toNum[s_] := Module[{str = StringTrim@ToString[s], v},
  If[!StringMatchQ[str, (DigitCharacter | "." | "-" | "+" | "e" | "E" | "*" | "^") ..],
    die["\:65e0\:6cd5\:89e3\:6790\:6570\:503c: " <> str]];
  v = Quiet@ToExpression[str];
  If[NumericQ[v], N[v], die["\:65e0\:6cd5\:89e3\:6790\:6570\:503c: " <> str]]
];

toNumList[s_String] := toNum /@ Select[StringSplit[s, ","], StringTrim[#] =!= "" &];

(* ---------------- command line parsing ---------------- *)
(* On Windows `math -script`, $ScriptCommandLine is empty; arguments are      *)
(* taken from $CommandLine after the script path (verified on 14.0).          *)

flagKeys = {"version", "help", "profile", "discover", "discover-only",
  "solve", "solve-all", "pipeline", "smooth", "refine", "skip-third-order",
  "stitch-segments", "auto-segment"};

pde$tokens = Module[{idx},
  idx = Flatten@Position[$CommandLine,
      s_String /; StringEndsQ[ToLowerCase[s], ".wls"], {1}, Heads -> False];
  If[idx === {}, Drop[$CommandLine, 1], Drop[$CommandLine, Last@idx]]
];

parseArgs[toks_List] := Module[{o = <||>, i = 1, n = Length[toks], t, key},
  While[i <= n,
    t = toks[[i]];
    If[!StringQ[t] || !StringStartsQ[t, "--"],
      die["\:65e0\:6cd5\:8bc6\:522b\:7684\:53c2\:6570: " <> ToString[t]]];
    key = StringDrop[t, 2];
    If[MemberQ[flagKeys, key],
      o[key] = True; i += 1,
      If[i < n && !(StringQ[toks[[i + 1]]] && StringStartsQ[toks[[i + 1]], "--"]),
        o[key] = toks[[i + 1]]; i += 2,
        o[key] = True; i += 1
      ]
    ]
  ];
  o
];

optQ[o_, k_] := KeyExistsQ[o, k];
optVal[o_, k_] := If[StringQ[o[k]], o[k],
  die["\:53c2\:6570 --" <> k <> " \:7f3a\:5c11\:53d6\:503c"]];
getStr[o_, k_, def_] := If[StringQ[o[k]], o[k], def];
getNum[o_, k_, def_] := If[StringQ[o[k]], toNum[o[k]], def];

(* ---------------- version / help ---------------- *)

doVersion[] := (
  WriteString[$Output, "Wolfram \:5185\:6838\:7248\:672c: " <> $Version <> "\n"];
  WriteString[$Output, "\:7248\:672c\:53f7: " <> ToString[$VersionNumber] <> "\n"];
  If[$VersionNumber < 12.3,
    die["\:9700\:8981 Wolfram 12.3 \:6216\:66f4\:9ad8\:7248\:672c\:ff0c\:5f53\:524d\:4e3a " <> $Version]];
  WriteString[$Output, "\:7248\:672c\:68c0\:67e5\:901a\:8fc7 (>= 12.3)\n"];
  Exit[0]
);

doHelp[] := (
  WriteString[$Output, StringJoin[
    "pde_candidates.wls \:2014 PDE \:5019\:9009\:65b9\:7a0b\:53d1\:73b0\:4e0e\:62df\:5408 (\:5f31\:5f62\:5f0f SINDy + NDSolve)\n",
    "\n",
    "\:7528\:6cd5: math -script pde_candidates.wls <\:547d\:4ee4> [\:9009\:9879]\n",
    "\n",
    "\:547d\:4ee4:\n",
    "  --version                 \:6253\:5370\:5185\:6838\:7248\:672c\:5e76\:68c0\:67e5 >= 12.3\n",
    "  --profile                 \:6570\:636e\:6982\:51b5\:5206\:6790\:ff0c\:5411 stdout \:8f93\:51fa JSON\n",
    "  --discover                \:53d1\:73b0\:5019\:9009\:65b9\:7a0b\:5e76\:9010\:4e2a\:6c42\:89e3\:5bf9\:6bd4\n",
    "  --discover --discover-only  \:53ea\:8f93\:51fa\:5019\:9009\:65b9\:7a0b (candidates.json)\n",
    "  --solve --equation \"u_t = 0.1*u_xx\"  \:6c42\:89e3\:6307\:5b9a\:65b9\:7a0b\:5e76\:4e0e\:6570\:636e\:5bf9\:6bd4\n",
    "  --solve-all --candidates candidates.json  \:9010\:4e2a\:6c42\:89e3\:5019\:9009\:5e76\:6392\:540d\n",
    "  --pipeline --spec answers.json  \:4e00\:7ad9\:5f0f (\:6309\:7528\:6237\:786e\:8ba4\:7684\:53c2\:6570\:8dd1\:5b8c)\n",
    "  --stitch-segments --segments \"w1=dir1;w2=dir2\"  \:628a\:5404\:6bb5\:5bf9\:6bd4\:56fe\:62fc\:63a5\:4e3a\:603b\:5bf9\:6bd4\:56fe (comparison_segments.png)\n",
    "  --auto-segment            ODE \:6570\:636e\:6309\:5206\:6bb5\:7ebf\:6027+BIC \:81ea\:52a8\:5207\:6bb5 (seg1.csv.., segments.json)\n",
    "\n",
    "\:5e38\:7528\:9009\:9879:\n",
    "  --input data.csv --x-col x --t-col t --u-col u\n",
    "  --start t0 --end t1 --trim a,b --domain x0,x1\n",
    "  --library \"1,u,u_x,u_xx,u_xxx,u^2,u*u_x,u^2*u_x,u^3\"  \:6216 --library-file lib.txt\n",
    "  --family first|second|both --max-terms 3 --thresholds \"0.02,0.05,0.1,0.2\" --folds 5 --smooth --seed 1\n",
    "  --boundary-col <\:8fb9\:754c\:6e29\:5ea6\:5217\:540d> --bc-model data|exp|spline|poly|const\n",
    "  --bc-types dirichlet,robin --bc-values \"0,h=fit,T=col\"\n",
    "  --init first-slice|zero-velocity --refine --top-k 6 --out-dir out\n",
    "  --help                      \:663e\:793a\:672c\:5e2e\:52a9\n",
    "\n",
    "\:6ce8: \:53ea\:6709 t\:3001u \:4e24\:5217\:7684 CSV \:4f1a\:81ea\:52a8\:6309 ODE \:6a21\:5f0f\:5904\:7406 du/dt = f(u)\:ff08\:591a\:9879\:5f0f\:5e93 + Michaelis-Menten\:ff09\n"
  ]];
  Exit[0]
);

(* ---------------- CSV loading & grid ---------------- *)

toCell[v_] := Which[
  NumericQ[v], N[v],
  StringQ[v] && StringMatchQ[StringTrim[v], NumberString], ToExpression[StringTrim[v]],
  True, Missing[]
];

colIdx[header_List, name_String] := Module[{pos},
  pos = Flatten@Position[ToLowerCase /@ header, ToLowerCase@StringTrim[name]];
  If[pos === {}, Missing[], First@pos]
];

loadData[o_] := Module[{file, raw, header, data, xi, ti, ui, bci, xv, tv, uv, bv,
    xcol, tcol, ucol, keep, n0, dropped = 0},
  file = optVal[o, "input"];
  If[!FileExistsQ[file], die["\:627e\:4e0d\:5230\:8f93\:5165\:6587\:4ef6: " <> file]];
  raw = Quiet@Import[file, "CSV"];
  If[!ListQ[raw] || Length[raw] < 2,
    die["CSV \:8bfb\:53d6\:5931\:8d25\:6216\:5185\:5bb9\:4e3a\:7a7a: " <> file]];
  header = StringTrim /@ (ToString /@ raw[[1]]);
  data = Map[toCell, Rest[raw], {2}];
  xcol = getStr[o, "x-col", "x"]; tcol = getStr[o, "t-col", "t"]; ucol = getStr[o, "u-col", "u"];
  xi = colIdx[header, xcol]; ti = colIdx[header, tcol]; ui = colIdx[header, ucol];
  If[MissingQ[xi] || MissingQ[ti] || MissingQ[ui],
    die["\:627e\:4e0d\:5230\:6240\:9700\:5217 (" <> xcol <> "/" <> tcol <> "/" <> ucol <>
        ")\:3002\:5b9e\:9645\:5217\:540d: " <> StringRiffle[header, ", "] <>
        "\:3002\:8bf7\:7528 --x-col/--t-col/--u-col \:6307\:5b9a\:3002"]];
  bci = If[StringQ[o["boundary-col"]], colIdx[header, o["boundary-col"]], Missing[]];
  If[StringQ[o["boundary-col"]] && MissingQ[bci],
    die["\:627e\:4e0d\:5230\:8fb9\:754c\:901a\:9053\:5217: " <> o["boundary-col"]]];
  n0 = Length[data];
  xv = data[[All, xi]]; tv = data[[All, ti]]; uv = data[[All, ui]];
  keep = MapThread[NumericQ[#1] && NumericQ[#2] && NumericQ[#3] &, {xv, tv, uv}];
  dropped = Count[keep, False];
  xv = Pick[xv, keep]; tv = Pick[tv, keep]; uv = Pick[uv, keep];
  bv = If[MissingQ[bci], Missing[], Pick[data[[All, bci]], keep]];
  (* time window *)
  If[StringQ[o["start"]], keep = tv >= toNum[o["start"]]; xv = Pick[xv, keep]; tv = Pick[tv, keep];
    uv = Pick[uv, keep]; If[!MissingQ[bv], bv = Pick[bv, keep]]];
  If[StringQ[o["end"]], keep = tv <= toNum[o["end"]]; xv = Pick[xv, keep]; tv = Pick[tv, keep];
    uv = Pick[uv, keep]; If[!MissingQ[bv], bv = Pick[bv, keep]]];
  (* x domain *)
  If[StringQ[o["domain"]],
    Module[{d = toNumList[o["domain"]]},
      If[Length[d] =!= 2, die["--domain \:9700\:8981\:4e24\:4e2a\:503c: x0,x1"]];
      keep = (xv >= d[[1]]) && (xv <= d[[2]]) & /@ Transpose[{xv}];
      keep = Thread[(xv >= d[[1]]) && (xv <= d[[2]])];
      xv = Pick[xv, keep]; tv = Pick[tv, keep]; uv = Pick[uv, keep];
      If[!MissingQ[bv], bv = Pick[bv, keep]]]];
  If[Length[xv] < 10, die["\:6709\:6548\:6570\:636e\:70b9\:8fc7\:5c11 (" <> ToString[Length[xv]] <> ")\:ff0c\:65e0\:6cd5\:5206\:6790"]];
  <|"header" -> header, "x" -> xv, "t" -> tv, "u" -> uv, "bc" -> bv,
    "xcol" -> xcol, "tcol" -> tcol, "ucol" -> ucol, "dropped" -> dropped,
    "nraw" -> n0, "file" -> file,
    "extraCols" -> Complement[header, {xcol, tcol, ucol,
       If[StringQ[o["boundary-col"]], o["boundary-col"], ""]}]|>
];

buildGrid[dat_] := Module[{xv = dat["x"], tv = dat["t"], uv = dat["u"],
    xs, ts, nx, nt, xmap, tmap, U, missing, dxs, dts, regx, regt, i, ta, tb},
  xs = Sort@DeleteDuplicates[xv];
  ts = Sort@DeleteDuplicates[tv];
  nx = Length[xs]; nt = Length[ts];
  xmap = AssociationThread[xs, Range[nx]];
  tmap = AssociationThread[ts, Range[nt]];
  U = ConstantArray[Missing[], {nt, nx}];
  Do[U[[tmap[tv[[i]]], xmap[xv[[i]]]]] = uv[[i]], {i, Length[xv]}];
  missing = Count[U, _Missing, {2}];
  dxs = Differences[xs]; dts = Differences[ts];
  regx = nx > 1 && (Max[Abs[dxs - Mean[dxs]]] <= 0.02*Abs[Mean[dxs]]);
  regt = nt > 1 && (Max[Abs[dts - Mean[dts]]] <= 0.02*Abs[Mean[dts]]);
  (* trim time slices *)
  If[StringQ[$opt["trim"]],
    Module[{ab = toNumList[$opt["trim"]], a, b},
      If[Length[ab] =!= 2, die["--trim \:9700\:8981\:4e24\:4e2a\:503c: \:524d\:820d\:65f6\:95f4\:7247,\:540e\:820d\:65f6\:95f4\:7247"]];
      {a, b} = Round[ab];
      If[a + b >= nt - 2, die["--trim \:820d\:5f03\:8fc7\:591a\:ff0c\:5269\:4f59\:65f6\:95f4\:7247\:4e0d\:8db3"]];
      ts = ts[[a + 1 ;; nt - b]]; U = U[[a + 1 ;; nt - b]]; nt = Length[ts];
      tmap = AssociationThread[ts, Range[nt]]]];
  <|"xs" -> xs, "ts" -> ts, "U" -> U, "nx" -> nx, "nt" -> nt,
    "regular" -> (regx && regt), "regx" -> regx, "regt" -> regt,
    "dx" -> If[nx > 1, Mean[dxs], Missing[]], "dt" -> If[nt > 1, Mean[dts], Missing[]],
    "missing" -> missing,
    "bcpairs" -> If[MissingQ[dat["bc"]], Missing[],
      Module[{pairs = SortBy[DeleteDuplicatesBy[
          Select[Transpose[{dat["t"], dat["bc"]}], NumericQ[#[[2]]] &], First], First]},
        If[Length[pairs] < 2, Missing[], pairs]]]|>
];

(* ---------------- profile ---------------- *)

estimateNoise[U_List] := Module[{rows, sig},
  rows = Select[U, AllTrue[#, NumericQ] &];
  If[Length[rows] < 3, Return[Missing[]]];
  sig = Table[
    Module[{d2 = Differences[r, 2]},
      If[Length[d2] < 3, Missing[], Sqrt[Mean[d2^2]/6]]],
    {r, rows[[2 ;; -2]]}];
  sig = DeleteMissing[sig];
  If[sig === {}, Missing[], Median[sig]]
];

shapeHints[g_] := Module[{U = g["U"], ts = g["ts"], xs = g["xs"], amp, mid,
    peakEarly, peakLate, col, hints = {}, corr},
  If[g["missing"] > 0, Return[{"\:7f51\:683c\:6709\:7f3a\:6d4b\:ff0c\:672a\:505a\:5f62\:6001\:63d0\:793a"}]];
  amp = Max[Abs[#]] & /@ U;
  corr = Quiet@Check[Correlation[ts, amp], 0];
  Which[corr < -0.5, AppendTo[hints, "\:632f\:5e45\:968f\:65f6\:95f4\:8870\:51cf (\:6269\:6563/\:8870\:51cf\:578b)"],
    corr > 0.5, AppendTo[hints, "\:632f\:5e45\:968f\:65f6\:95f4\:589e\:957f (\:53cd\:5e94\:589e\:957f\:578b)"],
    True, AppendTo[hints, "\:632f\:5e45\:57fa\:672c\:5e73\:7a33"]];
  mid = U[[Round[g["nt"]/2]]];
  peakEarly = xs[[First@Ordering[Abs[U[[Max[1, Round[g["nt"]/10]]]]], -1]]];
  peakLate = xs[[First@Ordering[Abs[U[[-1]]], -1]]];
  If[Abs[peakLate - peakEarly] > 3*g["dx"],
    AppendTo[hints, "\:5cf0\:503c\:4f4d\:7f6e\:968f\:65f6\:95f4\:660e\:663e\:5e73\:79fb (\:7591\:4f3c\:884c\:6ce2/\:5bf9\:6d41)"]];
  Module[{pk = 0, i},
    Do[If[mid[[i]] > mid[[i - 1]] && mid[[i]] > mid[[i + 1]] &&
        Abs[mid[[i]]] > 0.2*Max[Abs[mid]], pk++], {i, 2, Length[mid] - 1}];
    If[pk > 1, AppendTo[hints, "\:7a7a\:95f4\:591a\:5cf0\:7ed3\:6784"],
      AppendTo[hints, "\:7a7a\:95f4\:5355\:5cf0\:7ed3\:6784"]]];
  col = U[[All, Round[g["nx"]/2]]];
  Module[{sg = Sign[col - Mean[col]], changes},
    changes = Total[Unitize[Abs[Differences[DeleteCases[sg, 0]]]]];
    If[changes >= 3, AppendTo[hints, "\:65f6\:95f4\:4e0a\:5b58\:5728\:632f\:8361 (\:53ef\:80fd\:6ce2\:52a8/\:8c10\:632f\:578b\:ff0c\:5efa\:8bae --family both)"]]];
  hints
];

doProfile[o_] := Module[{dat, g, U, noiseV, urange, hints, ok, reasons = {}, prof, bcInfo, tvar},
  dat = loadData[o];
  g = buildGrid[dat];
  $opt = o;
  U = g["U"];
  noiseV = estimateNoise[U];
  urange = If[g["missing"] == 0, Max[U] - Min[U],
    Module[{v = DeleteMissing[Flatten[U]]}, Max[v] - Min[v]]];
  hints = shapeHints[g];
  tvar = If[g["missing"] == 0, Max[Abs[g["U"] - ConstantArray[g["U"][[1]], g["nt"]]]], Missing[]];
  If[!g["regular"], AppendTo[reasons, "\:7f51\:683c\:4e0d\:89c4\:5219 (\:9700\:63d2\:503c\:5230\:89c4\:5219\:7f51\:683c\:624d\:80fd\:505a\:53d1\:73b0)"]];
  If[g["missing"] > 0, AppendTo[reasons, "\:7f51\:683c\:5b58\:5728 " <> ToString[g["missing"]] <> " \:4e2a\:7f3a\:6d4b\:70b9"]];
  If[g["nx"] < 24, AppendTo[reasons, "\:7a7a\:95f4\:70b9\:6570 nx=" <> ToString[g["nx"]] <> " < 24"]];
  If[g["nt"] < 10, AppendTo[reasons, "\:65f6\:95f4\:70b9\:6570 nt=" <> ToString[g["nt"]] <> " < 10"]];
  If[NumericQ[tvar] && tvar <= 1.*^-10*Max[urange, 1.*^-30],
    AppendTo[reasons, "\:6570\:636e\:5728\:65f6\:95f4\:4e0a\:5b8c\:5168\:4e0d\:53d8\:ff08\:7a33\:6001\:89e3\:ff09\:ff1a\:7f3a\:5c11\:65f6\:95f4\:6f14\:5316\:4fe1\:606f\:ff0c\:65e0\:6cd5\:8fa8\:8bc6 u_t"]];
  ok = reasons === {};
  bcInfo = If[MissingQ[g["bcpairs"]], Null,
    <|"column" -> o["boundary-col"], "t_range" -> {Min[g["bcpairs"][[All, 1]]], Max[g["bcpairs"][[All, 1]]]},
      "value_range" -> {Min[g["bcpairs"][[All, 2]]], Max[g["bcpairs"][[All, 2]]]}|>];
  prof = <|"file" -> dat["file"], "n_rows" -> dat["nraw"],
    "dropped_rows" -> dat["dropped"],
    "columns" -> dat["header"],
    "mapping" -> <|"x" -> dat["xcol"], "t" -> dat["tcol"], "u" -> dat["ucol"]|>,
    "x_range" -> {Min[g["xs"]], Max[g["xs"]]},
    "t_range" -> {Min[g["ts"]], Max[g["ts"]]},
    "u_range" -> {Min[Cases[Flatten[U], _?NumericQ]], Max[Cases[Flatten[U], _?NumericQ]]},
    "nx" -> g["nx"], "nt" -> g["nt"],
    "regular_grid" -> g["regular"], "dx" -> g["dx"], "dt" -> g["dt"],
    "missing_cells" -> g["missing"],
    "temporal_variation" -> tvar,
    "noise_sigma" -> noiseV,
    "noise_relative" -> If[NumericQ[noiseV] && NumericQ[urange] && urange > 0, noiseV/urange, Null],
    "boundary_channel" -> bcInfo,
    "other_columns" -> dat["extraCols"],
    "shape_hints" -> hints,
    "discovery_suitable" -> ok,
    "discovery_notes" -> If[ok,
      {"\:7f51\:683c\:5b8c\:6574\:89c4\:5219\:ff0c\:9002\:5408\:505a\:5019\:9009\:65b9\:7a0b\:53d1\:73b0"}, reasons],
    "suggested_library" -> "1,u,u_x,u_xx,u_xxx,u^2,u*u_x,u^2*u_x,u^3",
    "suggested_family" -> If[AnyTrue[hints, StringContainsQ[#, "\:632f\:8361"] &], "both", "first"],
    "recommended" -> <|
      "family" -> If[AnyTrue[hints, StringContainsQ[#, "\:632f\:8361"] &], "both", "first"],
      "max_terms" -> 3, "thresholds" -> "0.02,0.05,0.1,0.2", "folds" -> 5,
      "smooth" -> (NumericQ[noiseV] && NumericQ[urange] && urange > 0 && noiseV/urange > 0.005)|>|>;
  If[StringQ[o["out-dir"]],
    ensureDir[o["out-dir"]];
    Export[FileNameJoin[{o["out-dir"], "profile.json"}], jsonSafe[prof], "JSON"]];
  WriteString[$Output, toJSON[prof] <> "\n"];
  g
];

(* ---------------- weak-form SINDy ---------------- *)

allowedTerms = {"1", "u", "u_x", "u_xx", "u_xxx", "u_xxxx", "u^2", "u*u_x", "u^2*u_x", "u^3", "u_t"};

(* term -> {power of u, x-derivative order, t-derivative order, prefactor} *)
termSpec = <|
  "1" -> {0, 0, 0, 1}, "u" -> {1, 0, 0, 1}, "u^2" -> {2, 0, 0, 1}, "u^3" -> {3, 0, 0, 1},
  "u_x" -> {1, 1, 0, -1}, "u_xx" -> {1, 2, 0, 1}, "u_xxx" -> {1, 3, 0, -1},
  "u_xxxx" -> {1, 4, 0, 1},
  "u*u_x" -> {2, 1, 0, -1/2}, "u^2*u_x" -> {3, 1, 0, -1/3},
  "u_t" -> {1, 0, 1, -1}|>;

targetSpec = <|"first" -> {1, 0, 1, -1}, "second" -> {1, 0, 2, 1}|>;

dphi[k_] := dphi[k] = Module[{z}, Function[z, Evaluate[D[(1 - z^2)^5, {z, k}]]]];

phi1D[grid_List, c_, s_, k_] := Module[{f = dphi[k]},
  Map[Function[gg, If[Abs[gg - c] < s, f[(gg - c)/s]/N[s^k], 0.]], grid]];

buildBank[xs_List, ts_List] := Module[{nx = Length[xs], nt = Length[ts],
    dx, dt, rxList, rtList, mx, mt, ncx, nct, cxIdx, ctIdx, xparts, tparts, bank},
  dx = xs[[2]] - xs[[1]]; dt = ts[[2]] - ts[[1]];
  wxList = Select[{7, 11, 15}, # <= Max[4, Floor[(nx - 3)/2] - 1] &];
  If[wxList === {}, wxList = {Max[3, Floor[(nx - 3)/2] - 1]}];
  wtList = Select[{7, 11, 15}, # <= Max[4, Floor[(nt - 3)/2] - 1] &];
  If[wtList === {}, wtList = {Max[3, Floor[(nt - 3)/2] - 1]}];
  rxList = N[wxList*dx]; rtList = N[wtList*dt];
  mx = Max[wxList] + 1; mt = Max[wtList] + 1;
  ncx = Max[2, Min[12, nx - 2*mx + 1]]; nct = Max[2, Min[10, nt - 2*mt + 1]];
  cxIdx = DeleteDuplicates@Round@Subdivide[mx + 1., nx - mx, ncx - 1];
  ctIdx = DeleteDuplicates@Round@Subdivide[mt + 1., nt - mt, nct - 1];
  xparts = Flatten[
    Table[Table[phi1D[xs, xs[[ci]], rx, k], {k, 0, 4}], {ci, cxIdx}, {rx, rxList}], 1];
  tparts = Flatten[
    Table[Table[phi1D[ts, ts[[cj]], rt, k], {k, 0, 2}], {cj, ctIdx}, {rt, rtList}], 1];
  bank = Flatten[Outer[{#1, #2} &, xparts, tparts, 1], 1];
  {bank, dx, dt}
];

buildBankPair[xs_List, ts_List, wx_Integer, wt_Integer] := Module[
  {nx = Length[xs], nt = Length[ts], dx, dt, sx, st, mx, mt, ncx, nct,
   cxIdx, ctIdx, xparts, tparts, bank},
  dx = xs[[2]] - xs[[1]]; dt = ts[[2]] - ts[[1]];
  sx = N[wx*dx]; st = N[wt*dt];
  mx = wx + 1; mt = wt + 1;
  ncx = Max[2, Min[12, nx - 2*mx + 1]]; nct = Max[2, Min[10, nt - 2*mt + 1]];
  cxIdx = DeleteDuplicates@Round@Subdivide[mx + 1., nx - mx, ncx - 1];
  ctIdx = DeleteDuplicates@Round@Subdivide[mt + 1., nt - mt, nct - 1];
  xparts = Table[Table[phi1D[xs, xs[[ci]], sx, k], {k, 0, 4}], {ci, cxIdx}];
  tparts = Table[Table[phi1D[ts, ts[[cj]], st, k], {k, 0, 2}], {cj, ctIdx}];
  bank = Flatten[Outer[{#1, #2} &, xparts, tparts, 1], 1];
  {bank, dx, dt}
];

weakFeat[Umats_List, xv_List, tv_List, spec_List, dx_, dt_] := Module[
  {pow = spec[[1]], kx = spec[[2]], kt = spec[[3]], fac = spec[[4]]},
  N[fac*dx*dt*(tv[[kt + 1]] . (Umats[[pow + 1]] . xv[[kx + 1]]))]
];

stlsq[thM_List, b_List, lam_] := Module[{p = Length[First[thM]], xi, keep, sub, xiNew, it = 0},
  xi = Quiet@Check[LeastSquares[thM, b], ConstantArray[0., p]];
  While[it < 15,
    keep = Abs[xi] >= lam;
    If[!AnyTrue[keep, TrueQ], Return[ConstantArray[0., p]]];
    If[AllTrue[keep, TrueQ], Break[]];
    sub = Flatten@Position[keep, True];
    xiNew = ConstantArray[0., p];
    xiNew[[sub]] = Quiet@Check[LeastSquares[thM[[All, sub]], b], ConstantArray[0., Length[sub]]];
    If[Max[Abs[xiNew - xi]] < 1.*^-10, xi = xiNew; Break[]];
    xi = xiNew; it++];
  xi
];

classicName[terms_List, family_String] := Module[{s = Sort[terms]},
  Which[
    family == "second" && s == {"u_xx"}, "wave equation (\:6ce2\:52a8\:65b9\:7a0b)",
    family == "second" && s == Sort[{"u_xx", "u_t"}], "telegraph equation (\:7535\:62a5\:65b9\:7a0b)",
    family == "second" && s == Sort[{"u_xx", "u_t", "u"}], "telegraph / Klein-Gordon type",
    family == "second" && s == Sort[{"u", "u_xx"}], "Klein-Gordon equation (Klein-Gordon \:65b9\:7a0b)",
    s == {"u_xx"}, "heat/diffusion equation (\:70ed\:4f20\:5bfc/\:6269\:6563\:65b9\:7a0b)",
    s == {"u_x"}, "advection equation (\:5355\:5411\:5bf9\:6d41\:65b9\:7a0b)",
    s == Sort[{"u_x", "u_xx"}], "advection-diffusion equation (\:5bf9\:6d41-\:6269\:6563\:65b9\:7a0b)",
    s == {"u*u_x"}, "inviscid Burgers equation (\:65e0\:9ecf Burgers \:65b9\:7a0b)",
    s == Sort[{"u_xx", "u*u_x"}], "Burgers equation",
    s == Sort[{"u*u_x", "u_xxx"}], "KdV equation (KdV \:65b9\:7a0b)",
    s == Sort[{"u*u_x", "u_xx", "u_xxxx"}], "Kuramoto-Sivashinsky equation (KS \:65b9\:7a0b)",
    s == Sort[{"u", "u^2", "u_xx"}], "Fisher-KPP equation (Fisher-KPP \:53cd\:5e94\:6269\:6563\:65b9\:7a0b)",
    s == Sort[{"u", "u_xx"}], "linear reaction-diffusion",
    s == Sort[{"u", "u^2"}], "logistic reaction (no diffusion)",
    True, ""]
];

eqString[terms_List, coefs_List, family_String] := Module[{head, parts},
  head = If[family == "first", "u_t = ", "u_tt = "];
  parts = MapThread[fmtN[#1] <> "*" <> #2 &, {coefs, terms}];
  head <> StringReplace[StringJoin @@ Riffle[parts, " + "], "+ -" -> "- "]
];

fitSupport[X_List, b_List, supp_List, folds_Integer, seed_Integer] := Module[
  {Xs = X[[All, supp]], n = Length[b], k = Length[supp], cf, res, rss, tss, r2, bic,
   sv, cond, se, sig2, ord, fa, cvErrs, tr, va, cftr},
  cf = Quiet@Check[LeastSquares[Xs, b], ConstantArray[0., k]];
  res = Xs . cf - b; rss = res . res;
  rss = Max[rss, 1.*^-300];
  tss = Total[(b - Mean[b])^2];
  r2 = If[tss > 0, 1 - rss/tss, 1.];
  bic = n*Log[rss/n] + k*Log[n];
  sv = Quiet@SingularValueList[Xs];
  cond = If[Length[sv] < k || Last[sv] <= 0, Infinity, First[sv]/Last[sv]];
  sig2 = rss/Max[n - k, 1];
  se = Quiet@Check[Sqrt[Abs@Diagonal[sig2*PseudoInverse[Transpose[Xs] . Xs]]],
    ConstantArray[Missing[], k]];
  SeedRandom[seed];
  ord = RandomSample[Range[n]];
  fa = Flatten@Position[Flatten[Table[ConstantArray[j, Ceiling[n/folds]], {j, folds}]][[ ;; n]], _?NumericQ];
  fa = Take[Flatten[Table[ConstantArray[j, Ceiling[n/folds]], {j, folds}]], n][[ord]];
  cvErrs = Table[
    tr = Flatten@Position[fa, Except[j, _Integer]];
    va = Flatten@Position[fa, j];
    cftr = Quiet@Check[LeastSquares[Xs[[tr]], b[[tr]]], ConstantArray[0., k]];
    Module[{e = Xs[[va]] . cftr - b[[va]]},
      (e . e)/Max[b[[va]] . b[[va]], 1.*^-300]],
    {j, folds}];
  <|"coefficients" -> cf, "std_errors" -> se, "r2" -> r2, "bic" -> bic,
    "cond" -> cond, "cv_error" -> Mean[cvErrs]|>
];

pruneCand[c_Association, lib_List, allSubs_List, scored_List, family_String] := Module[
  {cc = c, supp, se, cf, pos, j, idx},
  Do[
    supp = cc["support"]; se = cc["std_errors"]; cf = cc["coefficients"];
    If[!ListQ[supp] || Length[supp] <= 1 || !ListQ[se] || !ListQ[cf], Break[]];
    pos = Select[Range[Length[supp]],
      NumericQ[se[[#]]] && se[[#]] > 0 && NumericQ[cf[[#]]] && Abs[cf[[#]]] < 2*se[[#]] &];
    If[pos === {}, Break[]];
    j = pos[[First@Ordering[Abs[cf[[pos]]/se[[pos]]], 1]]];
    supp = DeleteCases[supp, supp[[j]]];
    idx = Position[allSubs, supp];
    If[supp === {} || idx === {}, Break[]];
    cc = Join[<|"family" -> family, "terms" -> lib[[supp]],
        "equation" -> eqString[lib[[supp]], scored[[idx[[1, 1]]]]["coefficients"], family],
        "classic" -> classicName[lib[[supp]], family], "support" -> supp,
        "tf_width" -> cc["tf_width"]|>, scored[[idx[[1, 1]]]]];
  , 8];
  cc
];

discoverFamily[g_, lib_List, family_String, maxTerms_Integer, thresholds_List,
    folds_Integer, seed_Integer, smoothQ_] := Module[
  {U = g["U"], xs = g["xs"], ts = g["ts"], Umats, specs, nx, nt,
   wxList, wtList, allSubs, bank, dx, dt, thM, b, colN, thN,
   stlsqSupports, scored, minCV, bestComboCV = Infinity, bestCombo,
   bestScored, bestStlsq = {}, bestBIC, keepIdx, cands},
  If[smoothQ, U = ListConvolve[GaussianMatrix[{3, 1.5}], U, {4, 4}, "Fixed"]];
  Umats = {ConstantArray[1., Dimensions[U]], U, U*U, U*U*U};
  specs = termSpec /@ lib;
  nx = Length[xs]; nt = Length[ts];
  wxList = Select[{7, 11, 15}, # <= Max[4, Floor[(nx - 3)/2] - 1] &];
  If[wxList === {}, wxList = {Max[3, Floor[(nx - 3)/2] - 1]}];
  wtList = Select[{7, 11, 15}, # <= Max[4, Floor[(nt - 3)/2] - 1] &];
  If[wtList === {}, wtList = {Max[3, Floor[(nt - 3)/2] - 1]}];
  allSubs = Flatten[Table[Subsets[Range[Length[lib]], {k}], {k, 1, Min[maxTerms, Length[lib]]}], 1];
  If[Length[allSubs] > 2000,
    allSubs = Flatten[Table[Subsets[Range[Length[lib]], {k}], {k, 1, 2}], 1]];
  (* per width-combo model selection; pick combo with best CV error *)
  Do[
    {bank, dx, dt} = buildBankPair[xs, ts, wx, wt];
    thM = Table[weakFeat[Umats, row[[1]], row[[2]], #, dx, dt] & /@ specs, {row, bank}];
    b = Table[weakFeat[Umats, row[[1]], row[[2]], targetSpec[family], dx, dt], {row, bank}];
    colN = Sqrt[Total[thM^2]]; colN = colN /. {0. -> 1.};
    thN = (#/colN) & /@ thM;
    stlsqSupports = {};
    Do[
      Module[{xi = stlsq[thN, b, lam], supp},
        supp = Flatten@Position[Abs[xi], _?(# > 0 &)];
        If[1 <= Length[supp] <= maxTerms, stlsqSupports = Union[stlsqSupports, {supp}]]],
      {lam, thresholds}];
    scored = Table[fitSupport[thM, b, sub, folds, seed], {sub, allSubs}];
    minCV = Min[If[NumericQ[#["cv_error"]], #["cv_error"], Infinity] & /@ scored];
    If[minCV < bestComboCV,
      bestComboCV = minCV; bestCombo = {wx, wt};
      bestScored = scored; bestStlsq = stlsqSupports],
    {wx, wxList}, {wt, wtList}];
  note["\:6d4b\:8bd5\:51fd\:6570\:652f\:6491\:5bbd\:5ea6 (\:7f51\:683c\:6b65): wx=" <>
    ToString[bestCombo[[1]]] <> ", wt=" <> ToString[bestCombo[[2]]] <>
    "\:ff08\:6309 CV \:8bef\:5dee\:81ea\:9002\:5e94\:9009\:62e9\:ff09"];
  scored = bestScored;
  bestBIC = Module[{v = Select[#["bic"] & /@ scored, NumericQ]},
    If[v === {}, Infinity, Min[v]]];
  keepIdx = Select[Range[Length[allSubs]],
    (NumericQ[scored[[#]]["bic"]] && scored[[#]]["bic"] - bestBIC <= 10.) ||
      MemberQ[bestStlsq, allSubs[[#]]] &];
  If[keepIdx === {}, keepIdx = {First@Ordering[If[NumericQ[#["bic"]], #["bic"], Infinity] & /@ scored, 1]}];
  cands = Table[
    Module[{supp = allSubs[[i]], terms, fit = scored[[i]]},
      terms = lib[[supp]];
      Join[<|"family" -> family, "terms" -> terms,
        "equation" -> eqString[terms, fit["coefficients"], family],
        "classic" -> classicName[terms, family], "support" -> supp,
        "tf_width" -> bestCombo|>, fit]],
    {i, keepIdx}];
  cands = Map[pruneCand[#, lib, allSubs, scored, family] &, cands];
  cands = DeleteDuplicatesBy[cands, Sort[#["terms"]] &];
  SortBy[cands, {If[NumericQ[#["cv_error"]], #["cv_error"], Infinity] &, #["bic"] &}]

];

doDiscover[o_, g_] := Module[{lib, family, maxTerms, thresholds, folds, seed,
    smoothQ, cands, fams, outdir, userLib},
  If[!g["regular"], die["\:7f51\:683c\:4e0d\:89c4\:5219\:ff0c\:65e0\:6cd5\:8ba1\:7b97\:5f31\:5f62\:5f0f\:79ef\:5206\:3002\:8bf7\:5148\:63d2\:503c\:5230\:89c4\:5219\:7f51\:683c\:ff0c\:6216\:6539\:4e3a\:4ec5\:62df\:5408\:7ed9\:5b9a\:65b9\:7a0b (\:7528 --solve)\:3002"]];
  If[g["missing"] == 0,
    Module[{tvm = Max[Abs[g["U"] - ConstantArray[g["U"][[1]], g["nt"]]]]},
      If[NumericQ[tvm] && tvm <= 1.*^-10*Max[Max[g["U"]] - Min[g["U"]], 1.*^-30],
        doSteadyDiscover[o, g]; Exit[0]]]];
  If[g["missing"] > 0, die["\:7f51\:683c\:5b58\:5728 " <> ToString[g["missing"]] <> " \:4e2a\:7f3a\:6d4b\:70b9\:ff0c\:8bf7\:5148\:8865\:5168\:6216\:5229\:9664\:ff0c\:518d\:505a\:53d1\:73b0\:3002"]];
  If[g["nx"] < 12 || g["nt"] < 8,
    die["\:7f51\:683c\:592a\:7a00\:758f (nx=" <> ToString[g["nx"]] <> ", nt=" <> ToString[g["nt"]] <>
      ")\:ff0c\:4e0d\:8db3\:4ee5\:505a\:53d1\:73b0\:3002\:53ef\:6539\:4e3a\:4ec5\:62df\:5408\:7ed9\:5b9a\:65b9\:7a0b (\:7528 --solve)\:3002"]];
  lib = If[StringQ[o["library-file"]],
    Select[StringSplit[Import[o["library-file"], "Text"], {",", "\n", "\r", " "}], # =!= "" &],
    StringSplit[getStr[o, "library", "1,u,u_x,u_xx,u_xxx,u^2,u*u_x,u^2*u_x,u^3"], ","]];
  lib = StringTrim /@ lib;
  Module[{bad = Complement[lib, allowedTerms]},
    If[bad =!= {},
      die["\:5019\:9009\:5e93\:5305\:542b\:4e0d\:652f\:6301\:7684\:9879: " <> StringRiffle[bad, ", "] <>
        "\:3002\:5141\:8bb8\:7684\:9879: " <> StringRiffle[allowedTerms, ", "]]]];
  family = ToLowerCase[getStr[o, "family", "first"]];
  If[!MemberQ[{"first", "second", "both"}, family],
    die["--family \:53ea\:652f\:6301 first|second|both"]];
  If[family == "first" && MemberQ[lib, "u_t"],
    die["\:4e00\:9636\:65f6\:95f4\:65b9\:7a0b\:7684\:5019\:9009\:5e93\:4e0d\:80fd\:5305\:542b u_t\:ff08u_t \:662f\:76ee\:6807\:9879\:ff09\:3002"]];
  userLib = StringQ[o["library"]] || StringQ[o["library-file"]];
  If[!userLib && family =!= "first" && !MemberQ[lib, "u_t"],
    AppendTo[lib, "u_t"]; note["\:4e8c\:9636\:65f6\:95f4\:65cf\:9ed8\:8ba4\:5019\:9009\:5e93\:5df2\:81ea\:52a8\:52a0\:5165 u_t"]];
  maxTerms = Round[getNum[o, "max-terms", 3]];
  thresholds = toNumList[getStr[o, "thresholds", "0.02,0.05,0.1,0.2"]];
  folds = Round[getNum[o, "folds", 5]];
  seed = Round[getNum[o, "seed", 1]];
  smoothQ = optQ[o, "smooth"];
  fams = Switch[family, "first", {"first"}, "second", {"second"}, "both", {"first", "second"}];
  cands = Flatten[discoverFamily[g, lib, #, maxTerms, thresholds, folds, seed, smoothQ] & /@ fams, 1];
  If[cands =!= {} && maxTerms < Min[4, Length[lib]],
    Module[{bestcv = Min[If[NumericQ[#["cv_error"]], #["cv_error"], Infinity] & /@ cands]},
      If[bestcv > 1.*^-2,
        Module[{c2 = Flatten[discoverFamily[g, lib, #, maxTerms + 1, thresholds, folds, seed, smoothQ] & /@ fams, 1]},
          If[c2 =!= {} &&
             Min[If[NumericQ[#["cv_error"]], #["cv_error"], Infinity] & /@ c2] < 0.5*bestcv,
            cands = c2; maxTerms = maxTerms + 1;
            note["\:9ed8\:8ba4 max-terms \:62df\:5408\:5dee (CV=" <> fmtN[bestcv] <> ")\:ff0c\:81ea\:52a8\:5347\:5230 max-terms=" <> ToString[maxTerms]]]]]]];
  If[!userLib && cands =!= {},
    Module[{bestcv = Min[If[NumericQ[#["cv_error"]], #["cv_error"], Infinity] & /@ cands], ext, c2},
      If[bestcv > 1.*^-2,
        ext = Which[
          MemberQ[fams, "first"] && !MemberQ[lib, "u_xxxx"], {"u_xxxx"},
          MemberQ[fams, "second"] && !MemberQ[lib, "u_t"], {"u_t"},
          True, {}];
        If[ext =!= {},
          c2 = Flatten[discoverFamily[g, Join[lib, ext], #, maxTerms, thresholds, folds, seed, smoothQ] & /@ fams, 1];
          If[c2 =!= {} &&
             Min[If[NumericQ[#["cv_error"]], #["cv_error"], Infinity] & /@ c2] < 0.5*bestcv,
            cands = c2; lib = Join[lib, ext];
            note["\:9ed8\:8ba4\:5e93\:62df\:5408\:5dee (CV=" <> fmtN[bestcv] <> ")\:ff0c\:81ea\:52a8\:6269\:5e93 +" <> StringRiffle[ext, ","]]]]]]];
  If[cands =!= {},
    Module[{alt, altLibs = {}, top = First@SortBy[cands, If[NumericQ[#["cv_error"]], #["cv_error"], Infinity] &],
        spatial = {"u_x", "u_xx", "u_xxx", "u_xxxx"}, pure = {"1", "u", "u^2", "u^3"}, spatialAll},
      spatialAll = Select[lib, MemberQ[Join[spatial, {"u*u_x", "u^2*u_x"}], #] &];
      If[MemberQ[top["terms"], "u_x"], AppendTo[altLibs, DeleteCases[lib, "u_x"]]];
      If[Intersection[top["terms"], spatial] === {},
        AppendTo[altLibs, Select[lib, !MemberQ[Join[pure, {"u_x"}], #] &]]];
      If[Intersection[top["terms"], spatial] =!= {} && Intersection[top["terms"], pure] =!= {},
        AppendTo[altLibs, spatialAll]];
      altLibs = DeleteCases[DeleteDuplicates[altLibs], lib];
      altLibs = Select[altLibs, Length[#] >= 1 &];
      Do[
        alt = Flatten[discoverFamily[g, lb, #, maxTerms, thresholds, folds, seed, smoothQ] & /@ fams, 1];
        alt = Select[alt, If[NumericQ[#["cv_error"]],
            #["cv_error"] <= Max[10*If[NumericQ[top["cv_error"]], top["cv_error"], Infinity], 1.*^-2], False] &];
        alt = Take[SortBy[alt, If[NumericQ[#["cv_error"]], #["cv_error"], Infinity] &], UpTo[2]];
        If[alt =!= {},
          alt = Map[Join[#, <|"alt_equiv" -> True, "equiv_of" -> top["equation"]|>] &, alt];
          cands = Join[cands, alt];
          note["\:7b49\:4ef7\:590d\:68c0: \:5f97\:5230 " <> ToString[Length[alt]] <> " \:4e2a\:7b49\:4ef7\:5019\:9009\:ff08\:4e0e\:6700\:4f18\:5019\:9009\:5728\:6570\:636e\:4e0a\:7b49\:4ef7\:ff09"]],
        {lb, altLibs}]]];
  cands = DeleteDuplicatesBy[cands, Sort[#["terms"]] &];
  cands = SortBy[cands, {If[NumericQ[#["cv_error"]], #["cv_error"], Infinity] &, #["bic"] &}];
  cands = MapIndexed[Join[#1, <|"rank" -> First[#2]|>] &, cands];
  note["\:53d1\:73b0 " <> ToString[Length[cands]] <> " \:4e2a\:5b58\:6d3b\:5019\:9009\:65b9\:7a0b\:ff08\:4ec5\:9650\:4e8e\:58f0\:660e\:7684\:5019\:9009\:5e93\:ff09"];
  outdir = getStr[o, "out-dir", ""];
  If[outdir =!= "",
    ensureDir[outdir];
    Export[FileNameJoin[{outdir, "candidates.json"}], jsonSafe[cands], "JSON"]];
  cands
];

(* ---------------- steady-state balance (u_t == 0) ---------------- *)

doSteadyDiscover[o_, g_] := Module[{lib, nx = g["nx"], dx = g["dx"], xs = g["xs"], u = g["U"][[1]],
    wlist, rows, th, svd, svs, vv, d, rels, outdir},
  lib = If[StringQ[o["library-file"]],
    Select[StringSplit[Import[o["library-file"], "Text"], {",", "\n", "\r", " "}], # =!= "" &],
    StringSplit[getStr[o, "library", "1,u,u_x,u_xx,u_xxx,u^2,u*u_x,u^2*u_x,u^3"], ","]];
  lib = StringTrim /@ lib;
  Module[{bad = Complement[lib, Keys[termSpec]]},
    If[bad =!= {}, die["\:672a\:77e5\:5019\:9009\:5e93\:9879: " <> StringRiffle[bad, ", "]]]];
  If[MemberQ[lib, "u_t"], lib = DeleteCases[lib, "u_t"]];
  If[lib === {}, die["\:5019\:9009\:5e93\:4e3a\:7a7a"]];
  wlist = Select[{7, 11, 15}, # <= Max[4, Floor[(nx - 3)/2] - 1] &];
  If[wlist === {}, wlist = {Max[3, Floor[(nx - 1)/2] - 1]}];
  th = Flatten[
    Table[
      Module[{m = w, cxs, blk},
        cxs = DeleteDuplicates@Round@Subdivide[m + 1., nx - m, Max[2, Min[12, nx - 2*m + 1]] - 1];
        blk = Table[
          Module[{kr, row},
            kr = Table[phi1D[xs, xs[[ci]], N[m*dx], k], {k, 0, 4}];
            row = Table[
              Module[{sp = termSpec[lib[[j]]], up},
                up = Which[sp[[1]] == 0, ConstantArray[1., nx], sp[[1]] == 1, u,
                  sp[[1]] == 2, u^2, True, u^3];
                N[sp[[4]]*dx*(kr[[sp[[2]] + 1]] . up)]],
              {j, Length[lib]}];
            row],
          {ci, cxs}];
        blk],
      {w, wlist}],
    1];
  svd = SingularValueDecomposition[N[th]];
  svs = SingularValueList[N[th]];
  vv = svd[[3]];
  d = Max[1, Count[svs, x_ /; x <= Max[1.*^-10*First[svs], 1.*^-12]]];
  d = Min[d, 3];
  rels = Table[
    Module[{xi, parts, eq, idx},
      xi = Transpose[vv][[All, Length[lib] - k + 1]];
      xi = xi/Max[Abs[xi]];
      idx = First[Position[lib, "u_xx"], {}] /. {i_Integer} :> i /. {} -> 0;
      If[idx > 0 && xi[[idx]] < 0, xi = -xi];
      parts = Table[If[xi[[j]] >= 0, "+ ", "- "] <> fmtN[Abs[xi[[j]]]] <> "*" <> lib[[j]],
        {j, Length[lib]}];
      eq = "0 = " <> StringTrim[StringRiffle[parts, " "]];
      <|"terms" -> lib, "coefficients" -> N[xi], "equation" -> eq,
        "sv_ratio" -> N[svs[[Length[lib] - k + 1]]/Max[First[svs], 1.*^-300]]|>],
    {k, d}];
  note["\:7a33\:6001\:6570\:636e (u_t=0)\:ff1a\:7a7a\:95f4\:5f31\:5f62\:5f0f\:8bbe\:8ba1\:77e9\:9635\:7684\:96f6\:7a7a\:95f4\:7ef4\:6570 " <> ToString[d] <> "\:ff08\:5173\:7cfb\:4e0d\:552f\:4e00\:ff09"];
  Do[note["\:7a33\:6001\:5e73\:8861 " <> ToString[j] <> ": " <> rels[[j]]["equation"] <>
      "   (sigma/sigma_max=" <> ToString[N[rels[[j]]["sv_ratio"]]] <> ")"], {j, d}];
  outdir = getStr[o, "out-dir", ""];
  If[outdir =!= "",
    ensureDir[outdir];
    Export[FileNameJoin[{outdir, "candidates.json"}],
      jsonSafe[Append[rels,
        <|"method" -> "steady_balance_svd", "family" -> "steady_state",
          "singular_values" -> N[svs]|>]], "JSON"];
    Export[FileNameJoin[{outdir, "steady_report.md"}],
      StringJoin["# Steady-state balance analysis\n\n",
        "Data are time-invariant (u_t = 0). Homogeneous weak relations\n\n",
        "    0 = sum_i xi_i f_i(u, u_x, ...)\n\n",
        "are the null space of the spatial weak design matrix (dimension ",
        ToString[d], "). Each relation is identifiable only up to overall scale.\n\n",
                StringRiffle[Table["- `" <> rels[[j]]["equation"] <> "` (sigma/sigma_max = " <>
          ToString[N[rels[[j]]["sv_ratio"]]] <> ")\n", {j, d}], ""]], "Text"]];
  Exit[0]
];

(* ---------------- PDE solving ---------------- *)

termExpr["1", u_, t_, x_] := 1;
termExpr["u", u_, t_, x_] := u[t, x];
termExpr["u^2", u_, t_, x_] := u[t, x]^2;
termExpr["u^3", u_, t_, x_] := u[t, x]^3;
termExpr["u_x", u_, t_, x_] := D[u[t, x], x];
termExpr["u_xx", u_, t_, x_] := D[u[t, x], {x, 2}];
termExpr["u_xxx", u_, t_, x_] := D[u[t, x], {x, 3}];
termExpr["u_xxxx", u_, t_, x_] := D[u[t, x], {x, 4}];
termExpr["u*u_x", u_, t_, x_] := u[t, x]*D[u[t, x], x];
termExpr["u^2*u_x", u_, t_, x_] := u[t, x]^2*D[u[t, x], x];
termExpr["u_t", u_, t_, x_] := D[u[t, x], t];
termExpr[other_, __] := die["\:4e0d\:652f\:6301\:7684\:9879: " <> other];

interpFun[pairs_List] := Interpolation[pairs, InterpolationOrder -> 1];

edgeFun[g_, side_String] := interpFun[Transpose[{g["ts"],
    If[side == "left", g["U"][[All, 1]], g["U"][[All, -1]]]}]];

fluxFun[g_, side_String] := Module[{U = g["U"], dx = g["dx"]},
  interpFun[Transpose[{g["ts"],
     If[side == "left", (U[[All, 2]] - U[[All, 1]])/dx,
       (U[[All, -1]] - U[[All, -2]])/dx]}]]];

textFun[g_, model_String] := Module[{pairs = g["bcpairs"], t, m, f},
  If[MissingQ[pairs], Return[Missing[]]];
  Switch[model,
    "data", interpFun[pairs],
    "spline", Interpolation[pairs, Method -> "Spline"],
    "const", Function[t, Evaluate[Mean[pairs[[All, 2]]]]],
    "poly", f = Fit[pairs, {1, t, t^2, t^3}, t]; Function[t, Evaluate[f]],
    "exp", m = Quiet@Check[FindFit[pairs, a + b*Exp[c*t], {a, b, c}, t], $Failed];
      If[m === $Failed, die["\:6307\:6570\:6a21\:578b\:62df\:5408\:8fb9\:754c\:901a\:9053\:5931\:8d25\:ff0c\:8bf7\:6539\:7528 --bc-model data|spline|poly|const"]];
      Function[t, Evaluate[a + b*Exp[c*t] /. m]],
    _, die["--bc-model \:53ea\:652f\:6301 data|exp|spline|poly|const"]
  ]
];

parseSideSpec[side_String, type_String, valStr_String, g_, tf_, desc_] := Module[{s = StringTrim[valStr]},
  Switch[type,
    "dirichlet",
    Which[
      s === "" || s === "edge", {<|"type" -> "dirichlet", "fun" -> edgeFun[g, side]|>,
        sideLabel[side] <> "Dirichlet\:ff1a\:53d6\:6570\:636e\:8fb9\:7f18\:65f6\:95f4\:5e8f\:5217\:63d2\:503c"},
      StringMatchQ[s, NumberString], Module[{v = toNum[s]},
        {<|"type" -> "dirichlet", "fun" -> Function[t, v]|>,
          sideLabel[side] <> "Dirichlet\:ff1a\:5e38\:6570 u=" <> fmtN[v]}],
      s === "col", If[MissingQ[tf], die["--bc-values \:4f7f\:7528\:4e86 col\:ff0c\:4f46\:672a\:63d0\:4f9b\:6709\:6548\:7684 --boundary-col"],
        {<|"type" -> "dirichlet", "fun" -> tf|>,
          sideLabel[side] <> "Dirichlet\:ff1a\:8fb9\:754c\:901a\:9053\:5217 (" <> desc <> ")"}],
      True, die["\:65e0\:6cd5\:89e3\:6790 Dirichlet \:8fb9\:754c\:503c: " <> s]],
    "neumann",
    Which[
      s === "" || s === "edge", {<|"type" -> "neumann", "fun" -> fluxFun[g, side]|>,
        sideLabel[side] <> "Neumann\:ff1a\:7531\:6570\:636e\:4e00\:9636\:5dee\:5206\:4f30\:8ba1\:901a\:91cf"},
      StringMatchQ[s, NumberString], Module[{v = toNum[s]},
        {<|"type" -> "neumann", "fun" -> Function[t, v]|>,
          sideLabel[side] <> "Neumann\:ff1a\:5e38\:6570\:901a\:91cf=" <> fmtN[v]}],
      True, die["\:65e0\:6cd5\:89e3\:6790 Neumann \:8fb9\:754c\:503c: " <> s]],
    "robin",
    Module[{kv = <||>, parts, hspec, tspec, hdesc, tdesc},
      parts = If[s === "", {}, StringSplit[s, ","]];
      Do[Module[{p = StringSplit[pp, "="]},
          If[Length[p] === 2, kv[StringTrim[p[[1]]]] = StringTrim[p[[2]]]]],
        {pp, parts}];
      hspec = Lookup[kv, "h", "1"];
      tspec = Lookup[kv, "T", If[MissingQ[tf], "edge", "col"]];
      hdesc = If[ToLowerCase[hspec] === "fit", "h=\:5f85\:62df\:5408", "h=" <> hspec];
      {tdesc} = {Which[tspec === "col" && !MissingQ[tf], "T_ext=" <> desc,
         tspec === "edge" || (tspec === "col" && MissingQ[tf]), "T_ext=\:6570\:636e\:8fb9\:7f18\:63d2\:503c",
         StringMatchQ[tspec, NumberString], "T_ext=" <> tspec,
         True, die["\:65e0\:6cd5\:89e3\:6790 Robin \:7684 T: " <> tspec]]};
      {<|"type" -> "robin",
        "h" -> If[ToLowerCase[hspec] === "fit", "fit", toNum[hspec]],
        "text" -> Which[
          tspec === "col" && !MissingQ[tf], tf,
          tspec === "edge" || (tspec === "col" && MissingQ[tf]), edgeFun[g, side],
          True, Function[t, Evaluate[toNum[tspec]]]]|>,
        sideLabel[side] <> "Robin\:ff1a" <> hdesc <> "\:ff0c" <> tdesc}],
    _, die["\:4e0d\:652f\:6301\:7684\:8fb9\:754c\:7c7b\:578b: " <> type <>
      "\:ff08\:53ea\:652f\:6301 dirichlet|neumann|robin\:ff09"]]
];

sideLabel["left"] := "\:5de6\:8fb9\:754c ";
sideLabel["right"] := "\:53f3\:8fb9\:754c ";

parseBCs[o_, g_] := Module[{types, vals, tf, desc, l, r},
  types = ToLowerCase /@ (StringTrim /@ StringSplit[getStr[o, "bc-types", "dirichlet,dirichlet"], ","]);
  If[Length[types] =!= 2, die["--bc-types \:9700\:8981\:4e24\:4e2a\:503c (\:5de6,\:53f3)\:ff0c\:5982 \"dirichlet,robin\""]];
  vals = Module[{raw = getStr[o, "bc-values", ""], tk},
    tk = If[StringContainsQ[raw, ";"], StringSplit[raw, ";"],
      tk = StringSplit[raw, ","];
      Which[
        Length[tk] >= 4 && AllTrue[tk, StringContainsQ[#, "="] &],
        {StringRiffle[Take[tk, Floor[Length[tk]/2]], ","],
         StringRiffle[Drop[tk, Floor[Length[tk]/2]], ","]},
        Length[tk] >= 3 && !StringContainsQ[tk[[1]], "="] && AllTrue[Rest[tk], StringContainsQ[#, "="] &],
        {tk[[1]], StringRiffle[Rest[tk], ","]},
        True, tk]];
    PadRight[tk, 2, ""]];
  desc = getStr[o, "bc-model", "data"];
  tf = If[MissingQ[g["bcpairs"]], Missing[], textFun[g, desc]];
  If[!MissingQ[g["bcpairs"]], desc = "bc-model=" <> desc, desc = ""];
  l = parseSideSpec["left", types[[1]], vals[[1]], g, tf, desc];
  r = parseSideSpec["right", types[[2]], vals[[2]], g, tf, desc];
  <|"left" -> l[[1]], "right" -> r[[1]], "desc" -> {l[[2]], r[[2]]}|>
];

bcEqns[spec_Association, side_String, xb_, u_, t_, x_, h_] := Switch[spec["type"],
  "dirichlet", {u[t, xb] == spec["fun"][t]},
  "neumann", {Derivative[0, 1][u][t, xb] == spec["fun"][t]},
  "robin", If[side == "left",
    {-Derivative[0, 1][u][t, xb] == h*(spec["text"][t] - u[t, xb])},
    {Derivative[0, 1][u][t, xb] == h*(spec["text"][t] - u[t, xb])}]
];

buildRHS[terms_List, coefs_List, u_, t_, x_] :=
  Total@Table[coefs[[i]]*termExpr[terms[[i]], u, t, x], {i, Length[terms]}];

solvePDE[cand_, g_, bcs_, hL_, hR_, coefs_List] := Module[
  {terms = cand["terms"], family = cand["family"], u, t, x,
   xs = g["xs"], ts = g["ts"], x0, x1, t0, t1, rhs, pde, ics, bceqs, sol,
   ufun0, vfun0, U = g["U"]},
  x0 = First[xs]; x1 = Last[xs]; t0 = First[ts]; t1 = Last[ts];
  ufun0 = Interpolation[Transpose[{xs, U[[1]]}], InterpolationOrder -> 3];
  rhs = buildRHS[terms, coefs, u, t, x];
  pde = If[family == "first", D[u[t, x], t] == rhs, D[u[t, x], {t, 2}] == rhs];
  ics = If[family == "first",
    {u[t0, x] == ufun0[x]},
    If[$initMode === "zero-velocity",
      {u[t0, x] == ufun0[x], Derivative[1, 0][u][t0, x] == 0},
      vfun0 = Interpolation[Transpose[{xs, (U[[2]] - U[[1]])/g["dt"]}], InterpolationOrder -> 3];
      {u[t0, x] == ufun0[x], Derivative[1, 0][u][t0, x] == vfun0[x]}]];
  bceqs = Join[
    bcEqns[bcs["left"], "left", x0, u, t, x, hL],
    bcEqns[bcs["right"], "right", x1, u, t, x, hR]];
  If[MemberQ[terms, "u_xxxx"],
    note["\:56db\:9636\:7a7a\:95f4\:9879\:ff1a\:8865\:5145\:4e24\:7aef\:901a\:91cf\:8fb9\:754c (\:7531\:6570\:636e\:4f30\:8ba1)"];
    bceqs = Join[bceqs,
      {Derivative[0, 1][u][t, x0] == fluxFun[<|"U" -> U, "ts" -> ts, "dx" -> g["dx"]|>, "left"][t],
       Derivative[0, 1][u][t, x1] == fluxFun[<|"U" -> U, "ts" -> ts, "dx" -> g["dx"]|>, "right"][t]}],
    If[MemberQ[terms, "u_xxx"],
      note["\:4e09\:9636\:7a7a\:95f4\:9879\:ff1a\:8865\:5145\:5de6\:7aef\:901a\:91cf\:8fb9\:754c (\:7531\:6570\:636e\:4f30\:8ba1)"];
      bceqs = Join[bceqs,
        {Derivative[0, 1][u][t, x0] == fluxFun[<|"U" -> U, "ts" -> ts, "dx" -> g["dx"]|>, "left"][t]}]]];
  Module[{sol},
    sol = Quiet@NDSolveValue[Join[{pde}, ics, bceqs], u, {t, t0, t1}, {x, x0, x1},
        Method -> {"MethodOfLines",
          "SpatialDiscretization" -> {"TensorProductGrid",
            "MinPoints" -> 120, "MaxPoints" -> 2000}},
        MaxSteps -> 200000];
    If[MatchQ[sol, _InterpolatingFunction], sol, $Failed]]
];

evalFit[sol_, g_] := Module[{pred, U = g["U"], resid, rmse, rng, r2, tss},
  If[sol === $Failed, Return[<|"status" -> "failed", "pred" -> Missing[]|>]];
  pred = Quiet@Check[Outer[sol, g["ts"], g["xs"]], $Failed];
  If[!MatrixQ[pred, NumericQ], Return[<|"status" -> "failed", "pred" -> Missing[]|>]];
  rng = Max[U] - Min[U];
  If[Max[Abs[pred]] > 20*Max[Abs[U]] + 1.*^-12,
    Return[<|"status" -> "diverged", "pred" -> pred|>]];
  resid = Flatten[pred - U];
  rmse = Sqrt[Mean[resid^2]];
  tss = Total[(Flatten[U] - Mean[Flatten[U]])^2];
  r2 = If[tss > 0, 1 - (resid . resid)/tss, 1.];
  <|"status" -> "ok", "pred" -> pred, "rmse" -> rmse,
    "rel_rmse" -> If[rng > 0, rmse/rng, rmse], "r2" -> r2|>
];

fitRobinH[cand_, g_, bcs_] := Module[{hs, objs, best, lo, hi, mid1, mid2, it,
    objfun},
  objfun[hh_] := Module[{bcs2 = bcs, sol, ev},
    sol = solvePDE[cand, g, bcs2, hh, hh, N@cand["coefficients"]];
    ev = evalFit[sol, g];
    If[ev["status"] === "ok", ev["rel_rmse"], 1.*^6]];
  hs = 10.^Subdivide[-2., 3., 10];
  objs = objfun /@ hs;
  best = hs[[First@Ordering[objs, 1]]];
  lo = Log10[best] - 0.5; hi = Log10[best] + 0.5;
  Do[
    mid1 = lo + (hi - lo)/3; mid2 = hi - (hi - lo)/3;
    If[objfun[10.^mid1] < objfun[10.^mid2], hi = mid2, lo = mid1],
    {it, 5}];
  best = 10.^((lo + hi)/2);
  note["Robin h \:62df\:5408\:7ed3\:679c: h = " <> fmtN[best]];
  best
];

refineCoefs[cand_, g_, bcs_, hL_, hR_] := Module[{k = Length[cand["terms"]],
    c0 = N@cand["coefficients"], ps, objfun, fm, cc},
  ps = Table[Unique["cc"], {k}];
  objfun[v_List /; VectorQ[v, NumericQ]] := Module[{sol, ev},
    sol = solvePDE[cand, g, bcs, hL, hR, v];
    ev = evalFit[sol, g];
    If[ev["status"] === "ok", ev["rel_rmse"], 1.*^6]];
  fm = Quiet@FindMinimum[objfun[ps], Transpose[{ps, c0}], Method -> "PrincipalAxis",
      MaxIterations -> 15];
  If[!ListQ[fm] || Length[fm] < 2 || !NumericQ[fm[[1]]],
    note["\:524d\:5411\:7cbe\:4fee\:5931\:8d25\:ff0c\:4fdd\:7559\:7a00\:758f\:56de\:5f52\:7cfb\:6570"]; c0,
    cc = ps /. fm[[2]];
    If[!VectorQ[cc, NumericQ],
      note["\:524d\:5411\:7cbe\:4fee\:5931\:8d25\:ff0c\:4fdd\:7559\:7a00\:758f\:56de\:5f52\:7cfb\:6570"]; c0,
      note["\:524d\:5411\:7cbe\:4fee\:5b8c\:6210: rel_RMSE " <> fmtN[fm[[1]]]];
      cc]]
];

(* ---------------- plotting ---------------- *)

pickIdxs[nt_Integer, k_Integer] := DeleteDuplicates@Round@Subdivide[1, nt, Min[k, nt] - 1];

plotCandidate[g_, pred_, title_, path_] := Module[{idxs, panels, fig},
  idxs = pickIdxs[g["nt"], 6];
  panels = Table[
    Show[
      ListPlot[Transpose[{g["xs"], g["U"][[i]]}],
        PlotStyle -> Directive[Black, PointSize[0.013]],
        Frame -> True, FrameLabel -> {"x", "u"},
        PlotLabel -> "t = " <> fmtT[g["ts"][[i]]], ImageSize -> 330],
      ListLinePlot[Transpose[{g["xs"], pred[[i]]}],
        PlotStyle -> Directive[Red, Thick]]
    ], {i, idxs}];
  fig = Labeled[GraphicsGrid[Partition[panels, UpTo[2]], Spacings -> {0.5, 0.5}],
    title, Top];
  Export[path, fig, "PNG", ImageSize -> 760]
];

plotHeatmap[pred_, path_, title_] :=
  Export[path,
    MatrixPlot[Reverse[pred], Frame -> True, FrameLabel -> {"x", "t"},
      ColorFunction -> "TemperatureMap", PlotLegends -> Automatic,
      PlotLabel -> title, ImageSize -> 420], "PNG"];

plotCandidatesGrid[g_, solved_, path_] := Module[{t1, t2, panels, fig},
  t1 = g["ts"][[Max[1, Round[g["nt"]/3]]]];
  t2 = g["ts"][[Max[1, Round[2*g["nt"]/3]]]];
  Module[{i1 = Max[1, Round[g["nt"]/3]], i2 = Max[1, Round[2*g["nt"]/3]]},
    panels = Table[
      Show[
        ListPlot[{Transpose[{g["xs"], g["U"][[i1]]}], Transpose[{g["xs"], g["U"][[i2]]}]},
          PlotStyle -> {Directive[Black, PointSize[0.011]], Directive[Gray, PointSize[0.011]]},
          Frame -> True, FrameLabel -> {"x", "u"}, ImageSize -> 330,
          PlotLabel -> "#" <> ToString[s["rank"]] <> " " <>
            StringTake[s["equation"], UpTo[40]] <>
            "\nR2=" <> fmtT[s["r2"]] <> " relRMSE=" <> fmtT[s["rel_rmse"]]],
        ListLinePlot[{Transpose[{g["xs"], s["pred"][[i1]]}], Transpose[{g["xs"], s["pred"][[i2]]}]},
          PlotStyle -> {Directive[Red, Thick], Directive[Blue, Thick, Dashed]}]
      ], {s, solved}];
    fig = Labeled[GraphicsGrid[Partition[panels, UpTo[2]], Spacings -> {0.5, 0.5}],
      "data: black=t1 dots, gray=t2 dots; model: red=t1, blue dashed=t2", Top];
    Export[path, fig, "PNG", ImageSize -> 760]
  ]
];

plotRanking[solved_, path_] :=
  Export[path,
    BarChart[#["rel_rmse"] & /@ solved,
      ChartLabels -> ("#" <> ToString[#["rank"]] & /@ solved),
      AxesLabel -> {None, "rel_RMSE"},
      PlotLabel -> "Candidate ranking (lower is better)", ImageSize -> 560],
    "PNG"];

slug[cand_] := Module[{s},
  s = StringReplace[cand["classic"],
     {Whitespace -> "", "(" ~~ __ ~~ ")" -> "", "/" -> "-"}];
  If[s === "", s = StringJoin[cand["terms"]]];
  s = StringReplace[s, {"*" -> "", "^" -> "", "_" -> ""}];
  StringTake[ToLowerCase[s], UpTo[24]]
];

(* ---------------- solve-all driver ---------------- *)

runSolveAll[o_, g_, cands_] := Module[{outdir, bcs, topk, results, solved, i,
    cand, hL, hR, coefs, sol, ev, res, cdir, rank, rows, rep, cands2},
  outdir = getStr[o, "out-dir", "pde_out"];
  ensureDir[outdir];
  bcs = parseBCs[o, g];
  topk = Round[getNum[o, "top-k", 6]];
  cands2 = Join[Take[cands, UpTo[topk]],
    Take[Select[cands, KeyExistsQ[#, "alt_equiv"] &], UpTo[2]]];
  cands2 = DeleteDuplicatesBy[cands2, #["equation"] &];
  If[optQ[o, "skip-third-order"],
    cands2 = Select[cands2, !MemberQ[#["terms"], "u_xxx"] && !MemberQ[#["terms"], "u_xxxx"] &];
    note["--skip-third-order: \:8df3\:8fc7\:542b u_xxx/u_xxxx \:7684\:5019\:9009\:ff0c\:5269 " <> ToString[Length[cands2]] <> " \:4e2a"]];
  If[cands2 === {}, die["\:6309\:5f53\:524d\:8fc7\:6ee4\:6761\:4ef6\:6ca1\:6709\:53ef\:6c42\:89e3\:7684\:5019\:9009"]];
  $initMode = ToLowerCase[getStr[o, "init", "first-slice"]];
  If[!MemberQ[{"first-slice", "zero-velocity"}, $initMode],
    die["--init \:53ea\:652f\:6301 first-slice|zero-velocity"]];
  results = {};
  Do[
    cand = cands2[[i]];
    rank = cand["rank"];
    note["(" <> ToString[i] <> "/" <> ToString[Length[cands2]] <> ") \:6c42\:89e3: " <> cand["equation"]];
    hL = If[bcs["left"]["type"] === "robin" && bcs["left"]["h"] === "fit",
      fitRobinH[cand, g, bcs], If[bcs["left"]["type"] === "robin", bcs["left"]["h"], Null]];
    hR = If[bcs["right"]["type"] === "robin" && bcs["right"]["h"] === "fit",
      If[NumberQ[hL], hL, fitRobinH[cand, g, bcs]],
      If[bcs["right"]["type"] === "robin", bcs["right"]["h"], Null]];
    If[bcs["left"]["type"] === "robin" && bcs["left"]["h"] === "fit" && !NumberQ[hL], hL = hR];
    coefs = N@cand["coefficients"];
    Module[{uxxpos = Flatten@Position[cand["terms"], "u_xx"], ill = False},
      If[uxxpos =!= {} && !MemberQ[cand["terms"], "u_xxxx"],
        ill = NumericQ[coefs[[First@uxxpos]]] && coefs[[First@uxxpos]] < 0];
      If[ill,
        note["\:8df3\:8fc7\:524d\:5411\:6c42\:89e3: \:8d1f\:6269\:6563\:7cfb\:6570(\:4e0d\:9002\:5b9a)\:ff0c\:9700\:8981\:66f4\:9ad8\:9636\:7a33\:5b9a\:9879"];
        sol = $Failed; ev = <|"status" -> "illposed", "pred" -> Missing[]|>,
        sol = solvePDE[cand, g, bcs, hL, hR, coefs];
        ev = evalFit[sol, g]]];
    If[optQ[o, "refine"] && ev["status"] =!= "failed" && ev["status"] =!= "illposed",
      Module[{c2 = refineCoefs[cand, g, bcs, hL, hR], ev2},
        sol = solvePDE[cand, g, bcs, hL, hR, c2];
        ev2 = evalFit[sol, g];
        If[ev2["status"] === "ok" && (ev["status"] =!= "ok" || ev2["rel_rmse"] < ev["rel_rmse"]),
          res = Join[KeyDrop[cand, {"r2"}], ev2, <|"coefficients_raw" -> coefs, "coefficients" -> c2, "refined" -> True|>];
          coefs = c2; ev = ev2,
          res = Join[KeyDrop[cand, {"r2"}], ev, <|"coefficients_raw" -> coefs, "refined" -> False|>]]],
      res = Join[KeyDrop[cand, {"r2"}], ev, <|"coefficients_raw" -> coefs, "refined" -> False|>]];
    res = Join[res, <|"fitted_h" -> If[NumberQ[hL], hL, If[NumberQ[hR], hR, Null]],
      "robin_h" -> If[bcs["left"]["type"] === "robin" || bcs["right"]["type"] === "robin",
        If[NumberQ[hL], hL, hR], Null]|>];
    cdir = FileNameJoin[{outdir, "candidates",
        ToString[rank] <> "_" <> slug[cand]}];
    ensureDir[cdir];
    Export[FileNameJoin[{cdir, "equation.txt"}], cand["equation"], "Text", CharacterEncoding -> "UTF8"];
    Export[FileNameJoin[{cdir, "fit_result.json"}], jsonSafe[KeyDrop[res, {"pred", "support"}]], "JSON"];
    If[res["status"] =!= "failed" && !MissingQ[res["pred"]],
      plotCandidate[g, res["pred"],
        "#" <> ToString[rank] <> "  " <> cand["equation"] <>
          "   R2=" <> If[NumericQ[res["r2"]], fmtT[res["r2"]], "-"] <>
          "  relRMSE=" <> If[NumericQ[res["rel_rmse"]], fmtT[res["rel_rmse"]], "-"] <>
          "  status=" <> res["status"],
        FileNameJoin[{cdir, "comparison.png"}]];
      plotHeatmap[res["pred"], FileNameJoin[{cdir, "field_heatmap.png"}],
        "model field: " <> StringTake[cand["equation"], UpTo[50]]]];
    results = Append[results, KeyDrop[res, {"pred"}] // jsonSafe // Identity];
    results[[-1]] = Join[results[[-1]], <|"dir" -> cdir|>];
    results[[-1]] = Join[results[[-1]], <|"pred" -> res["pred"]|>];
    AppendTo[$solvedLog, res["status"]];
    , {i, Length[cands2]}];
  (* combined plots *)
  solved = Select[results, #["status"] === "ok" &];
  If[Length[solved] >= 1,
    plotCandidatesGrid[g, solved, FileNameJoin[{outdir, "comparison_candidates.png"}]];
    plotRanking[solved, FileNameJoin[{outdir, "overview_ranking.png"}]];
    rows = Flatten[Table[
        Table[{g["xs"][[j]], g["ts"][[i]], s["rank"], g["U"][[i, j]], s["pred"][[i, j]]},
          {i, g["nt"]}, {j, g["nx"]}],
        {s, solved}], 2];
    Export[FileNameJoin[{outdir, "fit_predictions.csv"}],
      Prepend[rows, {"x", "t", "candidate", "u_data", "u_pred"}], "CSV"]];
  {results, bcs}
];

(* ---------------- report ---------------- *)

canonicalKey[r_] := Module[{tms = Lookup[r, "terms", {}], cl},
  cl = Lookup[r, "classic", ""];
  {If[StringQ[cl] && cl =!= "", 0, 1],
   Length[tms],
   If[MemberQ[tms, "u_xx"], 0, 1],
   If[NumericQ[Lookup[r, "cond", Missing[]]], Lookup[r, "cond"], 1.*^10]}
];

mdReport[o_, g_, cands_, results_, bcs_, profile_] := Module[{lines, okc},
  lines = {
    "# PDE \:5019\:9009\:65b9\:7a0b\:53d1\:73b0\:4e0e\:62df\:5408\:62a5\:544a",
    "",
    "## 1. \:6570\:636e\:5c0f\:7ed3",
    "",
    "- \:6587\:4ef6: " <> Last@FileNameSplit[g["file"]],
    "- \:5217\:6620\:5c04: x=\"" <> g["xcol"] <> "\", t=\"" <> g["tcol"] <> "\", u=\"" <> g["ucol"] <> "\"",
    "- \:7f51\:683c: nx=" <> ToString[g["nx"]] <> ", nt=" <> ToString[g["nt"]] <>
      "\:ff0c\:89c4\:5219\:7f51\:683c: " <> If[g["regular"], "\:662f", "\:5426"] <>
      "\:ff0c\:7f3a\:6d4b\:70b9: " <> ToString[g["missing"]],
    "- x \:8303\:56f4: [" <> fmtT[Min[g["xs"]]] <> ", " <> fmtT[Max[g["xs"]]] <>
      "]\:ff1bt \:8303\:56f4: [" <> fmtT[Min[g["ts"]]] <> ", " <> fmtT[Max[g["ts"]]] <> "]",
    "- \:566a\:58f0\:4f30\:8ba1 \:03c3 \:2248 " <> If[NumericQ[profile["noise_sigma"]], fmtN[profile["noise_sigma"]], "\:672a\:77e5"] <>
      " (\:76f8\:5bf9\:5e45\:5ea6 " <> If[NumericQ[profile["noise_relative"]], fmtN[profile["noise_relative"]], "\:672a\:77e5"] <> ")",
    "- \:5f62\:6001\:63d0\:793a: " <> StringRiffle[profile["shape_hints"], "\:ff1b"],
    "",
    "## 2. \:786e\:8ba4\:7684\:5047\:8bbe\:4e0e\:53c2\:6570",
    "",
    "- \:521d\:59cb\:6761\:4ef6: t=t0 \:9996\:4e2a\:65f6\:95f4\:5207\:7247\:4e09\:6b21\:63d2\:503c" <>
      If[$initMode === "zero-velocity", "\:ff1b\:4e8c\:9636\:65b9\:7a0b\:521d\:59cb\:901f\:5ea6\:4e3a 0",
        "\:ff1b\:4e8c\:9636\:65b9\:7a0b\:521d\:59cb\:901f\:5ea6\:7531\:524d\:4e24\:4e2a\:65f6\:95f4\:7247\:5dee\:5206\:4f30\:8ba1"],
    "- \:8fb9\:754c\:6761\:4ef6: " <> StringRiffle[bcs["desc"], "\:ff1b"],
    If[StringQ[o["boundary-col"]],
      "- \:8fb9\:754c\:901a\:9053\:5217: " <> o["boundary-col"] <> "\:ff0c\:6a21\:578b --bc-model=" <> getStr[o, "bc-model", "data"],
      "- \:672a\:63d0\:4f9b\:8fb9\:754c\:901a\:9053\:5217"],
    "- \:5019\:9009\:5e93: " <> getStr[o, "library", "1,u,u_x,u_xx,u_xxx,u^2,u*u_x,u^2*u_x,u^3"],
    "- family=" <> StringRiffle[DeleteDuplicates[ToString /@ (Lookup[#, "family", "?"] & /@ cands)], ","] <>
      ", max-terms=" <> ToString[Round[getNum[o, "max-terms", 3]]] <>
      ", thresholds=" <> getStr[o, "thresholds", "0.02,0.05,0.1,0.2"] <>
      ", folds=" <> ToString[Round[getNum[o, "folds", 5]]] <>
      If[optQ[o, "smooth"], ", \:5df2\:9ad8\:65af\:5e73\:6ed1", ""],
    "",
    "## 3. \:5019\:9009\:65b9\:7a0b\:6392\:540d\:ff08\:4ec5\:9650\:4e8e\:4e0a\:8ff0\:5019\:9009\:5e93\:ff09",
    "",
    "| \:6392\:540d | \:65b9\:7a0b | \:7cfb\:6570 (\:00b1\:8fd1\:4f3c\:6807\:51c6\:8bef) | CV \:8bef\:5dee | \:524d\:5411 rel_RMSE | R\:00b2 | \:72b6\:6001 |",
    "|---|---|---|---|---|---|---|"
  };
  okc = 0;
  Do[
    Module[{r = results[[i]], coefStr, seStr},
      coefStr = StringRiffle[MapThread[
          If[NumericQ[#2], fmtN[#1] <> "\:00b1" <> fmtN[#2], fmtN[#1]] &,
          {r["coefficients"], r["std_errors"]}], ", "];
      AppendTo[lines,
        "| " <> ToString[r["rank"]] <> " | " <> r["equation"] <> " | " <> coefStr <>
          " | " <> If[NumericQ[r["cv_error"]], fmtN[r["cv_error"]], "-"] <>
          " | " <> If[NumericQ[r["rel_rmse"]], fmtN[r["rel_rmse"]], "-"] <>
          " | " <> If[NumericQ[r["r2"]], fmtN[r["r2"]], "-"] <>
          " | " <> Switch[r["status"], "ok", "\:6b63\:5e38", "diverged", "\:53d1\:6563", "illposed", "\:4e0d\:9002\:5b9a(\:8d1f\:6269\:6563)", _, "\:6c42\:89e3\:5931\:8d25"] <> " |"];
      If[r["status"] === "ok", okc++]],
    {i, Length[results]}];
  lines = Join[lines, {
      "",
      "## 4. \:63a8\:8350",
      "",
      If[okc > 0,
        Module[{ok = Select[results, #["status"] === "ok" &], mn, best},
          mn = Min[If[NumericQ[#["rel_rmse"]], #["rel_rmse"], Infinity] & /@ ok];
          best = First@SortBy[Select[ok, NumericQ[#["rel_rmse"]] && #["rel_rmse"] <= 1.05*mn &], canonicalKey],
          "- \:9996\:9009\:5019\:9009 #" <> ToString[best["rank"]] <> ": " <> best["equation"] <>
            "\:ff08\:524d\:5411 rel_RMSE=" <> fmtN[best["rel_rmse"]] <> "\:ff0cR\:00b2=" <> fmtN[best["r2"]] <>
            If[best["classic"] =!= "", "\:ff0c\:4e0e\:7ecf\:5178\:65b9\:7a0b " <> best["classic"] <> " \:5f62\:5f0f\:4e00\:81f4", ""] <> "\:ff09"],
        "- \:6240\:6709\:5019\:9009\:524d\:5411\:6c42\:89e3\:5747\:5931\:8d25\:6216\:53d1\:6563\:ff0c\:8bf7\:68c0\:67e5\:8fb9\:754c/\:521d\:503c\:8bbe\:7f6e\:3002"],
      "- \:82e5\:591a\:4e2a\:5019\:9009\:7684 rel_RMSE \:63a5\:8fd1\:ff0c\:8bf4\:660e\:5b83\:4eec\:5728\:5f53\:524d\:6570\:636e\:4e0a\:4e0d\:53ef\:533a\:5206\:ff0c\:9700\:66f4\:591a\:6570\:636e\:6216\:66f4\:5c0f\:566a\:58f0\:624d\:80fd\:5224\:522b\:3002",
      "",
      "## 5. \:98ce\:9669\:4e0e\:9650\:5236",
      "",
      "- \:53d1\:73b0\:7ed3\:679c\:4ec5\:9650\:4e8e\:58f0\:660e\:7684\:5019\:9009\:5e93\:ff0c\:4e0d\:4fdd\:8bc1\:552f\:4e00\:771f\:5b9e\:65b9\:7a0b\:ff1b\:5e93\:5916\:7684\:9879\:4e0d\:4f1a\:88ab\:53d1\:73b0\:3002",
      "- \:566a\:58f0\:3001\:4e0d\:89c4\:5219/\:7a00\:758f\:7f51\:683c\:3001\:7f3a\:5c11\:8fb9\:754c\:4fe1\:606f\:4f1a\:4f7f\:5019\:9009\:589e\:591a\:6216\:53c2\:6570\:4e0d\:53ef\:8bc6\:522b\:3002",
      "- \:7cfb\:6570\:6807\:51c6\:8bef\:4e3a\:5c40\:90e8\:7ebf\:6027\:5316\:8fd1\:4f3c\:3002",
      "- \:4e0d\:5f97\:7528\:53d1\:73b0\:7ed3\:679c\:505a\:8d85\:51fa\:6570\:636e\:8303\:56f4\:7684\:5916\:63a8\:627f\:8bfa\:3002"}];
  StringRiffle[lines, "\n"]
];

mdRanked[cands_] := Module[{lines},
  lines = {"# \:5019\:9009\:65b9\:7a0b\:ff08\:53d1\:73b0\:9636\:6bb5\:ff0c\:6309 CV \:8bef\:5dee + BIC \:6392\:5e8f\:ff09", "",
    "| \:6392\:540d | \:65b9\:7a0b | CV \:8bef\:5dee | BIC | R\:00b2 | \:6761\:4ef6\:6570 | \:7ecf\:5178\:65b9\:7a0b |",
    "|---|---|---|---|---|---|---|"};
  Do[AppendTo[lines,
      "| " <> ToString[c["rank"]] <> " | " <> c["equation"] <> " | " <> fmtN[c["cv_error"]] <>
        " | " <> fmtN[c["bic"]] <> " | " <> fmtN[c["r2"]] <>
        " | " <> If[NumericQ[c["cond"]], fmtN[c["cond"]], "-"] <>
        " | " <> c["classic"] <> " |"],
    {c, cands}];
  StringRiffle[lines, "\n"]
];

(* ---------------- ODE mode: du/dt = f(u), CSV has only t,u columns ---------------- *)

loadOdeData[o_] := Module[{file, raw, header, data, ti, ui, tv, uv, keep, pr, dt, sig},
  file = optVal[o, "input"];
  If[!FileExistsQ[file], die["\:627e\:4e0d\:5230\:8f93\:5165\:6587\:4ef6: " <> file]];
  raw = Quiet@Import[file, "CSV"];
  If[!ListQ[raw] || Length[raw] < 2, die["CSV \:8bfb\:53d6\:5931\:8d25\:6216\:5185\:5bb9\:4e3a\:7a7a: " <> file]];
  header = StringTrim /@ (ToString /@ raw[[1]]);
  data = Map[toCell, Rest[raw], {2}];
  ti = colIdx[header, getStr[o, "t-col", "t"]];
  ui = colIdx[header, getStr[o, "u-col", "u"]];
  If[MissingQ[ti] || MissingQ[ui], die["\:627e\:4e0d\:5230 t/u \:5217\:3002\:5b9e\:9645\:5217\:540d: " <> StringRiffle[header, ", "]]];
  tv = data[[All, ti]]; uv = data[[All, ui]];
  keep = MapThread[NumericQ[#1] && NumericQ[#2] &, {tv, uv}];
  tv = Pick[tv, keep]; uv = Pick[uv, keep];
  If[Length[tv] < 10, die["\:6709\:6548\:6570\:636e\:70b9\:8fc7\:5c11 (" <> ToString[Length[tv]] <> ")\:ff0c\:65e0\:6cd5\:5206\:6790"]];
  pr = Transpose[{tv, uv}];
  pr = pr[[Ordering[pr[[All, 1]]]]];
  pr = DeleteDuplicatesBy[pr, First];
  tv = pr[[All, 1]]; uv = pr[[All, 2]];
  dt = Mean[Differences[tv]];
  sig = Module[{d2 = Differences[uv, 2]},
    If[Length[d2] >= 3, Sqrt[Mean[d2^2]/6], Missing[]]];
  <|"file" -> file, "t" -> tv, "u" -> uv, "nt" -> Length[tv],
    "t0" -> First[tv], "t1" -> Last[tv], "dt" -> dt,
    "regular" -> (Max[Abs[Differences[tv] - dt]] <= 0.02 Abs[dt]),
    "noise_sigma" -> sig, "header" -> header|>
];

doOdeProfile[o_, dat_] := Module[{prof, ur, corr, hints = {}},
  ur = Max[dat["u"]] - Min[dat["u"]];
  corr = Quiet@Check[Correlation[dat["t"], dat["u"]], 0];
  AppendTo[hints, Which[corr < -0.5, "\:6574\:4f53\:968f\:65f6\:95f4\:4e0b\:964d (\:8870\:51cf\:578b)",
    corr > 0.5, "\:6574\:4f53\:968f\:65f6\:95f4\:4e0a\:5347 (\:589e\:957f\:578b)", True, "\:975e\:5355\:8c03/\:5e73\:7a33"]];
  prof = <|"file" -> dat["file"], "data_type" -> "ode",
    "n_rows" -> dat["nt"], "columns" -> dat["header"],
    "mapping" -> <|"t" -> getStr[o, "t-col", "t"], "u" -> getStr[o, "u-col", "u"]|>,
    "t_range" -> {dat["t0"], dat["t1"]}, "u_range" -> {Min[dat["u"]], Max[dat["u"]]},
    "nt" -> dat["nt"], "dt" -> dat["dt"], "regular_grid" -> dat["regular"],
    "noise_sigma" -> dat["noise_sigma"],
    "noise_relative" -> If[NumericQ[dat["noise_sigma"]] && ur > 0, dat["noise_sigma"]/ur, Null],
    "shape_hints" -> hints,
    "discovery_suitable" -> (dat["nt"] >= 12 && dat["regular"]),
    "discovery_notes" -> {"\:6570\:636e\:53ea\:6709 t\:3001u \:4e24\:5217\:ff1a\:6309 ODE \:6a21\:5f0f\:5904\:7406 du/dt = f(u)"},
    "suggested_library" -> "\:591a\:9879\:5f0f: 1,u,u^2,u^3\:ff1b\:53e6\:542b Michaelis-Menten: a*u/(K+u)",
    "recommended" -> <|"max_terms" -> 3, "folds" -> 5|>|>;
  If[StringQ[o["out-dir"]],
    ensureDir[o["out-dir"]];
    Export[FileNameJoin[{o["out-dir"], "profile.json"}], jsonSafe[prof], "JSON"]];
  WriteString[$Output, toJSON[prof] <> "\n"];
];

odeEqStr[terms_, coefs_] :=
  "u_t = " <> StringReplace[
    StringJoin @@ Riffle[MapThread[fmtN[#1] <> "*" <> #2 &, {coefs, terms}], " + "],
    "+ -" -> "- "];

odeClassic[terms_] := Which[
  Sort[terms] == {"u"}, "exponential equation (du/dt = a*u)",
  Sort[terms] == {"1", "u", "u^2"}, "logistic equation (Logistic \:65b9\:7a0b)",
  Sort[terms] == {"1", "u"}, "affine linear ODE",
  True, ""];

odePrune[c_Association, lib_List, subs_List, scored_List] := Module[
  {cc = c, supp, se, cf, pos, j, idx},
  If[!ListQ[cc["terms"]] || Length[cc["terms"]] < 1 || !MemberQ[lib, First@cc["terms"]], Return[cc]];
  Do[
    supp = cc["support"]; se = cc["std_errors"]; cf = cc["coefficients"];
    If[!ListQ[supp] || Length[supp] <= 1, Break[]];
    pos = Select[Range[Length[supp]],
      NumericQ[se[[#]]] && se[[#]] > 0 && NumericQ[cf[[#]]] && Abs[cf[[#]]] < 2*se[[#]] &];
    If[pos === {}, Break[]];
    j = pos[[First@Ordering[Abs[cf[[pos]]/se[[pos]]], 1]]];
    supp = DeleteCases[supp, supp[[j]]];
    idx = Position[subs, supp];
    If[supp === {} || idx === {}, Break[]];
    cc = Join[<|"family" -> "ode", "terms" -> lib[[supp]], "support" -> supp,
        "equation" -> odeEqStr[lib[[supp]], scored[[idx[[1, 1]]]]["coefficients"]],
        "classic" -> odeClassic[lib[[supp]]]|>, scored[[idx[[1, 1]]]]];
  , 6];
  cc
];

odeFitMM[bank_List, dt_, u_List, b_List, folds_Integer, seed_Integer] := Module[
  {featRss, Kgrid, best, lo, hi, it, m1, m2, K, a, f, rss, n, tss, r2, bic,
   perm, lab, cvErrs, seA, jj, tr, va, aTr, e},
  featRss[K_?NumericQ] := Module[{fvv, ff, aa, rr},
    fvv = Map[Function[x, If[Abs[K + x] < 1.*^-12, 0., x/(K + x)]], u];
    ff = Table[dt*(row[[1]] . fvv), {row, bank}];
    aa = (ff . b)/Max[ff . ff, 1.*^-300];
    rr = b - aa ff;
    {rr . rr, aa, ff}];
  Kgrid = 10.^Subdivide[-2., 2., 16];
  best = First@Ordering[First /@ (featRss[#] & /@ Kgrid), 1];
  K = Kgrid[[best]];
  lo = Log10[K] - 0.3; hi = Log10[K] + 0.3;
  Do[m1 = lo + (hi - lo)/3; m2 = hi - (hi - lo)/3;
    If[First@featRss[10.^m1] < First@featRss[10.^m2], hi = m2, lo = m1], {it, 12}];
  K = 10.^((lo + hi)/2);
  {rss, a, f} = featRss[K];
  n = Length[b];
  tss = Total[(b - Mean[b])^2];
  r2 = If[tss > 0, 1 - rss/tss, 1.];
  bic = n*Log[Max[rss, 1.*^-300]/n] + 2*Log[n];
  SeedRandom[seed];
  perm = RandomSample[Range[n]];
  lab = Take[Flatten[Table[ConstantArray[j, Ceiling[n/folds]], {j, folds}]], n][[perm]];
  cvErrs = Table[
    tr = Flatten@Position[lab, Except[jj, _Integer]];
    va = Flatten@Position[lab, jj];
    aTr = (f[[tr]] . b[[tr]])/Max[f[[tr]] . f[[tr]], 1.*^-300];
    e = aTr f[[va]] - b[[va]];
    (e . e)/Max[b[[va]] . b[[va]], 1.*^-300],
    {jj, folds}];
  seA = Sqrt[Abs[rss/Max[n - 2, 1]/(f . f)]];
  <|"family" -> "ode", "terms" -> {"u/(K+u)"},
    "equation" -> "u_t = " <> fmtN[a] <> "*u/(K+u),  K=" <> fmtN[K],
    "classic" -> "Michaelis-Menten equation (Michaelis-Menten \:65b9\:7a0b)",
    "support" -> {}, "coefficients" -> {a}, "std_errors" -> {seA},
    "parameters" -> <|"K" -> K|>, "r2" -> r2, "bic" -> bic, "cond" -> Null,
    "cv_error" -> Mean[cvErrs]|>
];

doOdeDiscover[o_, dat_] := Module[
  {nt = dat["nt"], dt = dat["dt"], t = dat["t"], u = dat["u"], widths, bank,
   thM, b, lib = {"1", "u", "u^2", "u^3"}, maxTerms, folds, seed, subs, scored,
   cands, mm, outdir, ones},
  If[!dat["regular"], die["\:65f6\:95f4\:7f51\:683c\:4e0d\:89c4\:5219\:ff0c\:8bf7\:5148\:63d2\:503c\:5230\:89c4\:5219\:7f51\:683c"]];
  maxTerms = Round[getNum[o, "max-terms", 3]];
  folds = Round[getNum[o, "folds", 5]];
  seed = Round[getNum[o, "seed", 1]];
  widths = Select[{7, 11, 15, 21}, # <= Max[4, Floor[(nt - 3)/2] - 1] &];
  If[widths === {}, widths = {Max[3, Floor[(nt - 3)/2] - 1]}];
  bank = Flatten[Table[
      Module[{s = w*dt},
        {phi1D[t, t[[ci]], s, 0], phi1D[t, t[[ci]], s, 1]}],
      {w, widths}, {ci, w + 1, nt - w}], 1];
  ones = ConstantArray[1., nt];
  thM = Table[dt*(row[[1]] . #) & /@ {ones, u, u^2, u^3}, {row, bank}];
  b = Table[-dt*(row[[2]] . u), {row, bank}];
  subs = Flatten[Table[Subsets[Range[4], {k}], {k, 1, Min[maxTerms, 4]}], 1];
  scored = Table[fitSupport[thM, b, s, folds, seed], {s, subs}];
  cands = Table[
    Module[{supp = subs[[i]], terms, fit = scored[[i]]},
      terms = lib[[supp]];
      Join[<|"family" -> "ode", "terms" -> terms,
        "equation" -> odeEqStr[terms, fit["coefficients"]],
        "classic" -> odeClassic[terms], "support" -> supp|>, fit]],
    {i, Length[subs]}];
  mm = odeFitMM[bank, dt, u, b, folds, seed];
  If[mm =!= Null, cands = Append[cands, mm]];
  cands = Map[odePrune[#, lib, subs, scored] &, cands];
  cands = DeleteDuplicatesBy[cands, #["terms"] &];
  cands = SortBy[cands, {If[NumericQ[#["cv_error"]], #["cv_error"], Infinity] &, #["bic"] &}];
  cands = MapIndexed[Join[#1, <|"rank" -> First[#2]|>] &, cands];
  note["\:53d1\:73b0 " <> ToString[Length[cands]] <> " \:4e2a\:5b58\:6d3b ODE \:5019\:9009\:65b9\:7a0b\:ff08du/dt \:53f3\:7aef\:9879\:ff0c\:591a\:9879\:5f0f\:5e93 + Michaelis-Menten\:ff09"];
  outdir = getStr[o, "out-dir", ""];
  If[outdir =!= "",
    ensureDir[outdir];
    Export[FileNameJoin[{outdir, "candidates.json"}], jsonSafe[cands], "JSON"]];
  cands
];

odeRankedMd[cands_] := Module[{lines},
  lines = {"# ODE \:5019\:9009\:65b9\:7a0b\:ff08du/dt \:53f3\:7aef\:9879\:ff0c\:6309 CV \:8bef\:5dee + BIC \:6392\:5e8f\:ff09", "",
    "| \:6392\:540d | \:65b9\:7a0b | CV \:8bef\:5dee | BIC | R\:00b2 | \:7ecf\:5178\:5f62\:5f0f |", "|---|---|---|---|---|---|"};
  Do[AppendTo[lines,
      "| " <> ToString[c["rank"]] <> " | " <> c["equation"] <> " | " <>
        If[NumericQ[c["cv_error"]], fmtN[c["cv_error"]], "-"] <> " | " <>
        If[NumericQ[c["bic"]], fmtN[c["bic"]], "-"] <> " | " <>
        If[NumericQ[c["r2"]], fmtN[c["r2"]], "-"] <> " | " <> c["classic"] <> " |"],
    {c, cands}];
  StringRiffle[lines, "\n"]];

odeRhs[cand_] := Module[{terms = cand["terms"], cf = cand["coefficients"]},
  If[terms === {"u/(K+u)"},
    Function[u, cf[[1]]*u/(cand["parameters"]["K"] + u)],
    Function[u, Total@Table[cf[[i]]*Switch[terms[[i]],
        "1", 1, "u", u, "u^2", u^2, "u^3", u^3, _, 0], {i, Length[terms]}]]]
];

odeSolveAll[o_, dat_, cands_] := Module[
  {outdir, topk, cands2, results, i, cand, ev, sol, pred, rhs, t = dat["t"],
   u = dat["u"], cdir, solved, rows},
  outdir = getStr[o, "out-dir", "ode_out"]; ensureDir[outdir];
  topk = Round[getNum[o, "top-k", 6]];
  cands2 = Take[cands, UpTo[topk]];
  results = {};
  Do[
    cand = cands2[[i]];
    note["(" <> ToString[i] <> "/" <> ToString[Length[cands2]] <> ") \:6c42\:89e3: " <> cand["equation"]];
    rhs = odeRhs[cand];
    sol = Quiet@NDSolveValue[{uu'[tt] == rhs[uu[tt]], uu[dat["t0"]] == u[[1]]},
        uu, {tt, dat["t0"], dat["t1"]}, MaxSteps -> 100000];
    If[!MatchQ[sol, _InterpolatingFunction], sol = $Failed];
    pred = If[sol === $Failed, $Failed, Quiet@Check[sol /@ t, $Failed]];
    If[sol === $Failed || !VectorQ[pred, NumericQ],
      ev = <|"status" -> "failed", "pred" -> Missing[]|>,
      If[Max[Abs[pred]] > 20*Max[Abs[u]] + 1.*^-12,
        ev = <|"status" -> "diverged", "pred" -> pred|>,
        Module[{resid = pred - u, rmse, tss, r2v},
          rmse = Sqrt[Mean[resid^2]];
          tss = Total[(u - Mean[u])^2];
          r2v = If[tss > 0, 1 - (resid . resid)/tss, 1.];
          ev = <|"status" -> "ok", "pred" -> pred, "rmse" -> rmse,
            "rel_rmse" -> rmse/Max[Max[u] - Min[u], 1.*^-12], "r2" -> r2v|>]]];
    cdir = FileNameJoin[{outdir, "candidates", ToString[cand["rank"]] <> "_ode"}];
    ensureDir[cdir];
    Export[FileNameJoin[{cdir, "equation.txt"}], cand["equation"], "Text", CharacterEncoding -> "UTF8"];
    Export[FileNameJoin[{cdir, "fit_result.json"}],
      jsonSafe[Join[KeyDrop[cand, {"pred"}], KeyDrop[ev, {"pred"}]]], "JSON"];
    If[ev["status"] =!= "failed" && VectorQ[ev["pred"], NumericQ],
      Module[{fig},
        fig = Show[
          ListPlot[Transpose[{t, u}], PlotStyle -> Directive[Black, PointSize[0.01]]],
          ListLinePlot[Transpose[{t, ev["pred"]}], PlotStyle -> Directive[Red, Thick]],
          Frame -> True, FrameLabel -> {"t", "u"},
          PlotLabel -> "#" <> ToString[cand["rank"]] <> "  " <> cand["equation"] <>
            "   R2=" <> If[NumericQ[ev["r2"]], fmtT[ev["r2"]], "-"] <>
            "  relRMSE=" <> If[NumericQ[ev["rel_rmse"]], fmtT[ev["rel_rmse"]], "-"],
          ImageSize -> 500];
        Export[FileNameJoin[{cdir, "comparison.png"}], fig, "PNG"]]];
    results = Append[results, Join[cand, ev, <|"dir" -> cdir|>]];
    , {i, Length[cands2]}];
  solved = Select[results, #["status"] === "ok" &];
  If[solved =!= {},
    Export[FileNameJoin[{outdir, "overview_ranking.png"}],
      BarChart[#["rel_rmse"] & /@ solved,
        ChartLabels -> ("#" <> ToString[#["rank"]] & /@ solved),
        AxesLabel -> {None, "rel_RMSE"},
        PlotLabel -> "ODE candidate ranking (lower is better)", ImageSize -> 520], "PNG"];
    rows = Flatten[Table[
        Table[{t[[k]], u[[k]], s["rank"], s["pred"][[k]]}, {k, Length[t]}],
        {s, solved}], 1];
    Export[FileNameJoin[{outdir, "fit_predictions.csv"}],
      Prepend[rows, {"t", "u_data", "candidate", "u_pred"}], "CSV"]];
  results
];

odeReport[o_, dat_, cands_, results_] := Module[{lines},
  lines = {"# ODE \:5019\:9009\:65b9\:7a0b\:53d1\:73b0\:4e0e\:62df\:5408\:62a5\:544a\:ff08du/dt = f(u)\:ff09", "",
    "## 1. \:6570\:636e\:5c0f\:7ed3", "",
    "- \:6587\:4ef6: " <> Last@FileNameSplit[dat["file"]],
    "- \:6570\:636e\:53ea\:6709 t\:3001u \:4e24\:5217 \:2192 \:81ea\:52a8\:6309 ODE \:6a21\:5f0f\:5904\:7406\:ff08\:65e0\:7a7a\:95f4\:7ef4\:5ea6\:ff09",
    "- \:70b9\:6570: " <> ToString[dat["nt"]] <> "\:ff0ct \:8303\:56f4: [" <> fmtT[dat["t0"]] <> ", " <>
      fmtT[dat["t1"]] <> "]",
    "- u \:8303\:56f4: [" <> fmtT[Min[dat["u"]]] <> ", " <> fmtT[Max[dat["u"]]] <> "]",
    "- \:566a\:58f0\:4f30\:8ba1 \:03c3 \:2248 " <> If[NumericQ[dat["noise_sigma"]], fmtN[dat["noise_sigma"]], "\:672a\:77e5"],
    "", "## 2. \:786e\:8ba4\:7684\:5047\:8bbe", "",
    "- \:521d\:503c: \:53d6\:6570\:636e\:9996\:70b9 u(" <> fmtT[dat["t0"]] <> ")=" <> fmtT[dat["u"][[1]]] <> "\:ff1b\:65e0\:8fb9\:754c\:6761\:4ef6\:ff08ODE \:521d\:503c\:95ee\:9898\:ff09",
    "- \:53f3\:7aef\:9879\:5019\:9009\:5e93: \:591a\:9879\:5f0f {1,u,u^2,u^3}\:ff08\:6700\:591a " <> ToString[Round[getNum[o, "max-terms", 3]]] <> " \:9879\:ff09+ Michaelis-Menten a*u/(K+u)",
    "", "## 3. \:5019\:9009\:65b9\:7a0b\:6392\:540d", "",
    "| \:6392\:540d | \:65b9\:7a0b | \:7cfb\:6570 (\:00b1\:8fd1\:4f3c\:6807\:51c6\:8bef) | CV \:8bef\:5dee | \:524d\:5411 rel_RMSE | R\:00b2 | \:72b6\:6001 |",
    "|---|---|---|---|---|---|---|"};
  Do[Module[{r = results[[i]], coefStr},
      coefStr = StringRiffle[MapThread[
          If[NumericQ[#2], fmtN[#1] <> "\:00b1" <> fmtN[#2], fmtN[#1]] &,
          {r["coefficients"], r["std_errors"]}], ", "];
      AppendTo[lines,
        "| " <> ToString[r["rank"]] <> " | " <> r["equation"] <> " | " <> coefStr <>
          " | " <> If[NumericQ[r["cv_error"]], fmtN[r["cv_error"]], "-"] <>
          " | " <> If[NumericQ[r["rel_rmse"]], fmtN[r["rel_rmse"]], "-"] <>
          " | " <> If[NumericQ[r["r2"]], fmtN[r["r2"]], "-"] <>
          " | " <> Switch[r["status"], "ok", "\:6b63\:5e38", "diverged", "\:53d1\:6563", _, "\:6c42\:89e3\:5931\:8d25"] <> " |"]],
    {i, Length[results]}];
  lines = Join[lines, {"", "## 4. \:63a8\:8350", "",
      Module[{ok = Select[results, #["status"] === "ok" &]},
        If[ok === {}, "- \:6240\:6709\:5019\:9009\:524d\:5411\:6c42\:89e3\:5931\:8d25\:ff0c\:8bf7\:68c0\:67e5\:6570\:636e\:3002",
          Module[{mn = Min[#["rel_rmse"] & /@ ok], best},
          best = First@SortBy[Select[ok, #["rel_rmse"] <= 1.05 mn &], canonicalKey],
            "- \:9996\:9009\:5019\:9009 #" <> ToString[best["rank"]] <> ": " <> best["equation"] <>
              "\:ff08\:524d\:5411 rel_RMSE=" <> fmtN[best["rel_rmse"]] <> "\:ff0cR\:00b2=" <> fmtN[best["r2"]] <>
              If[best["classic"] =!= "", "\:ff0c" <> best["classic"], ""] <> "\:ff09"]]],
      "", "## 5. \:98ce\:9669\:4e0e\:9650\:5236", "",
      "- \:5019\:9009\:9650\:4e8e\:58f0\:660e\:7684\:53f3\:7aef\:9879\:5e93\:ff08\:591a\:9879\:5f0f + Michaelis-Menten\:ff09\:ff0c\:4e0d\:4fdd\:8bc1\:552f\:4e00\:771f\:65b9\:7a0b\:ff1b",
      "- \:53ea\:6709 t\:3001u \:4e24\:5217\:7684\:6570\:636e\:89c6\:4e3a du/dt=f(u)\:ff08\:81ea\:6cbb ODE\:ff09\:ff1b\:82e5\:6570\:636e\:672c\:542b\:7a7a\:95f4\:7ed3\:6784\:ff08\:4f46\:7f3a x \:5217\:ff09\:ff0c\:7ed3\:8bba\:65e0\:6548\:ff1b",
      "- \:4e0d\:5f97\:7528\:62df\:5408\:7ed3\:679c\:505a\:6570\:636e\:8303\:56f4\:4e4b\:5916\:7684\:5916\:63a8\:3002"}];
  StringRiffle[lines, "\n"]
];

doOdeMain[o_] := Module[{dat, outdir, cands, results},
  dat = loadOdeData[o];
  If[optQ[o, "profile"], doOdeProfile[o, dat]; Exit[0]];
  If[optQ[o, "discover"] || optQ[o, "pipeline"],
    cands = doOdeDiscover[o, dat];
    outdir = getStr[o, "out-dir", "ode_out"]; ensureDir[outdir];
    Export[FileNameJoin[{outdir, "candidates_ranked.md"}], odeRankedMd[cands],
      "Text", CharacterEncoding -> "UTF8"];
    If[optQ[o, "discover-only"], WriteString[$Output, toJSON[cands] <> "\n"]; Exit[0]];
    results = odeSolveAll[o, dat, cands];
    Export[FileNameJoin[{outdir, "final_report.md"}], odeReport[o, dat, cands, results],
      "Text", CharacterEncoding -> "UTF8"];
    If[AllTrue[results, #["status"] =!= "ok" &],
      WriteString[$Output, "\:8b66\:544a: \:6ca1\:6709\:5019\:9009\:5728\:6570\:636e\:4e0a\:7a33\:5b9a\:6210\:529f\n"]; Exit[2]];
    WriteString[$Output, "[pde] \:5b8c\:6210\:ff0c\:8f93\:51fa\:76ee\:5f55: " <> outdir <> "\n"]; Exit[0]];
  doHelp[]; Exit[0]
];

(* ---------------- automatic segmentation (ODE mode, piecewise-linear DP + BIC) ---------------- *)

doAutoSegment[o_] := Module[{dat, t, u, n, maxK, minlen, step, P, np, x, Sx, Sxx, Sy, Syy, Sxy,
    cost, dp, pre, bics, kb, edges, outdir, recs, q, j, kk, i, a, b, tt, uu,
    i0, j0, m, sx, sxx, sy, syy, sxy, det, bb, aa, best, besti, candv},
  dat = loadOdeData[o];
  t = dat["t"]; u = dat["u"]; n = Length[t];
  maxK = Max[1, Round[getNum[o, "max-segments", 4]]];
  minlen = Max[3, Round[getNum[o, "min-seg-len", 15]]];
  step = Max[1, Round[n/250]];
  P = DeleteDuplicates@Append[Range[0, n, step], n];
  np = Length[P];
  x = N[t]/1000.;
  Sx = Prepend[Accumulate[x], 0.]; Sxx = Prepend[Accumulate[x^2], 0.];
  Sy = Prepend[Accumulate[u], 0.]; Syy = Prepend[Accumulate[u^2], 0.];
  Sxy = Prepend[Accumulate[x*u], 0.];
  cost[a_, b_] := Module[{i0 = P[[a]] + 1, j0 = P[[b]], m = P[[b]] - P[[a]]},
    If[m < minlen, Infinity,
      sx = Sx[[j0 + 1]] - Sx[[i0]]; sxx = Sxx[[j0 + 1]] - Sxx[[i0]];
      sy = Sy[[j0 + 1]] - Sy[[i0]]; syy = Syy[[j0 + 1]] - Syy[[i0]];
      sxy = Sxy[[j0 + 1]] - Sxy[[i0]];
      det = m*sxx - sx*sx;
      bb = If[det > 1.*^-12, (m*sxy - sx*sy)/det, 0.];
      aa = (sy - bb*sx)/m;
      Max[syy - (aa*sy + bb*sxy), 0.]]];
  dp = ConstantArray[Infinity, {maxK + 1, np}];
  pre = ConstantArray[-1, {maxK + 1, np}];
  dp[[1, 1]] = 0.;
  Do[
    Do[
      best = Infinity; besti = -1;
      Do[
        If[dp[[kk, i]] < Infinity && i < j,
          candv = dp[[kk, i]] + cost[i, j];
          If[candv < best, best = candv; besti = i]],
        {i, 1, j - 1}];
      dp[[kk + 1, j]] = best; pre[[kk + 1, j]] = besti,
      {j, 2, np}],
    {kk, 1, maxK}];
  bics = Table[If[dp[[k + 1, np]] < Infinity,
      n*Log[Max[dp[[k + 1, np]], 1.*^-30]/n] + 3*k*Log[n], Infinity], {k, 1, maxK}];
  kb = First@Ordering[bics];
  edges = {}; j = np; kk = kb;
  While[kk >= 1, i = pre[[kk + 1, j]]; AppendTo[edges, {i, j}]; j = i; kk = kk - 1];
  edges = Reverse[edges];
  outdir = getStr[o, "out-dir", "pde_out"]; ensureDir[outdir];
  recs = {};
  Do[
    a = P[[edges[[q, 1]]]]; b = P[[edges[[q, 2]]]];
    tt = N[t[[a + 1 ;; b]]] - N[t[[a + 1]]];
    uu = N[u[[a + 1 ;; b]]];
    Export[FileNameJoin[{outdir, "seg" <> ToString[q] <> ".csv"}],
      Prepend[Transpose[{tt, uu}], {"t", "u"}], "CSV"];
    AppendTo[recs, <|"seg" -> q, "t0" -> N[t[[a + 1]]], "t1" -> N[t[[b]]], "n" -> (b - a)|>],
    {q, Length[edges]}];
  Export[FileNameJoin[{outdir, "segments.json"}], jsonSafe[recs], "JSON"];
  note["\:81ea\:52a8\:5206\:6bb5: " <> ToString[Length[edges]] <> " \:6bb5 (max-segments=" <>
    ToString[maxK] <> ", min-seg-len=" <> ToString[minlen] <> ")"];
  Do[note["  seg" <> ToString[q] <> ": t=" <> fmtT[recs[[q]]["t0"]] <> ".." <>
      fmtT[recs[[q]]["t1"]] <> " (n=" <> ToString[recs[[q]]["n"]] <> ")"], {q, Length[edges]}];
  WriteString[$Output, toJSON[recs] <> "\n"];
  Exit[0]
];

(* ---------------- stitch per-segment comparison figures ---------------- *)

pickBestComparison[files_] := Module[{recs, ok},
  recs = Table[
    Module[{fr = FileNameJoin[{DirectoryName[f], "fit_result.json"}]},
      If[FileExistsQ[fr], {f, Quiet@Import[fr, "RawJSON"]}, {f, <||>}]], {f, files}];
  ok = Select[recs,
    AssociationQ[#[[2]]] && Lookup[#[[2]], "status", ""] === "ok" &&
      NumericQ[Lookup[#[[2]], "rel_rmse", Missing[]]] &];
  If[ok === {}, First[recs][[1]],
    First@SortBy[ok, Lookup[#[[2]], "rel_rmse"] &][[1]]]
];

doStitchSegments[o_] := Module[{spec, segs, labels = {}, imgs = {}, outdir, ncol, grid, k, kv,
    nm, dir, files, pick, eq, eqf, n},
  spec = optVal[o, "segments"];
  segs = Select[StringSplit[spec, ";"], StringTrim[#] =!= "" &];
  If[segs === {}, die["--segments \:4e3a\:7a7a\:ff1b\:683c\:5f0f: \"\:6bb5\:540d=\:8be5\:6bb5\:8f93\:51fa\:76ee\:5f55;\:6bb5\:540d=\:76ee\:5f55\""]];
  Do[
    kv = StringSplit[StringTrim[segs[[k]]], "="];
    If[Length[kv] =!= 2, die["--segments \:6bcf\:9879\:987b\:4e3a \:6bb5\:540d=\:76ee\:5f55: " <> segs[[k]]]];
    nm = StringTrim[kv[[1]]]; dir = StringTrim[kv[[2]]];
    If[!DirectoryQ[dir], die["\:627e\:4e0d\:5230\:5206\:6bb5\:8f93\:51fa\:76ee\:5f55: " <> dir]];
    files = Sort@FileNames[FileNameJoin[{dir, "candidates", "*", "comparison.png"}]];
    If[files === {},
      note["\:6bb5 " <> nm <> " \:6ca1\:6709 comparison.png\:ff0c\:8df3\:8fc7"],
      pick = pickBestComparison[files];
      eqf = FileNameJoin[{DirectoryName[pick], "equation.txt"}];
      eq = If[FileExistsQ[eqf], StringTrim@Import[eqf, "Text"], ""];
      AppendTo[labels, nm <> If[eq === "", "", "\n" <> eq]];
      AppendTo[imgs, ImageResize[Import[pick], 560]]],
    {k, Length[segs]}];
  If[imgs === {}, die["\:6240\:6709\:5206\:6bb5\:90fd\:6ca1\:6709 comparison.png\:ff0c\:65e0\:6cd5\:62fc\:63a5"]];
  n = Length[imgs];
  ncol = Which[n <= 3, n, n <= 4, 2, True, 3];
  grid = Grid[Partition[MapThread[Labeled[#1, Style[#2, 11], Top] &, {imgs, labels}],
      ncol, ncol, {1, 1}, ""], Spacings -> {4, 4}];
  outdir = getStr[o, "out-dir", "pde_out"];
  ensureDir[outdir];
  Export[FileNameJoin[{outdir, "comparison_segments.png"}],
    Rasterize[grid, ImageResolution -> 150], "PNG"];
  Export[FileNameJoin[{outdir, "comparison_segments.md"}],
    StringJoin["# \:5206\:6bb5\:5bf9\:6bd4\:56fe\:6e05\:5355\n\n",
      StringRiffle[Table["- " <> labels[[j]], {j, Length[labels]}], "\n"], "\n\n",
      "\:603b\:56fe: comparison_segments.png\n"], "Text"];
  note["\:5206\:6bb5\:5bf9\:6bd4\:56fe\:5df2\:62fc\:63a5: " <>
    FileNameJoin[{outdir, "comparison_segments.png"}] <> "\:ff08" <> ToString[n] <> " \:6bb5\:ff09"];
  Exit[0]
];

(* ---------------- main ---------------- *)

$opt = parseArgs[pde$tokens];
$solvedLog = {};

If[optQ[$opt, "version"], doVersion[]];
If[optQ[$opt, "help"] || pde$tokens === {}, doHelp[]];

If[$VersionNumber < 12.3,
  die["\:9700\:8981 Wolfram 12.3 \:6216\:66f4\:9ad8\:7248\:672c\:ff0c\:5f53\:524d\:4e3a " <> $Version]];

(* pipeline: merge spec JSON into options *)
If[optQ[$opt, "pipeline"],
  Module[{spec, map},
    spec = Import[optVal[$opt, "spec"], "RawJSON"];
    map = <|"xCol" -> "x-col", "tCol" -> "t-col", "uCol" -> "u-col",
      "maxTerms" -> "max-terms", "boundaryCol" -> "boundary-col",
      "bcTypes" -> "bc-types", "bcValues" -> "bc-values", "bcModel" -> "bc-model",
      "topK" -> "top-k", "outDir" -> "out-dir", "libraryFile" -> "library-file"|>;
    spec = KeyMap[k \[Function] Lookup[map, k, k], spec];
    spec = If[AssociationQ[spec], spec, die["spec JSON \:5fc5\:987b\:662f\:5bf9\:8c61"]];
    Do[Which[
        BooleanQ[spec[k]] && spec[k], $opt[k] = True,
        BooleanQ[spec[k]], Null,
        ListQ[spec[k]], $opt[k] = StringRiffle[ToString /@ spec[k], ","],
        True, $opt[k] = ToString[spec[k]]],
      {k, Keys[spec]}];
    $opt["discover"] = True;
  ]
];

$profile = Null;

If[StringQ[$opt["input"]] && FileExistsQ[$opt["input"]] && !optQ[$opt, "stitch-segments"] && !optQ[$opt, "auto-segment"],
  Module[{hdr},
    hdr = Quiet@Import[$opt["input"], "CSV"];
    If[ListQ[hdr] && Length[hdr] >= 1,
      hdr = StringTrim /@ (ToString /@ First[hdr]);
      If[!MemberQ[ToLowerCase /@ hdr, ToLowerCase@getStr[$opt, "x-col", "x"]] &&
         MemberQ[ToLowerCase /@ hdr, ToLowerCase@getStr[$opt, "t-col", "t"]] &&
         MemberQ[ToLowerCase /@ hdr, ToLowerCase@getStr[$opt, "u-col", "u"]],
        doOdeMain[$opt]; Exit[0]]]]];

Which[
  optQ[$opt, "auto-segment"],
  Module[{}, doAutoSegment[$opt]; Exit[0]],

  optQ[$opt, "stitch-segments"],
  Module[{}, doStitchSegments[$opt]; Exit[0]],

  optQ[$opt, "profile"],
  Module[{$quiet2}, doProfile[$opt]; Exit[0]],

  optQ[$opt, "discover"],
  Module[{dat, g, cands},
    dat = loadData[$opt];
    $opt = $opt; g = buildGrid[dat];
    $profile = <|"noise_sigma" -> estimateNoise[g["U"]],
      "noise_relative" -> Null, "shape_hints" -> shapeHints[g]|>;
    Module[{ur = Max[g["U"]] - Min[g["U"]], ns = $profile["noise_sigma"]},
      If[NumericQ[ns] && ur > 0, $profile["noise_relative"] = ns/ur]];
    cands = doDiscover[$opt, g];
    Module[{outdir = getStr[$opt, "out-dir", "pde_out"]},
      ensureDir[outdir];
      Export[FileNameJoin[{outdir, "candidates_ranked.md"}], mdRanked[cands], "Text", CharacterEncoding -> "UTF8"]];
    If[optQ[$opt, "discover-only"],
      WriteString[$Output, toJSON[cands] <> "\n"]; Exit[0]];
    Module[{results, bcs},
      {results, bcs} = runSolveAll[$opt, g, cands];
      Module[{outdir = getStr[$opt, "out-dir", "pde_out"]},
        Export[FileNameJoin[{outdir, "final_report.md"}],
          mdReport[$opt, Join[g, <|"file" -> dat["file"], "xcol" -> dat["xcol"],
              "tcol" -> dat["tcol"], "ucol" -> dat["ucol"]|>],
            cands, KeyDrop[#, {"pred"}] & /@ results, bcs, $profile],
          "Text", CharacterEncoding -> "UTF8"]];
      If[AllTrue[results, #["status"] === "failed" &],
        WriteString[$Output, "\:9519\:8bef: \:6240\:6709\:5019\:9009\:65b9\:7a0b\:524d\:5411\:6c42\:89e3\:5747\:5931\:8d25\:ff0c\:8be6\:89c1 final_report.md\n"];
        Exit[2]];
      If[AllTrue[results, #["status"] =!= "ok" &],
        WriteString[$Output, "\:8b66\:544a: \:6ca1\:6709\:5019\:9009\:5728\:6570\:636e\:4e0a\:7a33\:5b9a\:6210\:529f\:ff08\:53ef\:80fd\:53d1\:6563\:ff09\:ff0c\:8be6\:89c1 final_report.md\n"];
        Exit[2]];
    ]],

  optQ[$opt, "solve"],
  Module[{dat, g, eq, parts, lhs, rhs, family, rhs2, items, terms, coefs, cand,
      results, bcs},
    dat = loadData[$opt]; g = buildGrid[dat];
    eq = optVal[$opt, "equation"];
    If[!StringMatchQ[eq, (LetterCharacter | DigitCharacter | Whitespace | "*" | "^" | "." | "+" | "-" | "=" | "_" | "(" | ")") ..],
      die["--equation \:5305\:542b\:4e0d\:5141\:8bb8\:7684\:5b57\:7b26"]];
    parts = StringSplit[eq, "="];
    If[Length[parts] =!= 2, die["--equation \:5fc5\:987b\:5f62\:5982 \"u_t = 0.1*u_xx\""]];
    lhs = StringTrim[parts[[1]]];
    family = Switch[lhs, "u_t", "first", "u_tt", "second",
      _, die["--equation \:5de6\:4fa7\:53ea\:652f\:6301 u_t \:6216 u_tt"]];
    rhs2 = StringReplace[StringTrim[parts[[2]]], {"-" -> "+-", Whitespace -> ""}];
    items = Select[StringSplit[rhs2, "+"], # =!= "" &];
    terms = {}; coefs = {};
    Module[{termsByLen = Reverse@SortBy[allowedTerms, StringLength]},
      Do[Module[{c = Missing[], tm = Missing[], hit = False},
          If[StringMatchQ[it, NumberString], c = toNum[it]; tm = "1"; hit = True,
            Do[If[StringEndsQ[it, termsByLen[[k]]],
                Module[{pre = StringTake[it, StringLength[it] - StringLength[termsByLen[[k]]]]},
                  If[pre === "", c = 1; tm = termsByLen[[k]]; hit = True,
                    If[StringEndsQ[pre, "*"] &&
                       StringMatchQ[StringDrop[pre, -1], NumberString],
                      c = toNum[StringDrop[pre, -1]]; tm = termsByLen[[k]]; hit = True]]];
                If[hit, Break[]]],
              {k, Length[termsByLen]}]];
          If[!hit, die["\:65e0\:6cd5\:89e3\:6790\:9879: " <> it]];
          AppendTo[terms, tm]; AppendTo[coefs, c]],
        {it, items}]];
    If[family === "first" && MemberQ[terms, "u_t"], die["u_t \:4e0d\:80fd\:51fa\:73b0\:5728\:4e00\:9636\:65b9\:7a0b\:53f3\:7aef"]];
    cand = <|"family" -> family, "terms" -> terms, "coefficients" -> N[coefs],
      "equation" -> eqString[terms, N[coefs], family],
      "classic" -> classicName[terms, family], "rank" -> 1,
      "cv_error" -> Null, "std_errors" -> ConstantArray[Null, Length[terms]],
      "bic" -> Null, "r2" -> Null, "cond" -> Null|>;
    $profile = <|"noise_sigma" -> estimateNoise[g["U"]], "noise_relative" -> Null,
      "shape_hints" -> shapeHints[g]|>;
    Module[{ur = Max[g["U"]] - Min[g["U"]], ns = $profile["noise_sigma"]},
      If[NumericQ[ns] && ur > 0, $profile["noise_relative"] = ns/ur]];
    {results, bcs} = runSolveAll[$opt, g, {cand}];
    Module[{outdir = getStr[$opt, "out-dir", "pde_out"]},
      Export[FileNameJoin[{outdir, "final_report.md"}],
        mdReport[$opt, Join[g, <|"file" -> dat["file"], "xcol" -> dat["xcol"],
            "tcol" -> dat["tcol"], "ucol" -> dat["ucol"]|>],
          {cand}, KeyDrop[#, {"pred"}] & /@ results, bcs, $profile],
        "Text", CharacterEncoding -> "UTF8"]];
    If[results[[1]]["status"] === "failed",
      WriteString[$Output, "\:9519\:8bef: \:65b9\:7a0b\:524d\:5411\:6c42\:89e3\:5931\:8d25\n"]; Exit[2]]],

  optQ[$opt, "solve-all"],
  Module[{dat, g, cands, results, bcs},
    dat = loadData[$opt]; g = buildGrid[dat];
    cands = Import[optVal[$opt, "candidates"], "RawJSON"];
    If[!ListQ[cands], cands = {cands}];
    cands = Table[Join[<|"rank" -> i|>, cands[[i]]], {i, Length[cands]}];
    $profile = <|"noise_sigma" -> estimateNoise[g["U"]], "noise_relative" -> Null,
      "shape_hints" -> shapeHints[g]|>;
    Module[{ur = Max[g["U"]] - Min[g["U"]], ns = $profile["noise_sigma"]},
      If[NumericQ[ns] && ur > 0, $profile["noise_relative"] = ns/ur]];
    {results, bcs} = runSolveAll[$opt, g, cands];
    Module[{outdir = getStr[$opt, "out-dir", "pde_out"]},
      Export[FileNameJoin[{outdir, "final_report.md"}],
        mdReport[$opt, Join[g, <|"file" -> dat["file"], "xcol" -> dat["xcol"],
            "tcol" -> dat["tcol"], "ucol" -> dat["ucol"]|>],
          cands, KeyDrop[#, {"pred"}] & /@ results, bcs, $profile],
        "Text", CharacterEncoding -> "UTF8"]];
    If[AllTrue[results, #["status"] === "failed" &],
      WriteString[$Output, "\:9519\:8bef: \:6240\:6709\:5019\:9009\:524d\:5411\:6c42\:89e3\:5747\:5931\:8d25\n"]; Exit[2]];
    If[AllTrue[results, #["status"] =!= "ok" &],
      WriteString[$Output, "\:8b66\:544a: \:6ca1\:6709\:5019\:9009\:5728\:6570\:636e\:4e0a\:7a33\:5b9a\:6210\:529f\:ff08\:53ef\:80fd\:53d1\:6563\:ff09\:ff0c\:8be6\:89c1 final_report.md\n"]; Exit[2]]],

  True, doHelp[]
];

WriteString[$Output, "[pde] \:5b8c\:6210\:ff0c\:8f93\:51fa\:76ee\:5f55: " <> getStr[$opt, "out-dir", "pde_out"] <> "\n"];
Exit[0]
