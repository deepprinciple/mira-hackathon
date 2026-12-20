// SurveyLens 3.2 drawing core. Regenerate with sync_engine.py outside the Skill.
const basePalettes=[{"name": "苍蓝碧海", "use": "区域比较 · 生态", "colors": ["#132C33", "#134857", "#4B8F8C", "#C73B44", "#A0D8D8", "#E8F4F0"], "source": "深灰蓝、苍蓝、蓝翠竹、霜叶红、露碧、白雪藤"}, {"name": "雾蓝玫瑰", "use": "V4 延续 · 分组比较", "colors": ["#1F3B73", "#3A5A96", "#8AA6CE", "#B95372", "#E3AEBE", "#FBF9FC"], "source": "V4 色系重配"}, {"name": "靛青银朱", "use": "两端对照 · 论文", "colors": ["#2A3C5C", "#1661AB", "#8ABCD1", "#ED5126", "#B0D8E8", "#F2F3F4"], "source": "黛蓝、靛青、秋波蓝、朱红、雪青、霜白"}, {"name": "珊瑚冰蓝", "use": "V4 延续 · 冷暖对比", "colors": ["#562720", "#A63A2E", "#E89B8C", "#346C9C", "#B0D8E8", "#FFFBF7"], "source": "V4 色系重配"}, {"name": "竹影月白", "use": "自然环境 · 调研报告", "colors": ["#1A3B2E", "#3B7A57", "#7CB9A8", "#A8456B", "#B9DEC9", "#EEF7F2"], "source": "墨绿、黛绿、霜青、洋葱紫、竹篁绿、月白"}, {"name": "暮紫", "use": "V4 延续 · 课程反馈", "colors": ["#302446", "#60458B", "#8A70B5", "#277F83", "#C8B6E3", "#F8F6FC"], "source": "V4 色系重配"}, {"name": "霜蓝冰川", "use": "冰川线稿 · 科普系列", "colors": ["#1A3A5F", "#346C9C", "#63BBD0", "#CA6924", "#C6E6E8", "#E8F4F8"], "source": "青黛、海军蓝、霁青、琥珀、海天蓝、霜色"}, {"name": "琥珀金", "use": "V4 延续 · 排序", "colors": ["#44340C", "#8C6A18", "#C9A227", "#465B86", "#F5E8BE", "#FFFDF5"], "source": "V4 色系重配"}, {"name": "藕荷暮山", "use": "社会调查 · 人文", "colors": ["#302F4B", "#6E4D7E", "#B8A5D2", "#248067", "#D8B0C8", "#FFFEF9"], "source": "野葡萄紫、暮山紫、霜紫、海王绿、藕丝、雪白"}, {"name": "秋茶赭石", "use": "复古手账 · 消费者研究", "colors": ["#4D4030", "#862617", "#BE7E4A", "#2A475F", "#F7DE98", "#FFFEF9"], "source": "淡松烟、赭石、淡赭、黛青、篾黄、雪白"}, {"name": "牡丹绛紫", "use": "品牌感知 · 重点标注", "colors": ["#310F1B", "#8E354A", "#D2568C", "#2775B6", "#EEA2A4", "#FFFEFA"], "source": "墨紫、绛紫、丹紫红、景泰蓝、牡丹粉红、海参灰"}, {"name": "松烟墨色", "use": "灰度印刷 · 线稿", "colors": ["#0F1A20", "#424B50", "#869D9D", "#5E616D", "#CDD1D3", "#F2F3F4"], "source": "墨黑、鸦青、虾壳青、鱼尾灰、银鱼白、霜白"}];
const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c])),short=(t,n=10)=>Array.from(String(t)).length>n?Array.from(String(t)).slice(0,n-1).join('')+'…':String(t),unique=a=>[...new Set(a)],seq=n=>Array.from({length:n},(_,i)=>i),must=(v,msg)=>{if(!v)throw Error(msg)},clean=v=>String(v??'').replace(/[\x00-\x1f]/g,' ').trim(),num=v=>v===''?NaN:Number(v),finite=Number.isFinite,sorted=a=>a.slice().sort((x,y)=>x-y),sum=a=>a.reduce((s,x)=>s+x,0),mean=a=>sum(a)/a.length,clamp=(n,a,b)=>Math.max(a,Math.min(n,b)),q=(a,t)=>{let x=(a.length-1)*t,i=Math.floor(x);return a[i]+(a[Math.ceil(x)]-a[i])*(x-i)},percent=x=>(x*100).toFixed(1)+'%',fmt=x=>!finite(x)?'—':Math.abs(x)>=1e5||Math.abs(x)>0&&Math.abs(x)<.01?x.toExponential(1):String(+x.toFixed(2));
function prepare(table,name,sample=false){let lines=table.filter(r=>r.some(v=>clean(v)!==''));must(lines.length>=3&&lines.length<=10001,'需要表头和 2–10,000 行数据');let hdr=Array.from(lines.shift(),clean);must(hdr.length<=80&&hdr.every(Boolean)&&unique(hdr).length===hdr.length,'请使用 1–80 个不重复且非空的列名');must(lines.every(r=>r.length<=hdr.length),'数据行列数超出表头，请检查分隔符和引号');let rows=lines.map(r=>hdr.map((_,j)=>clean(r[j]))),labels=sample?['专业','学期初','期中','期末','每周使用时长（小时）','理解概念','写作润色','查找资料','习题反馈','数据处理','学习规划']:hdr;
 let cols=hdr.map((h,i)=>{let vals=rows.map(r=>r[i]).filter(Boolean),u=unique(vals),numbers=vals.map(num),numeric=vals.length>=2&&numbers.every(v=>finite(v)&&Math.abs(v)<1e25),id=/^(id|编号|序号|学号|用户id|电话|手机|姓名|email|手机号|身份证|姓名编号)$/i.test(h),scale=numeric&&numbers.every(v=>Number.isInteger(v)&&v>=1&&v<=5)&&!id;
 return {i,h,label:labels[i],valid:vals.length,u,numeric,id,scale,cat:u.length>=1&&u.length<=8&&!id}});
 let use=cols.filter(c=>!c.id),nums=use.filter(c=>c.numeric),cats=use.filter(c=>c.cat),g=cats.find(c=>!c.numeric&&c.u.length>1)??cats.find(c=>/组|专业|类别|group|类型|性别/i.test(c.h)&&c.u.length>1),ratings=nums.filter(c=>c.scale&&/^(q\d+|题)|评分|评价|满意度|量表|得分|likert/i.test(c.h)).slice(0,8).map(c=>c.i),vs=nums.filter(c=>c!==g).sort((a,b)=>b.u.length-a.u.length),xs=vs.filter(c=>!ratings.includes(c.i));
 if(!g&&!vs.length)g=cats[0];must(g||vs.length,'未找到可绘制字段。请提供数值列或不超过 8 类的分组列。');return {name,rows,cols,sample,freq:sample,g:g?.i??-1,x:(xs[0]??vs[0])?.i??-1,y:(xs[1]??vs[1])?.i??-1,ratings:sample?[5,6,7,8,9,10]:ratings,stages:sample?[1,2,3]:[],intent:'auto',title:sample?'大学生如何使用 AI 辅助学习？':short(name.replace(/\.[^.]*$/,''),24),missing:cols.reduce((n,c)=>n+rows.length-c.valid,0)}}
function profile(d){let {g,x,y,rows,cols,ratings,stages}=d;let groups=(g<0?['全部']:cols[g].u).map(name=>{let rs=g<0?rows:rows.filter(r=>r[g]===name),v=sorted(rs.map(r=>num(r[x])).filter(finite));return {name,rs,v}});let vals=sorted(rows.map(r=>num(r[x])).filter(finite)),pairs=x===y?[]:rows.map(r=>[num(r[x]),num(r[y])]).filter(r=>r.every(finite)),qs=ratings.filter(i=>cols[i]?.scale),mat=unique([x,y,...cols.filter(c=>c.numeric&&!c.id&&c.i!==g).map(c=>c.i)]).filter(i=>i>=0&&cols[i].u.length>1).slice(0,6);let stagesOK=stages.length>=2&&stages.length<=4&&unique(stages).length===stages.length&&stages.every(i=>cols[i]?.numeric),longRows=stagesOK?rows.filter(r=>stages.every(i=>finite(num(r[i])))):[];
 return researchProfile(d,{groups,vals,pairs,qs,mat,longRows,grouped:g>=0&&groups.length>1,allGroups:groups.every(c=>c.v.length>0),more:groups.every(c=>c.v.length>=4&&c.v[0]!==c.v.at(-1)),flow:d.freq&&longRows.length&&stages.every(i=>rows.every(r=>!r[i]||Number.isInteger(+r[i])&&+r[i]>=0&&+r[i]<=7))})}
// Metadata drives applicability, automatic recommendations and the atlas.
const kinds=[
 ['rain','雨云图','分布','密度、个体和中位数一起比较','dense','Raincloud'],['violin','小提琴图','分布','通过对称密度查看分布形状','dense','Violin'],['box','箱线图','分布','比较四分位数、中位数和离群点','groupNum','Box plot'],['ridge','山脊图','分布','用等峰高曲线比较分布形态','dense','Ridgeline'],['strip','抖动点图','分布','保留每条记录的数值位置','groupNum','Strip'],['hist','直方图','分布','统计等宽区间内的记录数','value','Histogram'],['density','核密度图','分布','查看连续指标的平滑概率密度','spread','KDE'],['ecdf','累积分布图','分布','读取不超过某个值的样本占比','value','ECDF'],
 ['mean','均值条形图','比较','以零为基准比较各组平均值','compare','Bar'],['range','极差点图','比较','横线为最小值至最大值，点为中位数','compare','Range'],['lolly','中位数棒棒糖图','比较','比较各组中位数，以零为起点','compare','Lollipop'],['quart','四分位区间图','比较','横线为四分位距，点为中位数','compare','Interval'],
 ['count','频数条形图','构成','比较各分类的有效记录数','cat','Count'],['donut','环形图','构成','展示各类别占有效记录的比例','cat','Donut'],['stack','百分比条形图','构成','用同一根条形表示类别构成','cat','Composition'],
 ['scatter','散点图','关系','逐行配对，观察两个数值变量的关系','pair','Scatter'],['bin','二维频数热图','关系','按等宽网格统计点数，减少遮挡','pair','2D histogram'],['corr','相关矩阵','关系','按成对有效值计算 Pearson 相关系数','multi','Correlation'],
 ['likert','发散量表图','量表','3 分居中，比对低分和高分比例','rate','Likert'],['heat','分组评分热图','量表','比较各组每题 4–5 分占比','groupRate','Heatmap'],['bubble','评分气泡矩阵','量表','用圆面积比较各档评分的比例','rate','Bubble'],['rank','高分率排序','量表','按各题 4–5 分的有效占比排序','rate','Rank'],
 ['trend','阶段折线图','趋势','对同一批完整记录比较各阶段均值','stage','Line'],['flow','频率流向图','趋势','追踪同一对象在 0–7 天频率分层间的变化','flow','Alluvial Sankey']
].map(([id,name,family,why,need,en])=>({id,name,family,why,need,en}));const byId=id=>kinds.find(c=>c.id===id);
const requires={value:'至少一列数值',groupNum:'主指标有数值，各组均有有效值',dense:'每组至少 4 个有效值且不全相同',spread:'主指标有至少 4 个有效值且不全相同',compare:'选择 2–8 个类别的分组及有效主指标',cat:'选择最多 8 类的分类字段',pair:'两列不同数值且至少两行能配对',multi:'至少两列有变化的数值字段',rate:'在字段设置中指定 1–5 分整数题项',groupRate:'指定分组和 1–5 分整数题项',stage:'依次指定 2–4 个同单位阶段，须有完整记录',flow:'逐行配对的 2–4 个阶段，每项为每周 0–7 天整数'};
function available(d,p){if(p.result)return p.result.valid?p.result.options:[];let {vals,groups,allGroups,grouped,qs}=p,ok={...narrativeReady(d,p),pc2:!!p.pc&&p.pc.eigen[1]>1e-10,changes:!!p.longRows.length&&intervalGroups(d,p).every(g=>g.n>=2),nonnegative:vals.length&&vals[0]>=0&&sum(vals)>0,categories:grouped,complete:!!p.pc,fit:p.pairs.length>=3&&unique(p.pairs.map(r=>r[0])).length>1,value:!!vals.length,groupNum:allGroups,dense:p.more,spread:vals.length>=4&&vals[0]!==vals.at(-1),compare:grouped&&allGroups,cat:d.g>=0,pair:p.pairs.length>=2,multi:p.mat.length>=2,rate:!!qs.length,groupRate:grouped&&qs.length,stage:p.longRows.length,flow:p.flow};return kinds.filter(c=>ok[c.need]&&(c.id!=='pca'||p.pc.eigen[1]>1e-10)).map(c=>c.id)}
const intents={auto:['综合展示','rain flow likert heat trend scatter box count hist corr rank ecdf donut'],dist:['分布特征','rain hist ecdf box density violin strip ridge'],comp:['组间比较','box mean heat range quart count rain'],rel:['变量关系','scatter corr bin heat trend'],rating:['问卷评分','likert heat bubble rank'],time:['阶段变化','flow trend']};
function recommend(d,p,prior=[]){if(p.result)return unique([...prior,...p.result.options]).filter(id=>available(d,p).includes(id));let ok=available(d,p),auto=d.intent==='auto',focus=auto&&p.qs.length&&p.qs.includes(d.x)?['likert','heat','rank','bubble']:auto&&!p.grouped&&p.pairs.length?['scatter','hist','corr','ecdf']:auto&&d.x<0&&d.g>=0?['count','donut']:[],list=unique([...prior,...focus,...intents[d.intent][1].split(' '),...intents.auto[1].split(' '),...ok]);return list.filter(id=>ok.includes(id))}


