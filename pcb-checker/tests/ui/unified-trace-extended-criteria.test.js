'use strict';
const assert=require('assert');const {openPage,tick}=require('../helpers/open-page');
(async()=>{const c=openPage('unified.html',{syncCheck:true});await tick(100);try{
 const {w,d}=c, TE=w.TraceEngine, m=w.eval('UnifiedTraceMetrics');
 d.getElementById('dataUnit_trace').value='mil';d.getElementById('cfgCheckLayerDiff').checked=false;d.getElementById('cfgCheckTotalDiff').checked=false;
 const make=(id,len,rad)=>`Item ${id} < Trace >\nSubset: Top\nNet: N${id}\nLength: ${len}\nArc seg: xy [${rad},0] xy [0,${rad}] Width (5)\nCenter-xy: [0,0] CCW\nRadius (${rad})\n`;
 const text=make(1,10,5)+make(2,20,10)+make(3,25,15)+make(4,35,25),parsed=w.PourChecker.parsePcbElements(text), records=TE.parseBlockText(text);
 const compare=(length,arc,directRule)=>{
  w.State.rules.traceLayers=[{layer:'Top',combos:'5',lenRange:length,minArc:arc}];
  const result=w.runTraceEngine({tTrace:text,parsedTrace:parsed});
  const expected=TE.runChecks(records,[{layer:'Top',enabled:true,...directRule}],null,{tol:0.001,checkWidth:false,checkLen:true,checkWidthLen:false,checkRad:true});
  for(const rec of records){const found=expected.recViol.get(rec.idx);const rows=result.filter(x=>x.objId===Number(rec.item));
   assert.strictEqual(rows.find(x=>x.item==='总线长').pass,!(found&&found.length));
   assert.strictEqual(rows.find(x=>x.item.includes('圆弧半径')).pass,!(found&&found.radius));}
 };
 compare('list:10,20,25','list:5,15',{checkLen:true,lenMode:'list',lengths:[10,20,25],checkRad:true,radMode:'list',radii:[5,15]});
 compare('mixed:10,20-30','range:5-15',{checkLen:true,lenMode:'mixed',lengths:[10],lenRanges:[{min:20,max:30}],checkRad:true,radMode:'range',radMin:5,radMax:15});
 for(const val of ['mixed:10oops,20','list:10-20','mixed:10,','mixed:NaN']) assert.strictEqual(m.lengthRule(val),null,val);
 for(const val of ['range:10','list:1-2','range:1-2,4','list:5oops']) assert.strictEqual(m.radiusRule(val),null,val);
 assert.strictEqual(m.radiusRule('1e1').radMin,10);assert(m.widthRules('5mil<=25mil'));assert(m.widthRules('5mm<=25mm'));
 w.State.rules.traceLayers[0].lenRange='mixed:10oops,20';const bad=w.runTraceEngine({tTrace:text,parsedTrace:parsed});assert(!bad.some(x=>x.item==='总线长'));assert(w.State.results.trace.uncheckedCount);
 assert.deepStrictEqual(c.errors,[]);console.log('PASS 综合走线列表、综合长度、列表及范围圆弧半径与单项引擎对拍');
}finally{c.close()}})().catch(e=>{console.error(e);process.exitCode=1});
