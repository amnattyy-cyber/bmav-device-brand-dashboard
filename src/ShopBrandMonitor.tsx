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
 <label>ช่วงเป้าและยอดขาย<select value={period} onChange={e=>setPeriod(e.target.value as typeof period)}><option value="day">By day</option><option value="week">Week to date</option><option value="month">Month to date</option></select></label>
 </div>
 {!live?<p role="status">รอข้อมูลจริงก่อนแสดงผล</p>:<article className="monitor-card"><h3>{title}</h3><p>{shops.length===1?`${shops[0]} · `:''}{brand}{activeModel&&` · ${activeModel}`} · ข้อมูลถึง {thai(cutoff)}</p>
 <div className="monitor-scroll"><table><thead><tr><th>Summary</th><th>Stock</th><th>TG</th><th>Sale</th><th>%Ach</th></tr></thead><tbody>{summary()}</tbody><tfoot>{row('total','Total',total,'monitor-total')}</tfoot></table></div>
 <div className="monitor-scroll"><table><thead><tr><th>WEEK</th>{['Mon','Tue','Wed','Thu','Fri','Sat','Sun','Total'].map(d=><th key={d}>{d}</th>)}</tr></thead><tbody>{weeks.map(w=><tr key={w} className={w===monday?'monitor-current':''}><th>WK {isoWeek(w)}<small>{thai(w)}–{thai(addDays(w,6))}{w===monday?' · สัปดาห์นี้':''}</small></th>{Array.from({length:7},(_,i)=><td key={i}>{addDays(w,i)>cutoff?'':fmt(daily(w,i))}</td>)}<td><b>{fmt(weekTotal(w))}</b></td></tr>)}
 <tr><th>เฉลี่ย 4 WK ก่อน</th>{Array.from({length:8},(_,i)=>{const values=weeks.slice(0,4).map(w=>i===7?weekTotal(w):daily(w,i));return <td key={i}>{fmt(values.some(v=>v==null)?null:values.reduce<number>((s,v)=>s+(v??0),0)/4)}</td>;})}</tr>
 <tr><th>+/− WK {isoWeek(monday)} เทียบ WK {isoWeek(addDays(monday,-7))}</th>{Array.from({length:7},(_,i)=>diff(daily(monday,i),addDays(monday,i)>cutoff?null:daily(addDays(monday,-7),i),i))}{diff(current,base)}</tr></tbody></table></div>
 <p><b>WoW {rate(current,base)}</b> · {fmt(base)} → {fmt(current)}<small>{thai(addDays(monday,-7))}–{thai(addDays(cutoff,-7))} เทียบ {thai(monday)}–{thai(cutoff)}</small></p><p><b>MoM {rate(mc,mb)}</b> · {fmt(mb)} → {fmt(mc)}<small>{thai(`${prevPrefix}-01`)}–{thai(prevEnd)} เทียบ {thai(`${prefix}-01`)}–{thai(monthEnd)}</small></p>
 <p className="monitor-insight">{current==null||base==null?'ข้อมูลยังไม่ครบช่วงเทียบ WoW':`สัปดาห์นี้${current>=base?'เพิ่มขึ้น':'ลดลง'} ${fmt(Math.abs(current-base))} เครื่อง · ${current<base?'ติดตามรุ่นที่ยอดลดและตรวจ Stock รายรุ่นก่อนเติมของ':'ตรวจความพร้อม Stock ของรุ่นที่ขายเพิ่ม'}`}</p>
 <small>QTY (เครื่อง) · TG = เป้าเดือน ÷ {monthDays} × {days} วัน · Stock จาก B5 Stock Command Center ไม่รวมเครื่อง Demo{data.stockUpdatedAt?` · อัปเดต ${new Date(data.stockUpdatedAt).toLocaleString('th-TH',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Bangkok'})}`:''}{brand!=='ALL'&&!cutoff.startsWith(modelTargets.month)?' · เดือนนี้ไม่มีเป้ารายรุ่น':''}</small></article>}
 </section>;
}
