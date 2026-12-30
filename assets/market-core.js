/* Pure market calculations and sample data; no external data requests. */
(function(root){
"use strict";
const stocks=[
["RELIANCE","Reliance Industries","Energy",1482.4,1460.6,4521800],["TCS","Tata Consultancy Services","IT",3521.8,3555.4,2181500],["INFY","Infosys","IT",1524.6,1492.9,5620500],["HDFCBANK","HDFC Bank","Banking",987.3,975.4,6241000],["ICICIBANK","ICICI Bank","Banking",1398.2,1405.3,3889000],["SBIN","State Bank of India","Banking",842.1,815.7,9680200],["BHARTIARTL","Bharti Airtel","Telecom",1785.5,1760.0,2890400],["LT","Larsen & Toubro","Industrial",3720.8,3680.0,1250890],["ITC","ITC","Consumer",418.2,423.7,9231000],["HINDUNILVR","Hindustan Unilever","Consumer",2420.1,2440.2,967000],["SUNPHARMA","Sun Pharma","Pharma",1718.4,1680.0,1813000],["DRREDDY","Dr. Reddy's Laboratories","Pharma",1249.8,1264.4,1100200],["TATASTEEL","Tata Steel","Metals",168.2,164.5,15300800],["HINDALCO","Hindalco","Metals",692.3,684.0,4210900],["MARUTI","Maruti Suzuki","Auto",12885.4,12970.0,417600],["M&M","Mahindra & Mahindra","Auto",3012.0,2945.0,2388200],["NTPC","NTPC","Energy",352.1,352.1,7032000],["POWERGRID","Power Grid","Energy",298.5,302.3,6892000],["AXISBANK","Axis Bank","Banking",1180.2,1162.0,4681200],["KOTAKBANK","Kotak Mahindra Bank","Banking",2080.3,2080.3,1560300],["WIPRO","Wipro","IT",266.8,272.0,7820100],["TITAN","Titan Company","Consumer",3520.1,3477.0,801200],["BAJFINANCE","Bajaj Finance","Finance",980.5,958.0,5639820],["ADANIPORTS","Adani Ports","Industrial",1405.0,1432.0,2450700]
].map(([symbol,name,sector,price,previous,volume])=>({symbol,name,sector,price,previous,volume,source:"sample"}));
const indices=[{name:"NIFTY 50",price:24742.30,pct:.64,movement:1},{name:"SENSEX",price:81336.54,pct:.48,movement:1},{name:"NIFTY BANK",price:55912.20,pct:.91,movement:1},{name:"NIFTY IT",price:37822.10,pct:-.35,movement:-1}];
const finite=(n)=>Number.isFinite(n);
const change=s=>s.price-s.previous;
const pct=s=>change(s)/s.previous*100;
const inr=n=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:2}).format(n);
const num=n=>new Intl.NumberFormat("en-IN",{maximumFractionDigits:2,minimumFractionDigits:2}).format(n);
const integer=n=>new Intl.NumberFormat("en-IN",{maximumFractionDigits:0}).format(n);
const signed=n=>(n>0?"+":"")+n.toFixed(2)+"%";
const color=n=>n>0?"positive":n<0?"negative":"neutral";
function applyQuotes(overrides){return stocks.map(s=>{const q=overrides?.[s.symbol];return q&&finite(q.price)&&q.price>0&&q.price<=1e8&&finite(q.previous)&&q.previous>0&&q.previous<=1e8&&Number.isSafeInteger(q.volume)&&q.volume>=0?{...s,price:q.price,previous:q.previous,volume:q.volume,source:"imported"}:{...s};});}
function parseCSV(input){
 if(typeof input!=="string"||input.length>100000)throw Error("CSV must be under 100 KB.");
 const lines=input.replace(/^\uFEFF/,"").trim().split(/\r?\n/).filter(l=>l.trim());
 if(lines.shift()?.trim().toLowerCase()!=="symbol,price,previous,volume")throw Error("Expected header: symbol,price,previous,volume");
 if(!lines.length)throw Error("No quote rows found.");
 const out=Object.create(null), symbols=new Set(stocks.map(s=>s.symbol));
 for(const [i,line] of lines.entries()){
 const row=line.split(",").map(x=>x.trim()); if(row.length!==4)throw Error("Invalid fields in row "+(i+2));
 const [symbol0,p,prev,v]=row,symbol=symbol0.toUpperCase(),price=Number(p),previous=Number(prev),volume=Number(v);
 if(!symbols.has(symbol)||Object.hasOwn(out,symbol))throw Error("Unknown or duplicate symbol in row "+(i+2));
 if(!/^\d+(\.\d{1,4})?$/.test(p)||!/^\d+(\.\d{1,4})?$/.test(prev)||!/^\d+$/.test(v)||!finite(price)||!finite(previous)||price<=0||previous<=0||price>1e8||previous>1e8||!Number.isSafeInteger(volume)||volume<0)throw Error("Invalid price or volume in row "+(i+2));
 out[symbol]={price,previous,volume};
 }
 return out;
}
function filterStocks(rows,{q="",sector="",min=0,max=Infinity,performance="",sort="symbol"}={}){
 const term=q.trim().toLowerCase();
 const result=rows.filter(s=>(!term||(s.symbol+" "+s.name).toLowerCase().includes(term))&&(!sector||s.sector===sector)&&s.price>=min&&s.price<=max&&(!performance||(performance==="up"?change(s)>0:performance==="down"?change(s)<0:change(s)===0)));
 const compare={up:(a,b)=>pct(b)-pct(a),down:(a,b)=>pct(a)-pct(b),volume:(a,b)=>b.volume-a.volume,price:(a,b)=>a.price-b.price,symbol:(a,b)=>a.symbol.localeCompare(b.symbol)};
 return result.sort(compare[sort]||compare.symbol);
}
function summary(rows){return rows.reduce((a,s)=>{a[change(s)>0?"up":change(s)<0?"down":"flat"]++;return a;},{up:0,down:0,flat:0});}
function sectors(rows){const groups={};for(const s of rows){(groups[s.sector]??=[]).push(pct(s));}return Object.entries(groups).map(([name,values])=>({name,pct:values.reduce((a,b)=>a+b,0)/values.length})).sort((a,b)=>b.pct-a.pct);}
function history(s,range){
 const length={"1W":7,"1M":22,"3M":63,"1Y":125}[range]||22;
 let seed=Array.from(s.symbol).reduce((a,c)=>a*31+c.charCodeAt(0),7)>>>0;
 const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const result=[];let close=s.price*(.92+rand()*.12);
 for(let i=0;i<length;i++){const open=close;close=Math.max(s.price*.65,open*(.991+rand()*.019));result.push({open,close,high:Math.max(open,close)*(1+rand()*.008),low:Math.min(open,close)*(1-rand()*.008)});}
 // Scale synthetic series to its illustrative closing price.
 const scale=s.price/result.at(-1).close;return result.map(o=>({open:o.open*scale,close:o.close*scale,high:o.high*scale,low:o.low*scale}));
}
function position(holding,s){const invested=holding.quantity*holding.cost,value=holding.quantity*s.price;return{invested,value,pnl:value-invested,returnPct:(value-invested)/invested*100};}
function returnCalc(buy,sell,qty,charges){if(![buy,sell,qty,charges].every(finite)||buy<=0||sell<0||!Number.isSafeInteger(qty)||qty<1||charges<0)throw Error("Enter valid prices, whole quantity and charges.");const invested=buy*qty,pnl=(sell-buy)*qty-charges;if(!finite(invested)||!finite(pnl))throw Error("Values are too large.");return{invested,pnl,returnPct:pnl/invested*100};}
function sipCalc(monthly,annual,years){if(![monthly,annual,years].every(finite)||monthly<=0||annual<=-100||annual>100||!Number.isInteger(years)||years<1||years>50)throw Error("Enter valid contribution, rate and years.");const n=years*12,r=Math.expm1(Math.log1p(annual/100)/12),invested=monthly*n,value=r===0?invested:monthly*Math.expm1(n*Math.log1p(r))/r;if(!finite(value))throw Error("Values are too large.");return{invested,value,gain:value-invested};}
const api={stocks,indices,change,pct,inr,num,integer,signed,color,applyQuotes,parseCSV,filterStocks,summary,sectors,history,position,returnCalc,sipCalc};if(typeof module==="object"&&module.exports)module.exports=api;else root.MarketCore=api;
})(typeof globalThis!=="undefined"?globalThis:this);
