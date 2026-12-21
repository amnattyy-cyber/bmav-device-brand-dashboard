import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const load = async (file, replace = {}) => {
  let javascript = ts.transpileModule(await readFile(new URL(`../src/${file}`, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  for (const [from, to] of Object.entries(replace)) javascript = javascript.replace(from, to);
  return `data:text/javascript;base64,${Buffer.from(javascript).toString("base64")}`;
};
const stockUrl = await load("stock-data.ts");
const plan = await import(await load("daily-plan.ts", { '"./stock-data"': JSON.stringify(stockUrl) }));
const targets = JSON.parse(await readFile(new URL("../src/december-targets.json", import.meta.url), "utf8"));
const models = JSON.parse(await readFile(new URL("../src/december-model-targets.json", import.meta.url), "utf8"));
const shops = targets.device.map((row) => [row.code, row.shop]);

test("21–31 Dec has 8 weekdays and 3 weekend/holiday days (26, 27, 31)", () => {
  const dates = plan.planDates(plan.decemberPlan);
  assert.equal(dates.length, 11);
  assert.deepEqual(dates.filter((d) => plan.isWeekendDay(d, plan.decemberPlan.holidays)), ["2026-12-26", "2026-12-27", "2026-12-31"]);
});

test("entry model names match sales names and target names", () => {
  assert.ok(plan.isEntryModel("HONOR PLAY 20A 4/64GB"));
  assert.ok(plan.isEntryModel("HONOR PLAY 20A 4G 4/64GB"));
  assert.ok(plan.isEntryModel("TECNO POP20 4G 4/64GB"));
  assert.ok(!plan.isEntryModel("HONOR PLAY 20A 4/128GB"));
  assert.ok(!plan.isEntryModel("GALAXY A17 4G 6/128GB"));
});

test("group targets add back to the December Device target and Entry is taken out of its brand", () => {
  const byShop = plan.groupTargetsByShop(targets.brands, models.rows);
  const sum = (key, m) => [...byShop.values()].reduce((s, g) => s + g[key][m], 0);
  assert.ok(Math.abs(sum("total", "net") - 120092698.62) < 1);
  const groups = sum("iphone", "net") + sum("entry", "net") + sum("inter", "net") + sum("other", "net");
  assert.ok(Math.abs(groups - sum("total", "net")) < 1);
  assert.ok(sum("entry", "qty") > 0);
});

test("plan basis gives month × 11/31 and weekend days carry the weight", () => {
  const sales = [
    { date: "2026-12-01", code: "80101068", shop: "", brand: "IPHONE", qty: 1, net: 100 },
    { date: "2026-12-06", code: "80101068", shop: "", brand: "IPHONE", qty: 1, net: 150 },
    { date: "2026-12-21", code: "80101068", shop: "", brand: "IPHONE", qty: 2, net: 60000 },
    { date: "2026-12-21", code: "80101068", shop: "", brand: "VIVO", qty: 1, net: 3000 },
  ];
  const modelSales = [{ date: "2026-12-21", code: "80101068", shop: "", brand: "VIVO", model: "VIVO Y05 4G 4/64GB", qty: 1, net: 3000 }];
  const result = plan.buildDailyPlan({ config: plan.decemberPlan, latest: "2026-12-21", shops, brandTargets: targets.brands, modelTargets: models.rows, sales, modelSales, basis: "plan" });
  assert.equal(result.weight, 1.5);
  assert.ok(Math.abs(result.area.total.net.period - (120092698.62 * 11) / 31) < 1);
  const t = result.area.total.net;
  assert.ok(Math.abs(t.weekday * 8 + t.weekend * 3 - t.period) < 0.01);
  assert.ok(Math.abs(t.weekend / t.weekday - 1.5) < 1e-9);
  assert.equal(result.area.entry.qty.done, 1);
  assert.equal(result.area.inter.qty.done, 0);
  assert.equal(result.area.iphone.qty.done, 2);
  assert.equal(result.remainingWeekday + result.remainingWeekend, 10);
  assert.equal(result.area.total.net.daily[1].actual, null);
  // Actual mix: Rama 3 sold only iPhone on 1–20, so iPhone takes its Device target minus Entry's own target; Inter gets the rest (0 here).
  const rama3 = result.shops.find((s) => s.code === "80101068").plan;
  const sum4 = (g, m) => ["iphone", "entry", "inter", "other"].reduce((s, k) => s + g[k][m].period, 0);
  assert.ok(Math.abs(rama3.iphone.net.period - rama3.total.net.period) < 0.01);
  assert.ok(rama3.entry.net.period > 0);
  assert.equal(rama3.inter.net.period, 0);
  // A shop with no sales: iPhone/Other 0, Entry from its targets, Inter the rest, groups add up to Device.
  const t21 = result.shops.find((s) => s.code === "80100478").plan;
  assert.equal(t21.iphone.qty.period, 0);
  assert.ok(t21.entry.qty.period > 0 && t21.inter.qty.period > 0);
  assert.ok(Math.abs(sum4(t21, "qty") - t21.total.qty.period) < 1e-6);
  const byTarget = plan.buildDailyPlan({ config: plan.decemberPlan, latest: "2026-12-21", shops, brandTargets: targets.brands, modelTargets: models.rows, sales, modelSales, basis: "plan", mix: "target" });
  const groupSum = ["iphone", "entry", "inter", "other"].reduce((s, k) => s + byTarget.area[k].net.period, 0);
  assert.ok(Math.abs(groupSum - byTarget.area.total.net.period) < 1);
  assert.ok(byTarget.area.inter.net.period > 0);
  const close = plan.buildDailyPlan({ config: plan.decemberPlan, latest: "2026-12-21", shops, brandTargets: targets.brands, modelTargets: models.rows, sales, modelSales, basis: "close" });
  assert.ok(Math.abs(close.area.total.net.period - (120092698.62 - 250)) < 1);
});
