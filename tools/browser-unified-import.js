#!/usr/bin/env node
/* 真实浏览器：综合走线表格映射、无几何提示、真实附件导入、定位及 CSV 下载。
 * 需自行安装 playwright；PCB_CHECKER_FIXTURES_DIR 指向用户附件目录。
 * 可用 CHROMIUM_PATH 指定已安装 Chromium。只读取附件，不修改原文件。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const {spawn} = require('child_process');
const {chromium} = require('playwright');
const port = 8141, dir = process.env.PCB_CHECKER_FIXTURES_DIR;
if (!dir) throw new Error('请设置 PCB_CHECKER_FIXTURES_DIR');
const data = path.join(dir,'Data_01_trace.txt'), rules = path.join(dir,'rule_json_01-trace.json');
if (!fs.existsSync(data) || !fs.existsSync(rules)) throw new Error('缺少真实走线数据或规则附件');
(async()=>{
 const server=spawn(process.execPath,[path.join(__dirname,'../serve.js'),String(port)],{stdio:'ignore'});
 let browser;
 try {
  await new Promise(r=>setTimeout(r,700));
  browser=await chromium.launch(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']} : {});
  const pg=await browser.newPage({viewport:{width:1600,height:900},acceptDownloads:true}), errors=[],dialogs=[];
  pg.on('pageerror',e=>errors.push(e.message)); pg.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  pg.on('response',r=>{if(r.status()>=400)errors.push(`HTTP ${r.status()} ${r.url()}`)});
  pg.on('dialog',async dialog=>{dialogs.push(dialog.message());await dialog.accept()});
  await pg.goto(`http://localhost:${port}/unified.html`,{waitUntil:'load'});
  await pg.selectOption('#dataUnit_trace','micron');
  await pg.locator('#fileData_trace').setInputFiles({name:'table.csv',mimeType:'text/csv',buffer:Buffer.from('Net,Layer,Width,Length\nBROWSER_P,Top,127,254\nBROWSER_N,Top,127,254')});
  await pg.waitForSelector('#traceTableEditor:not([hidden])');
  assert.strictEqual(await pg.locator('#traceMap_net').inputValue(),'0');
  await pg.selectOption('#traceMap_length',''); await pg.selectOption('#traceMap_length','3');
  await pg.locator('#traceTableEditor button').click();
  await pg.locator('button[data-tab="tabDefects"]').click();
  assert((await pg.locator('#tblMasterDefectsBody').innerText()).includes('无几何'));
  console.log('PASS 真实浏览器上传表格、修改字段映射、检查及无几何提示');
  await pg.locator('button[data-tab="tabRules"]').click();
  await pg.selectOption('#cfgTraceImportUnit','micron');
  await pg.locator('#fileTraceRules').setInputFiles(rules);
  await pg.waitForFunction(()=>State.rules.traceSingle && State.rules.traceSingle.unit==='micron');
  assert(dialogs.some(x=>x.includes('文件标记 mil') && x.includes('µm')),'须提示用户确认文件标记与选择单位冲突');
  await pg.locator('button[data-tab="tabData"]').click();
  await pg.locator('#fileData_trace').setInputFiles(data);
  await pg.waitForFunction(()=>State.results.trace.checks && State.results.trace.checks.length>100,{timeout:60000});
  const realRows=await pg.evaluate(()=>State.results.trace.checks.filter(row=>row.item==='出线层线宽组合顺序').length);
  assert.strictEqual(realRows,171,'真实走线 Item 数量');
  await pg.locator('button[data-tab="tabDefects"]').click();
  const locate=pg.locator('#tblMasterDefectsBody button[data-category="trace"]').first();
  await locate.click();
  const focus=await pg.evaluate(()=>State.canvas.highlightTarget);
  assert(focus && Number.isFinite(focus.x) && Number.isFinite(focus.y),'真实走线未定位到坐标');
  await pg.locator('button[data-tab="tabAnalysis"]').click();
  await pg.getByRole('button',{name:'导出 CSV 清单'}).click();
  assert((await pg.locator('#txtModalExportContent').inputValue()).includes('走线检查'));
  const [download]=await Promise.all([pg.waitForEvent('download'),pg.locator('#btnModalDownload').click()]);
  const stream=await download.createReadStream(), chunks=[]; for await (const chunk of stream) chunks.push(chunk);
  assert(Buffer.concat(chunks).toString('utf8').includes('走线检查'));
  if (!download.suggestedFilename().endsWith('.csv')) console.log('注意：当前 Chromium 对中文下载名返回 ' + download.suggestedFilename());
  assert.deepStrictEqual(errors,[]);
  console.log('PASS 真实浏览器导入用户走线规则与数据、单位确认、缺陷定位及 CSV 文件下载');
 } finally {if(browser)await browser.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
