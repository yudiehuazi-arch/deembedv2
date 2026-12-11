'use strict';
const assert=require('assert');const {openPage,tick}=require('../helpers/open-page');
(async()=>{const ctx=openPage('unified.html',{syncCheck:true});await tick(100);try{const {w}=ctx;
 const defect={via:{id:2,net:'GND',origin:[0,0]},trace:{id:3,net:'A',subset:'L2'},isGndVia:true,evalDist:4.01554,threshold:4.01575};
 for(const [mode,label] of [['pad_to_trace','焊盘边缘到走线边缘'],['drill_to_trace','一钻孔壁到走线边缘'],['center_to_trace','孔中心到走线边缘'],['center_to_center','孔中心到走线中心']]){
  const result=w.unifiedDfmTraceResult(defect,mode);assert(result.item.includes(label));assert(result.reason.includes(label));assert.strictEqual(result.actual,'4.01554 mil');assert.strictEqual(result.rule,'≥ 4.01575 mil');assert.strictEqual(result.deviation,'-0.00021 mil');assert(!result.reason.includes('穿过'));
 }
 const pad=w.unifiedDfmPadPairResult({gndVia:{id:1,origin:[0,0]},sigVia:{id:2},padAirgap:5.99978,threshold:6,ruleName:'默认'});assert.strictEqual(pad.actual,'5.99978 mil');assert.strictEqual(pad.rule,'≥ 6 mil');assert.strictEqual(pad.deviation,'-0.00022 mil');
 assert.deepStrictEqual(ctx.errors,[]);console.log('PASS 综合 DFM 四种测量口径、未确定层跨和高精度结果');
}finally{ctx.close()}})().catch(e=>{console.error(e);process.exitCode=1});
