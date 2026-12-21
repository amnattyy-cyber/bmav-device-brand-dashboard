import { useMemo, useState, type CSSProperties } from "react";
import type { DashboardData } from "./google-sheet-data";
import decemberTargets from "./december-targets.json";
import modelTargetFile from "./december-model-targets.json";
import { buildDailyPlan, decemberPlan, planGroups, type ModelTarget, type PlanGroup, type TargetBasis, type TargetMix } from "./daily-plan";

type Metric = "net" | "qty";
const groupKeys: Array<PlanGroup | "total"> = ["total", "iphone", "entry", "inter", "other"];
const groupLabel = (key: PlanGroup | "total") => key === "total" ? "ภาพรวม Device" : planGroups.find((g) => g.key === key)!.label;
const groupNote = (key: PlanGroup | "total", mix: TargetMix) => {
  if (key === "total") return "เป้า Device ของสาขา";
  if (mix === "target") return planGroups.find((g) => g.key === key)!.note;
  return { iphone: "สัดส่วนยอดจริง 1–20 ธ.ค.", entry: "เป้ารายรุ่นจริง 10 รุ่น", inter: "ส่วนที่เหลือของเป้า Device", other: "IPAD, ALLDOCUBE ตามสัดส่วนยอดจริง" }[key];
};
const groupColor: Record<PlanGroup | "total", string> = { total: "#1f3a68", iphone: "#7c3aed", entry: "#f59e0b", inter: "#2563eb", other: "#64748b" };
const thaiDays = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];
const dayLabel = (date: string) => `${thaiDays[new Date(`${date}T00:00:00Z`).getUTCDay()]} ${Number(date.slice(8))}`;
const integer = new Intl.NumberFormat("th-TH", { maximumFractionDigits: 0 });

// No decimals: baht rounded to whole baht, unit targets rounded up to whole units (actual units are whole already).
function fmt(value: number, metric: Metric, actual = false) {
  if (metric === "qty") return integer.format(actual ? Math.round(value) : Math.ceil(value - 1e-9));
  return integer.format(Math.round(value));
}
const pctTone = (pct: number | null) => pct == null ? "flat" : pct >= 100 ? "growth" : pct >= 80 ? "near" : "decline";

