'use strict';const assert=require('assert');const {openPage,tick}=require('../helpers/open-page');
(async()=>{const c=openPage('unified.html',{syncCheck:true});await tick(100);const w=c.w;
try {
 const via=(x,net)=>({id:1,x,y:0,net,padstack:'P'}),trace=x=>({id:2,net:'N',layer:'Top',segments:[{x1:0,y1:0,x2:x,y2:0,width:1}]}),shape=x=>({id:3,layer:'Top',area:10,boundary:[{x1:0,y1:0,x2:x,y2:0}]});
 const a={vias:[via(1,'A')],traces:[trace(1)],shapes:[shape(1)],layers:['Top']};
 const b={vias:[via(1.001,'A'),via(1,'B'),via(1,'A')],traces:[trace(2),trace(1)],shapes:[shape(2),shape(1)],layers:['Top','L2']};
 const result=w.mergeUniquePcbElements([a,b]);assert.strictEqual(result.vias.length,3);assert.strictEqual(result.traces.length,2);assert.strictEqual(result.shapes.length,2);assert.strictEqual(result.layers.length,2);
 assert.deepStrictEqual(c.errors,[]);console.log('PASS 汇总去重保留亚 0.01 mil 近邻孔、不同网络及后续几何');
}finally{c.close()}})().catch(e=>{console.error(e);process.exitCode=1});
