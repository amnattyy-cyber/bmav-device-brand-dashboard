import { focusModels } from "./stock-data";

// Daily focus plan for the last stretch of the month (21–31 Dec 2026):
// iPhone / Entry model / Inter brand / Other, weekday vs weekend targets, per shop and Area.

export type PlanGroup = "iphone" | "entry" | "inter" | "other";
export const planGroups: Array<{ key: PlanGroup; label: string; note: string }> = [
  { key: "iphone", label: "iPhone", note: "แบรนด์ IPHONE" },
  { key: "entry", label: "Entry model", note: "10 รุ่น Focus entry" },
  { key: "inter", label: "Inter brand", note: "Android ทุกแบรนด์ ไม่รวม Entry" },
  { key: "other", label: "Other", note: "IPAD, ALLDOCUBE และอื่นๆ" },
];

// Android / non-Apple phone brands. Their Entry models are counted in "entry", the rest in "inter".
export const interBrands = new Set(["SAMSUNG", "OPPO", "VIVO", "XIAOMI", "HUAWEI", "HONOR", "REALME", "TECNO", "INFINIX", "NOTHING"]);

export type PlanConfig = { start: string; end: string; monthStart: string; holidays: string[] };
export const decemberPlan: PlanConfig = {
  start: "2026-12-21",
  end: "2026-12-31",
  monthStart: "2026-12-01",
  // Thai public holidays treated like weekend days (5 Dec, 10 Dec, 31 Dec), as in the 21–31 Dec plan sheet.
  holidays: ["2026-12-05", "2026-12-10", "2026-12-31"],
};

type Amount = { net: number; qty: number };
export type GroupAmounts = Record<PlanGroup | "total", Amount>;
type SaleRow = { date: string; code: string; brand: string; qty: number; net: number };
type ModelRow = { date: string; code: string; brand: string; model: string; qty: number; net: number };
export type BrandTarget = { code: string; brand: string; targetQty: number; targetNet: number };
export type ModelTarget = [code: string, brand: string, model: string, qty: number, net: number];

const zero = (): Amount => ({ net: 0, qty: 0 });
export const emptyGroups = (): GroupAmounts => ({ iphone: zero(), entry: zero(), inter: zero(), other: zero(), total: zero() });

const DAY = 86_400_000;
export function planDates(config: PlanConfig) {
  const dates: string[] = [];
  for (let t = Date.parse(`${config.start}T00:00:00Z`); t <= Date.parse(`${config.end}T00:00:00Z`); t += DAY) dates.push(new Date(t).toISOString().slice(0, 10));
  return dates;
}
export function isWeekendDay(date: string, holidays: string[]) {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 || day === 6 || holidays.includes(date);
}

const compact = (name: string) => name.toUpperCase().replace(/\b4G\b/g, "").replace(/\s+/g, "");
const entryNames = new Set(focusModels.flatMap((model) => model.salesNames.map(compact)));
export const isEntryModel = (model: string) => entryNames.has(compact(model));

export function groupOfBrand(brand: string): Exclude<PlanGroup, "entry"> {
  if (brand === "IPHONE") return "iphone";
  return interBrands.has(brand) ? "inter" : "other";
}

function add(target: GroupAmounts, group: PlanGroup, net: number, qty: number) {
  target[group].net += net;
  target[group].qty += qty;
  target.total.net += net;
  target.total.qty += qty;
}

/** Month targets by shop and group. Entry comes from the sub-model targets and is taken out of its brand. */
export function groupTargetsByShop(brandTargets: BrandTarget[], modelTargets: ModelTarget[]) {
  const byShop = new Map<string, GroupAmounts>();
  const get = (code: string) => byShop.get(code) ?? byShop.set(code, emptyGroups()).get(code)!;
  brandTargets.forEach((row) => add(get(row.code), groupOfBrand(row.brand), row.targetNet, row.targetQty));
  modelTargets.forEach(([code, brand, model, qty, net]) => {
    if (!isEntryModel(model)) return;
    const shop = get(code);
    const from = groupOfBrand(brand);
    shop[from].net -= net;
    shop[from].qty -= qty;
    shop.entry.net += net;
    shop.entry.qty += qty;
  });
  return byShop;
}

