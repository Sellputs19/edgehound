// Stats > Boosts test (Dec 25 2026): node tests/boosts.js src/app.html  (needs jsdom). Fake sheet, no real data.
const {JSDOM}=require("jsdom"); const fs=require("fs"); const a=require("assert");
const html=fs.readFileSync(process.argv[2],"utf8");
const fx=JSON.parse(fs.readFileSync(__dirname+"/fixture.json","utf8"));
// Wagers A:AF rows: A date .. L result, M profit, Z bonus, AC CLV, AE EV when bet, AF boost
const W=(date,book,sel,mkt,odds,stake,res,profit,clv,ev,boost,bonus)=>{ const r=Array(32).fill(""); Object.assign(r,{0:date,1:"User",2:book,3:"NFL",4:"A @ B",5:sel,6:mkt,7:"0",8:String(odds),9:String(stake),10:"Cash",11:res,12:profit==null?"":String(profit),25:bonus||"",28:clv==null?"":clv+"%",30:ev==null?"":String(ev),31:boost==null?"":String(boost)}); return r; };
const wag=[W("12/24/26","FanDuel","Eagles","Moneyline",376,5,"Win",18.8,33.2,30.29,50),
  W("12/24/26","DraftKings","Packers","Spread",127,20,"Loss",-20,12.5,19.46,50),
  W("12/24/26","BetMGM","3 legs (20% boost)","Parlay",567,40,"Pending",null,null,11.09,20),
  W("10/1/26","FanDuel","old parlay","Parlay",600,10,"Loss",-10,null,null,null),
  W("10/2/26","FanDuel","Joe over 20.5","Prop",-110,10,"Win",9.09,null,null,null),
  W("12/20/26","BetRivers","Rams","Spread",108,25,"Win",26.95,9.18,null,null)];
const sheet=Object.assign({},fx,{"Wagers!A2:AF5000":fx["Wagers!A2:AF5000"].concat(wag),"Sharp_Scan!A2:X250":[],"Sharp_Scan!A2:X3000":[]});
const errs=[];
const mcp={callTool:async(srv,tool,inp)=>{ if(tool==="get_values") return {payload:{values:sheet[inp.range]||[]}}; return {payload:{}}; }};
const dom=new JSDOM(html,{runScripts:"dangerously",pretendToBeVisual:true,url:"https://x.test/",beforeParse(w){ w.claude={use:async()=>mcp}; w.scrollTo=()=>{};
  w.addEventListener("error",e=>errs.push(String(e.error&&e.error.stack||e.message))); w.console.error=(...x)=>errs.push(x.join(" ")); }});
