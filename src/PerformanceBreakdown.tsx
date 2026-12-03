type Row = { name: string; current: number; base: number };
const fmt = new Intl.NumberFormat("th-TH", {maximumFractionDigits: 1});
export function PerformanceBreakdown({title,unit,comparison,currentLabel,baseLabel,rows}: {title:string;unit:string;comparison:boolean;currentLabel:string;baseLabel:string;rows:Row[]}) {
  const sorted = [...rows].sort((a,b) => b.current-a.current);
  const max = Math.max(1,...rows.flatMap(r=>[r.current,r.base]));
  const total = rows.reduce((t,r)=>({current:t.current+r.current,base:t.base+r.base}),{current:0,base:0});
  const rate = (r: {current:number;base:number}) => r.base > 0 ? `${comparison && r.current>=r.base ? "+" : ""}${((comparison ? r.current/r.base-1 : r.current/r.base)*100).toFixed(1)}%` : "—";
  const cells = (r: {current:number;base:number}) => <><td>{fmt.format(r.base)}</td><td><b>{fmt.format(r.current)}</b></td><td className={r.current>=r.base ? "positive-gap" : "gap"}>{r.current>r.base ? "+" : ""}{fmt.format(r.current-r.base)}</td><td>{rate(r)}</td></>;
  return <article className="performance-breakdown"><header><h3>{title}</h3><p>เรียงตามยอด {currentLabel} · {rows.length} รายการ · {unit}</p></header>
    <div className="breakdown-layout"><div className="breakdown-chart" role="img" aria-label={`${title}: ${currentLabel} เทียบ ${baseLabel}`}>
      <div className="breakdown-legend"><span><i />{currentLabel}</span><span><i />{baseLabel}</span></div>
      {sorted.map(r=><div className="breakdown-bar-row" key={r.name}><div><b>{r.name.replace(/^True Shop /i,"")}</b><span>{fmt.format(r.current)}</span></div><div className="breakdown-track"><i style={{width:`${Math.max(0,r.current)/max*100}%`}} /></div><div className="breakdown-track base"><i style={{width:`${Math.max(0,r.base)/max*100}%`}} /></div></div>)}
    </div><div className="breakdown-table-wrap"><table className="breakdown-table"><thead><tr><th>{title}</th><th>{baseLabel}</th><th>{currentLabel}</th><th>{comparison ? "ผลต่าง" : "Gap"}</th><th>{comparison ? "%WoW" : "%Ach"}</th></tr></thead><tbody>{sorted.map(r=><tr key={r.name}><th scope="row">{r.name.replace(/^True Shop /i,"")}</th>{cells(r)}</tr>)}</tbody><tfoot><tr><th>รวม</th>{cells(total)}</tr></tfoot></table></div></div>
  </article>;
}
