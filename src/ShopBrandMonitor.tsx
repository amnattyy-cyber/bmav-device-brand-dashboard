import { Fragment, useState } from 'react';
import type { DashboardData } from './google-sheet-data';
import { addDays } from './wow-periods';
import { focusSalesKey, focusStockKey } from './stock-data';
import modelTargets from './december-model-targets.json';
const fmt = (n: number | null) => n == null ? '—' : n.toLocaleString('th-TH', {maximumFractionDigits:1});
const rate = (a: number | null,b: number | null) => a == null || b == null ? '—' : b === 0 ? a > 0 ? 'NEW' : '—' : `${a>=b?'+':''}${((a-b)/b*100).toFixed(1)}%`;
export function weekStart(date: string) { return addDays(date,-((new Date(date+'T00:00:00Z').getUTCDay()+6)%7)); }
export function isoWeek(date: string) { const d=new Date(addDays(weekStart(date),3)+'T00:00:00Z');return Math.ceil(((+d-Date.UTC(d.getUTCFullYear(),0,1))/86400000+1)/7); }
const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9/+]/g,'').replace(/GB/g,'');
// Same device spelled differently in sales, stock and target files shares one key.
const modelKey = (s: string) => focusSalesKey(s) ?? norm(s);
const targetRows = modelTargets.rows as Array<[string,string,string,number,number]>;
const series = (m: string) => { const s=m.toUpperCase(); return s.includes('DUO')?'iPhone DUO':/IPHONE 18/.test(s)?'iPhone 18 series':/IPHONE 17|AIR/.test(s)?'iPhone 17 & AIR series':/IPHONE 15/.test(s)?'iPhone 15 series':'iPhone รุ่นอื่น'; };
const seriesOrder = ['iPhone DUO','iPhone 18 series','iPhone 17 & AIR series','iPhone 15 series','iPhone รุ่นอื่น'];
const thai = (d: string) => new Date(d+'T00:00:00Z').toLocaleDateString('th-TH',{day:'numeric',month:'short',timeZone:'UTC'});
export default function ShopBrandMonitor({data,brand,shops,cutoff,live,onBrand,onShops}:{data:DashboardData;brand:string;shops:string[];cutoff:string;live:boolean;onBrand?:(brand:string)=>void;onShops?:(codes:string[])=>void}) {
 const [period,setPeriod]=useState<'day'|'week'|'month'>('day');
 const [model,setModel]=useState('');
 const [open,setOpen]=useState<string[]>([]);
 const scoped=(code:string)=>!shops.length||shops.includes(code);
 const monthTargets=cutoff.startsWith(modelTargets.month)?targetRows.filter(r=>r[1]===brand&&scoped(r[0])):[];
 // One entry per sub-model: target spelling first, then sales, then stock.
 const catalog=new Map<string,string>();
 if(brand!=='ALL'){
  for(const r of monthTargets)catalog.set(modelKey(r[2]),r[2]);
  for(const r of data.modelSales)if(r.brand===brand&&scoped(r.code)&&!catalog.has(modelKey(r.model)))catalog.set(modelKey(r.model),r.model);
 }
 const stockBrand=(s:string)=>({SS:'SAMSUNG',APPLE:'IPHONE'}[s]||s);
 const stockKey=(r:{productName:string;submodel?:string;model:string})=>focusStockKey(r.productName)??norm(r.submodel||r.model);
 const stockRows=(data.allStock??[]).filter(r=>scoped(r.code)&&(brand==='ALL'||stockBrand(r.brand)===brand));
 if(brand!=='ALL')for(const r of stockRows)if(r.balance>0&&!catalog.has(stockKey(r)))catalog.set(stockKey(r),r.submodel||r.model);
 const models=[...catalog.values()].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
 const activeModel=models.includes(model)?model:'';
 const source=activeModel?data.modelSales:data.sales;
 const dates=new Set(source.map(r=>r.date));
 const monday=weekStart(cutoff), prefix=cutoff.slice(0,7), day=Number(cutoff.slice(-2));
 const [year,month]=prefix.split('-').map(Number);
 const monthDays=new Date(Date.UTC(year,month,0)).getUTCDate();
 const prevPrefix=new Date(Date.UTC(year,month-2,1)).toISOString().slice(0,7);
 const matched=Math.min(day,new Date(Date.UTC(year,month-1,0)).getUTCDate());
 const monthEnd=`${prefix}-${String(matched).padStart(2,'0')}`, prevEnd=`${prevPrefix}-${String(matched).padStart(2,'0')}`;
 const known=(start:string,end:string)=>{for(let d=start;d<=end;d=addDays(d,1))if(!dates.has(d))return false;return true;};
 const start=period==='day'?cutoff:period==='week'?monday:`${prefix}-01`;
 const days=(Date.parse(cutoff)-Date.parse(start))/86400000+1;
 const rowsFor=(b:string)=>source.filter(r=>scoped(r.code)&&(b==='ALL'||r.brand===b));
 const sum=(b:string,a:string,z:string,keys?:string[]):number|null=>{
  const wanted=keys??(activeModel?[modelKey(activeModel)]:null);
  const from=keys?data.modelSales:source;
  const covered=keys?(()=>{const d=new Set(data.modelSales.map(r=>r.date));for(let x=a;x<=z;x=addDays(x,1))if(!d.has(x))return false;return true;})():known(a,z);
  if(!covered)return null;
  return (keys?from.filter(r=>scoped(r.code)&&r.brand===b):rowsFor(b)).filter(r=>r.date>=a&&r.date<=z&&(!wanted||('model'in r&&wanted.includes(modelKey(String(r.model)))))).reduce((s,r)=>s+r.qty,0);
 };
 const stock=(b:string,keys?:string[]):number|null=>{
  if(!data.allStock?.some(r=>scoped(r.code)))return null;
  const wanted=keys??(activeModel?[modelKey(activeModel)]:null);
  return data.allStock.filter(r=>scoped(r.code)&&(b==='ALL'||stockBrand(r.brand)===b)&&(!wanted||wanted.includes(stockKey(r)))).reduce((s,r)=>s+r.balance,0);
 };
 const prorate=(total:number)=>total>0?total/monthDays*days:null;
 const tg=(b:string,keys?:string[])=>{
  if(start.slice(0,7)!==prefix)return null;
  const wanted=keys??(activeModel?[modelKey(activeModel)]:null);
  if(wanted)return prorate(monthTargets.filter(r=>wanted.includes(modelKey(r[2]))).reduce((s,r)=>s+r[3],0));
  const rows=b==='ALL'&&data.deviceTargets?data.deviceTargets.filter(r=>scoped(r.code)):data.shops.filter(r=>scoped(r.code)&&(b==='ALL'||r.brand===b));
  return prorate(rows.reduce((s,r)=>s+r.targetQty,0));
 };
 const brands=[...new Set([...data.shops,...data.sales].map(r=>r.brand))].sort();
 const names=new Map([...data.sales,...data.shops].map(r=>[r.code,r.shop]));
 const shopList=[...names].sort((a,b)=>String(a[1]).localeCompare(String(b[1])));
 const title=!shops.length?'รวมทุกสาขา':shops.length===1?names.get(shops[0])??shops[0]:`รวม ${shops.length} สาขาที่เลือก`;
 const row=(key:string,label:string,values:{stock:number|null;tg:number|null;sale:number|null},className?:string,onClick?:()=>void,expanded?:boolean)=><tr key={key} className={className}><th>{onClick?<button type="button" className="monitor-toggle" aria-expanded={expanded} onClick={onClick}>{expanded?'−':'+'} {label}</button>:label}</th><td>{fmt(values.stock)}</td><td>{fmt(values.tg)}</td><td>{fmt(values.sale)}</td><td><span className={values.tg&&values.sale!=null?values.sale>=values.tg?'monitor-up':'monitor-down':''}>{values.tg&&values.sale!=null?`${(values.sale/values.tg*100).toFixed(0)}%`:'—'}</span></td></tr>;
 const modelValues=(keys:string[])=>({stock:stock(brand,keys),tg:tg(brand,keys),sale:sum(brand,start,cutoff,keys)});
 const visible=(m:string)=>{const v=modelValues([modelKey(m)]);return Boolean(v.stock||v.tg||v.sale);};
 const summary=()=>{
  if(brand==='ALL')return brands.map(b=>({b,v:{stock:stock(b),tg:tg(b),sale:sum(b,start,cutoff)}})).filter(x=>x.v.stock||x.v.tg||x.v.sale).sort((x,y)=>(y.v.tg??0)-(x.v.tg??0)).map(x=>row(x.b,x.b,x.v));
  if(activeModel)return row(activeModel,activeModel,modelValues([modelKey(activeModel)]));
  const shown=models.filter(visible);
  if(brand!=='IPHONE')return shown.map(m=>row(m,m,modelValues([modelKey(m)])));
  return seriesOrder.map(group=>{const members=shown.filter(m=>series(m)===group);if(!members.length)return null;const expanded=open.includes(group);return <Fragment key={group}>{row(group,group,modelValues(members.map(modelKey)),'monitor-group',()=>setOpen(expanded?open.filter(g=>g!==group):[...open,group]),expanded)}{expanded&&members.map(m=>row(m,m,modelValues([modelKey(m)]),'monitor-sub'))}</Fragment>;});
 };
 const rn=(v:number|null)=>fmt(v==null?null:Math.round(v));
 type PlanCell={code:string;shop:string;item:string;tgt:number;mtd:number;stock:number;tn:number;mn:number};
 const plan=(()=>{
  const dom=Number(cutoff.slice(8)),left=monthDays-dom;
  if(!live||!known(`${prefix}-01`,cutoff))return null;
  const inMonth=(d:string)=>d.startsWith(prefix)&&d<=cutoff;
  const modelLevel=brand!=='ALL'&&monthTargets.length>0;
  const m=new Map<string,PlanCell>();
  const cell=(code:string,key:string,item:string)=>{const k=code+'|'+key;let c=m.get(k);if(!c){c={code,shop:String(names.get(code)??code),item,tgt:0,mtd:0,stock:0,tn:0,mn:0};m.set(k,c);}return c;};
  if(modelLevel){
   for(const r of monthTargets){const c=cell(r[0],modelKey(r[2]),r[2]);c.tgt+=r[3];c.tn+=r[4];}
   for(const r of data.modelSales)if(r.brand===brand&&scoped(r.code)&&inMonth(r.date)){const c=m.get(r.code+'|'+modelKey(r.model));if(c){c.mtd+=r.qty;c.mn+=r.net;}}
   for(const r of stockRows){const c=m.get(r.code+'|'+stockKey(r));if(c)c.stock+=r.balance;}
  }else{
   for(const r of data.shops)if(scoped(r.code)&&(brand==='ALL'||r.brand===brand)){const c=cell(r.code,r.brand,r.brand);c.tgt+=r.targetQty;c.tn+=r.targetNet;}
   for(const r of data.sales)if(scoped(r.code)&&inMonth(r.date)){const c=m.get(r.code+'|'+r.brand);if(c){c.mtd+=r.qty;c.mn+=r.net;}}
   for(const r of stockRows){const c=m.get(r.code+'|'+stockBrand(r.brand));if(c)c.stock+=r.balance;}
  }
  const cells=[...m.values()].filter(c=>c.tgt>0);
  if(!cells.length)return null;
  const agg=(key:(c:PlanCell)=>string)=>{const g=new Map<string,{k:string;tgt:number;mtd:number;tn:number;mn:number}>();for(const c of cells){const k=key(c);const a=g.get(k)??{k,tgt:0,mtd:0,tn:0,mn:0};a.tgt+=c.tgt;a.mtd+=c.mtd;a.tn+=c.tn;a.mn+=c.mn;g.set(k,a);}return [...g.values()].map(a=>({...a,tdn:a.tn*dom/monthDays,gapn:a.mn-a.tn*dom/monthDays,td:a.tgt*dom/monthDays,gap:a.mtd-a.tgt*dom/monthDays,need:left>0?Math.max(0,a.tgt-a.mtd)/left:null})).sort((x,y)=>x.gap-y.gap);};
  const items=agg(c=>c.item),shopsAgg=agg(c=>c.shop);
  const tgt=cells.reduce((x,c)=>x+c.tgt,0),mtd=cells.reduce((x,c)=>x+c.mtd,0),rr=mtd/dom*monthDays;
  const stockKnown=stockRows.length>0;
  const out=cells.filter(c=>stockKnown&&c.stock<=0).sort((x,y)=>y.tgt-x.tgt);
  const noSales=modelLevel?[]:cells.filter(c=>c.mtd===0).sort((x,y)=>y.tgt-x.tgt);
  const pct=(a:number,b:number)=>b>0?`${Math.round(a/b*100)}%`:'—';
  const dot=(a:number,b:number)=>b<=0?'⚪':a/b>=1?'🟢':a/b>=.8?'🟡':'🔴';
  const line=(x:{k:string;tgt:number;mtd:number;td:number;gap:number})=>`${dot(x.mtd,x.td)} ${x.k} ${rn(x.mtd)}/${rn(x.td)} = ${pct(x.mtd,x.td)} (${x.gap>=0?'+':''}${rn(x.gap)})`;
  const behind=items.filter(x=>x.gap<0),ahead=items.filter(x=>x.gap>0).reverse();
  const multi=shops.length!==1;
  const worstOf=(shop:string)=>{const mine=cells.filter(c=>c.shop===shop&&c.tgt-c.mtd>0).sort((x,y)=>(y.tgt-y.mtd)-(x.tgt-x.mtd))[0];return mine?.item;};
  const tm=new Map<string,{item:string;tgt:number;mtd:number;stock:number;tn:number;mn:number}>();
  if(cutoff.startsWith(modelTargets.month)){
   for(const r of targetRows)if((brand==='ALL'||r[1]===brand)&&scoped(r[0])){const k=modelKey(r[2]);const t=tm.get(k)??{item:r[2],tgt:0,mtd:0,stock:0,tn:0,mn:0};t.tgt+=r[3];t.tn+=r[4];tm.set(k,t);}
   for(const r of data.modelSales)if((brand==='ALL'||r.brand===brand)&&scoped(r.code)&&inMonth(r.date)){const t=tm.get(modelKey(r.model));if(t){t.mtd+=r.qty;t.mn+=r.net;}}
   for(const r of stockRows){const t=tm.get(stockKey(r));if(t)t.stock+=r.balance;}
  }
  const hot=[...tm.values()].sort((x,y)=>y.tgt-x.tgt).slice(0,8).map(t=>{const td=t.tgt*dom/monthDays;const need=left>0?Math.max(0,t.tgt-t.mtd)/left:null;const days=need&&need>0&&stockKnown?t.stock/need:null;const flag=!stockKnown||need==null||need<=0?'':t.stock<=0?'🚨 ของหมด':days!=null&&days<7?`⚠️ พอขาย ~${Math.max(1,Math.round(days))} วัน`:'';return {...t,td,gap:t.mtd-td,need,flag};});
  const bt=(v:number)=>`${v<0?'-':''}฿${Math.abs(v)>=1e6?`${(Math.abs(v)/1e6).toFixed(2)}M`:`${Math.round(Math.abs(v)/1000).toLocaleString('en-US')}k`}`;
  const tn=cells.reduce((x,c)=>x+c.tn,0),mn=cells.reduce((x,c)=>x+c.mn,0),rrn=mn/dom*monthDays;
  const aspA=mtd>0?mn/mtd:null,aspT=tgt>0?tn/tgt:null;
  const revLine=(x:{k:string;mn:number;tdn:number;gapn:number})=>`${dot(x.mn,x.tdn)} ${x.k} ${bt(x.mn)}/${bt(x.tdn)} = ${pct(x.mn,x.tdn)} (${x.gapn>=0?'+':''}${bt(x.gapn)})`;
  const itemsByRev=[...items].filter(x=>x.tn>0).sort((x,y)=>x.gapn-y.gapn);
  const revBehind=itemsByRev.filter(x=>x.gapn<0).slice(0,3),revAhead=[...itemsByRev].reverse().filter(x=>x.gapn>0).slice(0,2);
  const mix=items.filter(x=>x.td>0&&x.tdn>0&&x.mtd>=x.td*.9&&x.mn<x.tdn*.8).sort((x,y)=>x.gapn-y.gapn).slice(0,2);
  const hotRev=[...tm.values()].sort((x,y)=>y.tn-x.tn).slice(0,8).map(t=>{const tdn=t.tn*dom/monthDays;return {...t,tdn,gapn:t.mn-tdn,aspA:t.mtd>0?t.mn/t.mtd:null,aspT:t.tgt>0?t.tn/t.tgt:null};});
  const revActions:string[]=[];
  if(revBehind.length)revActions.push(`${revBehind.slice(0,2).map(x=>x.k).join(' และ ')} ตามหลัง Target ด้าน Revenue รวม ~${bt(Math.abs(revBehind.slice(0,2).reduce((x,y)=>x+y.gapn,0)))} ควรเป็นกลุ่มแรกที่เร่ง`);
  if(mix.length)revActions.push(`${mix.map(x=>x.k).join(', ')}: จำนวนเครื่องใกล้ Target แต่ Revenue ต่ำกว่า สะท้อน Mix รุ่นราคาต่ำ ควรดันรุ่นความจุ/ระดับสูงขึ้นควบคู่`);
  const lowAsp=hotRev.filter(h=>h.aspA!=null&&h.aspT!=null&&h.aspA<h.aspT*.95).slice(0,2);
  if(lowAsp.length)revActions.push(`ราคาขายเฉลี่ยจริงต่ำกว่า Target: ${lowAsp.map(h=>h.item).join(', ')} ตรวจส่วนลดและโปรโมชันที่ใช้`);
  if(left>0)revActions.push(`ต้องทำ Revenue ${bt(Math.max(0,tn-mn)/left)}/วัน เทียบกับที่ทำได้ ${bt(mn/dom)}/วัน`);
  const rev={tn,mn,rrn,need:left>0?Math.max(0,tn-mn)/left:null,cur:mn/dom,aspA,aspT,behind:revBehind.map(revLine),ahead:revAhead.map(revLine),hotRev,actions:revActions,bt,pctText:pct(rrn,tn)};
  const actions:string[]=[];
  if(behind.length)actions.push(`เร่งยอด ${behind.slice(0,2).map(x=>x.k).join(' และ ')} ก่อน เพราะสองกลุ่มนี้ตามหลัง Target รวมกัน ~${rn(Math.abs(behind.slice(0,2).reduce((x,y)=>x+y.gap,0)))} เครื่อง`);
  if(multi)for(const x of shopsAgg.filter(x=>x.gap<0&&x.need!=null).slice(0,3)){const w=worstOf(x.k);if(w)actions.push(`${x.k}: เน้นขาย ${w} ให้ได้ ${rn(x.need)} เครื่อง/วัน (ตอนนี้ ${rn(x.mtd/dom)}/วัน)`);}
  else for(const x of behind.filter(x=>x.need!=null).slice(0,3))actions.push(`${x.k}: ต้องเพิ่มเป็น ${rn(x.need)} เครื่อง/วัน (ตอนนี้ ${rn(x.mtd/dom)}/วัน)`);
  const tight=hot.filter(h=>h.flag);
  if(tight.length)actions.push(`ตรวจ Stock รุ่น Target สูงที่เริ่มไม่พอ ${tight.slice(0,3).map(h=>h.item).join(', ')} แล้วขอโอน/สั่งเติมก่อนยอดขายสะดุด`);
  const slow=hot.filter(h=>h.gap<0&&!h.flag).slice(0,2);
  if(slow.length)actions.push(`รุ่น Target สูงที่ Stock พอแต่ยอดยังตามหลัง: ${slow.map(h=>`${h.item} (เร่งให้ได้ ${rn(h.need)}/วัน)`).join(', ')} ควรดันผ่านโปรโมชันหน้าร้าน`);
  if(out.length)actions.push(`จัดลำดับเติม/โอนสินค้า ${out.length} จุดที่ Stock หมดแต่มี Target เริ่มจากรุ่น Target สูง`);
  return {dom,left,tgt,mtd,rr,cur:mtd/dom,need:left>0?Math.max(0,tgt-mtd)/left:null,pct,behind:behind.slice(0,3).map(line),ahead:ahead.slice(0,3).map(line),shopLines:multi?shopsAgg.slice(0,3).filter(x=>x.gap<0).map(line):[],out:out.slice(0,3).map(c=>`${c.shop}–${c.item}`),outCount:out.length,noSales:noSales.slice(0,3).map(c=>`${c.shop}–${c.item}`),noSalesCount:noSales.length,hot,rev,actions,level:modelLevel?'รุ่นย่อย':'แบรนด์'};
 })();
 const total={stock:stock(brand),tg:tg(brand),sale:sum(brand,start,cutoff)};
 const weeks=Array.from({length:5},(_,i)=>addDays(monday,(i-4)*7));
 const daily=(w:string,i:number)=>addDays(w,i)>cutoff?null:sum(brand,addDays(w,i),addDays(w,i));
 const weekTotal=(w:string)=>sum(brand,w,w===monday?cutoff:addDays(w,6));
 const current=sum(brand,monday,cutoff),base=sum(brand,addDays(monday,-7),addDays(cutoff,-7));
 const mc=sum(brand,`${prefix}-01`,monthEnd),mb=sum(brand,`${prevPrefix}-01`,prevEnd);
 const diff=(a:number|null,b:number|null,key?:number)=><td key={key} className={a==null||b==null||a===b?'':a>b?'monitor-up':'monitor-down'}>{a==null||b==null?'':`${a>b?'+':''}${fmt(a-b)}`}</td>;
 return <section className="shop-monitor"><h2>Stock · Target · Sales</h2>
 <div className="monitor-controls">
 <label>Brand<select value={brand} onChange={e=>{setModel('');onBrand?.(e.target.value);}}><option value="ALL">ALL BRANDS</option>{brands.map(b=><option key={b}>{b}</option>)}</select></label>
 <label>สาขา<select value={shops.length>1?'MULTI':shops[0]??''} onChange={e=>onShops?.(e.target.value?[e.target.value]:[])}><option value="">รวมทุกสาขา</option>{shops.length>1&&<option value="MULTI" disabled>{shops.length} สาขาที่เลือก</option>}{shopList.map(([code,name])=><option key={code} value={code}>{name}</option>)}</select></label>
 {brand!=='ALL'&&<label>รุ่นย่อย<select value={activeModel} onChange={e=>setModel(e.target.value)}><option value="">ทุกรุ่นของ {brand}</option>{models.map(m=><option key={m}>{m}</option>)}</select></label>}
 <label>ช่วง Target และยอดขาย<select value={period} onChange={e=>setPeriod(e.target.value as typeof period)}><option value="day">By day</option><option value="week">Week to date</option><option value="month">Month to date</option></select></label>
 </div>
 {!live?<p role="status">รอข้อมูลจริงก่อนแสดงผล</p>:<article className="monitor-card"><h3>{title}</h3><p>{shops.length===1?`${shops[0]} · `:''}{brand}{activeModel&&` · ${activeModel}`} · ข้อมูลถึง {thai(cutoff)}</p>
 <div className="monitor-scroll"><table><thead><tr><th>Summary</th><th>Stock</th><th>TG</th><th>Sale</th><th>%Ach</th></tr></thead><tbody>{summary()}</tbody><tfoot>{row('total','Total',total,'monitor-total')}</tfoot></table></div>
 <div className="monitor-scroll"><table><thead><tr><th>WEEK</th>{['Mon','Tue','Wed','Thu','Fri','Sat','Sun','Total'].map(d=><th key={d}>{d}</th>)}</tr></thead><tbody>{weeks.map(w=><tr key={w} className={w===monday?'monitor-current':''}><th>WK {isoWeek(w)}<small>{thai(w)}–{thai(addDays(w,6))}{w===monday?' · สัปดาห์นี้':''}</small></th>{Array.from({length:7},(_,i)=><td key={i}>{addDays(w,i)>cutoff?'':fmt(daily(w,i))}</td>)}<td><b>{fmt(weekTotal(w))}</b></td></tr>)}
 <tr><th>เฉลี่ย 4 WK ก่อน</th>{Array.from({length:8},(_,i)=>{const values=weeks.slice(0,4).map(w=>i===7?weekTotal(w):daily(w,i));return <td key={i}>{fmt(values.some(v=>v==null)?null:values.reduce<number>((s,v)=>s+(v??0),0)/4)}</td>;})}</tr>
 <tr><th>+/− WK {isoWeek(monday)} เทียบ WK {isoWeek(addDays(monday,-7))}</th>{Array.from({length:7},(_,i)=>diff(daily(monday,i),addDays(monday,i)>cutoff?null:daily(addDays(monday,-7),i),i))}{diff(current,base)}</tr></tbody></table></div>
 <p><b>WoW {rate(current,base)}</b> · {fmt(base)} → {fmt(current)}<small>{thai(addDays(monday,-7))}–{thai(addDays(cutoff,-7))} เทียบ {thai(monday)}–{thai(cutoff)}</small></p><p><b>MoM {rate(mc,mb)}</b> · {fmt(mb)} → {fmt(mc)}<small>{thai(`${prevPrefix}-01`)}–{thai(prevEnd)} เทียบ {thai(`${prefix}-01`)}–{thai(monthEnd)}</small></p>
 <p className="monitor-insight">{current==null||base==null?'ข้อมูลยังไม่ครบช่วงเทียบ WoW':`สัปดาห์นี้${current>=base?'เพิ่มขึ้น':'ลดลง'} ${fmt(Math.abs(current-base))} เครื่อง · ${current<base?'ติดตามรุ่นที่ยอดลดและตรวจ Stock รายรุ่นก่อนเติมของ':'ตรวจความพร้อม Stock ของรุ่นที่ขายเพิ่ม'}`}</p>
 {plan&&<div className="monitor-action"><h4>🎯 ชี้เป้า · {brand==='ALL'?'ทุกแบรนด์':brand} · {title}</h4>
 <p>Target เดือน <b>{rn(plan.tgt)}</b> · MTD <b>{rn(plan.mtd)}</b> · Run rate {rn(plan.rr)} = <b>{plan.pct(plan.rr,plan.tgt)}</b></p>
 <p>⏱ เหลือ {plan.left} วัน ต้องทำ <b>{plan.need==null?'—':rn(plan.need)}</b>/วัน (ตอนนี้ {rn(plan.cur)}/วัน)</p>
 {plan.hot.length>0&&<><h5>📌 รุ่นย่อย Target สูง (Top {plan.hot.length})</h5><div className="monitor-scroll"><table className="monitor-hot"><thead><tr><th>รุ่น</th><th>Target เดือน</th><th>MTD</th><th>%Ach</th><th>Stock</th><th>ต้องทำ/วัน</th><th></th></tr></thead><tbody>{plan.hot.map(h=><tr key={h.item}><th>{h.item}</th><td>{rn(h.tgt)}</td><td>{rn(h.mtd)}</td><td><span className={h.gap>=0?'monitor-up':'monitor-down'}>{plan.pct(h.mtd,h.td)}</span></td><td>{rn(h.stock)}</td><td>{rn(h.need)}</td><td>{h.flag}</td></tr>)}</tbody></table></div></>}
 {plan.behind.length>0&&<><h5>📉 {plan.level}ที่ตามหลัง Target มากสุด (MTD / Target ถึงวันนี้)</h5><ul>{plan.behind.map(x=><li key={x}>{x}</li>)}</ul></>}
 {plan.shopLines.length>0&&<><h5>🏪 สาขาที่ต้องเร่ง</h5><ul>{plan.shopLines.map(x=><li key={x}>{x}</li>)}</ul></>}
 {plan.ahead.length>0&&<><h5>🚀 {plan.level}ที่นำ Target</h5><ul>{plan.ahead.map(x=><li key={x}>{x}</li>)}</ul></>}
 {(plan.outCount>0||plan.noSalesCount>0)&&<><h5>🧩 ประเด็นที่ต้องเคลียร์</h5><ul>{plan.outCount>0&&<li>Stock หมดแต่มี Target {plan.outCount} จุด เช่น {plan.out.join(', ')}</li>}{plan.noSalesCount>0&&<li>ยังไม่มียอดขายทั้งที่มี Target {plan.noSalesCount} จุด เช่น {plan.noSales.join(', ')}</li>}</ul></>}
 <div className="monitor-rev"><h4>💰 มุม Revenue</h4>
 <p>Revenue Target <b>{plan.rev.bt(plan.rev.tn)}</b> · MTD <b>{plan.rev.bt(plan.rev.mn)}</b> · Run rate {plan.rev.bt(plan.rev.rrn)} = <b>{plan.rev.pctText}</b></p>
 <p>ราคาเฉลี่ย/เครื่อง จริง <b>{plan.rev.aspA==null?'—':plan.rev.bt(plan.rev.aspA)}</b> · Target {plan.rev.aspT==null?'—':plan.rev.bt(plan.rev.aspT)}</p>
 {plan.rev.hotRev.length>0&&<><h5>📌 รุ่นย่อย Revenue Target สูง (Top {plan.rev.hotRev.length})</h5><div className="monitor-scroll"><table className="monitor-hot"><thead><tr><th>รุ่น</th><th>Target ฿</th><th>MTD ฿</th><th>%Ach</th><th>ราคาเฉลี่ย จริง</th><th>ราคาเฉลี่ย Target</th></tr></thead><tbody>{plan.rev.hotRev.map(h=><tr key={h.item}><th>{h.item}</th><td>{plan.rev.bt(h.tn)}</td><td>{plan.rev.bt(h.mn)}</td><td><span className={h.gapn>=0?'monitor-up':'monitor-down'}>{plan.pct(h.mn,h.tdn)}</span></td><td>{h.aspA==null?'—':plan.rev.bt(h.aspA)}</td><td>{h.aspT==null?'—':plan.rev.bt(h.aspT)}</td></tr>)}</tbody></table></div></>}
 {plan.rev.behind.length>0&&<><h5>📉 {plan.level}ที่ Revenue ตามหลังมากสุด (MTD / Target ถึงวันนี้)</h5><ul>{plan.rev.behind.map(x=><li key={x}>{x}</li>)}</ul></>}
 {plan.rev.ahead.length>0&&<><h5>🚀 {plan.level}ที่ Revenue นำ Target</h5><ul>{plan.rev.ahead.map(x=><li key={x}>{x}</li>)}</ul></>}
 {plan.rev.actions.length>0&&<><h5>✅ ข้อเสนอแนะด้าน Revenue</h5><ol>{plan.rev.actions.map(x=><li key={x}>{x}</li>)}</ol></>}</div>
 {plan.actions.length>0&&<><h5>✅ ข้อเสนอแนะ</h5><ol>{plan.actions.map(x=><li key={x}>{x}</li>)}</ol></>}
 <small>MTD = ยอดสะสมเดือนนี้ · Target ถึงวันนี้ = Target เดือน ÷ {monthDays} × {plan.dom} วัน · Run rate = MTD ÷ {plan.dom} × {monthDays}</small></div>}
 <small>QTY (เครื่อง) · TG = Target เดือน ÷ {monthDays} × {days} วัน · Stock จาก B5 Stock Command Center ไม่รวมเครื่อง Demo{data.stockUpdatedAt?` · อัปเดต ${new Date(data.stockUpdatedAt).toLocaleString('th-TH',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Bangkok'})}`:''}{brand!=='ALL'&&!cutoff.startsWith(modelTargets.month)?' · เดือนนี้ไม่มีเป้ารายรุ่น':''}</small></article>}
 </section>;
}