const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),hex=a=>'#'+a.map(v=>clamp(Math.round(v),0,255).toString(16).padStart(2,'0')).join(''),mix=(a,b,t)=>hex(rgb(a).map((v,i)=>v*(1-t)+rgb(b)[i]*t)),lum=c=>sum(rgb(c).map((v,i)=>[.2126,.7152,.0722][i]*(v<=10?v/3294.6:((v/255+.055)/1.055)**2.4))),inkFor=c=>lum(c)>.179?'#07161a':'#ffffff';
const styles={story:'图解',journal:'论文',paper:'原版',report:'报告',night:'深色',pencil:'手绘'};
function theme(pal,style){let [dark,main,aux,acc,soft,tint]=pal.colors,night=style==='night',bg=night?mix(dark,'#050813',.65):(style==='paper'||style==='journal'||style==='story')?'#ffffff':tint,ink=night?'#f4f7ff':dark,mut=mix(ink,bg,.22),grid=mix(ink,bg,.17+.65),colors=[main,aux,acc,mix(dark,aux,.55),mix(main,acc,.62),mix(aux,acc,.55),dark,mix(soft,main,.33)].map(c=>night?mix(c,'#ffffff',.40):lum(c)>.58?mix(c,dark,.24):c);return {bg,ink,mut,grid,colors,style}}
const n=v=>+v.toFixed(2),rect=(x,y,w,h,c,op=1,r=0)=>`<rect x="${n(x)}" y="${n(y)}" width="${n(Math.max(0,w))}" height="${n(Math.max(0,h))}" fill="${c}" opacity="${op}" rx="${r}"/>`,line=(x,y,X,Y,c,w=1,dash='')=>`<path d="M${n(x)} ${n(y)}L${n(X)} ${n(Y)}" fill="none" stroke="${c}" stroke-width="${w}" ${dash?`stroke-dasharray="${dash}"`:''}/>`,dot=(x,y,r,c,a=1)=>`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${c}" opacity="${a}"/>`,text=(x,y,t,size,c,align='start',bold=false)=>`<text x="${n(x)}" y="${n(y)}" dy=".34em" font-size="${size}" text-anchor="${align}" font-weight="${bold?700:400}" fill="${c}">${esc(t)}</text>`,path=(pts,c,w=2,f='none',op=1)=>`<path d="M${pts.map(([x,y])=>n(x)+' '+n(y)).join('L')}" fill="${f}" stroke="${c}" stroke-width="${w}" fill-opacity="${op}" stroke-linejoin="round"/>`;
function extent(v,zero=false){let a=v.reduce((x,y)=>Math.min(x,y),zero?0:Infinity),b=v.reduce((x,y)=>Math.max(x,y),zero?0:-Infinity);return a===b?[a-1,b+1]:[a,b]}
function density(v,lo,hi){let av=mean(v),sd=Math.sqrt(mean(v.map(x=>(x-av)**2))),bw=Math.max(1.06*sd*v.length**(-.2),(hi-lo)/250);return seq(101).map(j=>{let x=lo+(hi-lo)*j/100;return sum(v.map(z=>Math.exp(-.5*((x-z)/bw)**2)))/(v.length*bw*Math.sqrt(2*Math.PI))})}
function pearson(a,b){let ma=mean(a),mb=mean(b),s=0,t=0,u=0;for(let i=0;i<a.length;i++){let x=a[i]-ma,y=b[i]-mb;s+=x*y;t+=x*x;u+=y*y}return t*u?s/Math.sqrt(t*u):NaN}
const descriptions={rain:'点为个体，虚线为中位数，密度等峰高',ridge:'曲线为组内密度，等峰高缩放',box:'箱体为 Q1–Q3，须线限 1.5 IQR',violin:'密度等峰高，中心点为中位数',strip:'每点一条记录，纵向错开防重叠',hist:'横轴为主指标，纵轴为频数',density:'高斯核密度，纵轴为概率密度',ecdf:'纵轴为累计比例（%）',heat:'色深表示高分率（%），空值用 — 表示',likert:'3 分居中，左低右高；右列为高分率',bubble:'列为 1–5 分，圆面积表示题内占比',flow:'低 0–1 · 中 2–4 · 高 5–7 天／周，流宽为人数',trend:'阶段按所选顺序排列，仅用完整记录',corr:'Pearson r · 成对有效行，最多 6 列',bin:'色深表示每格记录数'};
function chart(id,d,p,t,index=0,mini=false){if(journalOnly.has(id)||['journal','story'].includes(t.style)&&journalDraws.has(id)){let s=journalPanel(id,d,p,paperTheme({colors:[t.ink,t.colors[0],t.colors[1],t.colors[2],t.grid,t.bg]},t.style),index);return `<g transform="translate(22 0) scale(.918)">${s}</g>`}
 if(d.en||d.words?.length)[d,p]=translatedFields(d,p);
 if(byId(id).advanced)return advancedChart(id,d,p,t,index,mini);let c=byId(id),{groups,vals,pairs,mat,qs,longRows}=p,{ink,mut,grid,colors:cs,bg}=t,{rows,x,y,cols,g,stages}=d,name=i=>cols[i]?.label||'',xname=short(name(x),12),isPair=c.need==='pair',isGroup=['dense','groupNum','compare'].includes(c.need),measure=isGroup||['value','spread'].includes(c.need),total=measure?isGroup?sum(groups.map(k=>k.v.length)):vals.length:isPair?pairs.length:c.family==='趋势'?longRows.length:c.need==='cat'?sum(groups.map(k=>k.rs.length)):null;
 let title=c.name;if(measure)title=xname+' · '+title;if(isPair)title=c.name+' · '+short(name(x),7)+' × '+short(name(y),7);if(c.need==='cat')title=short(name(g),12)+' · '+title;
 let hint=descriptions[id]||c.why;if(isPair)hint='X：'+short(name(x),7)+'   Y：'+short(name(y),7)+' · '+(id==='bin'?'格内频数':'散点');if(isGroup&&g>=0)hint=short(name(g),6)+'分组 · '+hint;
 let s='',add=a=>s+=a,tx=(a,b,h,z=17,col=ink,align='start',bold=false)=>add(text(a,b,h,z,col,align,bold)),ln=(...a)=>add(line(...a)),pt=(...a)=>add(dot(...a)),rc=(...a)=>add(rect(...a));let L=76,R=576,T=95,B=326,H=B-T;
 function axis(lo,hi,vertical=false,steps=4){let fn=v=>vertical?B-H*(v-lo)/(hi-lo):L+(R-L)*(v-lo)/(hi-lo);for(let j=0;j<=steps;j++){let v=lo+(hi-lo)*j/steps,u=fn(v);if(vertical){ln(L,u,R,u,grid);tx(L-10,u,fmt(v),15,mut,'end')}else{ln(u,T,u,B,grid,1,'4 5');tx(u,B+19,fmt(v),15,mut,'middle')}}return fn}
 if(d.en){title=c.en;if(measure)title=xname+' · '+title;if(isPair)title+=' · '+short(name(x),14)+' × '+short(name(y),14);if(c.need==='cat')title=short(name(g),13)+' · '+title;hint=englishHelp[id]||c.en}
 let char=panelMark(d,index,t.style);if(!mini){if(char&&t.style==='pencil'){let points=seq(41).map(k=>[17+(17+Math.sin(k*1.7))*Math.cos(k*Math.PI/20),20+(17+Math.cos(k))*Math.sin(k*Math.PI/20)]);add(path(points,cs[0],1.6));tx(17,19,char,21,cs[0],'middle',true)}else if(char)add(markedText(0,19,char,23,cs[0],'start',true,'mark',35));add(markedText(char?43:0,19,heading(d,id,title),22,ink,'start',true,'heading',550));add(markedText(0,57,hint,16,mut,'start',false,'label',total!==null?466:586));if(total!==null)tx(590,57,`n = ${total}`,16,mut,'end')}
 if(isGroup){L=110;R=['range','quart','mean','lolly'].includes(id)?517:559;let [lo,hi]=extent(vals,['lolly','mean'].includes(id));if(d.sample&&x===4){lo=0;hi=15}let X=axis(lo,hi,false,hi===15&&lo===0?5:4),step=H/groups.length;groups.forEach(({name,v},i)=>{let color=cs[i],mid=T+step*(i+.5),med=q(v,.5),a=q(v,.25),b=q(v,.75),h=Math.min(34,step*.48),val=id==='mean'?mean(v):med;
 tx(0,mid,short(name,6),16,ink);ln(L,mid,R,mid,grid);if(['rain','violin','ridge'].includes(id)){let den=density(v,lo,hi),peak=Math.max(...den),cy=mid+(id==='violin'?0:step*.18),hh=Math.min(110,step*(id==='violin'?.43:.62)),curve=sign=>den.map((z,j)=>[L+(R-L)*j/100,cy+sign*z/peak*hh]);let pts=[[L,cy],...curve(-1),[R,cy]];if(id==='violin')pts.push(...curve(1).reverse());add(path(pts,color,1.8,color,.39));if(id==='rain')ln(X(med),cy-hh,X(med),cy+step*.23,ink,1.8,'4 3');if(id==='violin'){ln(X(a),cy,X(b),cy,ink,4);pt(X(med),cy,5,ink)}}
 if(['rain','strip'].includes(id)){let rng=2317;v.forEach(z=>{rng=rng*16807%2147483647;pt(X(z),mid+step*(id==='rain'?.23+rng/2147483647*.21:(rng/2147483647-.5)*.64),v.length>400?1.35:2.55,color,.74)})}
 if(id==='box'){let aa=a-1.5*(b-a),bb=b+1.5*(b-a),u=X(v.find(z=>z>=aa)),w=X(v.findLast(z=>z<=bb));ln(u,mid,w,mid,color,2);[u,w].forEach(k=>ln(k,mid-h*.32,k,mid+h*.32,color,2));rc(X(a),mid-h/2,Math.max(1,X(b)-X(a)),h,color,.82);ln(X(med),mid-h/2-2,X(med),mid+h/2+2,ink,3);v.filter(z=>z<aa||z>bb).forEach(z=>pt(X(z),mid,3,color))}
 if(id==='range'||id==='quart'){let u=X(id==='range'?v[0]:a),w=X(id==='range'?v.at(-1):b);ln(u,mid,w,mid,color,4);[u,w].forEach(k=>ln(k,mid-7,k,mid+7,color,2));pt(X(med),mid,6.8,ink)}
 if(['mean','lolly'].includes(id)){let start=X(0),end=X(val);ln(start,T,start,B,mut);if(id==='mean')rc(Math.min(start,end),mid-h/2,Math.abs(end-start),h,color);else{ln(start,mid,end,mid,color,3);pt(end,mid,7,color)}}
 if(['mean','lolly','range','quart'].includes(id))tx(596,mid,fmt(val),14,ink,'end',true)
 })}
 if(['value','spread'].includes(c.need)){let [lo,hi]=extent(vals),X=axis(lo,hi);if(id==='hist'){let k=Math.min(20,Math.ceil(Math.sqrt(vals.length))),bins=seq(k).map(()=>0);vals.forEach(z=>bins[clamp(Math.floor(k*(z-lo)/(hi-lo)),0,k-1)]++);let Y=axis(0,Math.ceil(Math.max(...bins)/4)*4,true),w=(R-L)/k;bins.forEach((v,i)=>rc(L+i*w+1,Y(v),w-2,B-Y(v),cs[0],.9))}
 if(id==='density'){let v=density(vals,lo,hi),Y=axis(0,Math.max(...v)*1.05,true);add(path([[L,B],...v.map((a,i)=>[L+(R-L)*i/100,Y(a)]),[R,B]],cs[0],2.5,cs[1],.46))}
 if(id==='ecdf'){let Y=axis(0,100,true),pts=[[L,B]];vals.forEach((v,i)=>pts.push([X(v),Y(i/vals.length*100)],[X(v),Y((i+1)/vals.length*100)]));add(path([...pts,[R,T]],cs[0],2.5))}}
 if(c.need==='cat'){let prev=0,max=Math.max(...groups.map(a=>a.rs.length)),h=H/groups.length;if(id==='donut'){tx(138,208,total,36,ink,'middle',true);tx(138,245,d.en?'Valid':'有效记录',16,mut,'middle')}
 groups.forEach(({name,rs},i)=>{let v=rs.length,r=v/total,cy=T+(i+.5)*h;if(id==='count'){tx(0,cy,short(name,7),16);rc(124,cy-Math.min(16,h*.3),377*v/max,Math.min(32,h*.6),cs[i]);tx(520,cy,v,17,ink,'start',true)}else{if(id==='donut')add(`<circle cx="138" cy="215" r="94" fill="none" stroke="${cs[i]}" stroke-width="43" stroke-dasharray="${r*2*Math.PI*94} 700" stroke-dashoffset="${-prev*2*Math.PI*94}" transform="rotate(-90 138 215)"/>`);else rc(6+576*prev,102,576*r,52,cs[i]);let lx=id==='donut'?302:10+i%2*292,ly=id==='donut'?cy:191+Math.floor(i/2)*42;rc(lx,ly-7,14,14,cs[i]);tx(lx+23,ly,short(name,9),16);tx(lx+260,ly,percent(r),17,ink,'end',true);prev+=r}})}
 if(isPair){let a=extent(pairs.map(r=>r[0])),b=extent(pairs.map(r=>r[1])),X=axis(...a),Y=axis(...b,true);if(id==='scatter')pairs.forEach(([u,v])=>pt(X(u),Y(v),pairs.length>500?2.3:4.3,cs[0],.48));else{let grid=seq(10).map(()=>seq(18).map(()=>0));pairs.forEach(([u,v])=>grid[clamp(Math.floor((Y(v)-T)/H*10),0,9)][clamp(Math.floor((X(u)-L)/(R-L)*18),0,17)]++);let max=Math.max(...grid.flat());grid.forEach((row,i)=>row.forEach((v,j)=>{if(v){let shade=mix(bg,cs[0],.22+.78*v/max);rc(L+j*(R-L)/18,T+i*H/10,(R-L)/18-1,H/10-1,shade);tx(L+(j+.5)*(R-L)/18,T+(i+.5)*H/10,v,11,inkFor(shade),'middle')}}))}}
 if(id==='corr'){let w=462/mat.length,h=H/mat.length;mat.forEach((a,i)=>{tx(0,T+(i+.5)*h,short(name(a),7),16);tx(122+(i+.5)*w,T-14,short(name(a),4),15,mut,'middle');mat.forEach((b,j)=>{let xy=rows.map(r=>[num(r[a]),num(r[b])]).filter(z=>z.every(finite)),v=pearson(xy.map(r=>r[0]),xy.map(r=>r[1])),col=finite(v)?mix(bg,v<0?cs[2]:cs[0],Math.abs(v)):grid;rc(122+j*w,T+i*h,w-2,h-2,col);tx(122+(j+.5)*w,T+(i+.5)*h,finite(v)?v.toFixed(2):'—',16,inkFor(col),'middle',true)})})}
 if(c.family==='量表'){let calc=(rs,j)=>{let v=rs.map(r=>num(r[j])).filter(finite);return {r:v.length?v.filter(z=>z>=4).length/v.length:NaN,bins:seq(5).map(k=>v.filter(z=>z===k+1).length/(v.length||1)),count:v.length}};let items=qs.map(j=>({j,...calc(rows,j)})),h=225/items.length,cl=[cs[2],mix(cs[2],bg,.48),mix(ink,bg,.82),cs[1],cs[0]];if(id==='rank')items.sort((a,b)=>b.r-a.r);
 if(id==='heat')groups.forEach(({name},i)=>tx(145+(i+.5)*447/groups.length,99,short(name,Math.min(7,Math.floor(25/groups.length))),15,mut,'middle'));if(id==='likert'||id==='bubble')cl.forEach((a,i)=>{let z=id==='likert'?135+i*77:180+i*90;rc(z,88,14,14,a);tx(z+20,95,d.en?i+1:`${i+1} 分`,15,mut)});if(id==='rank'){tx(150,95,'0%',15,mut);tx(520,95,'100%',15,mut,'end')}
 items.forEach(({j,r,bins,count},i)=>{let cy=120+(i+.5)*h;tx(0,cy,short(name(j),7),16);if(id==='heat'){let w=447/groups.length;groups.forEach(({rs},k)=>{let v=calc(rs,j).r,col=finite(v)?mix(bg,cs[0],v):grid;rc(145+k*w,cy-h/2,w-2,h-2,col);tx(145+(k+.5)*w,cy,finite(v)?(v*100).toFixed(1):'—',16,inkFor(col),'middle',true)})}
 if(id==='bubble')bins.forEach((z,k)=>pt(201+k*90,cy,Math.sqrt(z)*Math.min(h*.47,39),cl[k]));
 if(id==='rank'){rc(150,cy-h*.3,370,h*.6,grid);rc(150,cy-h*.3,370*r,h*.6,cs[0])}
 if(id==='likert'){let left=Math.max(...items.map(a=>a.bins[0]+a.bins[1]+a.bins[2]/2)),right=Math.max(...items.map(a=>a.r+a.bins[2]/2)),scale=380/(left+right),center=135+left*scale,X=center-scale*(bins[0]+bins[1]+bins[2]/2);bins.forEach((v,k)=>{if(v)rc(X,cy-h*.32,v*scale,h*.64,cl[k]);X+=v*scale});if(i===items.length-1)ln(center,115,center,345,ink,1)}
 if(['likert','rank'].includes(id))tx(592,cy,percent(r),17,ink,'end',true)
 })}
 if(c.family==='趋势'){if(id==='flow')R=554;let labels=stages.map(i=>short(name(i),5)),X=j=>L+j*(R-L)/(labels.length-1);labels.forEach((z,j)=>tx(X(j),346,z,16,mut,'middle'));
 if(id==='trend'){let vs=stages.map(i=>mean(longRows.map(r=>+r[i]))),[a,b]=extent(vs),Y=axis(a-.1*(b-a),b+.2*(b-a),true);add(path(vs.map((v,j)=>[X(j),Y(v)]),cs[0],3));vs.forEach((v,j)=>{pt(X(j),Y(v),6,cs[0]);tx(X(j),Y(v)-18,fmt(v),16,ink,'middle',true)})}
 else{L=76;R=554;let level=(r,j)=>+r[stages[j]]>=5?0:+r[stages[j]]>=2?1:2,sc=(H-26)/longRows.length;let cnt=stages.map((_,j)=>seq(3).map(i=>longRows.filter(r=>level(r,j)===i).length)),yy=cnt.map(a=>a.map((v,i)=>T+i*13+sum(a.slice(0,i))*sc));for(let j=0;j<stages.length-1;j++){let start=yy[j].slice(),end=yy[j+1].slice(),x=X(j)+9,z=X(j+1)-9,m=(x+z)/2;for(let i=0;i<3;i++)for(let k=0;k<3;k++){let h=longRows.filter(r=>level(r,j)===i&&level(r,j+1)===k).length*sc,u=start[i],v=end[k];start[i]+=h;end[k]+=h;if(h)add(`<path d="M${x} ${u}C${m} ${u} ${m} ${v} ${z} ${v}v${h}C${m} ${v+h} ${m} ${u+h} ${x} ${u+h}Z" opacity=".48" fill="${cs[i]}"/>`)}}
 cnt.forEach((a,j)=>a.forEach((v,i)=>{if(!v)return;let h=v*sc,cy=yy[j][i]+h/2;rc(X(j)-9,yy[j][i],18,h,cs[i]);if(j===0)tx(X(j)-15,cy,(d.en?['Hi','Mid','Lo']:['高','中','低'])[i]+' '+v,15,ink,'end');else if(j===cnt.length-1)tx(X(j)+15,cy,v,16,ink);else {let width=String(v).length*10+12;rc(X(j)-width/2,cy-10,width,20,bg,1,2);tx(X(j),cy,v,15,ink,'middle',true)}}))}}
 return s}
function makeFigure(ids,d,p,pal,style,transparent){
  if(ids.length===3)return posterFigure(ids,d,p,pal,style,transparent);
  if(style==='story')return storyFigure(ids,d,p,pal,transparent);
  if(style==='journal')return journalFigure(ids,d,p,pal,transparent);let t=theme(pal,style),{bg,ink,mut,grid,colors}=t,k=ids.length,columns=k===1?1:2,w=columns*666+16,h=k===4?982:578,top=148;let font=style==='pencil'?'KaiTi, STKaiti, serif':'Arial, Microsoft YaHei, PingFang SC, sans-serif';let s=`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="${font}"><title>${esc(d.title)}</title>`;if(!transparent)s+=rect(0,0,w,h,bg);
 const rule=(y,color,width)=>{if(style!=='pencil')return line(44,y,w-44,y,color,width);return [0,1.6].map(b=>path(seq(75).map(i=>[44+(w-88)*i/74,y+Math.sin(i*12.3+b)+Math.sin(i*3.2+b)*.7+b]),color,.85)).join('')};
 s+=text(44,34,`FIG. ${String(figureNumber(d)).padStart(2,'0')}     /     SURVEYLENS     +     RESEARCH`,15,colors[0],'start',true);s+=text(w-44,34,`${journalSample(d)?(d.en?'Simulated data':'模拟数据'):(d.en?'Imported data':'导入数据')}    /    ${p.result?(d.en?'Items':'条目'):'N'} = ${d.rows.length}`,16,mut,'end');s+=markedText(42,d.subtitle?67:85,d.title,k===1?31:38,ink,'start',true,'title',w-(k===1?88:242));if(d.subtitle)s+=markedText(44,102,d.subtitle,16,mut,'start',false,'label',w-100);
 if(columns===2)colors.slice(0,3).forEach((a,i)=>s+=rect(w-175+i*46,73,39,19,a));s+=rule(120,ink,1.6);
 if(columns===2)s+=line(w/2,141,w/2,h-84,grid);if(k===4)s+=rule(528,grid,1);
 ids.forEach((id,i)=>{let x=44+i%columns*666,y=top+Math.floor(i/columns)*404;s+=`<g id="panel-${'ABCD'[i]}-${id}" transform="translate(${x} ${y})">${chart(id,d,p,t,i)}</g>`});
 s+=rule(h-60,ink,1.3);let hasRate=ids.some(id=>byId(id).family==='量表');let note=(hasRate?'高分率：4–5 分占比。':'')+(d.missing?'各图按所需字段排除缺失值。':'')+(journalSample(d)?'模拟数据，仅用于图版展示。':'');if(d.en)note=(journalSample(d)?'Simulated data. ':'')+'Descriptive results only.';s+=markedText(44,h-30,note||'仅描述当前样本。',k===1?13:16,mut,'start',false,'label',w-(k===1?88:346));if(k!==1)s+=text(w-44,h-30,d.en?style.toUpperCase():pal.name+'    /    '+styles[style],16,mut,'end');return s+'</svg>'}