const w=dom.window, d=w.document, $=s=>d.querySelector(s), sleep=ms=>new Promise(r=>setTimeout(r,ms));
const click=e=>e.dispatchEvent(new w.MouseEvent("click",{bubbles:true}));
(async()=>{
  await sleep(1200);
  // header counts open their screens (Dec 29 2026)
  { const sp=t=>[...$("#stats").querySelectorAll("span.go")].find(x=>x.textContent.includes(t));
    a.ok(sp("Open bets")&&sp("Picks to look at")&&![...$("#stats").querySelectorAll("span.go")].some(x=>/Your unit/.test(x.textContent)),"two tappable counts");
    click(sp("Open bets")); await sleep(100); a.ok(!$("#v-open").classList.contains("hidden")&&$("#v-picks").classList.contains("hidden"),"Open bets count opens Open bets");
    click(sp("Picks to look at")); await sleep(100); a.ok(!$("#v-picks").classList.contains("hidden")&&$("#v-open").classList.contains("hidden"),"Picks count opens Picks"); }
  // History time frame has Yesterday: the Arizona day before today (Dec 30 2026)
  { const n=Date.now(), t=Math.floor(w.azSerial(n)), r=w.frameRange("yest",n); a.ok(r.from===t-1&&r.to===t-1,"Yesterday is the day before today");
    click($("#t-hist")); await sleep(150);
    const opts=[...$("#hist").querySelectorAll("select option")].map(o=>o.textContent); console.log("FRAMES:",opts.slice(0,4)); a.ok(opts.includes("Yesterday"),"Yesterday in the dropdown"); }
  click($("#t-stats")); await sleep(200);
  // Profit tile: tap for dollars, tap again for units (Dec 30 2026); the Bankroll tile says open bets aren't counted
  { const pt=()=>[...$("#statsview").querySelectorAll(".big>div")].find(d=>d.firstChild&&d.firstChild.textContent==="Profit");
    const u0=pt().querySelector("b").textContent; console.log("PROFIT:",u0,"|",pt().textContent); a.ok(/u$/.test(u0)&&/tap for dollars/.test(pt().textContent),"starts in units");
    click(pt()); await sleep(50); const d1=pt().querySelector("b").textContent; console.log("PROFIT $:",d1,"|",pt().textContent);
    a.strictEqual(d1,"+$"+Math.round(parseFloat(u0)*75).toLocaleString("en-US"),"dollars = units x $75"); a.ok(/\$75 a unit\) · tap for units/.test(pt().textContent));
    click(pt()); await sleep(50); a.strictEqual(pt().querySelector("b").textContent,u0,"back to units");
    const bk=[...$("#statsview").querySelectorAll(".big>div")].find(d=>d.firstChild&&d.firstChild.textContent==="Bankroll"); console.log("BANKROLL:",bk.textContent);
    a.ok(!/plus .* open bet/.test(bk.textContent),"no 'plus' open bets"); }
  a.ok($("#st-sec-boost"),"Boosts chip"); click($("#st-sec-boost")); await sleep(200);
  const t=$("#statsview").textContent; console.log("BOOSTS:",t);
  const rowsOf=h=>{ const hs=[...$("#statsview").querySelectorAll("h2")].find(x=>x.textContent===h); let n=hs.nextElementSibling; while(n&&!n.querySelector("table")) n=n.nextElementSibling;
    return [...n.querySelectorAll("tbody tr")].map(tr=>[...tr.children].map(td=>td.textContent)); };
  const res=rowsOf("Results"); console.log(res);
  a.deepStrictEqual(res.map(r=>r[0]),["Boosted singles","Boosted parlays","Other parlays","Props","All"],"groups (plain scan bet left out)");
  a.deepStrictEqual(res[0],["Boosted singles","2","2","-$1.20","-4.8%"]);
  a.deepStrictEqual(res[1],["Boosted parlays","1","0","–","–"]);
  a.deepStrictEqual(res[4],["All","5","4","-$2.11","-4.7%"]);
  const ed=rowsOf("Edge"); console.log(ed);
  a.deepStrictEqual(ed[0].slice(0,3),["Boosted singles","+24.9%","+22.9%"]);
  a.deepStrictEqual(ed[2],["Other parlays","–","–","–","0"]);
  const ex=rowsOf("Expected vs actual"); console.log(ex);
  // Eagles: p=1.3029/4.76=.27372 exp=.27372*18.8-.72628*5=1.5145 ; Packers: p=1.1946/2.27=.52626 exp=.52626*25.4-.47374*20=3.8920 -> 5.41
  a.deepStrictEqual(ex.map(r=>r.slice(0,4)),[["Boosted singles","2","+$5.41","-$1.20"],["All","2","+$5.41","-$1.20"]]);
  a.ok(/Only 2 bets have a CLV so far/.test(t),"few CLV"); a.ok(/behind expected on 2 bets\. That's inside the normal swing/.test(t),"verdict");
  a.ok(/2 have no EV when bet and 3 have no CLV yet/.test(t),"missing data line");
  a.ok(!/Rams/.test(t));
  // choice kept on this phone
  click($("#t-picks")); await sleep(50); click($("#t-stats")); await sleep(100);
  a.ok(/Boosts and parlays/.test($("#statsview").textContent),"section kept");
  console.log("ERRS:",errs); a.deepStrictEqual(errs.filter(e=>!/scrollTo/.test(e)),[]);
  console.log("ALL OK"); process.exit(0);
})().catch(e=>{ console.error("FAIL",e); process.exit(1); });
