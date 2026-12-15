'use strict';
const assert=require('assert'), T=require('../../packages/engines/trace');
const text='Net,Layer,Width,Length\r\n"A,PAIR",Top,5,10\r\n"O""NE",Top,6,12\r\n"Multi\nLine",Top,7,20\r\n';
assert.strictEqual(T.detectDelimiter(text),',');
const g=T.parseDelimited(text,',',true),map=T.autoMapColumns(g.headers),r=T.recordsFromGrid(g,map);
assert.deepStrictEqual(r.map(x=>x.net),['A,PAIR','O"NE','Multi\nLine']);assert.deepStrictEqual(g.rows.map(x=>x.line),[2,3,4]);
for(const bad of ['"bad,Top,5,10','"bad"oops,Top,5,10','bad"x,Top,5,10','a,b,c,d,e']){
 const rows=T.parseDelimited('Net,Layer,Width,Length\n'+bad,',',true);assert.strictEqual(T.recordsFromGrid(rows,T.autoMapColumns(rows.headers)).length,0,bad);
}
const malformed=T.parseDelimited('"bad,header\nNet,Top,5,10',',',true);assert(malformed.invalidHeader);assert.strictEqual(T.recordsFromGrid(malformed,{net:0,layer:1,width:2,length:3}).length,0);
const nums=T.parseDelimited('Net,Layer,Width,Length\nN,Top,.127,1e+3',',',true);const nr=T.recordsFromGrid(nums,T.autoMapColumns(nums.headers))[0];assert.strictEqual(nr.widthsArr[0],0.127);assert.strictEqual(nr.length,1000);
console.log('PASS CSV 带引号字段、转义、跨行、自动分隔符及异常拒绝');