// A result table is not participant-level data. Render supplied intervals without estimating any.
const additions=[
 ['forest','森林图','计量','逐行展示效应和上下界，不自动合并','interval','Forest plot'],
 ['coef','回归系数图','计量','展示加性系数和输入的区间，零线仅作参照','interval','Coefficient plot'],
 ['event','事件研究图','计量','按相对时期显示估计值和输入区间','event','Event study'],
 ['sem','结构路径图','计量','呈现已有模型路径，不拟合或验证因果','path','SEM path diagram'],
 ['ipa','重要性表现图','经管','按重要性与表现的样本均值划分四象限','ipa','IPA matrix'],
 ['lorenz','洛伦兹曲线','经管','比较非负指标的累计份额与均等线','nonnegative','Lorenz curve'],
 ['pareto','帕累托图','经管','总数降序排列，折线为累计百分比','categories','Pareto'],
 ['pca','主成分双标图','多变量','标准化主成分得分与变量方向','complete','PCA biplot'],
 ['scree','碎石图','多变量','比较各主成分的方差贡献率','complete','Scree plot'],
 ['cluster','聚类热图','多变量','按平均连接层次聚类重排相关矩阵','complete','Clustered heatmap'],
 ['fit','回归拟合图','关系','含截距的一元最小二乘拟合，非因果推断','fit','OLS regression'],
 ['slope','配对变化图','趋势','连接同一对象的首末阶段，粗线表示均值','stage','Paired slope']
];
kinds.push(...additions.map(([id,name,family,why,need,en])=>({id,name,family,why,need,en,advanced:true})));
Object.assign(requires,{interval:'term、estimate、lower、upper，2–10 行，区间包含估计值',event:'period、estimate、lower、upper，2–12 个不重复时期',path:'source、target、estimate，2–7 条无环路径，最多 5 个节点',ipa:'item、importance、performance，2–10 个项目',nonnegative:'非负数值列且合计大于零',categories:'2–8 个类别',complete:'2–6 个数值列，完整行多于列数，各列均有变化',fit:'至少三对有效数值且 X 有变化'});
Object.assign(intents,{multi:['多变量分析','pca scree cluster corr'],econ:['经济与管理','forest coef event sem ipa lorenz pareto fit slope']});intents.rel[1]='scatter fit corr bin';intents.time[1]='flow trend slope';
function special(d){let find=(...names)=>d.cols.findIndex(c=>names.includes(c.h.toLowerCase().trim())),label=find('term','变量','研究','指标','变量名','项目名'),b=find('estimate','估计值','系数','beta','效应量'),lo=find('lower','下界','下限','ci_low'),hi=find('upper','上界','上限','ci_high'),time=find('period','相对时期','相对期'),from=find('source','起点','来源'),to=find('target','终点','目标'),item=find('item','项目','属性'),importance=find('importance','重要性'),perf=find('performance','表现','满意度');let rows=d.rows,all=(...inds)=>inds.every(i=>i>=0&&rows.every(r=>finite(num(r[i])))),names=i=>i>=0&&rows.every(r=>r[i])&&unique(rows.map(r=>r[i])).length===rows.length;
 if(b>=0&&lo>=0&&hi>=0&&(time>=0||label>=0)){
  let kind=time>=0?'event':'interval',data=rows.map(r=>({name:r[label],b:num(r[b]),lo:num(r[lo]),hi:num(r[hi]),t:num(r[time])}));
  let valid=all(b,lo,hi)&&data.every(z=>z.lo<=z.b&&z.b<=z.hi)&&(kind==='event'?all(time)&&unique(data.map(v=>v.t)).length===rows.length&&rows.length<=12:names(label)&&rows.length<=10);
  return {kind,data:kind==='event'?data.sort((a,b)=>a.t-b.t):data,valid,options:kind==='event'?['event']:['forest','coef']}}
 if(from>=0&&to>=0&&b>=0){let data=rows.map(r=>({from:r[from],to:r[to],b:num(r[b])})),nodes=unique(data.flatMap(z=>[z.from,z.to])),layers=[];let left=nodes.slice();while(left.length){let layer=left.filter(n=>!data.some(z=>z.to===n&&left.includes(z.from)));if(!layer.length)break;layers.push(layer);left=left.filter(n=>!layer.includes(n))}
 return {kind:'path',options:['sem'],data,layers,valid:!left.length&&nodes.length<=5&&!nodes.includes('')&&all(b)&&data.length<=7&&unique(data.map(e=>JSON.stringify([e.from,e.to]))).length===data.length}}
 if(item>=0&&importance>=0&&perf>=0)return {kind:'ipa',options:['ipa'],valid:all(importance,perf)&&names(item)&&rows.length<=10,data:rows.map(r=>({name:r[item],x:num(r[perf]),y:num(r[importance])}))};return null}
// Jacobi diagonalisation on the sample correlation matrix of listwise complete cases.
function components(d,fields){let k=fields.length;if(k<2||k>6)return null;let raw=d.rows.map(r=>fields.map(i=>num(r[i]))).filter(v=>v.every(finite));if(raw.length<=k)return null;
 const means=seq(k).map(j=>mean(raw.map(a=>a[j]))),sd=seq(k).map(j=>Math.sqrt(sum(raw.map(a=>(a[j]-means[j])**2))/(raw.length-1)));if(sd.some(v=>!v||!finite(v)))return null;
 const Z=raw.map(a=>a.map((v,j)=>(v-means[j])/sd[j])),C=seq(k).map(i=>seq(k).map(j=>sum(Z.map(z=>z[i]*z[j]))/(Z.length-1))),M=C.map(r=>r.slice()),V=seq(k).map(i=>seq(k).map(j=>+(i===j)));
 for(let t=0;t<200;t++){let i=0,j=1;for(let a=0;a<k;a++)for(let b=a+1;b<k;b++)if(Math.abs(M[a][b])>Math.abs(M[i][j])){i=a;j=b}if(Math.abs(M[i][j])<1e-12)break;
  let theta=.5*Math.atan2(2*M[i][j],M[j][j]-M[i][i]),c=Math.cos(theta),s=Math.sin(theta),rot=(u,v)=>[c*u-s*v,s*u+c*v];
  for(let a=0;a<k;a++){[M[a][i],M[a][j]]=rot(M[a][i],M[a][j]);[V[a][i],V[a][j]]=rot(V[a][i],V[a][j])}
  for(let a=0;a<k;a++)[M[i][a],M[j][a]]=rot(M[i][a],M[j][a]);
 }
 let order=seq(k).sort((a,b)=>M[b][b]-M[a][a]),eigen=order.map(i=>Math.max(0,M[i][i])),vectors=V.map(r=>order.map(i=>r[i])),scores=Z.map(r=>[0,1].map(j=>sum(r.map((z,i)=>z*vectors[i][j]))));return {fields,C,eigen,vectors,scores,k}}
function clusterTree(C){let pool=seq(C.length).map(i=>({order:[i],height:0}));while(pool.length>1){let best=Infinity,a,b;pool.forEach((v,i)=>pool.slice(i+1).forEach(w=>{let distance=mean(v.order.flatMap(x=>w.order.map(y=>1-clamp(C[x][y],-1,1))));if(distance<best){best=distance;a=v;b=w}}));pool=pool.filter(x=>x!==a&&x!==b);pool.push({a,b,order:[...a.order,...b.order],height:best})}return pool[0]}
function researchProfile(d,p){p.result=special(d);p.fields=d.matrixFields??p.mat;p.pc=p.result?null:components(d,p.fields);if(d.matrixFields)p.mat=d.matrixFields;return p}
function advancedChart(id,d,p,t,index,mini){let {ink,mut,grid,colors:cs,bg}=t,{pairs,pc,vals,groups,result}=p,series=result?.data,lab=i=>short(d.cols[i].label,8),s='',put=z=>s+=z,txt=(x,y,v,size=15,c=ink,anchor='start',bold=false)=>put(text(x,y,v,size,c,anchor,bold)),ln=(...a)=>put(line(...a)),mark=(...a)=>put(dot(...a)),bar=(...a)=>put(rect(...a)),center=(x,y,z,size=15,c=mut,b=false)=>txt(x,y,z,size,c,'middle',b),L=67,R=567,U=102,B=317;
 let title=byId(id).name,sub=byId(id).why;
 function arrow(x,y,X,Y,c){ln(x,y,X,Y,c,2);let a=Math.atan2(Y-y,X-x);for(let z of [-.47,.47])ln(X,Y,X-9*Math.cos(a+z),Y-9*Math.sin(a+z),c,2)}
 function scale(a,b,vertical=false,ticks=4,labels=true){if(a===b){a-=1;b+=1}let f=z=>vertical?B-(z-a)/(b-a)*(B-U):L+(z-a)/(b-a)*(R-L);if(labels)for(let i=0;i<=ticks;i++){let v=a+(b-a)*i/ticks,k=f(v);if(vertical){ln(L,k,R,k,grid);txt(L-10,k,fmt(v),14,mut,'end')}else{ln(k,U,k,B,grid,1,'4 4');center(k,B+18,fmt(v),14)}}return f}
 function pad(a,b,extra=.08){let m=(b-a||1)*extra;return [a-m,b+m]}
 if(id==='forest'||id==='coef'){
  let vertical=id==='coef';sub=vertical?'点为回归系数 · 区间来自输入表 · 虚线为 0':'逐项效应及输入区间 · 不合并估计 · 线性刻度';let [a,b]=pad(...extent(series.flatMap(v=>[v.lo,v.hi]),vertical));
  if(vertical){let Y=scale(a,b,true),w=(R-L)/series.length;ln(L,Y(0),R,Y(0),mut,1.7,'6 4');series.forEach((v,i)=>{let x=L+w*(i+.5),c=cs[v.b<0?2:0];ln(x,Y(v.lo),x,Y(v.hi),c,2.5);[v.lo,v.hi].forEach(z=>ln(x-6,Y(z),x+6,Y(z),c,2));mark(x,Y(v.b),6,c);center(x,B+19,short(v.name,Math.floor(w/14)),14,ink)})}
  else{L=135;R=410;let X=scale(a,b);series.forEach((v,i)=>{let y=U+(i+.5)*(B-U)/series.length;txt(1,y,short(v.name,8),15);ln(X(v.lo),y,X(v.hi),y,cs[0],2.2);[v.lo,v.hi].forEach(z=>ln(X(z),y-5,X(z),y+5,cs[0],1.6));bar(X(v.b)-5,y-5,10,10,cs[0]);txt(590,y,`${fmt(v.b)} [${fmt(v.lo)}, ${fmt(v.hi)}]`,14,ink,'end')})}}
 if(id==='event'){sub='相对时期 · 误差棒来自输入区间，不推断显著性';let X=scale(...extent(series.map(z=>z.t)),false,0,false),Y=scale(...pad(...extent(series.flatMap(z=>[z.lo,z.hi]),true)),true);ln(L,Y(0),R,Y(0),mut,1.5,'5 4');if(series[0].t<=0&&series.at(-1).t>=0)ln(X(0),U,X(0),B,cs[2],1.6,'4 4');put(path(series.map(v=>[X(v.t),Y(v.b)]),cs[1],2));series.forEach(v=>{let x=X(v.t);ln(x,Y(v.lo),x,Y(v.hi),cs[0],2);[v.lo,v.hi].forEach(z=>ln(x-6,Y(z),x+6,Y(z),cs[0],2));mark(x,Y(v.b),5,cs[0]);center(x,B+20,fmt(v.t))})}
 if(id==='sem'){sub='箭头与系数按输入表绘制 · 不代表已验证的因果关系';let layers=result.layers,pos=new Map(),dx=474/(layers.length-1);layers.forEach((layer,i)=>layer.forEach((v,j)=>pos.set(v,[60+i*dx,213+((j+.5)/layer.length-.5)*259,i])));let far=0;series.forEach(v=>{let [x,y,a]=pos.get(v.from),[X,Y,b]=pos.get(v.to),c=cs[v.b>=0?0:2];if(b-a===1){arrow(x+49,y,X-52,Y,c);let mx=(x+X)/2,my=(y+Y)/2-17;bar(mx-18,my-9,36,18,bg);center(mx,my,fmt(v.b),14,ink,true)}else{let h=far++%2?334:91;ln(x,y,x,h,c,1.8);ln(x,h,X,h,c,1.8);arrow(X,h,X,Y+(h>Y?23:-23),c);center((X+x)/2,h+(h>Y?12:-12),fmt(v.b),14,ink,true)}});pos.forEach(([x,y,i],v)=>{let color=cs[i%3];bar(x-49,y-21,98,42,mix(bg,color,.18),1,6);bar(x-49,y-20,4,40,color);center(x,y,short(v,6),15,ink,true)})}
 if(id==='ipa'){sub='横轴：表现 · 纵轴：重要性 · 虚线：样本均值';R=406;let xs=series.map(v=>v.x),ys=series.map(v=>v.y),X=scale(...pad(...extent(xs))),Y=scale(...pad(...extent(ys)),true),u=X(mean(xs)),v=Y(mean(ys));bar(L,U,u-L,v-U,cs[2],.09);ln(L,v,R,v,mut,1.5,'5 3');ln(u,U,u,B,mut,1.5,'5 3');series.forEach((z,i)=>{let x=X(z.x),y=Y(z.y),co=cs[x<=u&&y<=v?2:0];mark(x,y,11,co);center(x,y,i+1,13,inkFor(co),true);txt(437,U+5+i*22,(i+1)+'   '+short(z.name,8),15,ink)})}
 if(id==='lorenz'){let total=sum(vals),c=0,points=[[L,B]];vals.forEach((z,i)=>{c+=z;points.push([L+(R-L)*(i+1)/vals.length,B-(B-U)*c/total])});let gini=sum(vals.map((v,i)=>v*(2*(i+1)-vals.length-1)))/(vals.length*total);sub=`${lab(d.x)} · 累计人口与指标份额（%） · Gini = ${gini.toFixed(3)}`;scale(0,100);scale(0,100,true);put(path(points,cs[0],2.6,cs[1],.2));ln(L,B,R,U,mut,1.6,'5 5')}
 if(id==='pareto'){let data=groups.slice().sort((a,b)=>b.rs.length-a.rs.length),total=sum(data.map(v=>v.rs.length)),Y=scale(0,Math.ceil(data[0].rs.length/4)*4,true),step=(R-L)/data.length,c=0;let points=data.map(({name,rs},i)=>{let x=L+step*(i+.5);bar(x-step*.32,Y(rs.length),step*.64,B-Y(rs.length),cs[0],.78);center(x,B+18,short(name,Math.min(6,Math.floor(step/15))));return [x,B-(B-U)*(c+=rs.length)/total]});for(let i=0;i<=4;i++)txt(R+4,B-i*(B-U)/4,i*25+'%',12,mut);put(path(points,cs[2],2.6));points.forEach(([x,y])=>mark(x,y,4.7,cs[2]));sub=`${lab(d.g)} · 左轴为记录数，右轴为累计比例`}
 if(id==='fit'){let xs=pairs.map(v=>v[0]),ys=pairs.map(v=>v[1]),a=mean(xs),b=mean(ys),slope=sum(xs.map((x,i)=>(x-a)*(ys[i]-b)))/sum(xs.map(x=>(x-a)**2)),f=x=>b+slope*(x-a),lim=extent(xs),X=scale(...lim),Y=scale(...pad(...extent([...ys,...lim.map(f)])),true);pairs.forEach(([x,y])=>mark(X(x),Y(y),3.7,cs[1],.58));ln(L,Y(f(lim[0])),R,Y(f(lim[1])),cs[0],3);sub=`X：${short(lab(d.x),6)} · Y：${short(lab(d.y),6)} · 斜率 ${fmt(slope)} · n = ${pairs.length}`}
 if(id==='slope'){let stages=[d.stages[0],d.stages.at(-1)],data=p.longRows.map(r=>stages.map(i=>+r[i])),Y=scale(...pad(...extent(data.flat())),true),A=L+76,Z=R-87;data.forEach(([u,v])=>put(`<g opacity=".18">${line(A,Y(u),Z,Y(v),cs[1],1.3)}</g>`));let a=mean(data.map(v=>v[0])),b=mean(data.map(v=>v[1]));ln(A,Y(a),Z,Y(b),cs[0],4);[a,b].forEach((v,i)=>{let x=i?Z:A;mark(x,Y(v),6,cs[0]);center(x,B+22,lab(stages[i]),16,ink);center(x+(i?38:-38),Y(v),fmt(v),16,ink,true)});sub=`首末阶段 · 粗线为均值 · 完整记录 n = ${data.length}`}
 if(id==='pca'){R=395;let {k,eigen,scores,vectors,fields}=pc,lim=Math.max(1,...scores.flat().map(Math.abs))*1.07,X=scale(-lim,lim),Y=scale(-lim,lim,true);ln(L,Y(0),R,Y(0),mut);ln(X(0),U,X(0),B,mut);scores.forEach(([x,y])=>mark(X(x),Y(y),2.7,cs[1],.56));vectors.forEach(([u,v],i)=>{let x=X(u*lim*.94),y=Y(v*lim*.94);arrow(X(0),Y(0),x,y,cs[0]);center(x,y-10,i+1,14,ink,true);txt(422,U+12+i*32,(i+1)+'   '+lab(fields[i]),15)});sub=`PC1 ${percent(eigen[0]/k)} · PC2 ${percent(eigen[1]/k)} · 箭头等比缩放 · n = ${scores.length}`}
 if(id==='scree'){let {k,eigen,scores}=pc,Y=scale(0,Math.ceil(eigen[0]/k*5)*20,true),step=(R-L)/k,pts=eigen.map((z,i)=>{let x=L+step*(i+.5),y=Y(100*z/k);bar(x-step*.25,y,step*.5,B-y,cs[1],.43);center(x,B+18,'PC'+(i+1));center(x,y-14,percent(z/k),15,ink);return [x,y]});put(path(pts,cs[0],2));pts.forEach(([x,y])=>mark(x,y,5,cs[0]));sub=`方差贡献率（%） · 标准化变量 ${k} 项 · 完整记录 n = ${scores.length}`}
 if(id==='cluster'){let {fields,k,C,scores}=pc,tree=clusterTree(C),order=tree.order,w=363/k,h=216/k,mid=i=>108+(i+.5)*h;function branch(node){if(!node.a)return [81,mid(order.indexOf(node.order[0]))];let [x,y]=branch(node.a),[X,Y]=branch(node.b),u=80-72*node.height/(tree.height||1);ln(x,y,u,y,mut,1.4);ln(X,Y,u,Y,mut,1.4);ln(u,y,u,Y,mut,1.4);return [u,(y+Y)/2]}branch(tree);order.forEach((a,i)=>{txt(88,mid(i),short(lab(fields[a]),6),15);center(212+(i+.5)*w,92,i+1,15);txt(202,mid(i),i+1,14,mut,'end');order.forEach((b,j)=>{let r=C[a][b],col=mix(bg,cs[r<0?2:0],Math.min(1,Math.abs(r)));bar(212+j*w,108+i*h,w-2,h-2,col);center(212+(j+.5)*w,mid(i),r.toFixed(2),15,inkFor(col),true)})});sub=`Pearson r · 距离 1 − r · 平均连接 · 完整行 n = ${scores.length}`}
 if(!mini){
 let mark=panelMark(d,index,t.style);
 if(d.en){title=byId(id).en;sub=englishHelp[id]||title;if(id==='lorenz')sub+=' Gini = '+(sum(vals.map((v,i)=>v*(2*(i+1)-vals.length-1)))/(vals.length*sum(vals))).toFixed(3);if(id==='fit')sub='X: '+lab(d.x)+' / Y: '+lab(d.y)+' · '+sub;}
 if(mark)put(markedText(0,19,mark,23,cs[0],'start',true,'mark',35));
 put(markedText(mark?43:0,19,heading(d,id,title),22,ink,'start',true,'heading',550));put(markedText(0,57,sub,16,mut,'start',false,'label',585))}return s}