/** Actual sales by date|shop and group: brand totals from Daily_Sales, Entry from Daily_Sales_Model. */
export function groupActuals(sales: SaleRow[], modelSales: ModelRow[], from: string, to: string) {
  const map = new Map<string, GroupAmounts>();
  const get = (key: string) => map.get(key) ?? map.set(key, emptyGroups()).get(key)!;
  sales.forEach((sale) => {
    if (sale.date < from || sale.date > to) return;
    add(get(`${sale.date}|${sale.code}`), groupOfBrand(sale.brand), sale.net, sale.qty);
  });
  modelSales.forEach((sale) => {
    if (sale.date < from || sale.date > to || !isEntryModel(sale.model)) return;
    const row = get(`${sale.date}|${sale.code}`);
    const fromGroup = groupOfBrand(sale.brand);
    row[fromGroup].net -= sale.net;
    row[fromGroup].qty -= sale.qty;
    row.entry.net += sale.net;
    row.entry.qty += sale.qty;
  });
  return map;
}

/** How much a weekend/holiday day sells compared with a weekday, from this month's actual Device Net before the plan starts. */
export function weekendWeight(sales: SaleRow[], config: PlanConfig) {
  const days = new Map<string, number>();
  sales.forEach((sale) => {
    if (sale.date >= config.monthStart && sale.date < config.start) days.set(sale.date, (days.get(sale.date) ?? 0) + sale.net);
  });
  const weekend: number[] = [];
  const weekday: number[] = [];
  days.forEach((net, date) => (isWeekendDay(date, config.holidays) ? weekend : weekday).push(net));
  const avg = (values: number[]) => values.reduce((s, v) => s + v, 0) / (values.length || 1);
  const weight = weekday.length && weekend.length ? avg(weekend) / avg(weekday) : 1.4;
  return Number.isFinite(weight) && weight > 0 ? weight : 1.4;
}

export type TargetBasis = "plan" | "close";
/** actual = Entry from sub-model targets, iPhone and Other by the shop's actual 1–20 share, Inter brand = the rest; target = brand + sub-model targets. */
export type TargetMix = "actual" | "target";

/**
 * Splits a period amount into one weekday share and one weekend/holiday share.
 * plan  = month target × plan days / days in month (as in the plan sheet)
 * close = month target − actual before the plan starts (what is left to reach 100%)
 */
export function splitDaily(periodTarget: number, weekdays: number, weekendDays: number, weight: number) {
  const units = weekdays + weekendDays * weight;
  const weekday = units > 0 ? Math.max(periodTarget, 0) / units : 0;
  return { weekday, weekend: weekday * weight };
}

type Raw = { month: GroupAmounts; before: GroupAmounts; period: GroupAmounts; daily: GroupAmounts[] };
const keys: Array<PlanGroup | "total"> = ["total", "iphone", "entry", "inter", "other"];

