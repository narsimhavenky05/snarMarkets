const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const c=require("../assets/market-core.js");

test("corrupt or oversized stored JSON fails closed",()=>{
 const fallback={safe:true};
 assert.equal(c.safeJSON("{",fallback),fallback);
 assert.equal(c.safeJSON(null,fallback),fallback);
 assert.equal(c.safeJSON(" ".repeat(c.MAX_STORAGE_CHARS+1),fallback),fallback);
 assert.deepEqual(c.safeJSON('{"safe":true}',null),fallback);
});
test("storage quote records are reconstructed from own allowed fields",()=>{
 const input=JSON.parse('{"__proto__":{"polluted":true},"TCS":{"price":100,"previous":90,"volume":10,"extra":"discard"},"INFY":{"price":1,"previous":1e-300,"volume":10},"RELIANCE":{"price":"100","previous":90,"volume":10}}');
 const clean=c.sanitizeQuotes(input);
 assert.equal(Object.getPrototypeOf(clean),null);
 assert.deepEqual(Object.keys(clean),["TCS"]);
 assert.deepEqual(clean.TCS,{price:100,previous:90,volume:10});
 assert.equal({}.polluted,undefined);
 assert.equal(c.applyQuotes(input).filter(x=>x.source==="imported").length,1);
 assert.equal(Object.keys(c.sanitizeQuotes(Object.create({TCS:{price:100,previous:99,volume:1}}))).length,0);
});
test("corrupted watchlist and oversized holdings/alerts are bounded",()=>{
 assert.deepEqual(c.sanitizeWatch(["TCS","TCS","<img>","constructor",null]),["TCS"]);
 const records=[{symbol:"TCS",quantity:1,cost:100,extra:"discard"},{symbol:"TCS",quantity:2,cost:200},{symbol:"INFY",quantity:1e12,cost:100},{symbol:"RELIANCE",quantity:2,cost:0}];
 assert.deepEqual(c.sanitizeHoldings(records),[{symbol:"TCS",quantity:2,cost:200}]);
 assert.equal(c.sanitizeAlerts(Array.from({length:200},()=>({symbol:"TCS",direction:"above",price:100}))).length,100);
 assert.deepEqual(c.sanitizeAlerts([{symbol:"TCS",direction:"invalid",price:100},{symbol:"TCS",direction:"above",price:Infinity}]),[]);
});
test("CSV rejects formula, markup, prototype, nonfinite and oversized input",()=>{
 const header="symbol,price,previous,volume\n";
 for(const bad of ["=TCS,100,99,1","<script>,100,99,1","constructor,100,99,1","TCS,=1+1,99,1","TCS,1e999,99,1","TCS,100,0.00001,1","TCS,100,99,9007199254740992","TCS,100,99,1,unexpected","TCS,100,99,1\nTCS,100,99,1"," ".repeat(100001)])assert.throws(()=>c.parseCSV(header+bad));
 assert.equal(c.parseCSV(header+"TCS,100.01,99.99,0").TCS.price,100.01);
});
test("unexpected object keys cannot select inherited functions",()=>{
 assert.equal(c.filterStocks(c.stocks,{sort:"constructor"}).length,24);
 assert.equal(c.filterStocks(c.stocks,{sort:"__proto__"}).length,24);
 assert.equal(c.history(c.stocks[0],"constructor").length,22);
});
test("calculators reject unbounded inputs, preserve ordinary cases",()=>{
 assert.throws(()=>c.returnCalc(1e-300,1e308,1,0));
 assert.throws(()=>c.returnCalc(10,20,1e12,0));
 assert.throws(()=>c.sipCalc(1e300,10,1));
 assert.equal(c.returnCalc(100,110,10,5).pnl,95);
});
test("embedded application exits before accessing local storage or initialization",()=>{
 const self={},top={},messages=[];
 const document={createElement:()=>({textContent:""}),body:{replaceChildren:el=>messages.push(el.textContent)}};
 const sandbox={window:{self,top},document,get localStorage(){throw Error("Storage should not be read in frame");}};
 vm.runInNewContext(fs.readFileSync(require.resolve("../assets/market.js"),"utf8"),sandbox);
 assert.match(messages[0],/opened directly/);
});