// Publication layout, implemented as data-driven SVG. No pre-drawn figures or remote fonts.
const MANUSCRIPT = {
  name:'海蓝赭橙',colors:['#182733','#205886','#217D77','#B75330','#9DC6DA','#EDF5F8']
};
const articleKinds=[
  ['scores','主成分得分密度图','多变量','个体投影叠加相对密度等高线','pc2','PCA scores'],
  ['circle','变量相关圆','多变量','箭头终点为变量与前两个主成分的相关系数','pc2','Correlation circle'],
  ['hex','六边形频数图','关系','等面积六边形计数与双侧边际直方图','pair','Hexbin'],
  ['paircdf','配对累积分布图','趋势','比较相同对象首末两次测量的累积分布','stage','Paired ECDF'],
  ['change','分组变化区间图','趋势','逐人计算末次减首次，显示组内均值及近似 95% 置信区间','changes','Mean difference']
];
const journalOnly=new Set(articleKinds.map(a=>a[0]));
const journalDraws=new Set([...journalOnly,'rain','box','violin','ridge','flow','heat','likert','cluster','corr','scree','pca','fit','scatter','bin']);
kinds.push(...articleKinds.map(([id,name,family,why,need,en])=>({id,name,family,why,need,en})));
Object.assign(requires,{pc2:'至少两个非恒定变量，第二主成分存在变异',changes:'同单位分阶段数据，每组至少 2 条完整记录'});
intents.tracking=['配对比较','paircdf change trend slope'];
function analysisPlan(d,p,prior=[],journal=true){
  if(!journal||p.result)return recommend(d,p,prior);
  let pref=[];
  if(d.study&&d.preset===2&&d.intent==='tracking')pref=['violin','hex','paircdf','change'];
  if(d.intent==='multi')pref=['scores','circle','scree','cluster','corr'];
  if(d.intent==='rel'&&p.pairs.length>500)pref=['hex','fit','corr','scatter'];
  let plan=recommend(d,p,[...prior,...pref]);
  if(d.intent==='auto'&&p.pairs.length>500&&!prior.includes('scatter')){
    plan=unique(plan.map(id=>id==='scatter'?'hex':id).concat(plan));
  }
  return plan;
}
const journalPresets=[
  ['使用追踪','大学生使用生成式 AI 辅助学习的频率与任务评价','Generative AI use and task ratings among university students'],
  ['六维结构','AI 使用与学习体验的六维关联','Principal component structure of AI use and learning experience'],
  ['学习表现','自习时长与测验表现的专业差异','Study time and test performance by discipline']
];
const labelsEN={'专业':'Discipline','AI小时/周':'AI use (h per week)','自习h/周':'Self-study (h per week)','期初分':'Baseline score','期末分':'Final score','期初':'Start','期中':'Midterm','期末':'End','经管':'Business','理工':'STEM','医药':'Medicine','人文':'Humanities','艺术':'Arts','感知效用':'Usefulness','操作易用':'Ease of use','数字素养':'Digital literacy','学习投入':'Engagement','自我效能':'Self-efficacy','依赖风险':'Dependence','梳理文献':'Literature','润色写作':'Writing','解析习题':'Problem solving','分析数据':'Data analysis','辅助编程':'Coding','总结笔记':'Note taking','制作图表':'Charts','规划学习':'Study plans'};
const labelsZH={'AI小时/周':'AI 使用时长（小时/周）','自习h/周':'自习时长（小时/周）','期初分':'期初成绩（分）','期末分':'期末成绩（分）'};
const journalSample=d=>!!(d.simulated||d.study||d.sample||d.example);
const numberLabel=n=>n.toLocaleString('en-US');
// Story covers share a field mapping but have their own figure numbers.
function figureNumber(d){
  const cover=templates32[d.cover];
  if(!cover)return d.study?d.preset+1:1;
  return templates32.filter(t=>t.style===cover.style).indexOf(cover)+1;
}
function paperTheme(pal,style='journal'){
  let base=theme(pal,style),dark=style==='night',a=base.colors[0],b=base.colors[1],c=base.colors[2];
  let custom=pal.name===MANUSCRIPT.name;
  let series=custom?['#316DA0','#219187','#CF7244','#8770AB','#C39A37','#518DAB','#83535A','#38534B']:base.colors;
  if(style==='story')return {...base,a,b,c,series:base.colors};
  return {...base,ink:dark?'#F9FBFB':'#192126',mut:dark?'#D3DFE7':'#4B5961',grid:dark?'#425367':'#DDE3E6',a,b,c,series};
}
function paperCase(table,i=0,en=false){
  let d=prepare(table,'六校 AI 学习追踪 · 模拟');
  const ix=k=>{let i=d.cols.findIndex(c=>c.h===k);must(i>=0,'问卷缺少：'+k);return i};
  return Object.assign(d,{study:true,preset:i,en,title:journalPresets[i][en?2:1],g:ix('专业'),
    x:ix(i===2?'自习h/周':'AI小时/周'),y:ix(i===2?'期末分':'自习h/周'),
    stages:(i===2?['期初分','期末分']:['期初','期中','期末']).map(ix),freq:i!==2,
    matrixFields:['感知效用','操作易用','数字素养','学习投入','自我效能','依赖风险'].map(ix),intent:['auto','multi','tracking'][i]});
}
function paperOrder(d,p){
  if(!d.study||d.cols[d.g]?.h!=='专业')return p.groups;
  const order=['理工','艺术','经管','医药','人文'];
  return p.groups.slice().sort((x,y)=>order.indexOf(x.name)-order.indexOf(y.name));
}
function intervalGroups(d,p){
  let x=d.stages[0],y=d.stages.at(-1);
  return paperOrder(d,p).map(({name})=>{
    let values=p.longRows.filter(r=>d.g<0||r[d.g]===name).map(r=>+r[y]- +r[x]);
    if(values.length<2)return {name,n:values.length};
    let m=mean(values),se=Math.sqrt(sum(values.map(v=>(v-m)**2))/(values.length-1)/values.length);
    return {name,n:values.length,m,lo:m-1.96*se,hi:m+1.96*se};
  });
}
function cleanScale(values,from,to,ticks=5,zero=false){
  let [a,b]=extent(values,zero),want=(b-a)/ticks,m=10**Math.floor(Math.log10(want));
  let step=([1,2,2.5,5,10].find(x=>x*m>=want-1e-10*want)||10)*m;
  let lo=Math.floor(a/step+1e-10)*step,hi=Math.ceil(b/step-1e-10)*step;
  if(lo>=hi)hi=lo+step;
  let f=v=>from+(v-lo)*(to-from)/(hi-lo);
  return Object.assign(f,{lo,hi,ticks:seq(Math.round((hi-lo)/step)+1).map(i=>Math.abs(lo+i*step)<step*1e-8?0:+(lo+i*step).toPrecision(8))});
}
// Nearest axial lattice centre in screen coordinates. Count every observation exactly once.
function hexCells(points,r,x0,y0){
  const step=Math.sqrt(3)*r,dict=new Map();
  for(let [x,y] of points){
    const rr=(y-y0)/(1.5*r),qq=(x-x0)/step-rr/2,ss=-rr-qq;
    let i=Math.round(qq),j=Math.round(rr),k=Math.round(ss),dx=Math.abs(i-qq),dy=Math.abs(j-rr),dz=Math.abs(k-ss);
    if(dx>dy&&dx>dz)i=-j-k;else if(dy>dz)j=-i-k;
    let key=i+':'+j; if(!dict.has(key))dict.set(key,{x:x0+step*(i+j/2),y:y0+1.5*r*j,v:0});dict.get(key).v++;
  }
  return [...dict.values()];
}
// Linear binning then separable Gaussian smoothing in PC score units. Marching squares
// returns iso-density segments, not probability regions or confidence ellipses.
function isoDensity(points,xLim,yLim,levels){
  let nx=130,ny=Math.round(nx*yLim/xLim),step=xLim*2/nx;
  let grid=seq(ny+1).map(()=>new Float64Array(nx+1));
  for(let [x,y] of points){let a=(x+xLim)/step,b=(y+yLim)*ny/(2*yLim),i=Math.floor(a),j=Math.floor(b);
    for(let yy of [j,j+1])for(let xx of [i,i+1])if(yy>=0&&yy<=ny&&xx>=0&&xx<=nx)grid[yy][xx]+=(1-Math.abs(a-xx))*(1-Math.abs(b-yy));}
  function blur(mat,axis){let sd=Math.sqrt(mean(points.map(v=>v[axis]**2))),bw=Math.max(.9,sd*points.length**(-1/6)/(axis===0?step:2*yLim/ny)),rad=Math.ceil(3.5*bw),wt=seq(rad*2+1).map(i=>Math.exp(-.5*((i-rad)/bw)**2));
    return mat.map((row,j)=>row.map((_,i)=>{let v=0;for(let a=-rad;a<=rad;a++)v+=wt[a+rad]*(axis?mat[j+a]?.[i]||0:row[i+a]||0);return v}));}
  grid=blur(blur(grid,0),1);let peak=Math.max(...grid.map(r=>Math.max(...r)));
  return levels.map(level=>{let segments=[],h=level*peak;
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
      let v=[grid[j][i],grid[j][i+1],grid[j+1][i+1],grid[j+1][i]],hits=[],ax=[i,i+1,i+1,i],ay=[j,j,j+1,j+1];
      for(let k=0;k<4;k++){let b=(k+1)%4;if((v[k]>h)===(v[b]>h))continue;let u=(h-v[k])/(v[b]-v[k]);hits.push([(ax[k]+u*(ax[b]-ax[k]))*step-xLim,(ay[k]+u*(ay[b]-ay[k]))*2*yLim/ny-yLim])}
      if(hits.length===4&&((mean(v)>h)!==(v[0]>h)))hits.push(hits.shift());for(let k=1;k<hits.length;k+=2)segments.push([hits[k-1],hits[k]]);
    }return segments;});
}
function journalPanel(id,d,p,t,index=0){
  if(storyIds.has(id))return narrativePanel(id,d,p,t,index);
  let {a,b,c,series,ink,mut,grid,bg}=t,{pc,qs,longRows,mat,pairs}=p,{rows,cols,stages}=d;
  let en=!!d.en,tr=(zh,english)=>en?english:zh,cl=v=>rawLabel(d,v,true),
      field=i=>cl(cols[i]?.label||''),cat=i=>cl(groups[i].name),groups=paperOrder(d,p),co=i=>series[i%series.length];
  let out='',add=s=>out+=s,txt=(x,y,s,z=15.5,col=ink,align='start',bold=false)=>add(text(x,y,s,z,col,align,bold)),
    mid=(x,y,s,z=15.5,col=ink,bold=false)=>txt(x,y,s,z,col,'middle',bold),end=(x,y,s,z=15.5,col=ink,bold=false)=>txt(x,y,s,z,col,'end',bold),
    ln=(x,y,w,h,col=ink,z=1.25,dash='')=>add(line(x,y,w,h,col,z,dash)),box=(...args)=>add(rect(...args)),point=(...args)=>add(dot(...args)),
    rotate=(x,y,v,size=16,col=ink,angle=-90)=>add(`<g transform="translate(${n(x)} ${n(y)}) rotate(${angle})">${text(0,0,v,size,col,'middle')}</g>`),
    stroke=(pts,col,w=1.5)=>add(path(pts,col,w)),disc=(x,y,r,col,edge=bg,sw=1.4)=>add(`<circle cx="${n(x)}" cy="${n(y)}" r="${r}" stroke="${edge}" stroke-width="${sw}" fill="${col}"/>`),
    polygon=(points,col,alpha=1,edge='none',width=0)=>add(`<polygon points="${points.map(x=>x.map(n).join(',')).join(' ')}" fill="${col}" fill-opacity="${alpha}" stroke="${edge}" stroke-width="${width}" stroke-linejoin="round"/>`);
  let pop=v=>`n = ${numberLabel(v)}`,header=(name,count='')=>{let mark=panelMark(d,index,t.style),x=mark?38:0;
    if(mark&&t.style==='story'){
      x=44;box(0,0,34,27,a,1,5);add(markedText(17,13,mark,16,inkFor(a),'middle',true,'mark',28));
    }else if(mark)add(markedText(0,12,mark,21,ink,'start',true,'mark',33));
    add(markedText(x,13,heading(d,id,name),t.style==='story'?21:18.5,ink,'start',true,'heading',(count===''?597:typeof count==='number'?482:424)-x));if(count!=='')end(595,13,typeof count==='number'?pop(count):count,15.5,mut)};
  let axisX=(X,Y,title='',tick=fmt,baseline=Y+48)=>{ln(X(X.lo),Y,X(X.hi),Y);X.ticks.forEach(z=>{let x=X(z);ln(x,Y,x,Y+5);mid(x,Y+18,tick(z),15.5)});if(title)mid((X(X.lo)+X(X.hi))/2,baseline,title,16)};
  let axisY=(Y,X,title='',tick=fmt,labelX=13)=>{ln(X,Y(Y.lo),X,Y(Y.hi));Y.ticks.forEach(z=>{let y=Y(z);ln(X-5,y,X,y);end(X-9,y,tick(z),15.5)});if(title)rotate(labelX,(Y(Y.lo)+Y(Y.hi))/2,title)};
  function gradient(x,y,w,h,fn,vert=false){for(let i=0;i<90;i++)box(x+(vert?0:w*i/90),y+(vert?h*i/90:0),vert?w:w/90+.5,vert?h/90+.5:h,fn(i/89))}
  let demo=d.study,major=demo&&cols[d.g]?.label==='专业',testPair=demo&&stages.length===2&&cols[stages[0]]?.h==='期初分'&&cols[stages[1]]?.h==='期末分';
  if(['rain','violin','ridge','box'].includes(id)){
    let full=id==='violin',cloud=id==='rain',nTotal=sum(groups.map(g=>g.v.length));
    let what=field(d.x);
    let title=major&&cols[d.x]?.h==='AI小时/周'?tr('各专业每周 AI 使用时长','Weekly AI use by discipline'):major&&cols[d.x]?.h==='自习h/周'?tr('各专业每周自习时长','Weekly self-study by discipline'):short(what,15)+(d.g>=0?' · '+short(field(d.g),7):'');
    header(title,nTotal);
    let L=en?160:136,R=525,T=53,B=338,H=(B-T-6)/groups.length,X=cleanScale(p.vals,L,R,6,p.vals[0]>=0&&p.vals[0]<p.vals.at(-1)*.25);
    let hi=X.hi,lo=X.lo;

    end(L-14,41,'n',15,mut);txt(2,41,d.g<0?tr('样本','Group'):short(field(d.g),en?12:7),15,mut);end(596,41,tr('中位数','Median'),15,mut);
    groups.forEach(({v},i)=>{
      let y=T+(i+.5)*H+1,color=co(i),med=q(v,.5),q1=q(v,.25),q3=q(v,.75),boxY=cloud?y+.1*H:y;
      add(markedText(2,y,cat(i),15.5,ink,'start',false,'label',L-75));add(markedText(L-14,y,numberLabel(v.length),15,mut,'end',false,'value',52));end(596,y,med.toFixed(2),15.5,ink);
      if(id!=='box'){
        let steps=165,mu=mean(v),sd=Math.sqrt(mean(v.map(z=>(z-mu)**2))),bw=Math.max(1.06*sd*v.length**(-.2),(hi-lo)/350);
        let curve=seq(steps+1).map(k=>{let x=v[0]+(v.at(-1)-v[0])*k/steps;return [X(x),sum(v.map(a=>Math.exp(-.5*((a-x)/bw)**2)))]});
        let ymax=Math.max(...curve.map(x=>x[1])),baseline=full?y:cloud?y-.025*H:y+.33*H,amp=Math.min(110,H*(full?.435:cloud?.446:.76));
        let pts=sign=>curve.map(([x,m])=>[x,baseline+sign*amp*m/ymax]);
        let shape=full?[...pts(1),...pts(-1).reverse()]:[[X(v[0]),baseline],...pts(-1),[X(v.at(-1)),baseline]];
        polygon(shape,color,full?.58:.66,color,1.25);
      }
      if(cloud){let seed=1791+i;for(let val of v){seed=seed*16807%2147483647;point(X(val),y+H*(.23+.22*seed/2147483647),v.length>400?1.1:1.6,color,v.length>400?.43:.58)}}
      if(id!=='ridge'){
        let min=v.find(z=>z>=q1-1.5*(q3-q1)),max=v.findLast(z=>z<=q3+1.5*(q3-q1)),h=Math.min(17,H*(cloud?.135:full?.13:.43));
        ln(X(min),boxY,X(max),boxY,ink,1.2);for(let k of [min,max])ln(X(k),boxY-h*.42,X(k),boxY+h*.42,ink,1.2);
        if(full){ln(X(q1),y,X(q3),y,ink,4.5);disc(X(med),y,3.9,bg,ink,1.4)}else{
          add(`<rect x="${n(X(q1))}" y="${n(boxY-h/2)}" width="${n(Math.max(.6,X(q3)-X(q1)))}" height="${n(h)}" stroke="${ink}" stroke-width="1.15" fill="${cloud?bg:mix(bg,color,.52)}"/>`);ln(X(med),boxY-h*.58,X(med),boxY+h*.58,ink,2);
          if(id==='box')v.filter(z=>z<min||z>max).forEach(z=>disc(X(z),boxY,2,bg,color,1.1));
        }
      }
    });
    axisX(X,B,short(what,en?40:21));
  }
  if(id==='flow'){
    header((demo||d.sample)?tr('学期内 AI 使用频率的变化','Changes in weekly AI use'):tr('每周频率的阶段变化','Weekly frequency'),longRows.length);
    const cats=tr(['高频  5–7 天','中频  2–4 天','低频  0–1 天'],['High  5–7 days','Mid  2–4 days','Low  0–1 days']);
    const col=[a,b,c],T=76,H=271,sep=13,W=64,X=i=>49+i*(503/(stages.length-1)),sc=(H-2*sep)/longRows.length;
    const level=(r,j)=>+r[stages[j]]>=5?0:+r[stages[j]]>=2?1:2;
    let cnt=stages.map((_,j)=>seq(3).map(i=>longRows.filter(r=>level(r,j)===i).length));
    let yy=cnt.map(v=>v.map((_,i)=>T+sep*i+sum(v.slice(0,i))*sc));
    for(let k=0;k<3;k++){let x=43+k*193;box(x,43,20,12,col[k]);txt(x+28,49,cats[k],15.5)}
    for(let j=0;j<stages.length-1;j++){
      let src=yy[j].slice(),dst=yy[j+1].slice(),x=X(j)+W/2-.25,z=X(j+1)-W/2+.25,f=(z-x)*.46;
      let counts=seq(3).map(()=>[0,0,0]);longRows.forEach(r=>counts[level(r,j)][level(r,j+1)]++);
      for(let l=0;l<3;l++)for(let k=0;k<3;k++){
        let count=counts[l][k],h=count*sc,u=src[l],v=dst[k];src[l]+=h;dst[k]+=h;
        if(count)add(`<path d="M${x} ${u} C${x+f} ${u},${z-f} ${v},${z} ${v} v${h} C${z-f} ${v+h},${x+f} ${u+h},${x} ${u+h}Z" fill="${col[l]}" opacity="${l===k?.50:.34}" stroke="${bg}" stroke-width=".55"><title>${esc(field(stages[j]))} → ${esc(field(stages[j+1]))}: ${count}</title></path>`);
      }
    }
    cnt.forEach((row,j)=>{let x=X(j);row.forEach((v,i)=>{let h=v*sc;if(!v)return;let y=yy[j][i];box(x-W/2,y,W,h,col[i]);if(h>=17)mid(x,y+h/2,percent(v/longRows.length),15.5,inkFor(col[i]),true)});mid(x,372,short(field(stages[j]),en?12:6),16)});
  }
  if(id==='likert'||id==='heat'){
    let rate=(rs,i)=>{let a=rs.map(r=>num(r[i])).filter(finite),counts=[0,0,0,0,0];a.forEach(v=>counts[v-1]++);return {n:a.length,v:a.length?(counts[3]+counts[4])/a.length:NaN,bins:counts.map(x=>x/(a.length||1))}};
    const items=qs.map(i=>({i,label:questionLabel(d,i),...rate(rows,i)}));
    let tasks=d.study&&qs.every(i=>i>=16&&i<=23); if(tasks)items.sort((a,b)=>b.v-a.v);
    const top=78,H=259/items.length,cy=i=>top+(i+.5)*H,clrs=[c,mix(bg,c,.54),mix(bg,ink,.165),mix(bg,a,.54),a];
    if(id==='likert'){
      header(tasks?tr('不同学习任务中的帮助程度','Perceived helpfulness by task'):tr('各题评分分布','Response distributions'));
      let l=en?186:148,r=536,side=Math.max(...items.map(a=>a.bins[0]+a.bins[1]+a.bins[2]/2)),other=Math.max(...items.map(a=>a.v+a.bins[2]/2)),maxL=Math.max(.2,Math.ceil(side*5)/5),maxR=Math.max(.2,Math.ceil(other*5)/5),unit=(r-l)/(maxL+maxR),x0=l+unit*maxL;
      for(let j=0;j<5;j++){let x=l+13+j*((r-l-26)/5);box(x,43,18,13,clrs[j]);txt(x+24,50,(j+1)+tr(' 分',''),15)}
      end(l-14,50,'n',15,mut);end(598,50,tr('4–5 分','4–5'),15,mut);
      let step=.20;
      for(let k=-maxL;k<=maxR+.001;k+=step){let x=x0+k*unit;ln(x,341,x,346);mid(x,359,Math.round(Math.abs(k*100)),15)}
      items.forEach(({label,n:count,bins,v},i)=>{let y=cy(i),h=Math.min(40,H*.666);add(markedText(0,y,label,15.5,ink,'start',false,'label',l-76));add(markedText(l-14,y,numberLabel(count),15,mut,'end',false,'value',53));let x=x0-(bins[0]+bins[1]+bins[2]/2)*unit;
        bins.forEach((p,j)=>{if(p)box(x,y-h/2,p*unit,h,clrs[j]);x+=p*unit});end(598,y,percent(v),15.5,ink)});
      ln(x0,top-3,x0,341,mut,1.1);ln(l,341,r,341);mid((l+r)/2,385,tr('回答占比（%），以 3 分中点对齐','Responses (%), centred at 3'),15.5);
    }else{
      header(tasks&&major?tr('各专业对 AI 帮助程度的高分评价','High ratings by discipline'):tr('分组高分率','High ratings by group'));
      let L=en?130:104,R=596,w=(R-L)/groups.length,colour=v=>mix(bg,a,v);
      groups.forEach((g,i)=>add(markedText(L+(i+.5)*w,55,cat(i),15.5,ink,'middle',false,'label',w-6)));
      items.forEach(({label,i},j)=>{add(markedText(0,cy(j),label,15.5,ink,'start',false,'label',L-8));
        groups.forEach((g,k)=>{let {v,n:count}=rate(g.rs,i),col=finite(v)?colour(v):grid;
          add(`<g><title>${esc(cl(g.name))} · ${esc(label)}: n = ${count}</title>`);box(L+k*w+1,top+j*H+1,w-2,H-2,col);add(markedText(L+(k+.5)*w,cy(j),finite(v)?(v*100).toFixed(1):'–',15.5,inkFor(col),'middle',false,'value',w-5));add('</g>')})});
      end(248,364,tr('4–5 分占比（%）','Ratings of 4–5 (%)'),15.5);gradient(270,357,292,13,colour);ln(270,357,270,370,grid,1);
      [0,25,50,75,100].forEach((v,i)=>mid(270+i*73,385,v,15));
    }
  }
  if(id==='scores'||id==='pca'){
    let {scores,eigen,k,vectors}=pc;
    header(id==='pca'?tr('主成分双标图','Principal component biplot'):tr('个体在主成分空间中的分布','Distribution of component scores'),scores.length);
    // Use identical physical units for the two axes. Preserve all observations.
    let base=Math.max(...scores.map(([x,y])=>Math.max(Math.abs(x)/4,Math.abs(y)/3)))*1.025;
    let pow=10**Math.floor(Math.log10(base)),s=([1,1.25,1.5,2,2.5,3,4,5,6,8,10].find(t=>t*pow>=base)||10)*pow;
    let X=Object.assign(v=>267+v/s*47.5,{lo:-4*s,hi:4*s,ticks:[-4,-2,0,2,4].map(z=>z*s)}),Y=Object.assign(v=>192-v/s*47.5,{lo:-3*s,hi:3*s,ticks:[-3,-2,-1,0,1,2,3].map(z=>z*s)});
    axisX(X,Y(Y.lo),`PC1 (${percent(eigen[0]/k)})`);axisY(Y,X(X.lo),`PC2 (${percent(eigen[1]/k)})`);
    ln(X(0),Y(Y.lo),X(0),Y(Y.hi),mut,1,'5 5');ln(X(X.lo),Y(0),X(X.hi),Y(0),mut,1,'5 5');
    const color=mix(a,b,.38);scores.forEach(([x,y])=>point(X(x),Y(y),scores.length>600?1.85:2.7,color,scores.length>600?.23:.52));
    if(id==='scores'){
      let levels=[.1,.35,.7],lines=isoDensity(scores,4*s,3*s,levels),colors=[mix(bg,a,.74),a,ink];
      lines.forEach((paths,i)=>{
        let d=paths.map(([[x,y],[u,v]])=>`M${n(X(x))} ${n(Y(y))}L${n(X(u))} ${n(Y(v))}`).join('');
        add(`<path d="${d}" stroke="${colors[i]}" fill="none" stroke-width="${1.45+i*.36}" stroke-linecap="round"/>`);
      });
      point(491,117,3.5,color,.75);txt(507,117,tr('个体','Case'),15.5);txt(478,164,tr('相对峰值密度','Peak density'),15.5,mut);
      levels.forEach((v,i)=>{let y=195+i*31;ln(478,y,509,y,colors[i],1.6+i*.45);txt(519,y,(v*100)+'%',15.5)});
    }else{
      let pos=vectors.map(([x,y],i)=>({x:X(x*s*2.9),y:Y(y*s*2.9),i}));
      pos.forEach(({x,y,i})=>{ln(X(0),Y(0),x,y,co(i),2);disc(x,y,4,co(i));disc(475,72+i*42,4,co(i));txt(487,72+i*42,short(field(pc.fields[i]),en?14:7),15)});
    }
  }
  if(id==='circle'){
    header(tr('各维度与主成分的相关性','Variable–component correlations'),pc.scores.length);
    let {vectors,eigen,fields,k}=pc,r=138,xc=300,yc=184,X=v=>xc+v*r,Y=v=>yc-v*r;
    for(let rad of [r,r/2])add(`<circle cx="${xc}" cy="${yc}" r="${rad}" stroke="${rad===r?mut:grid}" stroke-width="1.15" fill="none" ${rad===r?'':'stroke-dasharray="4 4"'}/>`);
    ln(X(-1),yc,X(1),yc,mut,1,'4 4');ln(xc,Y(-1),xc,Y(1),mut,1,'4 4');
    for(let t of [-1,-.5,0,.5,1]){let val=t<0?'−'+(-t):String(t);mid(X(t),341,val,15,mut);ln(X(t),323,X(t),327,mut,1);}
    for(let t of [-1,1]){end(xc-8,Y(t)+(t===1?15:-15),t<0?'−1':'1',15,mut)}
    mid(xc,378,`PC1 (${percent(eigen[0]/k)})`,16);rotate(13,yc,`PC2 (${percent(eigen[1]/k)})`);
    let vec=vectors.map(([a,b],i)=>({x:X(a*Math.sqrt(eigen[0])),y:Y(b*Math.sqrt(eigen[1])),i}));
    for(let sign of [-1,1]){
      let list=vec.filter(({x})=>sign>0?x>=xc:x<xc).sort((u,v)=>u.y-v.y),last=40;
      list.forEach((v,j)=>{v.labelY=clamp(v.y,last+34,308-34*(list.length-1-j));last=v.labelY});
      list.forEach(({x,y,i,labelY})=>{
        let dx=xc+sign*155;let color=co(i);
        stroke([[x+sign*4,y],[xc+sign*146,labelY],[dx,labelY]],mix(bg,color,.8),1.15);
        let name=short(field(fields[i]),en?17:7);txt(dx+sign*6,labelY,name,15.5,ink,sign>0?'start':'end');
      });
    }
    vec.forEach(({x,y,i})=>{let ang=Math.atan2(y-yc,x-xc),colour=co(i),len=Math.min(9,Math.hypot(y-yc,x-xc)/2),back=[-.42,.42].map(u=>[x-len*Math.cos(ang+u),y-len*Math.sin(ang+u)]);
      ln(xc,yc,x,y,colour,2.2);polygon([[x,y],...back],colour,1,colour,1);});point(xc,yc,2.5,ink);
  }
  if(id==='scree'){
    let {k,eigen}=pc;
    header(tr('各主成分的方差解释率','Variance explained by component'),pc.scores.length);
    let L=70,R=576,U=86,B=334,Y=cleanScale([0,100],B,U,5),step=(R-L)/k,X=i=>L+step*(i+.5);
    axisY(Y,L,tr('解释方差（%）','Explained variance (%)'));
    box(135,41,20,13,a,.82);txt(165,47,tr('单个主成分','Individual'),15.5);ln(340,47,372,47,c,2.1);disc(356,47,4.6,c);txt(381,47,tr('累计','Cumulative'),15.5);
    let acc=0,pts=eigen.map((v,i)=>{
      let ratio=v/k,xx=X(i),yy=Y(100*ratio);acc+=ratio;
      box(xx-step*.287,yy,step*.574,B-yy,a,i<2?.86:.50);mid(xx,B+20,'PC'+(i+1),15.5);
      mid(xx,yy-15,percent(ratio),15,ink);
      return [xx,Y(acc*100)];
    });ln(L,B,R,B);stroke(pts,c,2.15);pts.forEach(([x,y],i)=>{disc(x,y,5,c);if(i>0)mid(x,y-14,percent((B-y)/(B-U)),15,ink)});
    mid((L+R)/2,384,tr('主成分','Principal component'),16);
  }
  if(id==='cluster'||id==='corr'){
    let clustered=id==='cluster',fields=clustered?pc.fields:mat,k=fields.length;
    let C=clustered?pc.C:fields.map(i=>fields.map(j=>{let pairs=rows.map(r=>[num(r[i]),num(r[j])]).filter(v=>v.every(finite));return pearson(pairs.map(z=>z[0]),pairs.map(z=>z[1]))}));
    let tree=clustered?clusterTree(C):null,order=clustered?tree.order:seq(k);
    header(clustered?tr('按相似性聚类的维度相关矩阵','Clustered correlations'):tr('变量相关矩阵','Correlation matrix'),clustered?pc.scores.length:tr('成对有效值','Pairwise complete'));
    let size=300/k,dh=(en?250:274)/k,x0=205,y0=45,ym=i=>y0+(i+.5)*dh,colour=z=>mix(bg,z<0?c:a,Math.min(1,Math.abs(z)));
    if(clustered){function branch(node){if(!node.a)return [68,ym(order.indexOf(node.order[0]))];let [x,y]=branch(node.a),[u,v]=branch(node.b),left=68-65*node.height/(tree.height||1);stroke([[x,y],[left,y],[left,v],[u,v]],mut,1.45);return [left,(y+v)/2]}branch(tree)}
    order.forEach((col,i)=>{
      end(x0-11,ym(i),short(field(fields[col]),en?17:7),15.5);
      order.forEach((row,j)=>{
        let rho=C[col][row],color=finite(rho)?colour(rho):grid,xc=x0+(j+.5)*size;
        box(x0+j*size+.65,y0+i*dh+.65,size-1.3,dh-1.3,color);
        add(markedText(xc,ym(i),finite(rho)?(Math.abs(rho)<.005?0:rho).toFixed(2).replace('-','−'):'–',15.5,inkFor(color),'middle',false,'value',size-6));
      });
      let label=short(field(fields[col]),en?17:5);add(`<g transform="translate(${x0+(i+.5)*size} ${y0+dh*k+10}) rotate(-46)">${text(0,0,label,15,ink,'end')}</g>`);
    });
    mid(549,48,'r',16,ink,true);gradient(541,70,16,230,t=>colour(1-2*t),true);for(let v of [1,.5,0,-.5,-1]){let y=70+(1-v)*115;ln(557,y,561,y,mut,1);txt(565,y,String(v).replace('-','−'),15)}
  }
  if(['hex','fit','bin','scatter'].includes(id)){
    let hexMode=id==='hex',xLab=short(field(d.x),26),yLab=short(field(d.y),26),xs=pairs.map(v=>v[0]),ys=pairs.map(v=>v[1]);
    let title=demo&&cols[d.x].h==='自习h/周'&&cols[d.y].h==='期末分'?tr('自习时长与期末成绩','Self-study and final score'):tr('两项指标的联合分布','Joint distribution');
    let m=mean(xs),v=mean(ys),sx=sum(xs.map(x=>(x-m)**2)),slope=sx?sum(xs.map((x,i)=>(x-m)*(ys[i]-v)))/sx:0,f=x=>v+slope*(x-m);
    if(id==='fit')title=tr('线性拟合','Linear fit')+'     β = '+fmt(slope);
    header(title,pairs.length);
    let L=69,R=hexMode?434:id==='bin'?490:579,T=hexMode?91:62,B=334;
    let X=cleanScale(xs,L,R,6),Y=cleanScale(id==='fit'?[...ys,...extent(xs).map(f)]:ys,B,T,7);
    if(hexMode||id==='bin'){
      const bins=hexMode?hexCells(pairs.map(([x,y])=>[X(x),Y(y)]),6.65,L,B):(()=>{
        let w=(R-L)/28,h=(B-T)/18,cells=new Map();pairs.forEach(([x,y])=>{let j=clamp(Math.floor((X(x)-L)/w),0,27),i=clamp(Math.floor((B-Y(y))/h),0,17),key=j*18+i;if(!cells.has(key))cells.set(key,{x:L+j*w,y:B-(i+1)*h,w,h,v:0});cells.get(key).v++});return [...cells.values()]})();
      let max=Math.max(...bins.map(g=>g.v)),tops=seq(1+Math.floor(Math.log2(max))).map(k=>2**k),K=tops.length;
      let shade=i=>{const v=i/(K-1||1);return v<.5?mix(mix(bg,a,.18),b,2*v):mix(b,mix(a,ink,.34),(v-.5)*2)};
      add(`<defs><clipPath id="hclip${index}"><rect x="${L}" y="${T}" width="${R-L}" height="${B-T}"/></clipPath></defs><g clip-path="url(#hclip${index})">`);
      for(let cell of bins){let {x,y,v}=cell,col=shade(Math.floor(Math.log2(v)));add(`<g data-count="${v}"><title>${v}</title>`);
        if(hexMode)polygon(seq(6).map(i=>[x+6.43*Math.sin(i*Math.PI/3),y+6.43*Math.cos(i*Math.PI/3)]),col);
        else box(x+.2,y+.2,cell.w-.4,cell.h-.4,col);add('</g>')}
      add('</g>');if(hexMode){
        function hist(data,S,N,top){let counts=seq(N).map(()=>0);data.forEach(v=>counts[clamp(Math.floor(N*(v-S.lo)/(S.hi-S.lo)),0,N-1)]++);
          let size=(top?R-L:B-T)/N;counts.forEach((n,i)=>{if(!n)return;let h=35*n/Math.max(...counts);if(top)box(L+i*size,T-11-h,size-1,h,a,.76);else box(R+11,B-(i+1)*size+1,h,size-1,a,.76)})}
        hist(xs,X,30,true);hist(ys,Y,22,false);
      }
      let x=501,y=203-K*12.5;txt(x,y-27,tr('人数','Count'),15.5,ink);
      for(let j=0;j<K;j++){let i=K-1-j,lo=tops[i],hi=Math.min(tops[i]*2-1,max);box(x,y+j*25-8,17,17,shade(i));txt(x+24,y+j*25,hi>lo?lo+'–'+hi:lo,15)}
    }else{
      pairs.forEach(([x,y])=>point(X(x),Y(y),pairs.length>500?2:3.3,a,pairs.length>500?.19:.55));
      if(id==='fit'){let [x0,x1]=extent(xs);ln(X(x0),Y(f(x0)),X(x1),Y(f(x1)),c,2.5)}
    }
    axisX(X,B,xLab);axisY(Y,L,yLab);
  }
  if(id==='paircdf'){
    header(testPair?tr('同一批学生的两次测验成绩','Test scores in matched students'):tr('首末两期的累积分布','Cumulative distributions'),longRows.length);
    let cols=[stages[0],stages.at(-1)],vals=cols.map(j=>sorted(longRows.map(r=>+r[j])));
    let L=70,R=575,B=334,T=63,X=cleanScale(vals.flat(),L,R,7),Y=cleanScale([0,100],B,T,5);
    ln(L,Y(50),R,Y(50),grid,1.3,'5 4');
    vals.forEach((v,i)=>{let colour=i?c:a,pts=[[L,B]];
      for(let j=0;j<v.length;j++){let x=X(v[j]);pts.push([x,Y(100*j/v.length)]);while(j+1<v.length&&v[j+1]===v[j])j++;pts.push([x,Y(100*(j+1)/v.length)])}
      pts.push([R,T]);add(`<path d="M${pts.map(([x,y])=>n(x)+' '+n(y)).join('L')}" fill="none" stroke="${colour}" stroke-width="2.45" ${i?'stroke-dasharray="7 3"':''}/>`);
      let y=75+i*32;ln(91,y,129,y,colour,2.6,i?'7 3':'');txt(140,y,short(field(cols[i]),en?18:9),15.5);
    });
    axisX(X,B,testPair?tr('测验成绩（分）','Test score (points)'):p.flow?tr('每周使用天数','Days of use per week'):tr('观测值','Observed value'));axisY(Y,L,tr('累积比例（%）','Cumulative percentage (%)'));
  }
  if(id==='change'){
    let data=intervalGroups(d,p),L=167,R=445,B=334,T=66,H=(B-T)/data.length;
    header(major&&testPair?tr('各专业的平均成绩变化','Mean score change by discipline'):tr('组内配对变化','Paired change by group'),sum(data.map(z=>z.n)));
    let X=cleanScale(data.flatMap(r=>[r.lo,r.hi]),L,R,5,true);
    txt(0,45,d.g<0?tr('样本','Group'):short(field(d.g),en?12:8),15,mut);end(L-18,45,'n',15,mut);end(597,45,tr('均值 [95% CI]','Mean [95% CI]'),15,mut);
    ln(X(0),T,X(0),B,mut,1.2,'5 5');
    data.forEach(({name,m,lo,hi,n},i)=>{let y=T+(i+.5)*H,color=co(i);add(markedText(0,y,cl(name),15.5,ink,'start',false,'label',L-78));add(markedText(L-18,y,numberLabel(n),15,mut,'end',false,'value',50));
      ln(X(lo),y,X(hi),y,color,2.5);for(let v of [lo,hi])ln(X(v),y-6,X(v),y+6,color,1.6);disc(X(m),y,5.8,color);
      const show=x=>x.toFixed(2).replace('-','−');add(markedText(597,y,`${show(m)} [${show(lo)}, ${show(hi)}]`,15.25,ink,'end',false,'value',146));
    });
    axisX(X,B,testPair?tr('期末减期初（分）','Final − baseline (points)'):p.flow?tr('期末减期初（天/周）','End − start (days/week)'):tr('末次减首次','Last − first'));
  }
  return out;
}
function journalFigure(ids,d,p,pal,transparent){
  const t=paperTheme(pal),cols=ids.length===1?1:2,rows=ids.length===4?2:1,w=cols===1?646:1280,h=(rows===1?461:884)+(d.subtitle?25:0);
  const sim=journalSample(d),english=d.en,trans=(zh,en)=>english?en:zh;
  let s=`<svg xmlns="http://www.w3.org/2000/svg" data-journal="1" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="Arial, Microsoft YaHei, PingFang SC, sans-serif"><title>${esc(d.title)}</title>`;
  if(!transparent)s+=rect(0,0,w,h,t.bg);
  ids.forEach((id,i)=>{let x=23+i%2*634,y=17+Math.floor(i/2)*423;
    let content=journalDraws.has(id)?journalPanel(id,d,p,t,i):chart(id,d,p,t,i);
    s+=`<g id="panel-${'ABCD'[i]}-${id}" transform="translate(${x} ${y})">${content}</g>`});
  const tag=(sim?trans('模拟数据','Simulated data')+'   ·   ':'')+(p.result?trans('条目','Items'):'N')+' = '+numberLabel(d.rows.length);
  let tagName=trans('图','Fig. ')+figureNumber(d),y=h-22-(d.subtitle?25:0),tx=english?84:69;
  s+=line(23,y-21,w-23,y-21,t.grid,1.25)+text(23,y,tagName,16,t.ink,'start',true)+markedText(tx,y,d.title,16,t.ink,'start',false,'title',w-tx-246)+markedText(w-23,y,tag,15,t.mut,'end',false,'label',210);
  if(d.subtitle)s+=markedText(tx,y+24,d.subtitle,15,t.mut,'start',false,'label',w-tx-24);
  return s+'</svg>';
}
// Captions depend on the current field mapping, rather than preset sample sizes.
function manuscriptNotes(ids,d,p){
  let en=!!d.en,tr=(zh,english)=>en?english:zh,notes=[],s=journalSample(d),fields=i=>rawLabel(d,d.cols[i]?.label,true);
  const title=d.title.trimEnd(),stop=/[。！？….!?][”’」』）)"']*$/.test(title)?'':tr('。','.');
  notes.push(`${tr('图','Fig. ')}${figureNumber(d)}  ${title}${stop}${en?' ':''}${s?tr('模拟数据，仅用于科研可视化演示。','Simulated data for illustration only. '):''}${p.result?tr('共计条目数','Items'):'N'} = ${numberLabel(d.rows.length)}${tr('。','.')}`);
  const samples=p.qs.map(i=>d.cols[i].valid),minmax=samples.length?`${numberLabel(Math.min(...samples))}–${numberLabel(Math.max(...samples))}`:'',rate=d.study&&p.qs.every(i=>i>=16&&i<=23),val=fields(d.x);
  let detail={
    rain:tr(`各组${val}的半小提琴为组内核密度（各自按峰值缩放），点为个体，仅纵向抖动。箱体为第 25–75 百分位，箱内竖线为中位数，须线延伸至 1.5 倍四分位距内的最远观测。`,`Half violins show group densities scaled to equal peak height. Points show individuals with vertical jitter. Boxes span the interquartile range (IQR), with a median line and whiskers to the last observation within 1.5 IQR.`),
    violin:tr(`${val}的组内核密度按各组峰值缩放，白点为中位数，粗线为四分位距，细线为 1.5 倍四分位距内的须线。`,'Violins show group densities scaled to equal peak height. White dots indicate medians; thick bars represent the IQR and whiskers extend to observations within 1.5 IQR.'),
    flow:tr(`每周使用 0–1、2–4、5–7 天分别为低、中、高频。带宽表示相邻两期的转移人数，颜色表示出发组。节点标出当期占比，仅纳入各期均有回答的 ${numberLabel(p.longRows.length)} 人。`,`Low, intermediate and high use indicate 0–1, 2–4 and 5–7 days per week. Ribbon widths show counts moving between successive waves; colour indicates origin. Node labels are percentages of the ${numberLabel(p.longRows.length)} complete cases.`),
    likert:tr(`五级评分以 3 分的中点对齐，${rate?'按照各题 4–5 分占比降序排列，':''}右列为各题有效回答中的 4–5 分占比。各题有效数 ${minmax}。`,`Five-point ratings are centred on the midpoint of category 3. The right column shows the percentage of ratings of 4 or 5 among valid responses (n = ${minmax} per item).`),
    heat:tr('数字和颜色表示各组各题 4–5 分占比（%）。分母为该组该题有效回答数；无有效值时显示横线。','Cell values and colours show percentages rating each item 4 or 5 among valid responses in each group. Dashes indicate no responses.'),
    scores:tr('各变量先做样本标准化。每点是一条完整记录，等高线表示平滑二维密度峰值的 10%、35% 和 70%，并非置信区间。','Standardised variables were projected onto PC1 and PC2. Dots are complete observations. Contours denote 10%, 35% and 70% of the peak smoothed density, not confidence intervals.'),
    circle:tr('单位圆内的箭头终点是原变量与前两个主成分的相关系数，即特征向量元素乘对应特征值平方根。主成分整体符号可翻转。','Arrow coordinates are correlations with PC1 and PC2, computed as eigenvector entries times the square root of the corresponding eigenvalue. Component signs are arbitrary.'),
    scree:tr('柱为单个主成分解释的方差比例，折线为累计比例。两者共用 0–100% 纵轴。','Bars indicate individual contributions and the line indicates cumulative explained variance on the same percentage scale.'),
    cluster:tr('在相同的完整样本中计算 Pearson 相关系数 r。行列按 1 − r 的距离及平均连接法排序。颜色含义参见右侧色标。','Pearson correlations were calculated on the same complete cases. Rows and columns were clustered by average linkage using 1 − r as distance.'),
    corr:tr('相关矩阵按成对有效记录计算 Pearson 相关系数；各格的样本数可能不同。','Pearson correlations use pairwise complete observations.'),
    hex:tr(`等面积六边形按格内人数着色，全部 ${numberLabel(p.pairs.length)} 对有效观测均参与计数。边缘直方图分别对应横、纵轴的有效配对样本分布。`,`Equal-area hexagons show counts for all ${numberLabel(p.pairs.length)} valid pairs. Marginal histograms summarise these same paired observations.`),
    paircdf:tr('阶梯曲线表示两次测量中不超过横轴给定数值的累计比例。使用全部所选阶段均完整的同一批记录。','Empirical cumulative distributions show the percentage at or below each score among the same complete cases in both waves.'),
    change:tr('以每人的末次值减首次值，点为各组配对差均值，线为正态近似 95% 置信区间（均值 ± 1.96 × 差值的样本标准差 / √n）。按个体独立、等权估算，未校正学校聚类。','Points denote the mean within-person difference (last minus first). Lines show approximate 95% intervals (mean ± 1.96 s/√n). Observations are unweighted and assumed independent; intervals do not account for clustering by institution.')
  };
  ids.forEach((id,i)=>notes.push((panelMark(d,i,d.frame||'journal')||byId(id)[en?'en':'name'])+'  '+(narrativeNote(id,d,p)||detail[id]||(en?englishHelp[id]||byId(id).en:byId(id).why))));
  notes.push(tr('各图按所需字段排除缺失，不做插补；描述性关联不代表因果。','Missing values are excluded per analysis without imputation. Associations are descriptive, not causal.'));
  return notes.join('\n\n');
}

