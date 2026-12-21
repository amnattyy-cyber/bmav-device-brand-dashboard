import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(new URL("../src/shop-brand-wow-matrix.ts", import.meta.url), "utf8");
const javascript = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(javascript).toString("base64")}`;
const { buildShopBrandWowMatrix, formatMatrixDiff } = await import(moduleUrl);

const period = { baseStart: "2026-12-07", baseEnd: "2026-12-13", currentStart: "2026-12-14", currentEnd: "2026-12-20" };
const sale = (date, code, brand, qty, net = qty * 1000) => ({ date, code, shop: code, brand, qty, net });
const sales = [
  sale("2026-12-07", "A", "IPHONE", 3), sale("2026-12-14", "A", "IPHONE", 5),
  sale("2026-12-08", "A", "SAMSUNG", 4), sale("2026-12-20", "A", "OPPO", 1),
  sale("2026-12-09", "B", "SAMSUNG", 2), sale("2026-12-15", "B", "SAMSUNG", 2),
  sale("2026-12-21", "A", "IPHONE", 9), // outside both weeks
  sale("2026-12-10", "Z", "IPHONE", 7), // shop not shown
];
const shops = [["A", "Shop A"], ["B", "Shop B"], ["C", "Shop C"]];

test("shop rows split the WoW change by brand and keep shops with no sales", () => {
  const matrix = buildShopBrandWowMatrix(sales, shops, period, "qty", "BMA V - Central (Area)");
  const a = matrix.rows.find((row) => row.code === "A");
  assert.deepEqual([a.previous, a.current, a.diff], [7, 6, -1]);
  assert.equal(a.brands.IPHONE.diff, 2);
  assert.equal(a.brands.SAMSUNG.diff, -4);
  assert.equal(a.brands.OPPO.diff, 1);
  assert.ok(Math.abs(a.rate - (-1 / 7) * 100) < 1e-9);
  const c = matrix.rows.find((row) => row.code === "C");
  assert.deepEqual([c.previous, c.current, c.rate], [0, 0, null]);
  assert.equal(matrix.rows.at(-1).code, "C");
});

test("Area row is the sum of the shown shops and brand diffs add up to the total", () => {
  const matrix = buildShopBrandWowMatrix(sales, shops, period, "qty", "Area");
  assert.deepEqual([matrix.area.previous, matrix.area.current, matrix.area.diff], [9, 8, -1]);
  assert.deepEqual(matrix.brands, ["IPHONE", "SAMSUNG", "OPPO"]);
  matrix.rows.forEach((row) => {
    const sum = Object.values(row.brands).reduce((total, cell) => total + cell.diff, 0);
    assert.equal(sum, row.diff);
  });
});

test("Net mode uses Net Amount and short signed labels", () => {
  const matrix = buildShopBrandWowMatrix(sales, shops, period, "net", "Area");
  assert.equal(matrix.area.diff, -1000);
  assert.equal(formatMatrixDiff(-1000, "net"), "-1.0K");
  assert.equal(formatMatrixDiff(2_340_000, "net"), "+2.34M");
  assert.equal(formatMatrixDiff(0, "qty"), "0");
  assert.equal(formatMatrixDiff(13, "qty"), "+13");
});

test("U Chu Liang Building is left out of the table and the Area row", async () => {
  const { isExcludedMatrixShop } = await import(moduleUrl);
  const extra = [...sales, sale("2026-12-15", "80101347", "IPHONE", 2)];
  const matrix = buildShopBrandWowMatrix(extra, [...shops, ["80101347", "True Shop U Chu Liang Building"]], period, "qty", "Area");
  assert.equal(matrix.rows.some((row) => row.code === "80101347"), false);
  assert.equal(matrix.area.current, 8);
  assert.equal(isExcludedMatrixShop("99999999", "True Shop U Chu Liang Building"), true);
  assert.equal(isExcludedMatrixShop("80101349", "True Shop Silom Complex"), false);
});
