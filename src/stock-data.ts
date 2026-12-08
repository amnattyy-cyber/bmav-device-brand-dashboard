export type StockRow = {
  code: string;
  shop: string;
  productCode: string;
  productName: string;
  brand: string;
  model: string;
  submodel?: string;
  balance: number;
  amount: number;
};

export const focusModels = [
  { key: "infinix-smart20-4-64", label: "Infinix Smart 20 4/64GB", brand: "INFINIX", salesNames: ["INFINIX SMART 20 4G 4/64GB"], stockPrefixes: ["H/S,INFINIX,SMART 20,4G,4/64GB"] },
  { key: "honor-play20a-4-64", label: "Honor Play 20A 4/64GB", brand: "HONOR", salesNames: ["HONOR PLAY 20A 4G 4/64GB", "HONOR PLAY20A 4G 4/64GB"], stockPrefixes: ["H/S,HONOR,PLAY 20A,4G,4/64GB", "H/S,HONOR,PLAY20A,4G,4/64GB", "H/S,HONOR,PLAY 20A,4G,4/64", "H/S,HONOR,PLAY20A,4G,4/64"] },
  { key: "samsung-a07s-4-64", label: "Samsung A07s 4/64GB", brand: "SAMSUNG", salesNames: ["GALAXY A07S 4G 4/64GB"], stockPrefixes: ["H/S,SS,GALAXY A07S,4G,4/64GB"] },
  { key: "vivo-y05-4-64", label: "vivo Y05 4/64GB", brand: "VIVO", salesNames: ["VIVO Y05 4G 4/64GB"], stockPrefixes: ["H/S,VIVO,Y05,4G,4/64"] },
  { key: "oppo-a6c-4-64", label: "OPPO A6C 4/64GB", brand: "OPPO", salesNames: ["OPPO A6C 4G 4/64GB"], stockPrefixes: ["H/S,OPPO,A6C,4G,4/64"] },
  { key: "vivo-y11d-4-128", label: "vivo Y11D 4/128GB", brand: "VIVO", salesNames: ["VIVO Y11D 4G 4/128GB"], stockPrefixes: ["H/S,VIVO,Y11D,4G,4/128"] },
  { key: "infinix-smart20-4-128", label: "Infinix Smart 20 4/128GB", brand: "INFINIX", salesNames: ["INFINIX SMART 20 4G 4/128GB"], stockPrefixes: ["H/S,INFINIX,SMART 20,4G,4/128GB"] },
  { key: "xiaomi-redmi-a7-pro-4-64", label: "Xiaomi Redmi A7 Pro 4/64GB", brand: "XIAOMI", salesNames: ["REDMI A7 PRO 4G 4/64GB"], stockPrefixes: ["H/S,XIAOMI,REDMI A7 PRO,4G,4/64GB"] },
  { key: "samsung-a08-4-64", label: "Samsung A08 4/64GB", brand: "SAMSUNG", salesNames: ["GALAXY A08 4G 4/64GB"], stockPrefixes: ["H/S,SS,GALAXY A08,4G,4/64GB"] },
  { key: "tecno-pop20c-4-64", label: "TECNO POP 20C 4/64GB", brand: "TECNO", salesNames: ["TECNO POP 20C 4G 4/64GB", "TECNO POP20C 4G 4/64GB", "TECNO POP20 4G 4/64GB"], stockPrefixes: ["H/S,TECNO,POP20C,4G,4/64", "H/S,TECNO,POP 20C,4G,4/64", "H/S,TECNO,POP20C,4G,4/64GB", "H/S,TECNO,POP 20C,4G,4/64GB"] },
] as const;

export type FocusStockKey = typeof focusModels[number]["key"];

function findHeader(headers: string[], aliases: string[]) {
  const normalized = headers.map((header) => header.trim().toUpperCase());
  return aliases.map((alias) => normalized.indexOf(alias.toUpperCase())).find((index) => index >= 0) ?? -1;
}

