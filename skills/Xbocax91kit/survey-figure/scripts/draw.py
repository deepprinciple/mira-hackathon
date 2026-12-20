"""SurveyLens: render a survey figure without a browser or network service."""
import argparse
import csv
import hashlib
import io
import json
from pathlib import Path
import re
import struct
import sys
import xml.etree.ElementTree as ET
import zipfile
import zlib

ROOT = Path(__file__).resolve().parents[1]
DEMO = ROOT / 'assets' / 'campus.csv'


def arguments():
    p = argparse.ArgumentParser(description='问鉴 SurveyLens · 从问卷生成可编辑科研图版')
    mode = p.add_mutually_exclusive_group(required=True)
    mode.add_argument('--demo', action='store_true', help='内置 4,800 份模拟问卷')
    mode.add_argument('--input', type=Path, help='UTF-8 CSV/TSV 或普通 XLSX 首表')
    mode.add_argument('--inspect', type=Path, help='仅返回字段及非空数，不输出原始记录')
    mode.add_argument('--list', action='store_true', help='列出模板、色卡、图形及图标')
    p.add_argument('--config', type=Path, help='用户表的字段映射 JSON')
    p.add_argument('--replay', type=Path, help='沿用旧 figure.json 的映射与样式，核对原表，不重选字段')
    p.add_argument('--out', type=Path, help='Skill 之外的新目录')
    p.add_argument('--template', help='模板名称或代号，默认模拟数据用 campus，自有数据用 ratings')
    p.add_argument('--panels', help='覆盖默认面板，1–4 个英文图形代号，逗号分隔')
    p.add_argument('--lang', choices=['zh','en','dual'], default='zh')
    p.add_argument('--palette', help='色卡中文名')
    p.add_argument('--style', choices=['journal','story','paper','pencil','report','night'])
    p.add_argument('--icon', choices=['person','book','cap','laptop','lamp','pen'], default='person')
    p.add_argument('--font', choices=['modern','paper','book'], default='modern')
    p.add_argument('--letters', choices=['auto','A','a','01','off'], default='auto')
    p.add_argument('--title', help='图版标题')
    p.add_argument('--title-en', dest='titleEn', help='英文标题')
    p.add_argument('--transparent', action='store_true')
    p.add_argument('--svg-only', action='store_true', help='不渲染 PNG，仍输出图注与统计')
    a = p.parse_args()
    a.previous = None
    if a.replay:
        if a.config or a.inspect or a.list:
            p.error('--replay 仅配合 --demo 或 --input 原表，不另传映射')
        old = json.loads(a.replay.read_text(encoding='utf-8-sig'))
        if old.get('version')!='0.6.0' or old['options']['demo']!=a.demo:
            p.error('复现需要当前版本的 figure.json 和相同的数据来源')
        a.previous = old
        for dest in ('template','panels','lang','style','palette','icon','font','letters','title','titleEn','transparent'):
            flag = '--title-en' if dest=='titleEn' else '--'+dest
            if not any(x.split('=',1)[0]==flag for x in sys.argv[1:]):
                val = old['options'][dest]
                if dest=='panels' and val:
                    val = ','.join(val)
                setattr(a, dest, val)
    if not (a.list or a.inspect):
        if not a.out:
            p.error('出图需要 --out 新目录')
        if not a.replay and bool(a.input) != bool(a.config):
            p.error('--input 和 --config 应同时使用；--demo 不接受字段映射')
        if a.out.exists() or a.out.resolve().is_relative_to(ROOT):
            p.error('请在 Skill 之外指定不存在的新目录，不覆盖已有文件')
    return a


def xlsx_rows(data):
    from openpyxl import load_workbook
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        if sum(e.file_size for e in z.infolist()) > 64000000:
            raise ValueError('工作簿展开后过大，请另存 UTF-8 CSV')
    wb = load_workbook(io.BytesIO(data), read_only=True, data_only=False, keep_links=False)
    try:
        sheet = wb.worksheets[0]
        if (sheet.max_column or 0) > 80 or (sheet.max_row or 0) > 10001:
            raise ValueError('首张工作表超出 80 列或 10,000 条记录，请裁剪空白行列')
        sheet.reset_dimensions()
        width = None
        for row in sheet.iter_rows():
            if any(c.data_type in ('f','e') for c in row):
                raise ValueError('首表含公式或错误单元格，请核对并粘贴为值后再导入')
            values = [c.value for c in row]
            if width is None and any(v is not None for v in values):
                width = len(values)
            yield values + [None] * ((width or 0) - len(values))
    finally:
        wb.close()