// V3.2: typography is applied to the SVG itself, not to the surrounding HTML.
const hanFonts = {
  yahei:['微软雅黑','Microsoft YaHei, PingFang SC, Noto Sans CJK SC, sans-serif'],
  song:['宋体','SimSun, Songti SC, Noto Serif CJK SC, serif'],
  deng:['等线','DengXian, Microsoft YaHei, PingFang SC, sans-serif'],
  hei:['黑体','SimHei, Heiti SC, Microsoft YaHei, sans-serif'],
  kai:['楷体','KaiTi, STKaiti, Kaiti SC, serif'],
  fang:['仿宋','FangSong, STFangsong, SimSun, serif']
};
const latinFonts = {arial:'Arial',times:'Times New Roman',georgia:'Georgia',calibri:'Calibri',segoe:'Segoe UI',verdana:'Verdana',mono:'Consolas'};
const typeSizes={title:['图版标题',26,48,36],heading:['面板标题',16,26,21],label:['文字标注',13,20,16],value:['数字与刻度',13,21,16]};
const defaultType={han:'yahei',latin:'arial',title:36,heading:21,label:16,value:16,letters:'auto',pict:'person'};
const fontPairs={modern:['现代','yahei','arial'],paper:['论文','song','times'],book:['书刊','kai','georgia']};
function face(a){return latinFonts[a.latin]+', '+hanFonts[a.han][1]}
function typeLabel(a){return hanFonts[a.han][0]+' / '+latinFonts[a.latin]}
function markedText(x,y,value,size,color,align='start',bold=false,role='',width=0){
  const attrs=(role?` data-role="${role}"`:'')+(width?` data-fit="${n(width)}"`:'');
  return text(x,y,value,size,color,align,bold).replace('<text','<text'+attrs);
}
function letter(a,i,style){
  let mode=a.letters==='auto'?(style==='journal'?'a':style==='story'?'01':'A'):a.letters;
  return mode==='off'?'':mode==='01'?String(i+1).padStart(2,'0'):(mode==='a'?'abcd':'ABCD')[i];
}
function heading(d,id,label){
  const a=d.headings?.[id], primary=(d.en?a?.en:a?.zh)||label;
  const translation=a?.en||englishHeading(d,id);
  return d.dual&&translation!==primary?primary+'  /  '+translation:primary;
}
function panelMark(d,i,style){return letter(d.typography||defaultType,i,style)}
let widthCanvas;
function measureText(str,sz,weight,family){
  if(typeof document==='undefined')return Array.from(str).reduce((s,c)=>s+sz*(c.charCodeAt(0)<128?.53:1),0);
  widthCanvas??=document.createElement('canvas').getContext('2d');
  widthCanvas.font=`${weight} ${sz}px ${family}`;
  return widthCanvas.measureText(str).width;
}
function typeset(svg,a,font=face(a)){
  const unescape=s=>s.replace(/&(lt|gt|amp|quot|apos);/g,(_,k)=>({lt:'<',gt:'>',amp:'&',quot:'"',apos:"'"}[k]));
  return svg.replace(/font-family="[^"]+"/,`font-family="${esc(font)}"`).replace(/<text ([^>]*)>([^<]*)<\/text>/g,(_,attr,content)=>{
    const size=+attr.match(/font-size="([\d.]+)"/)?.[1];
    if(!size)return _;
    const value=unescape(content),role=attr.match(/data-role="(\w+)"/)?.[1] || (/^[−+–\d.%/ :e,=\[\]()±<>≥≤-]+$|^n\s*=/i.test(value)?'value':'label');
    const base=typeSizes[role]?.[3]||16;
    const chosen=n(size*(a[role]||base)/base);
    let z=chosen,limit=+attr.match(/data-fit="([\d.]+)"/)?.[1];
    if(limit){
      const len=measureText(value,z,attr.includes('font-weight="700"')?700:400,font);
      if(len>limit){
        z=n(Math.max(Math.min(z,12),z*limit/len));
        if(len*z/chosen>limit+.5)attr+=` textLength="${limit}" lengthAdjust="spacingAndGlyphs"`;
      }
    }
    return `<text ${attr.replace(/font-size="[\d.]+"/,`font-size="${z}"`)}>${content}</text>`;
  });
}
// Only the bundled surveys have known translations. An imported table's identifiers
// and responses are never rewritten; aliases belong to this dataset's display layer.
Object.assign(labelsEN,{
 '全部':'All','学校':'School','年级':'Year','性别':'Gender','生源地':'Hometown','首代大学生':'First gen.','AI付费':'AI plan','使用月数':'Months of use',
 '感知价值':'Value','设计':'Design','会员':'Membership','乡村':'Rural','不披露':'Undisclosed','男':'Male','女':'Female','是':'Yes','否':'No','县镇':'Town','农村':'Rural','城市':'Urban','其他':'Other',
 '学期初':'Start','每周使用时长（小时）':'Weekly use (h)','理解概念':'Concepts','写作润色':'Editing','查找资料':'Sources','习题反馈':'Exercises','数据处理':'Data','学习规划':'Planning',
 '学习时长':'Study time','课堂参与':'Participation','学习动机':'Motivation','课程难度':'Difficulty','同伴支持':'Peers','屏幕时长':'Screen time',
 '服务质量':'Service','品牌形象':'Brand','满意度':'Rating','复购意愿':'Return','价格':'Price','质量':'Quality','服务':'Service','包装':'Packaging','渠道':'Channels','配送':'Shipping','售后':'Support'
});
['甲','乙','丙','丁','戊','己'].forEach((s,i)=>labelsEN[s+'校']='School '+('ABCDEF'[i]));
['一','二','三','四','五'].forEach((s,i)=>labelsEN['大'+s]='Year '+(i+1));
const exampleTitles={survey:'How students use AI for learning',multi:'Relationships between task ratings',models:'Engagement and course performance',event:'Relative effects before and after the policy',path:'Perceived value and repurchase intention',ipa:'Consumer priorities and performance'};
function rawLabel(d,v,units=false){
  if(v==null)return '';
  const alias=d.words?.find(row=>row[0]===v)?.[d.en?2:1];
  if(alias)return alias;
  if(v==='全部'&&d.g<0)return d.en?'All':v;
  if(!d.study)return v;
  if(!d.en)return units&&Object.hasOwn(labelsZH,v)?labelsZH[v]:v;
  if(Object.hasOwn(labelsEN,v))return labelsEN[v];
  const item=String(v).match(/^(Q\d+)?([^\d]+)(\d+R?)?$/);
  return item&&Object.hasOwn(labelsEN,item[2])?labelsEN[item[2]]+(item[3]?' '+item[3]:''):v;
}
function questionLabel(d,i){
  const v=d.cols[i].label;
  if(d.words?.some(w=>w[0]===v&&w[d.en?2:1]))return rawLabel(d,v);
  const label=v.replace(/^Q\d+\s*/i,'')||v;
  return rawLabel(d,label);
}
function withLanguage(d,lang,typography){
  const en=lang==='en',dual=lang==='dual';
  let zh=d.title,english=d.titleEn||exampleTitles[d.example]||(d.study?journalPresets[d.preset][2]:d.sample?exampleTitles.survey:zh);
  return {...d,en,dual,typography,title:en?english:zh,subtitle:dual&&english!==zh?english:''};
}
function translatedFields(d,p){
  const word=v=>rawLabel(d,v),result=p.result;
  const data={...d,cols:d.cols.map(c=>({...c,label:p.qs.includes(c.i)?questionLabel(d,c.i):word(c.label)}))};
  const info={...p,groups:p.groups.map(g=>({...g,name:word(g.name)}))};
  if(result)info.result={...result,data:result.data.map(v=>({...v,name:word(v.name),from:word(v.from),to:word(v.to)})),layers:result.layers?.map(a=>a.map(word))};
  return [data,info];
}
const englishHelp={
 rain:'Dots show observations; dashed line marks the median.',box:'Boxes: Q1–Q3; whiskers within 1.5 IQR.',violin:'Equal peak densities with group medians.',ridge:'Densities scaled to equal peak height.',strip:'One dot per observation, vertically jittered.',hist:'Counts in equal-width bins.',density:'Gaussian kernel density.',ecdf:'Cumulative percentage at or below each value.',
 mean:'Group means relative to zero.',range:'Minimum to maximum, with median.',quart:'Interquartile range, with median.',lolly:'Group medians relative to zero.',count:'Valid observations by category.',donut:'Shares of valid responses.',stack:'Shares of valid responses.',scatter:'Each point represents one complete pair.',bin:'Counts per rectangular cell.',corr:'Pairwise Pearson correlations.',likert:'Centred at 3; right column: ratings of 4–5.',heat:'Percentage rating each item 4 or 5.',rank:'Ranked by share of ratings of 4–5.',bubble:'Circle area indicates the response share.',trend:'Stage means from complete cases.',flow:'Low: 0–1, mid: 2–4, high: 5–7 days per week.',
 forest:'Input estimates and intervals; no pooling.',coef:'Input coefficients and intervals; dashed line at zero.',event:'Input intervals by relative period.',sem:'Supplied path coefficients; no causal inference.',ipa:'Performance (x) vs importance (y); means dashed.',lorenz:'Cumulative population and outcome shares (%).',pareto:'Counts (left), cumulative percentage (right).',pca:'Standardised scores with scaled variable vectors.',cluster:'Average linkage; distance = 1 − r.',fit:'Linear fit with intercept, not a causal estimate.',slope:'First and last wave; thick line joins means.',scree:'Share of variance per principal component.'
};
function figureNotes(ids,d,p,lang,a){
  return (lang==='dual'?['zh','en']:[lang]).map(k=>manuscriptNotes(ids,withLanguage(d,k,a),p)).join('\n\n————————\n\n');
}
function englishHeading(d,id){
  const en={...d,en:true},field=j=>rawLabel(en,d.cols[j]?.label),major=d.study&&d.cols[d.g]?.h==='专业';
  const titles={
    orbit:field(d.g)+' composition',rings:'Highest-rated items',mirror:major&&d.cols[d.x]?.h==='AI小时/周'&&d.cols[d.y]?.h==='自习h/周'?'Weekly study hours by discipline':'Paired means by group',
    pict:d.freq&&d.stages.length?'Frequent use at '+field(d.stages.at(-1)).toLowerCase():d.ratings.length?'High ratings by group':field(d.g)+' composition',
    plume:'Rating profiles by item',fan:'Ratings by group',wheel:'Mean by group',spiral:d.freq?'Mean days per week':'Stage means',
    rain:major&&d.cols[d.x]?.h==='AI小时/周'?'Weekly AI use by discipline':'Distribution by group',flow:'Weekly use across waves',heat:'High ratings by group',likert:d.study?'Task ratings':'Response distributions',
    scores:'Component scores',circle:'Variable correlations',scree:'Explained variance',cluster:'Clustered correlations',violin:major&&d.cols[d.x]?.h==='自习h/周'?'Self-study by discipline':'Group distributions',
    hex:'Joint distribution',paircdf:'Cumulative distributions',change:'Paired change by group'
  };
  return titles[id]||byId(id).en;
}

