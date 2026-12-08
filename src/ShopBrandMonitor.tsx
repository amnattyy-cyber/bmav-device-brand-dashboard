import { useState } from 'react';
import type { DashboardData } from './google-sheet-data';
import { addDays } from './wow-periods';
import { focusSalesKey, focusStockKey } from './stock-data';
const fmt = (n: number | null) => n == null ? '—' : n.toLocaleString('th-TH', {maximumFractionDigits:1});
const rate = (a: number | null,b: number | null) => a == null || b == null ? '—' : b === 0 ? a > 0 ? 'NEW' : '—' : `${a>=b?'+':''}${((a-b)/b*100).toFixed(1)}%`;
export function weekStart(date: string) { return addDays(date,-((new Date(date+'T00:00:00Z').getUTCDay()+6)%7)); }
export function isoWeek(date: string) { const d=new Date(addDays(weekStart(date),3)+'T00:00:00Z');return Math.ceil(((+d-Date.UTC(d.getUTCFullYear(),0,1))/86400000+1)/7); }
const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9/]/g,'').replace(/GB/g,'');
export default function ShopBrandMonitor({data,brand,shops,cutoff,live}:{data:DashboardData;brand:string;shops:string[];cutoff:string;live:boolean}) {
 const [period,setPeriod]=useState<'day'|'week'|'month'>('day');
 const [model,setModel]=useState('');
 const scoped=(code:string)=>!shops.length||shops.includes(code);
 const models=[...new Set(data.modelSales.filter(r=>r.brand===brand&&scoped(r.code)).map(r=>r.model))].sort();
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
 const names=new Map([...data.shops,...data.sales].filter(r=>scoped(r.code)&&(brand==='ALL'||r.brand===brand)).map(r=>[r.code,r.shop]));
 const brands=[...new Set([...data.shops,...data.sales].map(r=>r.brand))].filter(b=>brand==='ALL'||b===brand).sort();
 const start=period==='day'?cutoff:period==='week'?monday:`${prefix}-01`;
 const days=(Date.parse(cutoff)-Date.parse(start))/86400000+1;
 const stockBrand=(s:string)=>({SS:'SAMSUNG',APPLE:'IPHONE'}[s]||s);
 return <section className="shop-monitor"><h2>Stock · Target · Sales รายสาขา</h2><p>QTY (เครื่อง) · ยอดขายถึง {cutoff} · Stock เป็นยอดล่าสุดที่โหลด ไม่ใช่ Stock ย้อนหลัง · ต้นทางไม่ระบุเวลาตัด Stock</p>
 <div className="monitor-controls"><label>ช่วงเป้าและยอดขาย <select value={period} onChange={e=>setPeriod(e.target.value as typeof period)}><option value="day">By day</option><option value="week">Week to date</option><option value="month">Month to date</option></select></label>{brand!=='ALL'&&<label>รุ่นย่อย / ความจุ <select value={activeModel} onChange={e=>setModel(e.target.value)}><option value="">ทุกรุ่นของ {brand}</option>{models.map(m=><option key={m}>{m}</option>)}</select></label>}</div>
 <p>TG เฉลี่ย = เป้าเดือน ÷ {monthDays} × จำนวนวันในช่วง · ไม่มีเป้ารายรุ่นจะแสดง — · ช่องวันไม่มีข้อมูลจะแสดง —</p>
 {!live?<p role="status">รอข้อมูลจริงก่อนแสดงผล</p>:<div className="monitor-grid">{[...names].map(([code,name])=>{
 const sum=(b:string,a:string,z:string):number|null=>known(a,z)?source.filter(r=>r.code===code&&(b==='ALL'||r.brand===b)&&(!activeModel||('model'in r&&r.model===activeModel))&&r.date>=a&&r.date<=z).reduce((s,r)=>s+r.qty,0):null;
 const stock=(b:string):number|null=>{if(!data.allStock?.length)return null;const rows=data.allStock.filter(r=>r.code===code&&(b==='ALL'||stockBrand(r.brand)===b));if(activeModel){const key=focusSalesKey(activeModel);const hits=rows.filter(r=>key?focusStockKey(r.productName)===key:norm(r.model)===norm(activeModel));return hits.length?hits.reduce((s,r)=>s+r.balance,0):null;}return rows.length?rows.reduce((s,r)=>s+r.balance,0):null;};
 const tg=(b:string)=>{if(activeModel||start.slice(0,7)!==prefix)return null;const rows=b==='ALL'&&data.deviceTargets?data.deviceTargets.filter(r=>r.code===code):data.shops.filter(r=>r.code===code&&(b==='ALL'||r.brand===b));const total=rows.reduce((s,r)=>s+r.targetQty,0);return total>0?total/monthDays*days:null;};
 const displayBrands=brands.filter(b=>data.shops.some(r=>r.code===code&&r.brand===b)||data.sales.some(r=>r.code===code&&r.brand===b));
 const summaryRow=(b:string,label:string)=>{const target=tg(b),sale=sum(b,start,cutoff);return <tr key={b}><th>{label}</th><td>{fmt(stock(b))}</td><td>{fmt(target)}</td><td>{fmt(sale)}</td><td><span className={target&&sale!=null&&sale>=target?'monitor-up':'monitor-down'}>{target&&sale!=null?`${(sale/target*100).toFixed(1)}%`:'—'}</span></td></tr>;};
 const weeks=Array.from({length:5},(_,i)=>addDays(monday,(i-4)*7));
 const daily=(w:string,i:number)=>addDays(w,i)>cutoff?null:sum(brand,addDays(w,i),addDays(w,i));
 const current=sum(brand,monday,cutoff),base=sum(brand,addDays(monday,-7),addDays(cutoff,-7));
 const mc=sum(brand,`${prefix}-01`,monthEnd),mb=sum(brand,`${prevPrefix}-01`,prevEnd);
 return <article className="monitor-card" key={code}><h3>{name}</h3><p>{code} · {brand} {activeModel&&`· ${activeModel}`}</p><div className="monitor-scroll"><table><thead><tr><th>Summary · {period}</th><th>Stock</th><th>TG</th><th>Sale</th><th>%Ach</th></tr></thead><tbody>{displayBrands.map(b=>summaryRow(b,activeModel||b))}{displayBrands.length>1&&summaryRow('ALL','รวม')}</tbody></table></div>
 <div className="monitor-scroll"><table><thead><tr><th>WEEK</th>{['Mon','Tue','Wed','Thu','Fri','Sat','Sun','Total'].map(d=><th key={d}>{d}</th>)}</tr></thead><tbody>{weeks.map(w=><tr key={w} className={w===monday?'monitor-current':''}><th>WK {isoWeek(w)}<small>{w}–{addDays(w,6)}</small></th>{Array.from({length:7},(_,i)=><td key={i}>{fmt(daily(w,i))}</td>)}<td><b>{fmt(sum(brand,w,w===monday?cutoff:addDays(w,6)))}</b></td></tr>)}<tr><th>เฉลี่ย 4 WK ก่อน</th>{Array.from({length:8},(_,i)=>{const values=weeks.slice(0,4).map(w=>i===7?sum(brand,w,addDays(w,6)):daily(w,i));return <td key={i}>{fmt(values.some(v=>v==null)?null:values.reduce<number>((s,v)=>s+(v??0),0)/4)}</td>;})}</tr><tr><th>+/− WoW วันเดียวกัน</th>{Array.from({length:7},(_,i)=>{const a=daily(monday,i),b=daily(addDays(monday,-7),i);return <td key={i} className={a!=null&&b!=null&&a>=b?'monitor-up':'monitor-down'}>{fmt(a==null||b==null?null:a-b)}</td>;})}<td>{fmt(current==null||base==null?null:current-base)}</td></tr></tbody></table></div>
 <p><b>WoW {rate(current,base)}</b> · {fmt(base)} → {fmt(current)}<small>{addDays(monday,-7)}–{addDays(cutoff,-7)} เทียบ {monday}–{cutoff}</small></p><p><b>MoM {rate(mc,mb)}</b> · {fmt(mb)} → {fmt(mc)}<small>{prevPrefix}-01–{prevEnd} เทียบ {prefix}-01–{monthEnd}</small></p>
 <p className="monitor-insight">{current==null||base==null?'ข้อมูลยังไม่ครบช่วงเทียบ WoW':`สัปดาห์นี้${current>=base?'เพิ่มขึ้น':'ลดลง'} ${fmt(Math.abs(current-base))} เครื่อง · ${current<base?'ติดตามรุ่นที่ยอดลดและตรวจ Stock รายรุ่นก่อนเติมของ':'ตรวจความพร้อม Stock ของรุ่นที่ขายเพิ่ม'}`}</p></article>;
 })}</div>}</section>;
}
