// Change result test (Dec 27 2026): node tests/result.js src/app.html  (needs jsdom). Every settled bet in History has Change result;
// it writes Result (L), Settled (P), clears Cash Out ($) (AA) when leaving a cash out, notes the change in AD, and refuses if the row
// changed on the sheet. Fake sheet only.
const {JSDOM}=require("jsdom"); const fs=require("fs"); const a=require("assert");
const html=fs.readFileSync(process.argv[2],"utf8");
const fx=JSON.parse(fs.readFileSync(__dirname+"/fixture.json","utf8"));
const base=fx["Wagers!A2:AF5000"], R0=base.length+2;
const today=new Date().toLocaleDateString("en-US",{timeZone:"America/Phoenix",month:"numeric",day:"numeric",year:"2-digit"});
const W=(sel,mkt,odds,stake,res,profit,o)=>{ const r=Array(32).fill(""); Object.assign(r,{0:today,1:"User",2:"FanDuel",3:"NBA",4:"A"+sel+" @ B"+sel,5:sel,6:mkt,7:"0",8:String(odds),9:String(stake),10:"Cash",11:res,12:profit==null?"":String(profit),15:res&&res!=="Pending"?"TRUE":"FALSE"},o||{}); return r; };
const wag=[W("WinBet","Moneyline",-110,50,"Win",45.45),                    // R0
  W("LossBet","Moneyline",150,50,"Loss",-40,{25:"10"}),                     // R0+1  $10 bonus part
  W("CashBet","Moneyline",200,50,"Cash Out",-20,{26:"30"}),                 // R0+2
  W("PushBet","Spread",-110,20,"Push",0),                                   // R0+3
  W("OpenBet","Moneyline",-110,20,"Pending",null),                          // R0+4
  W("ParlayBet","Parlay",600,25,"Loss",-25,{29:"Auto 12/27 1:00 PM: Loss, leg 2 lost"})]; // R0+5
const rows=base.concat(wag);
const sheet=Object.assign({},fx,{"Wagers!A2:AF5000":rows,"Pinnacle_Lines!A2:X1500":[],"Sharp_Scan!A2:X250":[],"Sharp_Scan!A2:X3000":[]});
const writes=[], errs=[];
const mcp={callTool:async(srv,tool,inp)=>{ if(tool==="get_values"){ let v=sheet[inp.range];
    if(v===undefined&&inp.range==="Wagers!A1:A5000") v=[["Date"]].concat(rows.map(r=>[r[0]]));
    const m=/^Wagers!E(\d+):L\1$/.exec(inp.range); if(v===undefined&&m){ const r=rows[+m[1]-2]; v=r?[r.slice(4,12)]:[]; }
    const ma=/^Wagers!A(\d+):L\1$/.exec(inp.range); if(v===undefined&&ma){ const r=rows[+ma[1]-2]; v=r?[r.slice(0,12)]:[]; }
    return {payload:{values:v||[]}}; }
  writes.push({tool,range:inp.range,values:inp.values}); return {payload:{}}; }};
const dom=new JSDOM(html,{runScripts:"dangerously",pretendToBeVisual:true,url:"https://x.test/",beforeParse(w){ w.claude={use:async()=>mcp}; w.scrollTo=()=>{};
  w.addEventListener("error",e=>errs.push(String(e.error&&e.error.stack||e.message))); w.console.error=(...x)=>errs.push(x.join(" ")); }});
const w=dom.window, d=w.document, $=s=>d.querySelector(s), sleep=ms=>new Promise(r=>setTimeout(r,ms));
const click=e=>e.dispatchEvent(new w.MouseEvent("click",{bubbles:true}));
const card=sel=>[...d.querySelectorAll("#hist .card")].find(c=>c.querySelector(".sel")&&c.querySelector(".sel").textContent.startsWith(sel));
const btn=(c,t)=>[...c.querySelectorAll("button")].find(b=>b.textContent===t);
const wr=row=>{ const o={}; writes.filter(x=>new RegExp("^Wagers!([A-Z]+)"+row+"$").test(x.range)).forEach(x=>{ o[x.range.match(/^Wagers!([A-Z]+)/)[1]]=x.values[0][0]; }); return o; };
async function change(sel,to){ const c=card(sel); a.ok(c,sel+" card shown"); click(btn(c,"Change result")); await sleep(30);
  const f=card(sel).querySelector("form"); a.ok(f,sel+": form open");
  const chips=[...f.querySelectorAll(".chip")].map(b=>b.textContent);
  click([...f.querySelectorAll(".chip")].find(b=>b.textContent===to)); await sleep(10);
  const note=f.querySelector("p.mu").textContent;
  f.dispatchEvent(new w.Event("submit",{bubbles:true,cancelable:true})); await sleep(300);
  return {chips,note,msg:f.querySelector("div.full:last-child")?f.querySelector("div.full:last-child").textContent:""}; }