export default function DailyPlan({ data }: { data: DashboardData }) {
  const [metric, setMetric] = useState<Metric>("net");
  const [basis, setBasis] = useState<TargetBasis>("plan");
  const [scope, setScope] = useState("AREA");
  const [mix, setMix] = useState<TargetMix>("actual");
  const shops = useMemo(() => decemberTargets.device.map((row) => [row.code, row.shop] as [string, string]), []);

  // Latest day with December sales (all months stay in the source data, whatever month is picked above).
  const latest = useMemo(() => data.sales.reduce((max, s) => (s.date.startsWith("2026-12") && s.date > max ? s.date : max), "2026-12-00"), [data.sales]);
  const plan = useMemo(() => buildDailyPlan({
    config: decemberPlan,
    latest,
    shops,
    brandTargets: decemberTargets.brands,
    modelTargets: modelTargetFile.rows as ModelTarget[],
    sales: data.sales,
    modelSales: data.modelSales,
    basis,
    mix,
  }), [basis, mix, latest, data.modelSales, data.sales, shops]);

  const view = scope === "AREA" ? plan.area : plan.shops.find((s) => s.code === scope)?.plan ?? plan.area;
  const scopeName = scope === "AREA" ? "BMA V - Central (Area)" : shops.find(([code]) => code === scope)?.[1].replace(/^True Shop (at )?/, "") ?? "";
  const unit = metric === "net" ? "บาท" : "เครื่อง";
  const latestShown = latest < decemberPlan.start ? "ยังไม่มียอดในช่วงแผน" : `ยอดจริงถึง ${dayLabel(latest)} ธ.ค.`;

  return (
    <section data-workspace="daily-plan" className="section daily-plan-section shell" aria-labelledby="daily-plan-title">
      <div className="section-heading daily-plan-heading">
        <div>
          <span className="section-number">DAILY FOCUS · 21–31 DEC</span>
          <h2 id="daily-plan-title">เป้ารายวัน 21–31 ธ.ค. · iPhone / Entry model / Inter brand / Other</h2>
          <p>{scopeName} • วันธรรมดา {plan.weekdayCount} วัน • เสาร์-อาทิตย์/วันหยุด {plan.weekendCount} วัน (26, 27, 31 ธ.ค.) • วันหยุดขายได้ {plan.weight.toFixed(2)} เท่าของวันธรรมดา (จากยอดจริง 1–20 ธ.ค.) • {latestShown}</p>
        </div>
        <div className="daily-plan-controls">
          <label><span>สาขา</span><select value={scope} onChange={(e) => setScope(e.target.value)}><option value="AREA">BMA V - Central (Area)</option>{shops.map(([code, shop]) => <option key={code} value={code}>{shop.replace(/^True Shop (at )?/, "")}</option>)}</select></label>
          <div className="segmented" role="group" aria-label="หน่วย"><button type="button" className={metric === "net" ? "selected" : ""} onClick={() => setMetric("net")}>บาท</button><button type="button" className={metric === "qty" ? "selected" : ""} onClick={() => setMetric("qty")}>เครื่อง</button></div>
          <div className="segmented" role="group" aria-label="วิธีแบ่งกลุ่ม"><button type="button" className={mix === "actual" ? "selected" : ""} onClick={() => setMix("actual")}>แบ่งตามยอดขายจริง</button><button type="button" className={mix === "target" ? "selected" : ""} onClick={() => setMix("target")}>แบ่งตาม Target by Brand</button></div>
          <div className="segmented basis" role="group" aria-label="ฐานเป้า"><button type="button" className={basis === "plan" ? "selected" : ""} onClick={() => setBasis("plan")}>เป้าตามสัดส่วนวัน</button><button type="button" className={basis === "close" ? "selected" : ""} onClick={() => setBasis("close")}>ปิดเป้าเดือน 100%</button></div>
        </div>
      </div>
      <p className="daily-plan-basis">{basis === "plan" ? "เป้า Device 21–31 = เป้าเดือน × 11/31" : "เป้า Device 21–31 = เป้าเดือนที่ยังขาดหลังยอดจริง 1–20 ธ.ค. (ปิดเดือน 100%)"} • {mix === "actual" ? "แบ่งกลุ่มรายสาขา: Entry ใช้เป้ารายรุ่นจริง (Target Dec'26 V.1), iPhone และ Other ใช้สัดส่วนยอดขายจริง 1–20 ธ.ค. ของสาขา, Inter brand คือส่วนที่เหลือของเป้า Device" : "แบ่งกลุ่มตาม Target by Brand Dec'26 V.1 และเป้ารายรุ่น"} • แบ่งวันธรรมดา/วันหยุดตามน้ำหนักวัน • ตัวเลขเครื่องปัดขึ้นเป็นจำนวนเต็ม</p>

      <div className="daily-plan-cards">
        {groupKeys.map((key) => {
          const g = view[key][metric];
          return (
            <article key={key} style={{ "--plan-color": groupColor[key] } as CSSProperties}>
              <header><b>{groupLabel(key)}</b><small>{groupNote(key, mix)}</small></header>
              <div className="plan-days"><span><small>วันธรรมดา/วัน</small><strong>{fmt(g.weekday, metric)}</strong></span><span><small>เสาร์-อาทิตย์/วันหยุด/วัน</small><strong>{fmt(g.weekend, metric)}</strong></span></div>
              <dl>
                <div><dt>เป้า 21–31</dt><dd>{fmt(g.period, metric)}</dd></div>
                <div><dt>ทำได้แล้วในช่วงแผน</dt><dd>{fmt(g.done, metric, true)} <em className={pctTone(g.achievement)}>{g.achievement == null ? "—" : `${g.achievement.toFixed(0)}%`}</em></dd></div>
                <div><dt>ต้องทำต่อวันจากนี้ (ธรรมดา / หยุด)</dt><dd>{plan.remainingWeekday + plan.remainingWeekend ? `${fmt(g.leftWeekday, metric)} / ${fmt(g.leftWeekend, metric)}` : "จบช่วงแผนแล้ว"}</dd></div>
                <div><dt>เป้าทั้งเดือน / ยอด 1–20</dt><dd>{fmt(g.month, metric)} / {fmt(g.before, metric, true)}</dd></div>
              </dl>
            </article>
          );
        })}
      </div>

      <div className="daily-plan-table-wrap">
        <table className="daily-plan-table">
          <colgroup><col className="dp-date" /><col className="dp-type" />{groupKeys.map((k) => <col key={k} span={3} />)}</colgroup>
          <thead>
            <tr><th rowSpan={2}>วันที่</th><th rowSpan={2}>ประเภทวัน</th>{groupKeys.map((k) => <th key={k} colSpan={3} className="dp-group" style={{ "--plan-color": groupColor[k] } as CSSProperties}>{groupLabel(k)}</th>)}</tr>
            <tr>{groupKeys.map((k) => [<th key={`${k}t`}>เป้า</th>, <th key={`${k}a`}>ทำได้</th>, <th key={`${k}p`}>%</th>])}</tr>
          </thead>
          <tbody>
            {plan.dates.map((date, i) => (
              <tr key={date} className={plan.types[i] ? "dp-weekend" : ""}>
                <th>{dayLabel(date)} ธ.ค.</th><td className="dp-type-cell">{plan.types[i] ? "เสาร์-อาทิตย์/หยุด" : "วันธรรมดา"}</td>
                {groupKeys.map((k) => {
                  const d = view[k][metric].daily[i];
                  const pct = d.actual == null || d.target <= 0 ? null : (d.actual / d.target) * 100;
                  return [<td key={`${k}t`}>{fmt(d.target, metric)}</td>, <td key={`${k}a`}>{d.actual == null ? "" : fmt(d.actual, metric, true)}</td>, <td key={`${k}p`} className={pctTone(pct)}>{pct == null ? "" : `${pct.toFixed(0)}%`}</td>];
                })}
              </tr>
            ))}
          </tbody>
          <tfoot><tr><th>รวม 21–31</th><td></td>{groupKeys.map((k) => { const g = view[k][metric]; return [<td key={`${k}t`}>{fmt(g.period, metric)}</td>, <td key={`${k}a`}>{fmt(g.done, metric, true)}</td>, <td key={`${k}p`} className={pctTone(g.achievement)}>{g.achievement == null ? "—" : `${g.achievement.toFixed(0)}%`}</td>]; })}</tr></tfoot>
        </table>
      </div>

      <h3 className="daily-plan-subtitle">เป้าต่อวันรายสาขา ({unit}) · วันธรรมดา / เสาร์-อาทิตย์และวันหยุด</h3>
      <div className="daily-plan-table-wrap">
        <table className="daily-plan-table daily-plan-shops">
          <colgroup><col className="dp-shop" />{groupKeys.map((k) => <col key={k} span={2} />)}</colgroup>
          <thead>
            <tr><th rowSpan={2}>สาขา</th>{groupKeys.map((k) => <th key={k} colSpan={2} className="dp-group" style={{ "--plan-color": groupColor[k] } as CSSProperties}>{groupLabel(k)}</th>)}</tr>
            <tr>{groupKeys.map((k) => [<th key={`${k}d`}>ธรรมดา</th>, <th key={`${k}w`}>หยุด</th>])}</tr>
          </thead>
          <tbody>
            {[{ code: "AREA", shop: "BMA V - Central (Area)", plan: plan.area }, ...plan.shops].map((row) => (
              <tr key={row.code} className={row.code === "AREA" ? "dp-area" : row.code === scope ? "dp-selected" : ""} onClick={() => setScope(row.code)}>
                <th>{row.shop.replace(/^True Shop (at )?/, "")}</th>
                {groupKeys.map((k) => [<td key={`${k}d`}>{fmt(row.plan[k][metric].weekday, metric)}</td>, <td key={`${k}w`}>{fmt(row.plan[k][metric].weekend, metric)}</td>])}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="daily-plan-note">กดชื่อสาขาเพื่อดูการ์ดและตารางรายวันของสาขานั้น • Inter brand = SAMSUNG, OPPO, VIVO, XIAOMI, HUAWEI, HONOR, REALME, TECNO, INFINIX ไม่รวม 10 รุ่น Entry • Other = IPAD, ALLDOCUBE และแบรนด์อื่น • ยอด Entry มาจาก Daily_Sales_Model</p>
    </section>
  );
}
