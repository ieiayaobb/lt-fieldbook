'use strict';
const LT=(()=>{
 const nums=new Set(('window_s target_req sent_req completed dropped distinct_id top1pct_req repeat_5m workset_mib generator_cpu req item_sum item_p95 lookup full_hit partial_hit origin_req db_reads mean_ms p95_ms p99_ms errors timeouts bypass cache_fail retries ttl_s ttl_after_s pod_avg app_cpu app_mem_gib db_cpu_pct cache_peak_gib key_count max_value_b evictions db_io background_db network_gib alerts checked false_allow false_deny stale revoke_n late_revoke unverified visible_p99_ms visible_max_ms visibility_n invalidations inv_fail').split(' '));
 const decimal=new Set('repeat_5m workset_mib generator_cpu item_p95 mean_ms p95_ms p99_ms ttl_s ttl_after_s pod_avg app_cpu app_mem_gib db_cpu_pct cache_peak_gib network_gib visible_p99_ms visible_max_ms'.split(' '));
 const options={arm_code:['A','B','C'],arm:['未引入','试验'],setting:['隔离回放','影子','灰度','生产'],strategy:['未引入','粗粒度','中粒度','细粒度','混合'],stage:['预试验','正式','留出'],route:['请求1','请求2'],phase:['冷启动','预热','稳态'],load_phase:['常态','上升','峰值','恢复']};
 const has=(r,k)=>r[k]!=null && String(r[k]).trim()!=='';
 function check(t,r){
  const bad=[];
  for(const [k,title] of t.fields){
   if(!has(r,k)) continue;
   const s=String(r[k]).trim();
   if(s.length>2000)bad.push(title+'超过 2000 字');
   if(nums.has(k)&&(!/^\d+(?:\.\d+)?$/.test(s)|| +s>Number.MAX_SAFE_INTEGER||(!decimal.has(k)&&!Number.isSafeInteger(+s))))bad.push(title+'请填非负'+(decimal.has(k)?'数':'整数'));
   if(['db_cpu_pct','generator_cpu'].includes(k)&&+s>100)bad.push(title+'不能超过 100');
   if(k==='repeat_5m'&& +s>1)bad.push('重复率请填 0 到 1 之间的小数');
   if(k==='window_s'&& +s<=0)bad.push('窗口秒数应大于 0');
   if(['start_time','cutoff'].includes(k)&&(!/(Z|[+-]\d\d:?\d\d)$/i.test(s)||!Number.isFinite(Date.parse(s))))bad.push(title+'需含时区，例如 2026-01-01T09:00:00+08:00');
  }
  function limit(a,b){if(has(r,a)&&has(r,b)&&+r[a]>+r[b])bad.push(`${a} 不能大于 ${b}`)}
  for(const k of ['lookup','origin_req','full_hit','partial_hit','errors','timeouts','bypass','distinct_id']) limit(k,'req');
  for(const k of ['full_hit','partial_hit'])limit(k,'lookup');
  for(const k of ['false_allow','false_deny','stale'])limit(k,'checked');
  for(const k of ['late_revoke','unverified','visibility_n'])limit(k,'revoke_n');
  limit('inv_fail','invalidations');limit('p95_ms','p99_ms');limit('visible_p99_ms','visible_max_ms');
  for(const [a,b,c] of [['full_hit','partial_hit','lookup'],['false_allow','false_deny','checked'],['late_revoke','unverified','revoke_n']])if([a,b,c].every(k=>has(r,k))&& +r[a]+ +r[b]>+r[c])bad.push(`${a} 与 ${b} 合计超过 ${c}`);
  if(has(r,'arm_code')&&has(r,'arm')&&((r.arm_code==='A')!==(r.arm==='未引入')))bad.push('请核对方案代号和组别');
  return bad;
 }
 function parse(source){
  const s=source.replace(/^\uFEFF/,'');let q=false,after=false,word='',line=[],out=[];
  const cell=()=>{line.push(word);word='';after=false};
  const row=()=>{cell();if(line.some(v=>v.trim()!==''))out.push(line);line=[]};
  for(let i=0;i<s.length;i++){
   const c=s[i];
   if(q){if(c==='"'){if(s[i+1]==='"'){word+=c;i++}else{q=false;after=true}}else word+=c;continue}
   if(c===',')cell();else if(c==='\n'||c==='\r'){row();if(c==='\r'&&s[i+1]==='\n')i++}
   else if(c==='"'&&!word&&!after)q=true;
   else if(after||c==='"')throw Error('CSV 引号位置有误');else word+=c;
  }
  if(q)throw Error('CSV 引号没有闭合');row();return out;
 }
 function csv(arr){return arr.map(row=>row.map(v=>{let s=String(v??'');if(/^[\s\uFEFF]*[=+@\-＝＋＠－]/u.test(s)||/^[\r\n\t]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}).join(',')).join('\r\n')}
 function readCsv(text,t){
  if(text.includes('\uFFFD')||text.includes('\u0000'))throw Error('请另存为 UTF-8 编码的 CSV');
  const [header,...rows]=parse(text);if(!header||!rows.length)throw Error('没有可导入的数据行');
  const cols=header.map(x=>x.trim()),ok=new Set(t.fields.map(f=>f[0]));
  if(new Set(cols).size!==cols.length)throw Error('列名重复');
  for(const k of cols)if(!ok.has(k))throw Error('不属于当前表的列：'+k.slice(0,64));
  if(!cols.includes('run_id'))throw Error('缺少 run_id 列');
  return rows.map((values,i)=>{
   if(cols.length!==values.length)throw Error(`第 ${i+2} 行列数不符`);
   const r=Object.fromEntries(cols.map((c,j)=>[c,values[j].trim()]));
   const problems=check(t,r);if(!has(r,'run_id'))problems.push('缺少运行编号');
   if(problems.length)throw Error(`第 ${i+2} 行：${problems.join('；')}`);return r;
  });
 }
 function summary(rows){
  const groups=new Map(),keys=['run_id','route','phase','load_phase'];
  for(const r of rows){const id=JSON.stringify(keys.map(k=>r[k]||''));if(!groups.has(id))groups.set(id,[]);groups.get(id).push(r)}
  return [...groups.values()].map(g=>{
   const s=k=>g.every(r=>has(r,k))?g.reduce((n,r)=>n+Number(r[k]),0):'';
   const ratio=(a,b,f)=>s(a)!=='' && s(b)>0 ? Number((f*s(a)/s(b)).toFixed(4)):'';
   return {...Object.fromEntries(keys.map(k=>[k,g[0][k]||''])),windows:g.length,req:s('req'),origin_req:s('origin_req'),db_reads:s('db_reads'),origin_per_10k:ratio('origin_req','req',10000),db_per_10k:ratio('db_reads','req',10000),coverage_pct:ratio('lookup','req',100),full_hit_pct:ratio('full_hit','lookup',100),error_pct:ratio('errors','req',100)};
  });
 }
 return {nums,decimal,options,check,has,parse,csv,readCsv,summary};
})();
if(typeof module!=='undefined')module.exports=LT;
