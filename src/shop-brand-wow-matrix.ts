export type MatrixSale = { date: string; code: string; shop: string; brand: string; qty: number; net: number };
export type MatrixMetric = "qty" | "net";
export type MatrixPeriod = { currentStart: string; currentEnd: string | null; baseStart: string; baseEnd: string | null };

export type MatrixCell = { previous: number; current: number; diff: number };
export type MatrixRow = {
  code: string;
  shop: string;
  previous: number;
  current: number;
  diff: number;
  rate: number | null;
  brands: Record<string, MatrixCell>;
};

export type ShopBrandWowMatrix = {
  metric: MatrixMetric;
  brands: string[];
  rows: MatrixRow[];
  area: MatrixRow;
};

// Shops Natty asked to leave out of this table (21 Dec 2026): True Shop U Chu Liang Building.
const excludedShopCodes = new Set(["80101347"]);
export function isExcludedMatrixShop(code: string, shop: string) {
  return excludedShopCodes.has(code) || /u\s*chu\s*liang/i.test(shop);
}

const inRange = (date: string, start: string, end: string | null) => end != null && date >= start && date <= end;

export function matrixRate(current: number, previous: number) {
  return previous > 0 ? ((current - previous) / previous) * 100 : null;
}

function emptyRow(code: string, shop: string): MatrixRow {
  return { code, shop, previous: 0, current: 0, diff: 0, rate: null, brands: {} };
}

function addSale(row: MatrixRow, brand: string, value: number, side: "previous" | "current") {
  const cell = row.brands[brand] ?? (row.brands[brand] = { previous: 0, current: 0, diff: 0 });
  cell[side] += value;
  row[side] += value;
}

function finish(row: MatrixRow) {
  row.diff = row.current - row.previous;
  row.rate = matrixRate(row.current, row.previous);
  Object.values(row.brands).forEach((cell) => { cell.diff = cell.current - cell.previous; });
  return row;
}

/**
 * Week-on-week by shop with the +/- split by brand.
 * Both weeks use the same number of days (the period already trims the base week),
 * every listed shop is kept even with no sales, and the Area row is the sum of the shown shops.
 */
export function buildShopBrandWowMatrix(
  sales: MatrixSale[],
  shops: Array<[code: string, shop: string]>,
  period: MatrixPeriod,
  metric: MatrixMetric,
  areaName: string,
): ShopBrandWowMatrix {
  const rowsByCode = new Map<string, MatrixRow>(shops
    .filter(([code, shop]) => !isExcludedMatrixShop(code, shop))
    .map(([code, shop]) => [code, emptyRow(code, shop)]));
  const area = emptyRow("AREA", areaName);

  sales.forEach((sale) => {
    const row = rowsByCode.get(sale.code);
    if (!row) return;
    const value = metric === "net" ? sale.net : sale.qty;
    if (inRange(sale.date, period.currentStart, period.currentEnd)) {
      addSale(row, sale.brand, value, "current");
      addSale(area, sale.brand, value, "current");
    } else if (inRange(sale.date, period.baseStart, period.baseEnd)) {
      addSale(row, sale.brand, value, "previous");
      addSale(area, sale.brand, value, "previous");
    }
  });

  const rows = [...rowsByCode.values()].map(finish)
    .sort((a, b) => b.current - a.current || b.previous - a.previous || a.shop.localeCompare(b.shop));
  finish(area);

  // Brand columns: biggest volume across both weeks first, brands with no sales in either week left out.
  const brands = Object.entries(area.brands)
    .filter(([, cell]) => cell.previous !== 0 || cell.current !== 0)
    .sort(([aBrand, a], [bBrand, b]) => (b.current + b.previous) - (a.current + a.previous) || aBrand.localeCompare(bBrand))
    .map(([brand]) => brand);

  return { metric, brands, rows, area };
}

/** Short signed text for a brand cell: whole units for QTY, baht in K/M for Net. */
export function formatMatrixDiff(value: number, metric: MatrixMetric) {
  if (value === 0) return "0";
  const sign = value > 0 ? "+" : "-";
  const size = Math.abs(value);
  if (metric === "qty") return `${sign}${Math.round(size).toLocaleString("en-US")}`;
  if (size >= 1_000_000) return `${sign}${(size / 1_000_000).toFixed(2)}M`;
  if (size >= 1_000) return `${sign}${(size / 1_000).toFixed(size >= 100_000 ? 0 : 1)}K`;
  return `${sign}${Math.round(size).toLocaleString("en-US")}`;
}
