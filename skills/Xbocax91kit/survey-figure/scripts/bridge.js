// Typed bridge between draw.py and the same SVG calculations as Preview 3.2.
const palettes = [...basePalettes, MANUSCRIPT, ...storyPalettes];
const templateIds = ['campus','tasks','semester','tracking','structure','performance','poster'];
function catalog() {
  return {
    templates: templates32.map((t,i)=>[templateIds[i],t.label,t.ids]).concat([['ratings','问卷评分',['likert','heat']]]),
    palettes: palettes.map(p=>p.name), icons: Object.keys(pictNames),
    panels: Object.fromEntries(kinds.map(k=>[k.id,k.name]))
  };
}
function mapSurvey(table, cfg) {
  const keys = ['title','titleEn','simulated','group','x','y','items','stages','weekly','matrix','words'];
  for(const k of Object.keys(cfg)) must(keys.includes(k),'未知映射字段：'+k);
  must(typeof cfg.simulated==='boolean','请明确 simulated 为 true（模拟）或 false（非模拟）');
  must(typeof cfg.title==='string' && cfg.title.trim(),'请填写非空 title');
  must(cfg.titleEn===undefined || typeof cfg.titleEn==='string','titleEn 应为文字');
  must(cfg.weekly===undefined || typeof cfg.weekly==='boolean','weekly 只能是布尔值');
  const d = prepare(table,'input');
  function column(key, kind) {
    const c = d.cols.find(c=>c.h===key);
    must(c,'缺少映射列：'+key);
    must(!c.id,'不能将标识列用于绘图：'+key);
    if(kind==='group') must(c.cat,'分组须有 1–8 个非空类别：'+key);
    else {
      const bad = d.rows.findIndex(row=>{
        const s=row[c.i]; if(!s) return false;
        const v=Number(s);
        if(!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(s)||!finite(v)||Math.abs(v)>=1e25) return true;
        if(kind==='items') return !Number.isInteger(v)||v<1||v>5;
        if(kind==='stages'&&cfg.weekly) return !Number.isInteger(v)||v<0||v>7;
        return false;
      });
      const want = kind==='items'?'1–5 整数':kind==='stages'&&cfg.weekly?'0–7 整数':'数值';
      must(bad===-1,`${key} 第 ${bad+1} 条记录不是${want}；请核对编码，缺失应留空`);
      must(c.numeric,key+' 至少需要 2 个有效数值');
    }
    return c.i;
  }
  const one=k=>cfg[k]===undefined?-1:column(cfg[k],k);
  function list(k,min,max) {
    if(cfg[k]===undefined) return [];
    const a=cfg[k];
    must(Array.isArray(a)&&a.length>=min&&a.length<=max&&unique(a).length===a.length,
      `${k} 需要 ${min}–${max} 个不同列名`);
    return a.map(key=>column(key,k));
  }
  const words=cfg.words??[];
  must(Array.isArray(words)&&words.every(r=>Array.isArray(r)&&r.length===3&&r.every(s=>typeof s==='string')),
    'words 须为 [原文,中文,英文] 的数组');
  Object.assign(d,{g:one('group'), x:one('x'), y:one('y'), ratings:list('items',1,8),
    stages:list('stages',2,4),matrixFields:list('matrix',2,6),freq:!!cfg.weekly,
    title:cfg.title.trim(),titleEn:cfg.titleEn,simulated:cfg.simulated,words});
  must(!d.freq||d.stages.length,'weekly 需配合 stages');
  must(d.x<0 || d.x!==d.y,'x 与 y 必须是不同列');
  must(d.g<0 || ![d.x,d.y,...d.ratings,...d.stages,...d.matrixFields].includes(d.g),'不能将分组同时作为数值指标');
  return d;
}
function summarize(d,p,ids) {
  const field=i=>d.cols[i]?.h;
  const items=rs=>p.qs.map(j=>({field:field(j),...ratingSummary(rs,j),missing:rs.length-dCount(rs,j)}));
  const dCount=(rs,j)=>rs.reduce((n,r)=>n+Number(r[j]!==''),0);
  const s={simulated:journalSample(d), rows:d.rows.length, items:items(d.rows)};
  if(p.result) return {...s,result:p.result.kind};
  if(d.g>=0) {
    s.group=field(d.g); s.groupMissing=d.rows.length-d.cols[d.g].valid;
    s.groups=paperOrder(d,p).map(g=>({name:g.name,n:g.rs.length,items:items(g.rs),
      ...(d.x<0?{}:{xValid:g.v.length,xMean:g.v.length?mean(g.v):null})}));
  }
  if(d.x>=0) s.x={field:field(d.x),valid:p.vals.length};
  if(d.y>=0) s.y={field:field(d.y),valid:d.cols[d.y].valid};
  if(d.x>=0&&d.y>=0) s.pairs=p.pairs.length;
  if(ids.includes('mirror')) s.mirror=mirroredRows(d,paperOrder(d,p));
  if(ids.includes('pict')) s.pict={basis:p.flow?'final_5_to_7_days':p.qs.length?'first_item_4_or_5':'group_share',groups:pictRows(d,p,paperOrder(d,p))};
  if(d.stages.length) s.tracking={complete:p.longRows.length,stages:d.stages.map(i=>({field:field(i),valid:d.cols[i].valid,
      mean:p.longRows.length?mean(p.longRows.map(r=>+r[i])):null})),changes:intervalGroups(d,p)};
  if(p.pc) s.pca={complete:p.pc.scores.length,fields:p.pc.fields.map(field),explained:p.pc.eigen.map(x=>x/p.pc.k)};
  return s;
}
function render(table,cfg,opt) {
  const i=templateIds.findIndex((k,i)=>k===opt.template||templates32[i].label===opt.template);
  const ratings=['ratings','问卷评分'].includes(opt.template);
  must(i>=0||ratings,'未知模板：'+opt.template);
  const t=templates32[i]??{pal:12,style:'journal'};
  const d=opt.demo?storyCase(table,Math.max(i,0)):mapSurvey(table,cfg);
  if(opt.demo&&ratings) Object.assign(d,{title:'AI 学习任务评分',titleEn:'AI study task ratings'});
  d.cover=i;
  if(opt.title) d.title=opt.title;
  if(opt.titleEn) d.titleEn=opt.titleEn;
  const p=profile(d);
  const ids=opt.panels??t.ids??(p.grouped?['likert','heat']:['likert']);
  must(ids.length>=1&&ids.length<=4&&unique(ids).length===ids.length,'请指定 1–4 种不同的图形');
  const ok=available(d,p);
  for(const id of ids) {
    const kind=byId(id);
    must(kind,'未知图形：'+id);
    must(ok.includes(id),`${kind.name} 无法绘制：${requires[kind.need]||kind.why}。可用图形：${ok.join(', ')||'无'}`);
  }
  if(ids.includes('pict')&&d.freq) must(p.flow,'无法使用周频率：请核对阶段是否存在完整记录');
  const pal=opt.palette?palettes.find(x=>x.name===opt.palette):palettes[t.pal];
  must(pal,'未找到配色：'+opt.palette);
  const style=opt.style||t.style;
  const a={...defaultType,han:fontPairs[opt.font][1],latin:fontPairs[opt.font][2],pict:opt.icon,letters:opt.letters};
  const view=withLanguage(d,opt.lang,a);
  for(const language of opt.lang==='dual'?['zh','en']:[opt.lang]) {
    const v=withLanguage(d,language,a);
    must(unique(p.qs.map(j=>questionLabel(v,j))).length===p.qs.length,'题项显示名重名，请在 words 中指定不同的简称');
    must(unique(p.groups.map(g=>rawLabel(v,g.name))).length===p.groups.length,'分组显示名重名，请在 words 中指定不同的简称');
  }
  const svg=typeset(makeFigure(ids,view,p,pal,style,opt.transparent),a);
  const notes=figureNotes(ids,{...d,frame:style},p,opt.lang,a);
  return {svg,notes,summary:summarize(d,p,ids),design:{ids,style,palette:pal.name,colors:pal.colors}};
}
