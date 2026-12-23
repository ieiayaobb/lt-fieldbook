'use strict';
(()=>{
 const storageKey='lt-fieldbook:1';
 const $=s=>document.querySelector(s),main=$('#main');
 const prep=[
 ['试验范围','本次先跑哪几组？A 为未引入，B 为固定 TTL，C 为可选的动态 TTL。','记录预试或正式、试验目标、版本与开关差异'],
 ['应用资源','分别记录 LT 和生产的就绪 Pod、单 Pod CPU 与内存请求及限制、伸缩方式、节点和版本。','注明可用档位、共享资源和限制'],
 ['数据库与缓存','数据库规格、数据规模、读副本、连接池、网络差异。缓存位置、分片、容量、键、TTL、失效与降级。','仅填写已批准的脱敏配置'],
 ['流量口径','服务、接口和副本是否同窗？事务与请求如何对应？分别列出两接口、背景负载和阶段目标。','区分全部流量与仅目标接口'],
 ['压测数据','数据来源、快照与种子、账户池、热点与重复率、每批条目数、单账户权益分布和变更频率。','区分测量和假设，不填真实标识'],
 ['配对与重复','记录试验档位、预热和稳态时长、独立轮次、组序、重置方法、是否留出一档检验。','同一轨迹、同一快照，组间恢复'],
 ['效果目标与容差','回源和实际读量的预期变化、延迟与失败上限、负载差异、基线误差和留出预测的容许范围。','在正式试验前约定，未批准填待确认'],
 ['权限与回退','核验权威版本、错误允许和拒绝、撤权完成时限；记录批准范围、回退触发条件和责任角色。','不填人员姓名、权限明细或凭证'],
 ['采集可行性','能否按接口采集入口、实际回源请求和 DB 读操作？能否取得批量分布、重建读量和核验样本数？','记录缺项、原因和补测计划']];
 const review=[['边界与批准','试验对象、授权、合规和数据保留期'],['性能','尾延迟、超时、错误、回源与预测偏差'],['权益正确性','误允、误拒、陈旧、撤权时限和失败处置'],['后端容量','每万请求 DB 读数、峰值、额外重建读和余量'],['缓存资源','容量、最大对象、淘汰与热点、复制和网络'],['费用与实施','同周期账单、固定成本、改造与持续运维工时'],['回退与演练','触发、执行角色、恢复时限及演练证据'],['决议与例外','暂缓、调整、回退或试点申请，记录理由与例外期限'],['管理效果','使用者反馈、复核耗时、分歧和改进']];
 const reviewKeys=['事前阈值及批准依据','结果及证据编号','判定与责任角色','行动与复核日期'];
 const names=['开测前确认',...TABLES.map(t=>t.name),'验收与复盘','汇总与导出'];
 const lead=['先记录本次压测的边界。暂缺信息可以留空，或写「待确认」。','每个运行编号一条配置。组别、规模、版本或独立轮次改变时，换一个编号。','每个窗口、每个接口各记一条。把计划发出、实际发出、服务到达与完成分开。','分别记录入口、业务回源和实际读操作。批量请求只命中一部分，仍须回源。','同一组每个窗口只记一次。共享集群指标不要按接口重复填报。','按可比较的权威版本核验。没有核验样本或撤权事件，不等于验证通过。','记录事前标准、证据和决议。没有证据的项目不能默认通过。','只统计已经保存的接口窗口。导出备份可保留未完成的草稿，也能在其他设备恢复。'];
 const groups=[['试验边界','基础设施','流量与配对','验收准备'],['运行标识','版本与实现','负载与重复','统计范围'],['配对窗口','发压端计数','请求分布与异常'],['配对窗口','请求与回源','时延与错误','缓存与其他'],['配对窗口','应用与数据库','缓存与额外开销'],['配对窗口','权威对照','撤权与失效']];
 const layouts=[[],['run_id arm_code stage scale arm setting rep_id actual_order','strategy ttl_policy capacity version','trace_id snapshot_id matching background','scope measure truth extra'],['pair_id run_id start_time window_s route phase load_phase','target_req sent_req completed dropped','distinct_id top1pct_req repeat_5m workset_mib generator_cpu notes'],['pair_id run_id start_time window_s route phase load_phase','req item_sum item_p95 origin_req db_reads','mean_ms p95_ms p99_ms errors timeouts retries','lookup full_hit partial_hit bypass cache_fail ttl_s ttl_after_s notes'],['pair_id run_id start_time window_s scope','pod_avg app_cpu app_mem_gib db_cpu_pct db_io background_db','cache_peak_gib key_count max_value_b evictions network_gib alerts notes'],['pair_id run_id start_time window_s route','checked false_allow false_deny stale','revoke_n late_revoke unverified visible_p99_ms visible_max_ms visibility_n invalidations inv_fail cutoff notes']];
 const ids=['pair_id','run_id','start_time','window_s','route','phase','load_phase'];
 const blank=()=>({version:1,prep:[],review:[],rows:TABLES.map(()=>[]),drafts:TABLES.map(()=>({})),edit:TABLES.map(()=>-1)});
 let db=blank(),page=0,notice,stale=false,raw=null,storageFailure=false;
 const empty=row=>!Object.values(row).some(x=>String(x).trim());
 const key=(row,i)=>JSON.stringify((i===0?['run_id']:i===3?['run_id','pair_id']:['run_id','pair_id','route']).map(k=>String(row[k]??'').trim()));
 function el(tag,text,cls){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e}
 function div(cls,...children){const e=el('div',null,cls);e.append(...children);return e}
 function button(text,fn,cls){const b=el('button',text,cls);b.type='button';b.onclick=fn;return b}
 const pill=t=>el('span',t,'badge');const pad=n=>String(n).padStart(2,'0');
 function info(t){const e=$('#toast');clearTimeout(notice);e.textContent=t;e.hidden=false;notice=setTimeout(()=>e.hidden=true,4200)}
 function warn(msg){$('#warn').hidden=!msg;$('#warn').textContent=msg}
 function error(msg){const e=$('#errors');if(e){e.textContent=msg;if(msg)e.scrollIntoView({block:'nearest'})}else info(msg)}
 function normalize(t,row,draft=false){
  if(!row||Array.isArray(row)||typeof row!=='object')throw Error('备份中存在无效记录');
  const p={};for(const k of Object.keys(row)){
   if(!t.fields.some(f=>f[0]===k)||!['number','string'].includes(typeof row[k])||String(row[k]).length>2000)throw Error('未知或过长字段：'+k.slice(0,55));
   p[k]=String(row[k]);
  }
  if(!draft){const issues=LT.check(t,p);if(issues.length)throw Error(issues.join('；'));if(!LT.has(p,'run_id'))throw Error('请填写运行编号 run_id')}
  return p;
 }
 function load(data){
  if(!data||data.version!==1||![data.prep,data.review,data.rows,data.drafts,data.edit].every(Array.isArray)||data.rows.length!==5)throw Error('请选择本应用导出的 JSON 备份');
  const result=blank();
  for(const [k,max] of [['prep',9],['review',36]]){
   if(data[k].length>max)throw Error('表单长度异常');
   result[k]=data[k].map(x=>{if(x==null)return '';if(typeof x!=='string'||x.length>2000)throw Error('备份文本格式错误');return x});
  }
  TABLES.forEach((t,i)=>{
   if(!Array.isArray(data.rows[i]))throw Error('无效的备份格式');
   result.rows[i]=data.rows[i].map(r=>normalize(t,r));
   result.drafts[i]=normalize(t,data.drafts[i]||{},true);
   if(Number.isInteger(data.edit[i])&&data.edit[i]>=0&&data.edit[i]<result.rows[i].length)result.edit[i]=data.edit[i];
  });return result;
 }
 try{raw=localStorage.getItem(storageKey);if(raw)db=load(JSON.parse(raw));$('#state').textContent=raw?'已恢复本机记录':'仅本机保存'}catch{stale=true;warn('未能读取本机记录。当前仅在内存填写，旧记录不会被覆盖；请及时导出 JSON。')}
 function persist(){
  if(stale){$('#state').textContent='仅内存';return false}
  try{
   if(localStorage.getItem(storageKey)!==raw){stale=true;warn('另一标签页已修改本机记录。此页停止写入，请导出备份后刷新。');$('#state').textContent='已暂停保存';return false}
   const payload=JSON.stringify(db);localStorage.setItem(storageKey,payload);raw=payload;$('#state').textContent='已存本机';storageFailure=false;warn('');return true;
  }catch{storageFailure=true;$('#state').textContent='未写入本机';warn('浏览器存储受限或空间不足，当前改动仅在内存中。请立即导出 JSON 备份。');return false}
 }
 function count(arr){return arr.filter(v=>v?.trim()).length}
 const total=()=>db.rows.reduce((n,rs)=>n+rs.length,0);
 function updateCounts(){
  $('#count').textContent=total()+' 条记录';const values=[count(db.prep)+'/9',...db.rows.map(rs=>rs.length+' 条'),count(db.review)+'/36','↗'];
  document.querySelectorAll('[data-step] small').forEach((e,i)=>{e.textContent=values[i];if(i>0&&i<6&&!empty(db.drafts[i-1]))e.textContent+=' · 草稿'});
 }
 function save(){updateCounts();persist()}
 function makeText(arr,i,label,desc,placeholder,tag){
  const box=div('field'),a=el('textarea'),l=el('label',label);a.name=a.id=tag+i;a.rows=2;a.maxLength=2000;a.value=arr[i]||'';a.placeholder=placeholder;a.autocomplete='off';a.spellcheck=false;l.htmlFor=a.id;
  if(desc)l.append(el('span',desc,'help'));a.oninput=()=>{arr[i]=a.value;save()};box.append(l,a);return box;
 }
 function checklist(){
  if(page===0){
   for(const [j,indexes] of [[0,[0]],[1,[1,2]],[2,[3,4,5]],[3,[6,7,8]]]){
    const block=div('panel'),grid=div('grid');block.append(div('bar',el('h2',groups[0][j]),el('span',j===0?'01':pad(indexes[0]+1)+' – '+pad(indexes.at(-1)+1),'mono')));
    for(const i of indexes){const box=makeText(db.prep,i,...prep[i],'prep');if(indexes.length===1||indexes.length===3&&i===indexes[2])box.classList.add('wide');grid.append(box)}
    block.append(grid);main.append(block);
   }
  }else review.forEach(([title,desc],i)=>{
   const grid=div('grid');reviewKeys.forEach((k,j)=>grid.append(makeText(db.review,i*4+j,k,'','待确认','review')));
   main.append(div('panel',el('h2',pad(i+1)+'  '+title),el('p',desc),grid));
  });
 }
 function download(name,text,type='text/csv;charset=utf-8'){
  const a=el('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 }
 function csvFile(name,arr){download('LT-'+name+'.csv','\ufeff'+LT.csv(arr))}
 function saveJson(){download('LT-Fieldbook-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json',JSON.stringify(db,null,2),'application/json');info('已请求导出 JSON，含当前草稿。请妥善保存文件。')}
 function outTable(i,headerOnly=false){const cols=TABLES[i].fields.map(f=>f[0]);csvFile(TABLES[i].name+(headerOnly?'-空表':''),[cols,...(headerOnly?[]:db.rows[i].map(r=>cols.map(k=>r[k])))])}
 function filePick(ext,work){const pick=$('#pick');pick.accept=ext;pick.value='';const at=page;pick.onchange=async()=>{try{const f=pick.files[0];if(!f)return;if(f.size>10485760)throw Error('文件超过 10 MB，请分批导入。');const text=await f.text();if(page!==at)throw Error('已切换页面，请重新选择文件');work(text)}catch(e){error(e.message)}};pick.click()}
 function appendRows(i,rows){
  const seen=new Set(db.rows[i].map(r=>key(r,i)));
  for(const r of rows){const id=key(r,i);if(i>0&&(!LT.has(r,'pair_id')||i!==3&&!LT.has(r,'route')))throw Error('数据行需提供 pair_id；分接口表还需 route');if(seen.has(id))throw Error('有重复的运行编号、配对窗口或接口，请核对后再导入。未写入本批。');seen.add(id)}
  if(!confirm(`向「${TABLES[i].name}」追加 ${rows.length} 条记录？请确认文件已脱敏。`))return;
  const prev=db.rows[i];db.rows[i]=prev.concat(rows);if(!persist()){db.rows[i]=prev;throw Error('未写入本批，请先导出备份或拆小文件。')}
  draw();info(`已追加 ${rows.length} 条记录`);
 }
 function rowInput(i,f){
  const [k,title,desc,core]=f, t=TABLES[i],r=db.drafts[i];
  const multi=['notes','extra','ttl_policy','capacity','measure','matching','truth','version','scope','background'].includes(k);const opts=LT.options[k];
  const a=el(multi?'textarea':'input');a.name=k;a.id='f-'+k;a.autocomplete='off';a.spellcheck=false;a.maxLength=2000;a.value=r[k]??'';
  const l=el('label',title+(core?'':' · 补充'));l.htmlFor=a.id;l.append(el('code',k));
  const box=div('field'+(k==='notes'||k==='extra'?' wide':''),l,a);
  if(LT.nums.has(k))a.inputMode=LT.decimal.has(k)?'decimal':'numeric';
  a.placeholder=({run_id:'同一轮各组使用不同编号',pair_id:'同一对照窗口共用编号',window_s:'建议 300',start_time:'YYYY-MM-DDTHH:mm:ss+08:00',cutoff:'含时区的时间',req:'含失败，不重复计算内部重试',origin_req:'按触发回源的外部请求去重',db_reads:'含读重试，后台读取另计'})[k]|| (opts?opts.join(' / '):LT.nums.has(k)?'未测留空':'输入脱敏信息');
  const choices=opts||(k==='run_id'&&i>0?[...new Set(db.rows[0].map(row=>row.run_id))]:null);
  if(choices?.length){const dl=el('datalist');dl.id='opt-'+k;a.setAttribute('list',dl.id);choices.forEach(s=>{const o=el('option');o.value=s;dl.append(o)});box.append(dl)}
  const more=el('details');more.append(el('summary','统计口径'),el('p',desc));box.append(more);
  a.oninput=()=>{r[k]=a.value;error('');save()};return box;
 }
 function getRowId(i,row){return [row.run_id,row.pair_id,row.route,i===0?row.arm_code:row.start_time].filter(Boolean).join('  /  ')}
 function recordPage(i){
  const t=TABLES[i],r=db.drafts[i],at=db.edit[i],list=db.rows[i];const issues=el('div');issues.id='errors';issues.role='alert';
  const pick=button('批量导入 CSV',()=>filePick('.csv',text=>appendRows(i,LT.readCsv(text,t))));
  const jump=button(`已保存 ${list.length} 条 ↓`,()=>$('#entries').scrollIntoView({block:'start'}));
  main.append(div('bar',div('controls',pick,button('下载空表',()=>outTable(i,true))),jump));
  main.append(div('small',el('p','本页 '+t.fields.length+' 个字段 · 只填适用项，未测留空。未引入缓存时不填命中率、查缓存和缓存资源。')));
  const copyFrom=el('select');copyFrom.className='browse';copyFrom.setAttribute('aria-label','复用配对窗口');
  if(i>0){const src=[];for(const other of db.rows.slice(1))for(const row of other.slice(-20))src.push(row);
   if(src.length){copyFrom.append(el('option','从已有记录带入窗口信息…'));src.reverse().forEach(row=>{const op=el('option',getRowId(i,row));copyFrom.append(op)});
    copyFrom.onchange=()=>{const imported=src[copyFrom.selectedIndex-1];if(!imported)return;for(const k of ids)if(t.fields.some(f=>f[0]===k)&&LT.has(imported,k))r[k]=imported[k];save();draw();info('仅带入窗口信息，请确认运行编号和时间。')};main.append(div('panel',copyFrom));
   }
  }
  if(at>=0)main.append(div('hint',el('strong','正在编辑：'+getRowId(i,list[at]))));
  layouts[page].forEach((keys,n)=>{const grid=div('grid');for(const k of keys.split(' '))grid.append(rowInput(i,t.fields.find(f=>f[0]===k)));main.append(div('panel',el('h2',groups[page][n]),grid))});
  function reset(){db.drafts[i]={};db.edit[i]=-1;save();draw()}
  const commit=button(at<0?'保存这条记录':'保存修改',()=>{
   try{
    const row=normalize(t,Object.fromEntries(Object.entries(r).map(([k,v])=>[k,v.trim()])));
    if(i>0&&!LT.has(row,'pair_id'))throw Error('请填写配对窗口编号 pair_id');if(i>0&&i!==3&&!LT.has(row,'route'))throw Error('请选填脱敏接口代号 route');
    if(list.some((item,j)=>j!==at&&key(row,i)===key(item,i)))throw Error('该编号组合已存在，请编辑原记录或使用新的配对编号。');
    if(at<0)list.push(row);else list[at]=row;db.drafts[i]={};db.edit[i]=-1;
    if(!persist()){if(at<0)list.pop();else {list[at]=originalRow}db.drafts[i]=r;db.edit[i]=at;return}
    draw();$('#entries').scrollIntoView({block:'start'});info('已存入本机 · '+t.name+' '+list.length+' 条');
   }catch(e){error(e.message)}
  },'primary');const originalRow=list[at];commit.id='saveRow';
  main.append(issues,div('bar recordButtons',el('span','草稿自动保留，保存记录后才纳入汇总。','small'),div('controls',button(at>=0?'取消编辑':'清空草稿',()=>{if(empty(r)||confirm('放弃当前页草稿？已保存的记录不会删除。'))reset()}),commit)));
  const panel=div('panel'),container=div('');panel.id='entries';panel.append(div('bar',el('h2','本机记录 · '+list.length),button('导出本表 CSV',()=>outTable(i))),container);main.append(panel);
  let end=list.length;function records(){container.replaceChildren();if(!list.length){container.append(el('p','暂无记录。可手工录入，也可导入本表 CSV。'));return}
   for(let j=end-1;j>=Math.max(0,end-10);j--){const row=list[j];
    const edit=button('编辑',()=>{if(!empty(r)&&!confirm('替换当前未保存的草稿？'))return;db.drafts[i]={...row};db.edit[i]=j;save();go(page)});
    const remove=button('删除',()=>{if(!confirm('仅删除本机这一条记录？此操作不可撤销。'))return;list.splice(j,1);if(at===j){db.drafts[i]={};db.edit[i]=-1}else if(at>j)db.edit[i]--;save();draw();$('#entries').scrollIntoView() },'danger');container.append(div('row',el('span',getRowId(i,row)),div('controls',edit,remove)));
   }
   const ctl=div('controls');if(end>10)ctl.append(button('更早记录',()=>{end-=10;records()}));if(end<list.length)ctl.append(button('较新记录',()=>{end+=10;records()}));container.append(ctl);
  }records();
 }
 function overview(){
  const errors=div('');errors.id='errors';errors.role='alert';main.append(errors);
  const pending=db.drafts.filter(x=>!empty(x)).length;
  if(pending)main.append(div('hint',el('span',`有 ${pending} 个页面存在未保存为记录的草稿。草稿保存在备份中，但不计入汇总。`)));
  const sums=LT.summary(db.rows[2]);
  const sumsPane=div('panel',el('h2','分接口汇总'),el('p','按运行编号、接口、运行阶段和流量阶段分组。先汇总计数再计算每万请求强度，缺项或分母为零时显示 —。'));
  if(sums.length){const tb=el('table'),thead=el('thead'),tr=el('tr');for(const s of ['运行编号','接口','阶段','流量','窗口','入口请求','每万回源','每万 DB 读','覆盖率 %','完整命中 %','失败 %'])tr.append(el('th',s));thead.append(tr);tb.append(thead);const b=el('tbody');
   for(const row of sums.slice(0,100)){const line=el('tr');for(const k of ['run_id','route','phase','load_phase','windows','req','origin_per_10k','db_per_10k','coverage_pct','full_hit_pct','error_pct'])line.append(el('td',row[k]===''?'—':row[k]));b.append(line)}tb.append(b);sumsPane.append(div('table',tb),el('p','完整命中以查缓存请求为分母。预览最多 100 组，导出含全部分组。'),button('导出汇总 CSV',()=>csvFile('汇总',[Object.keys(sums[0]),...sums.map(s=>Object.values(s))]),'primary'));
  }else sumsPane.append(el('p','请先在「接口窗口」保存记录，或导入接口 CSV。'));
  main.append(sumsPane);
  const files=div('panel',el('h2','本机数据与交接'),el('p','JSON 可恢复全部表单和草稿。由多人收集时，请分别导出各表 CSV，再到对应页面批量追加。不同填报人请使用不同的运行编号。'));
  files.append(div('controls',button('导出完整 JSON',saveJson,'primary'),button('从 JSON 恢复',()=>filePick('.json',text=>{const data=load(JSON.parse(text));if(!confirm('恢复备份会覆盖本机现有记录与草稿，确认已经备份？'))return;const prev=db;db=data;if(!persist()){db=prev;throw Error('恢复失败，原记录未变更。')}draw();info('备份已恢复')}))));
  files.append(el('div',null,'keyline'));
  TABLES.forEach((t,i)=>files.append(div('row',el('span',t.name+' · '+db.rows[i].length+' 条'),button('导出 CSV',()=>outTable(i)))));
  files.append(div('row',el('span','开测前确认'),button('导出 CSV',()=>csvFile('开测确认',[['项目','要求','记录'],...prep.map(([k,t],i)=>[k,t,db.prep[i]])]))),div('row',el('span','验收与复盘'),button('导出 CSV',()=>csvFile('验收复盘',[['检查项','要求',...reviewKeys],...review.map(([k,t],i)=>[k,t,...reviewKeys.map((_,j)=>db.review[i*4+j])])]))));
  main.append(files,div('panel',el('h2','字段字典'),el('p','查看所有采集项、字段名、数据单位及填报口径。'),button('下载字段字典 CSV',()=>csvFile('字段字典',[['工作表','字段名','中文名称','统计口径','必要性'],...TABLES.flatMap(t=>t.fields.map(([k,l,d,c])=>[t.name,k,l,d,c?'适用时核心':'补充']))]))));
  main.append(div('panel',el('h2','本地数据管理'),el('p','备份文件和浏览器存储均未加密。请在可信设备使用，不要输入内部地址、原始身份标识或密钥。'),button('删除本机全部记录与草稿',()=>{if(!confirm('删除本浏览器中本应用的所有记录和草稿？已导出的文件不会被删除。'))return;if(stale||storageFailure)return error('请先备份并刷新页面。');if(localStorage.getItem(storageKey)!==raw)return error('其他标签已修改数据，请刷新后再试');localStorage.removeItem(storageKey);db=blank();raw=null;$('#state').textContent='仅本机保存';go(0)},'danger')));
 }
 function draw(){
  const n=$('#nav');n.replaceChildren();names.forEach((name,i)=>{const b=button('',()=>go(i));b.dataset.step=i;b.append(el('span',pad(i+1),'mono'),el('span',name),el('small'));if(page===i)b.setAttribute('aria-current','step');n.append(b)});updateCounts();
  main.replaceChildren(el('div',`LT  /  ${pad(page+1)} OF 08`,'kicker'),el('h1',names[page]),el('p',lead[page],'lede'),el('p','仅本机保存 · 请定期导出 JSON，勿填敏感信息。','local'));
  if(page===0||page===6)checklist();else if(page===7)overview();else recordPage(page-1);
  const bar=div('actions');if(page>0)bar.append(button('← 上一步',()=>go(page-1)));else bar.append(el('span','无需一次填完，可随时切换分组。','small'));if(page<7)bar.append(button('下一步：'+names[page+1]+' →',()=>go(page+1),'primary'));main.append(bar);
 }
 function go(i){page=i;draw();const active=$('[aria-current=step]');if(active)$('#nav').scrollLeft=Math.max(0,active.offsetLeft-32);window.scrollTo(0,0)}
 $('#backup').onclick=saveJson;
 window.addEventListener('storage',e=>{if(e.key===storageKey||e.key===null){stale=true;$('#state').textContent='已暂停保存';warn('另一标签页已变更记录。此页停止写入，请导出备份后刷新。')}});
 draw();
})();