def read_table(path):
    if path.stat().st_size > 5000000:
        raise ValueError('文件超出 5 MB')
    data = path.read_bytes()
    ext = path.suffix.lower()
    if ext == '.xlsx':
        rows = xlsx_rows(data)
    elif ext in ('.csv','.tsv'):
        rows = csv.reader(io.StringIO(data.decode('utf-8-sig'), newline=''),
                          delimiter='\t' if ext == '.tsv' else ',', strict=True)
    else:
        raise ValueError('仅支持 UTF-8 CSV / TSV 或 XLSX 首表')
    table = []
    for n, row in enumerate(rows, 1):
        values = [str(v).strip() if v is not None else '' for v in row]
        if not any(values):
            continue
        if not table and (len(values)>80 or not all(values) or len(set(values))!=len(values)):
            raise ValueError('请提供 1–80 个非空且不重复的列名')
        if table and len(values)!=len(table[0]):
            raise ValueError(f'第 {n} 行列数与表头不同，检查分隔符，缺失保留空格位')
        table.append(values)
        if len(table)>10001:
            raise ValueError('最多支持 10,000 条记录')
    if len(table)<3:
        raise ValueError('需要表头和至少 2 条非空记录')
    return table, hashlib.sha256(data).hexdigest()


def run_engine(method, *args):
    from py_mini_racer import MiniRacer
    with MiniRacer() as vm:
        for name in ['engine.js','bridge.js']:
            vm.eval((ROOT / 'scripts' / name).read_text(encoding='utf-8'))
        # Pass JSON data as function arguments, never interpolate worksheet text into source.
        return vm.call(method, *args, timeout_sec=90)


def png(svg):
    import resvg_py
    # 183 mm wide at 300 dpi; record resolution explicitly in the PNG pHYs chunk.
    pixels = round(183 / 25.4 * 300)
    data = resvg_py.svg_to_bytes(svg_string=svg, width=pixels, dpi=300)
    ppm = round(300 / .0254)
    chunk = b'pHYs' + struct.pack('>IIB',ppm,ppm,1)
    return data[:33] + struct.pack('>I',9) + chunk + struct.pack('>I',zlib.crc32(chunk)) + data[33:]


def main():
    a = arguments()
    if a.list:
        print(json.dumps(run_engine('catalog'),ensure_ascii=False,indent=2))
        return
    table, fingerprint = read_table(a.inspect or a.input or DEMO)
    if a.inspect:
        print(json.dumps({'rows':len(table)-1,'valid':{h:sum(bool(r[j]) for r in table[1:])
                         for j,h in enumerate(table[0])}},ensure_ascii=False))
        return
    cfg = json.loads(a.config.read_text(encoding='utf-8-sig')) if a.config else {}
    if a.previous:
        if fingerprint != a.previous['input_sha256']:
            raise ValueError('原表已变化；请重新确认字段并用 --config 生成新版本')
        cfg = a.previous['configuration']
    if not isinstance(cfg,dict):
        raise ValueError('映射 JSON 应为对象')
    if not a.demo and fingerprint==hashlib.sha256(DEMO.read_bytes()).hexdigest() and cfg.get('simulated') is not True:
        raise ValueError('内置问卷属于模拟数据，请设 simulated 为 true')
    opts = {k:v for k,v in vars(a).items() if k not in {'out','input','inspect','config','list','previous','replay'}}
    opts['template'] = a.template or ('campus' if a.demo else 'ratings')
    opts['panels'] = [s.strip() for s in a.panels.split(',')] if a.panels else None
    result = run_engine('render',table,cfg,opts)
    if a.previous and result['design']['ids']==a.previous['design']['ids'] and result['summary']!=a.previous['summary']:
        raise ValueError('复现的统计结果和旧版不同，停止交付，请核对映射与版本')
    svg, notes = result.pop('svg'), result.pop('notes')
    doc = ET.fromstring(svg)
    panels = [e for e in doc.iter() if e.get('id','').startswith('panel-')]
    if len(panels)!=len(result['design']['ids']) or re.search(r'\b(?:NaN|undefined|Infinity)\b',svg):
        raise ValueError('图版检查未通过，请核对字段类型和有效样本量')
    result.update(version='0.6.0',input_sha256=fingerprint,configuration=cfg,options=opts)
    files = {'figure.svg':svg.encode(), 'caption.txt':(notes+'\n').encode(),
             'figure.json':json.dumps(result,ensure_ascii=False,indent=2,allow_nan=False).encode()}
    if not a.svg_only:
        files['figure.png'] = png(svg)
    a.out.mkdir(parents=True,exist_ok=False)
    for name, data in files.items():
        (a.out/name).write_bytes(data)
    print(f"N={len(table)-1} | {result['design']['palette']} | {a.out} | {', '.join(files)}")


if __name__ == '__main__':
    try:
        main()
    except ImportError as exc:
        sys.exit(f'缺少依赖 {exc}，按 SKILL.md 配置 requirements.txt')
    except Exception as exc:
        sys.exit('问鉴：'+str(exc)[:600])
