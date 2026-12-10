'use strict';const assert=require('assert');const {openPage,tick}=require('../helpers/open-page');
(async()=>{const c=openPage('copper.html',{syncCheck:true});await tick(100);const w=c.w;try{
 const text='Item 9 < Via >\n Origin-xy: [0,0]\n Net: SIGNAL_P\n Padstack Name: SIG_X\n~~~~~~~~';
 w.CopperApp.UI.items=w.CopperCheck.parseBoardItems(text);assert(w.CopperApp.UI.items.length);w.CopperApp.runCheck();
 const rows=w.CopperApp.UI.result.groups.flatMap(g=>g.rows).filter(r=>r.isPadstackCheck);assert.strictEqual(rows.length,1);assert.strictEqual(rows[0].status,'未检查');assert.strictEqual(rows[0].reason,'无连接记录');
 assert.deepStrictEqual(c.errors,[]);console.log('PASS 约束单项页无连接记录的 Padstack 不再判符合');
}finally{c.close()}})().catch(e=>{console.error(e);process.exitCode=1});
