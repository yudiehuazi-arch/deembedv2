'use strict';
const assert=require('assert'),fs=require('fs');const {openPage,tick}=require('../helpers/open-page');
(async()=>{const file=(process.env.PCB_CHECKER_FIXTURES_DIR ? require('path').join(process.env.PCB_CHECKER_FIXTURES_DIR, 'Data_01_trace.txt') : '');if(!fs.existsSync(file)){console.log('SKIP 真实走线附件不存在');return}
 const ctx=openPage('unified.html',{syncCheck:true});await tick(100);try{
  const {w}=ctx,text=fs.readFileSync(file,'utf8'), parsed=w.PourChecker.parsePcbElements(text);
  w.State.rules.traceLayers=[];const metrics=w.eval('UnifiedTraceMetrics').run(text,parsed.traces);
  const output=w.eval('UnifiedTraceDiff').run(parsed.traces,metrics,text,{layer:true,total:true,layerTol:1,totalTol:1});
  const source=w.TraceEngine.parseBlockText(text),nets=new Map();
  source.forEach(r=>{if(!nets.has(r.net))nets.set(r.net,new Map());const layer=w.unifiedTraceLayerAlias(r.layer),map=nets.get(r.net);assert(Number.isFinite(r.length));map.set(layer,(map.get(layer)||0)+r.length)});
  const expected=[];for(const [name,p] of nets){if(!/_P$/.test(name))continue;const neg=name.replace(/_P$/,'_N');if(!nets.has(neg))continue;const n=nets.get(neg),base=name.slice(0,-2);
   for(const key of new Set([...p.keys(),...n.keys()])){const pv=p.get(key)||0,nv=n.get(key)||0;expected.push({id:JSON.stringify(['diff-layer',base,key]),p:pv,n:nv,pass:p.has(key)&&n.has(key)&&Math.abs(pv-nv)<=1+1e-8});}
   expected.push({id:JSON.stringify(['diff-total',base]),p:[...p.values()].reduce((a,b)=>a+b,0),n:[...n.values()].reduce((a,b)=>a+b,0)});
  }
  assert.strictEqual(output.pending,0);assert.strictEqual(output.checks.length,expected.length);assert.strictEqual(output.checks.filter(x=>x.item==='差分总线长差').length,16);
  for(const x of expected){const row=output.checks.find(y=>y.id===x.id);assert(row,x.id);const m=row.actual.match(/(?:总)?P=([\d.]+) \/ (?:总)?N=([\d.]+)/);assert(m,row.actual);assert(Math.abs(+m[1]-x.p)<1e-5);assert(Math.abs(+m[2]-x.n)<1e-5);const pass=x.pass===undefined?Math.abs(x.p-x.n)<=1+1e-8:x.pass;assert.strictEqual(row.pass,pass,x.id)}
  console.log(`真实附件按假定 mil、1 mil 容差：${source.length} 条 Item、${expected.length} 项差分逐项对拍；不代表实际单位确认`);
  assert.deepStrictEqual(ctx.errors,[]);
 }finally{ctx.close()}})().catch(e=>{console.error(e);process.exitCode=1});