function numeric(value: string | undefined) {
  const cleaned = String(value ?? "").replace(/[^0-9.-]/g, "");
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

// Handsets are named "H/S,…"; iPads are named "IPAD,…".
const isDevice = (productName: string) => /^(H\/S|IPAD),/i.test(productName);

function normalizedName(value: string) {
  return value.trim().toUpperCase().replace(/\s*,\s*/g, ",").replace(/\s+/g, " ");
}

export function focusSalesKey(model: string): FocusStockKey | null {
  const normalized = normalizedName(model);
  return focusModels.find((definition) => definition.salesNames.some((name) => normalized === name))?.key ?? null;
}

export function focusStockKey(productName: string): FocusStockKey | null {
  const normalized = normalizedName(productName);
  if (!normalized.startsWith("H/S,")) return null;
  return focusModels.find((definition) => definition.stockPrefixes.some((prefix) => normalized === prefix || normalized.startsWith(`${prefix},`)))?.key ?? null;
}

export function parseStockTable(table: string[][], focusOnly = true): StockRow[] {
  if (table.length < 2) return [];
  const headers = table[0];
  const columns = {
    code: findHeader(headers, ["SHOP_CODE", "SHOP CODE"]),
    shop: findHeader(headers, ["SHOP", "SHOP_NAME", "SHOP NAME"]),
    productCode: findHeader(headers, ["PRODUCT_CODE", "PRODUCT CODE"]),
    productName: findHeader(headers, ["PRODUCT_NAME", "PRODUCT NAME"]),
    brand: findHeader(headers, ["BRAND"]),
    model: findHeader(headers, ["CUSTOM_MODEL", "MODEL"]),
    balance: findHeader(headers, ["BALANCE", "STOCK", "STOCK QTY"]),
    amount: findHeader(headers, ["AMOUNT", "STOCK AMOUNT"]),
  };
  const missing = Object.entries(columns).filter(([, index]) => index < 0).map(([name]) => name);
  if (missing.length) throw new Error(`Missing Data Stock column: ${missing.join(", ")}`);

  const submodel = findHeader(headers, ["CUSTOM_SUBMODEL"]);

  return table.slice(1).map((row) => ({
    ...(submodel >= 0 ? { submodel: String(row[submodel] ?? "").trim() } : {}),
    code: String(row[columns.code] ?? "").trim(),
    shop: String(row[columns.shop] ?? "").trim(),
    productCode: String(row[columns.productCode] ?? "").trim(),
    productName: String(row[columns.productName] ?? "").trim(),
    brand: String(row[columns.brand] ?? "").trim().toUpperCase(),
    model: String(row[columns.model] ?? "").trim(),
    balance: numeric(row[columns.balance]),
    amount: numeric(row[columns.amount]),
  })).filter((row) => row.code && row.shop && row.model && (focusOnly ? focusStockKey(row.productName) && row.balance > 0 : isDevice(row.productName)));
}

// Keep each brand together and share the sales order with the stock monitor.
export function sortFocusBySales<T extends { brand: string; total: { qty: number; net: number } }>(
  rows: readonly T[], metric: "qty" | "net",
): T[] {
  const totals = new Map<string, number>();
  for (const row of rows) totals.set(row.brand, (totals.get(row.brand) ?? 0) + row.total[metric]);
  return [...rows].sort((a, b) => {
    if (a.brand !== b.brand) {
      if (a.brand === "SAMSUNG") return -1;
      if (b.brand === "SAMSUNG") return 1;
      return (totals.get(b.brand) ?? 0) - (totals.get(a.brand) ?? 0) || a.brand.localeCompare(b.brand);
    }
    return b.total[metric] - a.total[metric];
  });
}

export type StockFeed = {
  updatedAt?: string;
  fields: string[];
  dicts: Record<string, string[]>;
  rows: number[][];
};

// Feed of the B5 Stock Command Center: dictionary-coded fields, then balance and amount.
// Only sellable BMA V devices are kept, so demo units are left out.
export function stockFeedToTable(feed: StockFeed, area = "BMA V - Central"): string[][] {
  const names = ["SHOP_CODE", "SHOP", "PRODUCT_CODE", "PRODUCT_NAME", "BRAND", "CUSTOM_MODEL", "CUSTOM_SUBMODEL"];
  const index = Object.fromEntries(feed.fields.map((field, position) => [field, position]));
  const missing = [...names, "AREA", "PRODUCT_GROUP_GP"].filter((name) => index[name] === undefined || !feed.dicts[name]);
  if (missing.length) throw new Error(`Missing stock feed field: ${missing.join(", ")}`);
  const value = (row: number[], name: string) => feed.dicts[name][row[index[name]]] ?? "";
  const balance = feed.fields.length;
  const rows = feed.rows
    .filter((row) => value(row, "AREA") === area && isDevice(value(row, "PRODUCT_NAME")) && !value(row, "PRODUCT_GROUP_GP").startsWith("DEMO"))
    .map((row) => [...names.map((name) => value(row, name)), String(row[balance]), String(row[balance + 1])]);
  return [[...names, "BALANCE", "AMOUNT"], ...rows];
}
