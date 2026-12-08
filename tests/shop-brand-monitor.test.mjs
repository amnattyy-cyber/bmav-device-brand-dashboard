import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
const require=createRequire(import.meta.url);
function load(path){const mod={exports:{}};const code=ts.transpileModule(readFileSync(new URL('../src/'+path,import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;new Function('require','exports',code)(name=>name==='./wow-periods'?load('wow-periods.ts'):name==='./stock-data'?load('stock-data.ts'):require(name),mod.exports);return mod.exports;}
const {default:Monitor,weekStart,isoWeek}=load('ShopBrandMonitor.tsx');
const React=require('react');const {renderToStaticMarkup}=require('react-dom/server');
test('ISO weeks cover year boundaries',()=>{assert.equal(weekStart('2027-01-01'),'2026-12-28');assert.equal(isoWeek('2027-01-01'),53);});
test('daily card computes one-day target and preserves unavailable stock',()=>{const data={latest:'2026-12-08',shops:[{code:'1',shop:'Test Shop',brand:'SAMSUNG',targetQty:310}],sales:[{date:'2026-12-08',code:'1',shop:'Test Shop',brand:'SAMSUNG',qty:5}],modelSales:[],stock:[]};const html=renderToStaticMarkup(React.createElement(Monitor,{data,brand:'SAMSUNG',shops:['1'],cutoff:'2026-12-08',live:true}));assert.match(html,/50.0%/);assert.match(html,/<td>—<\/td><td>10<\/td><td>5<\/td>/);assert.match(html,/WK 50/);assert.ok(!html.includes('NaN'));});
test('all-stock parser includes nonfocus and zero stock without changing focus parser',()=>{const {parseStockTable}=load('stock-data.ts');const rows=[['SHOP_CODE','SHOP','PRODUCT_CODE','PRODUCT_NAME','BRAND','CUSTOM_MODEL','BALANCE','AMOUNT'],['1','Test','x','H/S,APPLE,IPHONE 18,256GB','IPHONE','IPHONE 18 256GB','0','0']];assert.equal(parseStockTable(rows).length,0);assert.equal(parseStockTable(rows,false).length,1);});