export function buildDailyPlan(input: {
  config: PlanConfig;
  latest: string;
  shops: Array<[code: string, shop: string]>;
  brandTargets: BrandTarget[];
  modelTargets: ModelTarget[];
  sales: SaleRow[];
  modelSales: ModelRow[];
  basis: TargetBasis;
  mix?: TargetMix;
}) {
  const { config, latest, basis } = input;
  const mix = input.mix ?? "actual";
  const dates = planDates(config);
  const daysInMonth = new Date(Date.UTC(Number(config.start.slice(0, 4)), Number(config.start.slice(5, 7)), 0)).getUTCDate();
  const weight = weekendWeight(input.sales, config);
  const types = dates.map((date) => isWeekendDay(date, config.holidays));
  const weekendCount = types.filter(Boolean).length;
  const weekdayCount = dates.length - weekendCount;
  const targets = groupTargetsByShop(input.brandTargets, input.modelTargets);
  const actuals = groupActuals(input.sales, input.modelSales, config.monthStart, config.end);
  const remainingDates = dates.filter((date) => date > latest);
  const remainingWeekend = remainingDates.filter((date) => isWeekendDay(date, config.holidays)).length;
  const remainingWeekday = remainingDates.length - remainingWeekend;
  const metrics: Array<keyof Amount> = ["net", "qty"];

  const shopRaw = (code: string): Raw => {
    const target = targets.get(code) ?? emptyGroups();
    const before = emptyGroups();
    const daily = dates.map(() => emptyGroups());
    actuals.forEach((row, key) => {
      const [date, rowCode] = key.split("|");
      if (rowCode !== code) return;
      const index = dates.indexOf(date);
      const into = date < config.start ? before : index >= 0 ? daily[index] : null;
      if (!into) return;
      keys.forEach((k) => { into[k].net += row[k].net; into[k].qty += row[k].qty; });
    });
    const month = emptyGroups();
    const period = emptyGroups();
    metrics.forEach((m) => {
      const planOf = (monthTarget: number, done: number) => basis === "plan" ? (monthTarget * dates.length) / daysInMonth : Math.max(monthTarget - done, 0);
      month.total[m] = target.total[m];
      period.total[m] = planOf(target.total[m], before.total[m]);
      if (mix === "target") {
        (["iphone", "entry", "inter", "other"] as PlanGroup[]).forEach((k) => {
          month[k][m] = target[k][m];
          period[k][m] = planOf(target[k][m], before[k][m]);
        });
        return;
      }
      // Entry keeps its real sub-model targets. iPhone and Other take the shop's actual 1–20 share of Device.
      // Inter brand gets what is left, so the four groups add up to the Device target.
      const share = (k: PlanGroup) => (before.total[m] > 0 ? before[k][m] / before.total[m] : 0);
      month.entry[m] = target.entry[m];
      period.entry[m] = planOf(target.entry[m], before.entry[m]);
      (["iphone", "other"] as PlanGroup[]).forEach((k) => {
        month[k][m] = month.total[m] * share(k);
        period[k][m] = period.total[m] * share(k);
      });
      month.inter[m] = Math.max(month.total[m] - month.entry[m] - month.iphone[m] - month.other[m], 0);
      period.inter[m] = Math.max(period.total[m] - period.entry[m] - period.iphone[m] - period.other[m], 0);
    });
    return { month, before, period, daily };
  };

  const finish = (raw: Raw) => Object.fromEntries(keys.map((k) => {
    const metric = (m: keyof Amount) => {
      const period = raw.period[k][m];
      const split = splitDaily(period, weekdayCount, weekendCount, weight);
      const done = raw.daily.reduce((s, d, i) => (dates[i] <= latest ? s + d[k][m] : s), 0);
      const left = splitDaily(period - done, remainingWeekday, remainingWeekend, weight);
      return {
        month: raw.month[k][m],
        before: raw.before[k][m],
        period,
        weekday: split.weekday,
        weekend: split.weekend,
        done,
        achievement: period > 0 ? (done / period) * 100 : null,
        leftWeekday: left.weekday,
        leftWeekend: left.weekend,
        daily: dates.map((date, i) => ({
          date,
          weekend: types[i],
          target: types[i] ? split.weekend : split.weekday,
          actual: date <= latest ? raw.daily[i][k][m] : null,
        })),
      };
    };
    return [k, { net: metric("net"), qty: metric("qty") }];
  })) as Record<PlanGroup | "total", Record<keyof Amount, ReturnType<typeof metricShape>>>;

  const raws = input.shops.map(([code, shop]) => ({ code, shop, raw: shopRaw(code) }));
  // Area = sum of the shops, so each shop keeps its own mix.
  const areaRaw: Raw = { month: emptyGroups(), before: emptyGroups(), period: emptyGroups(), daily: dates.map(() => emptyGroups()) };
  raws.forEach(({ raw }) => keys.forEach((k) => metrics.forEach((m) => {
    areaRaw.month[k][m] += raw.month[k][m];
    areaRaw.before[k][m] += raw.before[k][m];
    areaRaw.period[k][m] += raw.period[k][m];
    raw.daily.forEach((d, i) => { areaRaw.daily[i][k][m] += d[k][m]; });
  })));
  const area = finish(areaRaw);
  const shops = raws.map(({ code, shop, raw }) => ({ code, shop, plan: finish(raw) }));
  return { dates, types, weight, weekdayCount, weekendCount, remainingWeekday, remainingWeekend, mix, area, shops };
}

// Type helper only: the shape returned for one group and one metric.
function metricShape() {
  return {
    month: 0, before: 0, period: 0, weekday: 0, weekend: 0, done: 0, achievement: null as number | null,
    leftWeekday: 0, leftWeekend: 0,
    daily: [] as Array<{ date: string; weekend: boolean; target: number; actual: number | null }>,
  };
}
