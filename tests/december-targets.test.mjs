import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

async function moduleUrl(name) {
  let source = await readFile(new URL(`../src/${name}.ts`, import.meta.url), "utf8");
  for (const match of [...source.matchAll(/import (\w+) from "\.\/(.+\.json)";/g)]) {
    const json = await readFile(new URL(`../src/${match[2]}`, import.meta.url), "utf8");
    source = source.replace(match[0], `const ${match[1]} = ${json};`);
  }
  let js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText;
  for (const match of [...js.matchAll(/from "\.\/(.*?)"/g)]) {
    js = js.replace(match[0], `from "${await moduleUrl(match[1])}"`);
  }
  return `data:text/javascript;base64,${Buffer.from(js).toString("base64")}`;
}

const { dashboardMonths, dashboardForMonth, fallbackData, sheetRefreshInterval } = await import(await moduleUrl("google-sheet-data"));
const { weekRanges, weekIndexForDate, comparableWeekPeriod } = await import(await moduleUrl("wow-periods"));
const targets = JSON.parse(await readFile(new URL("../src/december-targets.json", import.meta.url), "utf8"));
const close = (a, b) => assert.ok(Math.abs(a - b) < 0.00001, `${a} != ${b}`);

test("December target totals reconcile with both supplied workbooks", () => {
  assert.equal(targets.device.length,15);
  assert.equal(targets.brands.length,138);
  for (const group of [targets.device,targets.brands]) {
    close(group.reduce((s,r)=>s+r.targetNet,0),120092698.62);
    close(group.reduce((s,r)=>s+r.targetQty,0),4399.522390284312);
  }
  for (const shop of targets.device) {
    close(targets.brands.filter(r=>r.code===shop.code).reduce((s,r)=>s+r.targetNet,0),shop.targetNet);
  }
});
test("December uses 31 days and preserves November MoM sales and targets", () => {
  const sale={date:"2026-12-31",code:"80100478",shop:"True Shop Terminal 21",brand:"SAMSUNG",qty:1,net:100};
  const source={...fallbackData,sales:[sale,{...sale,date:"2026-11-30",qty:2,net:200}]};
  const dec=dashboardForMonth(source,"2026-12");
  assert.ok(dashboardMonths(source).includes("2026-12"));
  assert.equal(dec.totals.dailyNet.length,31);
  assert.equal(dec.totals.dailyNet[30],100);
  assert.equal(dec.totals.previousDailyNet[29],200);
  close(dec.totals.targetNet,120092698.62);
  close(dashboardForMonth(source,"2026-11").totals.targetNet,101290261.65);
  assert.equal(weekRanges[weekIndexForDate("2026-12-31")].id,"Week 53");
});