// Data-journalism series. All marks are generated from the active data; no image assets.
const storyPalettes=[
 {name:'湖蓝杏橙',colors:['#15344C','#17649E','#58A3CE','#DF773B','#BBDDED','#F2F8FC']},
 {name:'松青鎏金',colors:['#163E42','#10716D','#56AB9A','#CB802E','#C3E3DB','#F2F8F6']},
 {name:'暮靛珊瑚',colors:['#252F52','#475DA1','#8D9DD2','#D45C55','#D6DEFA','#F7F8FD']}
];
const storyKinds=[
 ['orbit','涟漪气泡图','圆面积按有效分组人数缩放，标出构成比','categories','Ripple bubbles'],
 ['rings','同心环排行','同一起点、相同角度量程，按高分率排序','rate','Radial ranking'],
 ['mirror','镜像双柱图','同一批配对样本、共用零线与刻度，比较两列均值','mirrorPair','Mirror bars'],
 ['pict','象形比例图','十枚图标代表 100%，末枚按比例填充','categories','Pictogram'],
 ['plume','蒲公英分枝图','每枝一个题项，五个花粒面积表示各档占比','rate','Dandelion tree'],
 ['fan','双层旭日扇图','内层按组分区，外层分解首题五档频数','fanScore','Sunburst fan'],
 ['wheel','极坐标柱图','从相同内径向外比较各组的主指标均值','positiveGroup','Radial bars'],
 ['spiral','年轮轨迹图','沿时间顺序用花盘面积呈现各阶段均值','positiveStage','Rosette timeline']
];
const storyIds=new Set(storyKinds.map(k=>k[0]));
for(const id of storyIds){journalOnly.add(id);journalDraws.add(id)}
kinds.push(...storyKinds.map(([id,name,why,need,en])=>({id,name,why,need,en,family:'数据叙事'})));
Object.assign(requires,{mirrorPair:'2–8 组，X、Y 不同且非负，各组有有效配对；请使用相同单位',fanScore:'至少两组在首道 1–5 分题均有作答',positiveGroup:'2–8 组，各组主指标有效且非负',positiveStage:'2–4 个同单位阶段，完整配对记录的阶段值非负'});
Object.assign(intents,{story:['数据叙事','orbit rings mirror pict plume fan wheel spiral']});
const templates32=[
 {label:'校园画像',source:0,ids:['orbit','rings','mirror','pict'],pal:13,style:'story',zh:'大学生如何使用 AI 辅助学习？',en:'How students use AI for learning'},
 {label:'任务图谱',source:0,ids:['plume','fan','wheel','heat'],pal:14,style:'story',zh:'AI 学习任务与使用体验',en:'Study tasks and experience with AI'},
 {label:'学期轨迹',source:0,ids:['spiral','flow','paircdf','change'],pal:15,style:'story',zh:'一学期里，AI 使用频率如何变化？',en:'How weekly AI use changes over a semester'},
 ...journalPresets.map(([label,zh,en],source)=>({label,zh,en,source,pal:12,style:'journal',ids:[['rain','flow','likert','heat'],['scores','circle','scree','cluster'],['violin','hex','paircdf','change']][source]}))
];
function storyCase(table,i){
  const k=templates32[i];
  return {...paperCase(table,k.source),title:k.zh,titleEn:k.en,cover:i,...(i===0?{intent:'story'}:{})};
}
function canMirror(d){
  // Only compare like units when the bundled questionnaire tells us what they are.
  if(!d.study&&!d.sample)return true;
  const sets=d.study?[[9,10],[11,12],[13,14,15],seq(38).map(i=>i+16),seq(6).map(i=>i+54)]:[[1,2,3],[5,6,7,8,9,10]];
  return sets.some(set=>set.includes(d.x)&&set.includes(d.y));
}
function narrativeReady(d,p){
  const {groups,grouped,qs,longRows}=p;
  const both=r=>finite(num(r[d.x]))&&finite(num(r[d.y]));
  return {
    mirrorPair:grouped&&canMirror(d)&&d.x!==d.y&&p.pairs.every(([x,y])=>x>=0&&y>=0)&&groups.every(g=>g.rs.some(both)),
    positiveGroup:grouped&&p.allGroups&&p.vals[0]>=0,
    positiveStage:!!longRows.length&&longRows.every(r=>d.stages.every(j=>+r[j]>=0)),
    fanScore:grouped&&qs.length>0&&groups.filter(g=>g.rs.some(r=>finite(num(r[qs[0]])))).length>=2
  };
}
const pictNames={person:'人像',book:'书本',laptop:'电脑',lamp:'灯泡',pen:'铅笔',cap:'学位帽'};
// Each icon is drawn in the same 32 × 32 grid; all holes are real cut-outs.
const silhouettes={
 person:'<circle cx="16" cy="5.2" r="4.5"/><path d="M9 31V21.5H8a2 2 0 0 1-2-2v-4.7C6 12 8.5 11 11 11h10c2.5 0 5 1 5 3.8v4.7a2 2 0 0 1-2 2h-1V31h-6V20h-2v11Z"/>',
 book:'<path d="M1 5Q8 3 15 8V29Q8 24 1 26ZM31 5Q24 3 17 8V29Q24 24 31 26Z"/><path d="M3 2Q10 1 15 6L3 3ZM29 2Q22 1 17 6L29 3Z"/>',
 laptop:'<path fill-rule="evenodd" d="M6 4h20q3 0 3 3v15H3V7q0-3 3-3ZM6 7v12h20V7ZM0 24h12l1 1h6l1-1h12l-2 4H2Z"/>',
 lamp:'<path d="M11 23C10 17 5 17 5 11A11 11 0 0 1 27 11C27 17 22 17 21 23h-4v-8l5-5-1.5-1.5L16 13 11.5 8.5 10 10l5 5v8ZM11 25h10v2H11ZM12 29h8l-2 3h-4Z"/>',
 pen:'<path d="M1 31l2.5-10 8 8ZM5 19 21 3l8 8-16 16-3-3L24 10l-1.5-1.5-14 14ZM23 1q2-2 4 0l4 4q2 2 0 4Z"/>',
 cap:'<path d="M0 11 16 3l16 8-16 8ZM6 16l10 5 10-5v8q-10 7-20 0ZM29 14h2v9h-2Z"/>'
};
const tau=Math.PI*2,polar=(x,y,r,a)=>[x+r*Math.cos(a),y+r*Math.sin(a)],xy=v=>v.map(n).join(' ');
function arcLine(x,y,r,a,b,color,width,opacity=1){
  if(Math.abs(a-b)<1e-8)return '';
  return `<path d="M${xy(polar(x,y,r,a))}A${n(r)} ${n(r)} 0 ${Math.abs(b-a)>Math.PI?1:0} ${b>a?1:0} ${xy(polar(x,y,r,b))}" fill="none" stroke="${color}" stroke-width="${n(width)}" opacity="${opacity}"/>`;
}
function ratingSummary(rs,j){
  const counts=[0,0,0,0,0];
  for(const row of rs){let score=num(row[j]);if(finite(score))counts[score-1]++}
  let total=sum(counts),high=counts[3]+counts[4];
  return {counts,total,high,rate:total?high/total:null};
}
function pictRows(d,p,groups){
  const j=d.stages.at(-1),freq=!!p.flow;
  return groups.map(g=>{
    let total=g.rs.length,high=total;
    if(freq){let valid=g.rs.filter(r=>finite(num(r[j])));total=valid.length;high=valid.filter(r=>+r[j]>=5).length}
    else if(p.qs.length){({total,high}=ratingSummary(g.rs,p.qs[0]))}
    else total=sum(groups.map(g=>g.rs.length));
    return {name:g.name,total,high,rate:total?high/total:null};
  });
}
function mirroredRows(d,groups){
  return groups.map(g=>{
    const rows=g.rs.filter(r=>finite(num(r[d.x]))&&finite(num(r[d.y])));
    return {name:g.name,n:rows.length,means:[d.x,d.y].map(i=>mean(rows.map(r=>+r[i])))};
  });
}
function narrativePanel(id,d,p,t,i=0){
  const en=!!d.en,tr=(zh,eng)=>en?eng:zh,lab=v=>rawLabel(d,v),field=j=>lab(d.cols[j]?.label||''),question=j=>questionLabel(d,j);
  const {a,b,c,bg,mut,ink,grid}=t,groups=paperOrder(d,p),N=sum(groups.map(g=>g.rs.length)),scale=[c,mix(c,bg,.38),mix(ink,bg,.79),b,a];
  let s='';const put=v=>s+=v,txt=(x,y,v,z=16,col=ink,align='start',bold=false,fit=0,role='')=>put(markedText(x,y,v,z,col,align,bold,role,fit)),mid=(x,y,v,z,col,bold=false,fit=0,role='')=>txt(x,y,v,z,col,'middle',bold,fit,role),end=(x,y,v,z,col,bold=false,fit=0,role='')=>txt(x,y,v,z,col,'end',bold,fit,role);
  const stroke=(...args)=>put(line(...args)),circle=(...args)=>put(dot(...args)),block=(...args)=>put(rect(...args));
  const faded=(co,v)=>mix(bg,co,v),ramp=(j,k)=>mix(a,b,j/Math.max(1,k-1)),start=(tip,attrs='')=>put(`<g ${attrs}><title>${esc(tip)}</title>`),finish=()=>put('</g>');
  const top=(title,info)=>{
    let mark=panelMark(d,i,t.style),left=mark?44:0;
    if(mark){
      if(t.style==='story'){block(0,0,34,27,a,1,5);mid(17,13,mark,16,inkFor(a),true,28,'mark')}
      else txt(0,13,mark,21,a,'start',true,35,'mark');
    }
    txt(left,13,heading(d,id,title),21,ink,'start',true,600-left,'heading');
    txt(0,49,info,15.7,mut,'start',false,595,'label');
  };
  const scoreKey=()=>{mid(117,375,tr('评分','Rating'),15,mut);scale.forEach((col,k)=>{block(175+k*68,369,18,12,col,1,2);txt(200+k*68,375,k+1,15,mut)})};
  const items=()=>p.qs.map(j=>({label:question(j),...ratingSummary(d.rows,j)}));
  if(id==='orbit'){
    top(field(d.g)+tr('构成',' composition'),tr('按有效回答计算占比','Share of valid responses')+'    /    n = '+numberLabel(N));
    let list=groups.slice().sort((x,y)=>y.rs.length-x.rs.length),k=list.length,max=list[0].rs.length;
    const placement={2:[[208,223],[392,223]],3:[[300,220],[130,217],[470,217]],4:[[195,151],[410,151],[195,302],[410,302]],5:[[300,220],[145,135],[439,304],[450,136],[148,302]]};
    const coords=placement[k]||seq(k).map(j=>[86+(j%4)*143,139+Math.floor(j/4)*171]);
    list.forEach(({name,rs},j)=>{
      const r=(k>5?50:k===4?68:k===2?86:76)*Math.sqrt(rs.length/max),[x,y]=coords[j],color=[a,b,c,mix(a,b,.47),mix(c,bg,.14),a,b,c][j],key=`ripple-${i}-${j}`;
      const label=lab(name),share=percent(rs.length/N),inside=x===300&&r>57;
      start(`${label}: ${numberLabel(rs.length)} / ${numberLabel(N)}`,`data-frequency="${rs.length}"`);
      put(`<defs><radialGradient id="${key}"><stop stop-color="${color}" stop-opacity=".55"/><stop offset=".66" stop-color="${color}" stop-opacity=".15"/><stop offset="1" stop-color="${color}" stop-opacity=".025"/></radialGradient></defs>`);
      circle(x,y,r,`url(#${key})`);
      for(let m=1;m<=8;m++){
        let ang=j*2.94+m*1.577;
        put(arcLine(x,y,r*(.20+m*.10),ang,ang+tau*(m===8?.998:.60+(m%3)*.12),color,m===8?1.35:.9,.13+m*.051));
      }
      if(inside){mid(x,y-14,label,18,ink,true,108);mid(x,y+15,share,24,ink,true,112)}
      else if(k>5){mid(x,y+64,label+'  '+share,15.8,ink,true,135)}
      else{
        let left=x<300,anchor=left?0:600,side=left?1:-1,align=left?'start':'end',tx=anchor+side*53;
        stroke(tx,y,x-r*side,y,faded(color,.58),1);circle(x-r*side,y,2.5,color);
        let room=Math.min(102,Math.abs(anchor-x)-r-3);
        txt(anchor,y-12,label,16,mut,align,false,room);txt(anchor,y+12,share,19,ink,align,true,room);
      }
      finish();
    });
  }
  if(id==='rings'){
    const list=items().sort((u,v)=>v.rate-u.rate),k=list.length,cx=432,cy=225,thick=Math.min(27,107/k),sweep=290*Math.PI/180,angle=Math.PI* .805;
    top(tr('各题高分率排行','Highest-rated items'),tr('各题打 4–5 分的比例，按有效回答降序','Share of valid ratings of 4 or 5, in descending order'));
    list.forEach(({label,rate,high,total},j)=>{
      let r=151-j*thick,co=j===0?c:ramp(j-1,k-1),y=225+(j-(k-1)/2)*Math.min(43,300/k);
      start(`${label}: ${high} / ${total}`,`data-high="${high}" data-n="${total}"`);
      put(arcLine(cx,cy,r,angle,angle-sweep,faded(a,.1),thick*.74));
      put(arcLine(cx,cy,r,angle,angle-sweep*rate,co,thick*.74));
      if(rate>0)circle(...polar(cx,cy,r,angle-sweep*rate),Math.min(3.5,thick*.23),bg);
      block(0,y-8,5,16,co,1,2);txt(16,y,String(j+1).padStart(2,'0'),14.5,mut,'start',false,25);
      txt(50,y,label,16.2,ink,'start',false,135);end(250,y,percent(rate),17.5,j===0?mix(ink,c,.72):ink,true,61);
      if(j<k-1)stroke(0,y+Math.min(21,150/k),250,y+Math.min(21,150/k),grid,.8);
      finish();
    });
    mid(cx,cy-9,'4–5',22,a,true,65);mid(cx,cy+16,tr('评分','Rating'),14,mut,false,66);
  }
  if(id==='mirror'){
    let data=mirroredRows(d,groups),k=data.length,step=586/k,w=Math.min(77,step*.64),topMax=Math.max(...data.map(g=>g.means[0])),bottomMax=Math.max(...data.map(g=>g.means[1]));
    const unit=222/(topMax+bottomMax||1),zero=topMax+bottomMax?101+topMax*unit:212;
    const campus=d.study&&d.cols[d.x].h==='AI小时/周'&&d.cols[d.y].h==='自习h/周';
    top(campus?tr('各专业每周学习时长','Weekly study hours by discipline'):tr('分组配对均值','Paired means by group'),(campus&&!d.en&&!d.words?.length?'上：AI 使用时长    /    下：自习时长（小时/周）':tr('上：','Above: ')+field(d.x)+'     /     '+tr('下：','Below: ')+field(d.y))+'     ·     n = '+numberLabel(sum(data.map(g=>g.n))));
    stroke(7,zero,593,zero,mut,1.2);
    data.forEach(({name,means,n:count},j)=>{
      const x=7+(j+.5)*step,col=ramp(j,k);
      start(`${lab(name)}: n = ${count}`,`data-pairs="${count}"`);
      means.forEach((v,k)=>{
        const h=v*unit,dir=k?1:-1,base=zero+dir*3,co=k?faded(col,.41):col;
        if(h>0)block(x-w/2,k?base:base-h,w,h,co,1,Math.min(4,h*.2));
        mid(x,base+dir*(h+16),fmt(v),17,ink,true,step-6);
      });
      mid(x,370,lab(name),16.5,ink,false,step-5);finish();
    });
  }
  if(id==='pict'){
    const rows=pictRows(d,p,groups),k=rows.length,shape=silhouettes[d.typography?.pict]||silhouettes.person,step=Math.min(64,295/k),sz=Math.min(34,step*.73);
    const title=p.flow?(en?'Frequent use at '+field(d.stages.at(-1)).toLowerCase():field(d.stages.at(-1))+'高频使用占比'):p.qs.length?question(p.qs[0])+tr('高分占比',' · high ratings'):field(d.g)+tr('构成',' composition');
    top(title,(p.flow?tr('每周使用 5–7 天','5–7 days per week'):p.qs.length?tr('打 4–5 分','Ratings of 4 or 5'):tr('分组人数占比','Share of valid cases'))+'    /    '+tr('每枚图标代表 10 个百分点','One icon = 10 percentage points'));
    rows.forEach(({name,total,high,rate},j)=>{
      let y=219+(j-(k-1)/2)*step,co=ramp(j,k);
      start(`${lab(name)}: ${high} / ${total}`,`data-high="${high}" data-n="${total}"`);
      txt(0,y,lab(name),16.6,ink,'start',false,107);
      if(total)for(let m=0;m<10;m++){
        const f=clamp(10*rate-m,0,1),x=134+m*39,key=`symbol-${i}-${j}-${m}`;
        put(`<g transform="translate(${n(x-sz/2)} ${n(y-sz/2)}) scale(${sz/32})">`);
        if(f<1)put(`<g fill="${faded(a,.135)}">${shape}</g>`);
        if(f>0){
          if(f<1)put(`<clipPath id="${key}">${rect(0,32*(1-f),32,32*f,'#ffffff')}</clipPath>`);
          put(`<g fill="${co}"${f<1?` clip-path="url(#${key})"`:''}>${shape}</g>`);
        }
        put('</g>');
      }
      end(597,y,rate===null?'—':percent(rate),19,ink,true,79);finish();
    });
    stroke(114.5,368,504.5,368,grid,1.2);for(let j=0;j<=10;j++)stroke(114.5+j*39,368,114.5+j*39,363,mut,.9);
    for(let j=0;j<=2;j++)mid(114.5+j*195,383,j*50+'%',14.6,mut);
  }
  if(id==='plume'){
    top(tr('各题的评分分布','Rating profiles by item'),tr('每枝代表一道题，圆点面积反映题内占比','Each branch is one item. Dot area shows the response share.'));
    const list=items(),k=list.length;
    put(`<path d="M292 348 Q316 300 300 224 Q323 300 299 348Z" fill="${a}" opacity=".78"/>`);
    list.forEach(({label,total,counts},j)=>{
      const side=j%2?1:-1,pos=Math.floor(j/2),num=Math.ceil((k-j%2)/2),y=208+(pos-(num-1)/2)*Math.min(76,282/num),x=300+side*(92+Math.sin(Math.PI*(pos+.5)/num)*56);
      const cx=300,cy=228,dx=side*45;
      start(`${label} · n = ${total}`,`data-n="${total}"`);
      put(`<path d="M${cx} ${cy+4} C${cx+dx} ${cy-15} ${x-dx} ${y} ${x} ${y} C${x-dx} ${y} ${cx+dx} ${cy-22} ${cx} ${cy-5}Z" fill="${a}" opacity=".8"/>`);
      circle(x,y,3,a);
      counts.forEach((v,m)=>{
        let angle=(m-2)*.55,fx=x+side*42*Math.cos(angle),fy=y+28*Math.sin(angle);
        put(`<path d="M${xy([x,y])} Q${xy([x+side*22,y+7*Math.sin(angle)])} ${xy([fx,fy])}" fill="none" stroke="${scale[m]}" stroke-width="1.45"/>`);
        if(v)circle(fx,fy,11*Math.sqrt(v/total),scale[m]);
      });
      txt(side===1?600:0,y,label,16.5,ink,side===1?'end':'start',false,300-Math.abs(300-x)-56);
      finish();
    });
    scoreKey();
  }
  if(id==='fan'){
    const list=groups.map(g=>({name:lab(g.name),...ratingSummary(g.rs,p.qs[0])})).filter(g=>g.total>0),total=sum(list.map(g=>g.total));
    top(question(p.qs[0])+tr('的分组评分构成',' · ratings by group'),tr('内环为组别，外环为 1–5 分的回答人数','Groups inside, response counts by score outside')+'    /    n = '+numberLabel(total));
    let angle=Math.PI;
    list.forEach(({name,counts,total:num},j)=>{
      const next=angle+Math.PI*num/total,midAngle=(angle+next)/2,col=ramp(j,list.length),gap=Math.min(.009,(next-angle)*.05);
      start(`${name} · n = ${num}`,`data-frequency="${num}"`);
      put(arcLine(300,318,110,angle+gap,next-gap,col,92));
      let track=angle;
      counts.forEach((v,m)=>{if(v){const end=track+Math.PI*v/total,space=Math.min(.004,(end-track)*.045);put(arcLine(300,318,198,track+space,end-space,scale[m],80));track=end}});
      const [x,y]=polar(300,318,110,midAngle),space=(next-angle)*100;
      if(space>30)mid(x,y,j+1,17,inkFor(col),true,space-6);
      const slot=598/list.length,tx=1+slot*(j+.5);
      mid(tx,341,(j+1)+'  '+name,15.5,ink,false,slot-5);
      angle=next;finish();
    });
    scoreKey();
  }
  if(id==='wheel'){
    const means=groups.map(g=>mean(g.v)),k=groups.length,max=Math.max(...means)||1,step=tau/k;
    top((d.study&&d.cols[d.x]?.h==='AI小时/周'&&d.cols[d.g]?.h==='专业'?tr('各专业每周 AI 使用时长（小时）','Weekly AI use (hours) by discipline'):field(d.x)+tr('的分组均值',' · group means')),tr('以共同内圈为零点，柱长代表均值','Bar length from the inner ring encodes the mean'));
    const cx=177,cy=225;for(let j=1;j<=4;j++)put(`<circle cx="${cx}" cy="${cy}" r="${50+j*25}" stroke="${grid}" stroke-width="1" stroke-dasharray="3 3" fill="none"/>`);
    groups.forEach(({name,v},j)=>{
      const z=means[j],co=j===0?c:ramp(j-1,k-1),theta=-Math.PI/2+step*j,y=225+(j-(k-1)/2)*Math.min(49,287/k);
      start(`${lab(name)}: ${fmt(z)} · n = ${v.length}`);
      for(let m=0;m<4;m++){
        const h=Math.min(25,Math.max(0,100*z/max-25*m));
        if(h)put(arcLine(cx,cy,50+m*25+h/2,theta+step*.04,theta+step*.96,co,h,.72+.09*m));
      }
      put(arcLine(cx,cy,42,theta+.01,theta+step-.01,co,8));
      mid(...polar(cx,cy,165,theta+step/2),j+1,14,mut);block(367,y-11,22,22,co,1,4);mid(378,y,j+1,14,inkFor(co),true,20);
      txt(401,y,lab(name),16.4,ink,'start',false,115);end(596,y,fmt(z),18.5,ink,true,74);finish();
    });
    mid(cx,cy,tr('均值','Mean'),16,ink,true,65);
  }
  if(id==='spiral'){
    const stages=d.stages,k=stages.length,means=stages.map(j=>mean(p.longRows.map(r=>+r[j]))),max=Math.max(...means)||1;
    top(p.flow?tr('各阶段每周平均使用天数','Mean days of use per week'):tr('各阶段平均值','Mean at each stage'),tr('花盘面积表示均值，仅纳入完整配对','Area shows the mean among complete cases')+'    /    n = '+numberLabel(p.longRows.length));
    const pos=j=>[92+414*j/(k-1),221+42*Math.cos(Math.PI*1.25*j/(k-1)+.64)];
    for(let j=1;j<k;j++){
      const [x,y]=pos(j-1),[X,Y]=pos(j),mx=(x+X)/2;
      put(`<path d="M${xy([x,y])}C${xy([mx,y+62])} ${xy([mx,Y-62])} ${xy([X,Y])}" stroke="${b}" stroke-width="1.6" fill="none"/>`);
    }
    means.forEach((v,j)=>{
      const [x,y]=pos(j),r=(k===4?64:83)*Math.sqrt(v/max),color=j===k-1?c:ramp(k-1-j,k);
      start(`${field(stages[j])}: ${fmt(v)}`,`data-mean="${v}"`);
      circle(x,y,r,color,.07);
      let petals='';
      for(let m=0;m<110;m++){
        const ang=m*tau/110;
        petals+=`M${xy([x,y])}Q${xy(polar(x,y,r*.71,ang+1.03))} ${xy(polar(x,y,r,ang))}`;
      }
      put(`<path d="${petals}" fill="none" stroke="${color}" stroke-width=".9" opacity=".84"/>`);
      circle(x,y,Math.min(30,r*.67),bg,.93);
      mid(x,y,fmt(v),19,ink,true,70);mid(x,359,field(stages[j]),17,ink,true,144);finish();
    });
  }
  return s;
}
function narrativeNote(id,d,p){
  const tr=(zh,en)=>d.en?en:zh,groups=paperOrder(d,p);
  const separator=tr('；','; '),stop=tr('。','.');
  const counts=fn=>' '+groups.map(g=>rawLabel(d,g.name)+' n = '+numberLabel(fn(g))).join(separator)+stop;
  if(id==='orbit')return tr('圆面积表示各组人数，分母排除未填分组者。涟漪线条仅作装饰。','Disk areas show counts among valid group responses; the ripples are decorative.');
  if(id==='rings'||id==='plume')return (id==='rings'?tr('各题按有效回答中 4–5 分占比降序。每条轨道的完整角度均为 100%。','Items ranked by the share rating 4 or 5. Each complete track represents 100%.'):tr('由上到下每枝依次为 1–5 分，点面积为各档所占比例。','Dots on each branch run from 1 to 5 top to bottom. Area encodes response share.'))+' '+p.qs.map(j=>questionLabel(d,j)+' n = '+numberLabel(d.cols[j].valid)).join(separator)+stop;
  if(id==='mirror')return tr('各组只纳入两列均有效的记录。上、下柱均从零起，向下不表示负值。请核对两列单位。','Both columns must be observed. Both bars start at zero; downward bars are not negative. Check the units.')+' '+mirroredRows(d,groups).map(r=>rawLabel(d,r.name)+' n = '+numberLabel(r.n)).join(separator)+stop;
  if(id==='pict')return (p.flow?tr('末期每周使用 5–7 天者占该组末期有效回答的比例。','Share using 5–7 days per week among valid final-wave responses by group.'):p.qs.length?tr('首题打 4–5 分人数占该组有效回答的比例。','Share rating the first item 4 or 5 in each group.'):tr('各组占有效分组记录的比例。','Shares of valid grouped records.'))+tr(' 每枚为 10 个百分点，末枚按高度填充。',' Each icon represents 10 percentage points; partial fills use height.')+' '+pictRows(d,p,groups).map(r=>rawLabel(d,r.name)+' '+numberLabel(r.high)+'/'+numberLabel(r.total)).join(separator)+stop;
  if(id==='fan')return tr('扇区角度表示首道评分题和分组均有效的回答数。内圈分组、外圈为 1–5 分。','Angles show counts with valid group and first-item responses. The inner band shows groups and the outer band ratings 1 to 5.')+counts(g=>ratingSummary(g.rs,p.qs[0]).total);
  if(id==='wheel')return tr('各组有效主指标均值对应极坐标柱长而非面积，从共同内圈起算。','Bar length from a common inner radius, not area, shows the group mean.')+counts(g=>g.v.length);
  if(id==='spiral')return tr('按所选顺序从左到右排列，各阶段均值对应花盘面积。高度和花纹不表示数值。','Left to right in selected order. Rosette area encodes the mean; height and pattern have no numerical meaning.')+' '+d.stages.map(j=>rawLabel(d,d.cols[j].label)).join(' / ')+tr('，n = ',', n = ')+numberLabel(p.longRows.length)+stop;
}
function storyFigure(ids,d,p,pal,transparent){
  const t=paperTheme(pal,'story'),{bg,ink,mut,a,b,c,grid}=t;
  const wide=ids.length>1,rows=ids.length===4?2:1,w=wide?1344:672,top=d.subtitle?153:124,h=top+rows*438+39;
  let s=`<svg xmlns="http://www.w3.org/2000/svg" data-journal="1" data-story="1" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="Arial, Microsoft YaHei, sans-serif"><title>${esc(d.title)}</title>`;
  if(!transparent)s+=rect(0,0,w,h,bg);
  const tr=(zh,en)=>d.en?en:zh;
  const sample=journalSample(d),tag=sample?tr('模拟数据','Simulated data'):tr('导入数据','Imported data');
  s+=rect(36,30,5,49,a,1,2)+rect(36,83,5,7,c,1,2);
  s+=markedText(56,35,'SURVEYLENS    /    '+(p.result?'RESULTS':tr('问卷图解','SURVEY REPORT')),15,a,'start',true,'label',340);
  s+=markedText(56,73,d.title,36,ink,'start',true,'title',w-(wide?380:92));
  if(d.subtitle)s+=markedText(56,108,d.subtitle,18,mut,'start',false,'label',w-100);
  const total=(p.result?tr('条目','Items'):'N')+' = '+numberLabel(d.rows.length);
  if(wide){
    s+=markedText(w-36,40,tag,16,mut,'end',false,'label',250)+markedText(w-36,76,total,28,a,'end',true,'value',250);
  }else s+=markedText(w-36,35,tag+'   /   '+total,15,mut,'end',false,'label',244);
  s+=line(36,top-18,w-36,top-18,grid,1.35);
  if(wide)s+=line(672,top+6,672,h-66,grid);
  if(rows===2)s+=line(36,top+421,w-36,top+421,grid);
  ids.forEach((id,i)=>{
    const content=journalDraws.has(id)?journalPanel(id,d,p,t,i):chart(id,d,p,t,i);
    s+=`<g id="panel-${'ABCD'[i]}-${id}" transform="translate(${36+i%2*672} ${top+8+Math.floor(i/2)*438})">${content}</g>`;
  });
  s+=line(36,h-53,w-36,h-53,grid,1.2);
  const foot=sample?tr('模拟数据，仅用于图形展示。','Simulated data for illustration only.'):tr('各图按所选字段统计，详见图注。','See caption for fields and denominators.');
  s+=markedText(36,h-26,foot,15,mut,'start',false,'label',w-204);
  [a,b,c].forEach((co,j)=>s+=rect(w-137+j*36,h-30,30,8,co,1,1));
  return s+'</svg>';
}
// Portrait feature: the first panel is enlarged, not re-sampled. Exporting a
// single panel removes only its placement transform and keeps the same marks.
templates32.push({label:'竖版特写',source:0,ids:['rings','mirror','pict'],pal:13,style:'story',zh:'大学生如何使用 AI 辅助学习？',en:'How students use AI for learning'});
function posterFigure(ids,d,p,pal,style,transparent){
  const t=paperTheme(pal,style),{ink,mut,bg,a,b,c,grid}=t;
  const w=1344,h=1792,tr=(zh,en)=>d.en?en:zh,sim=journalSample(d);
  let svg=`<svg xmlns="http://www.w3.org/2000/svg" data-journal="1" data-poster="1" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="Arial, Microsoft YaHei, sans-serif"><title>${esc(d.title)}</title>`;
  if(!transparent)svg+=rect(0,0,w,h,bg);
  svg+=rect(0,0,w,86,a)+rect(0,86,w*.78,6,b)+rect(w*.78,86,w*.22,6,c);
  svg+=markedText(48,43,'SURVEYLENS   /   '+tr('问卷图解','SURVEY REPORT'),24,inkFor(a),'start',true,'label',625);
  svg+=markedText(w-48,43,(sim?tr('模拟数据','Simulated data'):tr('导入数据','Imported data'))+'    ·    N = '+numberLabel(d.rows.length),24,inkFor(a),'end',false,'label',560);
  svg+=markedText(48,d.subtitle?164:192,d.title,62,ink,'start',true,'title',w-96);
  if(d.subtitle)svg+=markedText(49,232,d.subtitle,30,mut,'start',false,'label',w-96);
  svg+=line(48,288,w-48,288,grid,2)+line(48,1180,w-48,1180,grid,2)+line(672,1222,672,1622,grid,1.5);
  const places=['translate(48 331) scale(2.08)','translate(48 1227)','translate(696 1227)'];
  ids.forEach((id,i)=>{
    const panel=journalDraws.has(id)?journalPanel(id,d,p,t,i):chart(id,d,p,t,i);
    svg+=`<g id="panel-${'ABC'[i]}-${id}" transform="${places[i]}">${panel}</g>`;
  });
  svg+=line(48,1668,w-48,1668,grid,2);
  const note=tr('各面板按所选字段剔除缺失值，分母详见图注。','Valid responses vary by panel. See caption for denominators.');
  svg+=markedText(48,1710,note,20,mut,'start',false,'label',1110);
  svg+=markedText(48,1750,sim?tr('模拟调查，仅用于图形展示。','Simulated survey for illustration only.'):tr('描述性结果不代表因果关系。','Descriptive results do not imply causation.'),20,mut,'start',false,'label',1110);
  [a,b,c].forEach((co,j)=>svg+=rect(1175+j*42,1723,34,12,co));
  return svg+'</svg>';
}
