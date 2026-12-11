'use strict';const assert=require('assert'),fs=require('fs'),path=require('path');const {openPage,tick}=require('../helpers/open-page');
(async()=>{const c=openPage('unified.html',{syncCheck:true});await tick(100);try{
 const {w,d}=c;d.getElementById('dataUnit_dfmFanout').value='mil';const text=fs.readFileSync(path.join(__dirname,'../../sample/via_trace_airgap_sample.txt'),'utf8');
 assert(w.runFanoutEngine({tDfmFanout:text}).length>0);
 for(const block of [
  'Item 999 < Via >\nPadstack Name: GND\nNet: GND\n',
  'Item 999 < Via >\nOrigin-xy: [1.2.3, 2]\nPadstack Name: GND\nNet: GND\n',
  'Item 999 < Via >\nOrigin-xy: [1,2]\nPadstack Name: \nNet: GND\n',
  'Item 999 < Via >\nOrigin-xy: [1,2]\nPadstack Name: GND\nNet: GND\nCircle Drill: 1e-3\n',
  'Item 999 < Via >\nOrigin-xy: [1,2]\nPadstack Name: GND\nNet: GND\nCircle Drill: -1\n'
 ]){const results=w.runFanoutEngine({tDfmFanout:text+'\n'+block});assert.strictEqual(results.length,0,block);assert(w.State.results.fanout.unchecked);assert.strictEqual(w.State.results.fanout.pass,null);}
 assert.deepStrictEqual(c.errors,[]);console.log('PASS 待检扇出含损坏、截断或漏读 Via 时整项未检查');
}finally{c.close()}})().catch(e=>{console.error(e);process.exitCode=1});