(async()=>{
  await sleep(1200); click($("#t-hist")); await sleep(300);
  { const s=d.querySelector("#h-frame"); s.value="today"; s.dispatchEvent(new w.Event("change",{bubbles:true})); await sleep(50); }
  ["WinBet","LossBet","CashBet","PushBet","ParlayBet"].forEach(s=>a.ok(card(s)&&btn(card(s),"Change result"),s+" has Change result"));
  a.ok(card("OpenBet")&&!btn(card("OpenBet"),"Change result"),"an open bet has no Change result");
  a.ok(btn(card("WinBet"),"Fix payout")&&btn(card("CashBet"),"Change amount"),"Fix payout and Change amount still there");

  let r=await change("WinBet","Loss");
  a.deepStrictEqual(r.chips,["Loss","Push","Pending"],"a win can go to loss, push or pending");
  a.ok(/Profit becomes -\$50\.00 \(now \+\$45\.45\)/.test(r.note),"loss preview: "+r.note);
  let x=wr(R0); a.strictEqual(x.L,"Loss"); a.strictEqual(x.P,true); a.ok(!("AA" in x),"no cash out cell on a win"); a.ok(/^Hand .*changed Win to Loss in EdgeHound$/.test(x.AD),"AD note: "+x.AD);
  a.ok(writes.filter(x=>x.range===`Wagers!I${R0}`).length===0,"odds untouched");

  r=await change("LossBet","Win"); a.ok(/Profit becomes \+\$75\.00/.test(r.note),"win preview on +150 $50: "+r.note);
  x=wr(R0+1); a.strictEqual(x.L,"Win"); a.strictEqual(x.P,true);

  r=await change("CashBet","Push"); a.deepStrictEqual(r.chips,["Win","Loss","Push","Pending"]); a.ok(/The \$30\.00 cash out amount is cleared/.test(r.note),r.note);
  x=wr(R0+2); a.strictEqual(x.L,"Push"); a.strictEqual(x.P,true); a.strictEqual(x.AA,"","Cash Out ($) cleared"); a.ok(/changed Cash Out to Push/.test(x.AD));

  r=await change("ParlayBet","Pending"); a.ok(/back to Open bets/.test(r.note)&&/next scan grades it again/.test(r.note),r.note);
  x=wr(R0+5); a.strictEqual(x.L,"Pending"); a.strictEqual(x.P,false,"Settled FALSE so it's open again");

  // the row changed on the sheet since the page loaded: nothing is written
  rows[R0+3-2][11]="Win"; const n0=writes.length;
  r=await change("PushBet","Loss"); a.strictEqual(writes.length,n0,"nothing written when the result changed on the sheet");
  a.ok(/no longer shows this bet as Push/.test(r.msg),"says why: "+r.msg);

  a.strictEqual(w.resultProfit({odds:-110,stake:50,stakeType:"Bonus",bonus:50},"Loss"),0,"all-bonus loss is 0, as the sheet");
  { // weekly transfer plan: only books more than one max bet ($150) off target are listed (Dec 28 2026, Kyle: "Use the $150 band")
    const mv=(book,target,cash,open)=>({book,target:String(target),cash:String(cash),open:String(open||0),days:"15"});
    const today={books:[],moves:[mv("BetRivers",630,773),mv("Bally Bet",980,1125),mv("Caesars",210,275,5),mv("Fanatics",280,299)]};
    const p=w.transferPlan(today); a.strictEqual(p.ins.length+p.outs.length,0,"Dec 28 numbers: nothing to move");
    const p2=w.transferPlan({books:[],moves:[mv("BetRivers",630,800),mv("BetMGM",700,540)]});
    a.deepStrictEqual(Array.from(p2.outs,x=>x.book+" "+x.amt),["BetRivers 170"],"over $150: take out"); a.deepStrictEqual(Array.from(p2.ins,x=>x.book+" "+x.amt),["BetMGM 160"],"over $150: put in"); }
  if(errs.length){ console.log("ERRORS",errs); process.exit(1); }
  console.log("RESULT TEST OK"); process.exit(0);
})().catch(e=>{ console.log("FAIL",e.message, errs); process.exit(1); });
