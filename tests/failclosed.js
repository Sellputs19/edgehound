// Boost picks fail closed (Dec 31 2026, boost legs review): node tests/failclosed.js src/app.html. When the legs of open parlays cannot be read, no boost bet is suggested (and none can be logged from a suggestion); once they load, suggestions come back.
const {JSDOM}=require("jsdom"); const fs=require("fs"); const a=require("assert");
const html=fs.readFileSync(process.argv[2],"utf8");
const fx=JSON.parse(fs.readFileSync(__dirname+"/fixture.json","utf8"));
const now=Date.now(), iso=ms=>new Date(ms).toISOString().slice(0,19)+"Z", lg=ms=>new Date(ms).toISOString().slice(0,16).replace("T"," ");
const t0=now-50*60e3, last=now-20*60e3, st=now+5*3600e3;
// fair = the no-vig chance that gives the pick's edge at its price (Dec 30 2026: the card now works its bet out from the fair price, like the log form)
const fairOf=(price,edge)=>Math.round((1+edge/100)/(price>0?1+price/100:1+100/Math.abs(price))*1e6)/1e6;
const pick=(ev,sport,mkt,sel,book,price,edge,line,side,b2,p2,e2)=>[lg(t0),sport,"2026-12-24","A"+ev+" @ B"+ev,mkt,sel,book,price,fairOf(price,edge),edge,0.5,"","","","",ev,iso(st+(+ev.slice(1))*60e3),line,side,"FALSE",b2||"",p2==null?"":p2,e2==null?"":e2,"FALSE"];
const sheet=Object.assign({},fx,{
 "Sharp_Scan!A2:X250":[
  pick("e1","ncaab","Moneyline","T1 home","BetRivers",120,2.5,"","home"),
  pick("e2","ncaab","Moneyline","T2 home","FanDuel",-110,3.0,"","home","BetRivers",-112,2.1),
  pick("e3","nba","Moneyline","T3 home","BetMGM",150,2.5,"","home"),
  pick("e4","ncaab","Spread","T4 home -3.5","Bally Bet",-105,2.2,"-3.5","home"),
  pick("e5","ncaab","Spread","T5 home -2.5","Bally Bet",-108,2.8,"-2.5","home")],
 "Edge_Life!A2:J3000":[["e1|Moneyline||home","ncaab","A1 @ B1","T1 home",lg(t0),lg(last),2,2,"Present","",120,120,iso(st)],
                       ["e5|Spread|-2.5|home","ncaab","A5 @ B5","T5",lg(t0),lg(t0),2,1,"Gone",lg(last),-108,-108,iso(st)]],
 "Book_Limits!A2:I1000":[[46356,"Bally Bet","NCAAB","",145,50,10,14.5,"first day limited"]],
 "Parlay_Boosts!A2:Z200":[["2026-12-24 08:00","FanDuel","30","2","","","","25",lg(now+36*3600e3),"","Open","","","","","","","","Parlay","Both"],
   ["2026-12-24 09:00","FanDuel","25","1","1","","","",lg(now+80*3600e3),"NFL","Open","","","","","","","","Single","Game lines","g2","G2 @ H2"]],
 "Upcoming_Games!A2:D3000":[["ncaaf",iso(now+50*3600e3),"Iowa @ Notre Dame","u1"],["nfl",iso(now+60*3600e3),"Bears @ Lions","u2"]],
 "Props_Lines!A2:R3000":[[lg(now-10*60e3),"A9 @ B9",iso(st),"e9","Points","Joe X","20.5","Over","0.53","-110","","","","","","",""]],
 "Pinnacle_Lines!A2:X1500":[1,2,3,4].map(i=>[lg(now-5*60e3),"nba","x","G"+i+" @ H"+i,"Moneyline","H"+i,"-110","0.51","-105","FanDuel","2.0","g"+i,"home","",iso(st+i*3600e3),-105,-110,"","","","","","",""]),
 "SGP_Games!A2:A5000":[["old"],["e9"]], "SGP_Games!A3:F3":[["e9","A9 @ B9","","B9 Hawks","A9 Trail Blazers","{\"joe x\":\"A\"}"]],
 "Sharp_Scan!A2:X3000":null, "Calc!F2:Q401":[], "Skips!A2:N1000":[], "Bonus_Bets!A2:E500":[], "App_Errors!A1:A1000":[["When"]], "Parlay_Legs!A1:A2000":[["Wagers row"]], "Parlay_Boosts!A1:A200":[["Added"],["x"]], "Parlay_Boosts!B3:B3":[["FanDuel"]], "Book_Limits!A1:A1000":[["Date"],["x"]]
});
sheet["Sharp_Scan!A2:X3000"]=sheet["Sharp_Scan!A2:X250"].map((r,i)=>{ const x=r.slice(); x[12]=i%2?1.5:-0.5; x[19]=i===0?"TRUE":"FALSE"; return x; });
// one open parlay on Wagers, so its legs matter for the no-repeat check
const P=Array(32).fill(""); Object.assign(P,{0:"12/31/26",1:"User",2:"FanDuel",3:"NBA",4:"G1 @ H1 + G2 @ H2",5:"H1 ML, H2 ML (20% boost)",6:"Parlay",7:"0",8:"300",9:"10",10:"Cash",11:"Pending"});
sheet["Wagers!A2:AF5000"]=fx["Wagers!A2:AF5000"].concat([P]);
const R=sheet["Wagers!A2:AF5000"].length+1;   // that parlay's Wagers row
let legsMode="fail";   // fail: the read throws; hang: it never answers (not loaded yet); ok: it answers
const legRow=(i)=>[String(R),"2026-12-31 08:00","FanDuel","+300",String(i),"g"+i,"nba","G"+i+" @ H"+i,"Moneyline","home","","H"+i,"-110",new Date(Date.now()+20*3600e3).toISOString().slice(0,19)+"Z"];
const mcp={callTool:async(srv,tool,inp)=>{ if(tool==="get_values"){
    if(/^Parlay_Legs!A2:/.test(inp.range)){ if(legsMode==="fail") throw new Error("Google read failed"); if(legsMode==="hang") return new Promise(()=>{});
      return {payload:{values:[legRow(1),legRow(2)]}}; }
    let v=sheet[inp.range]; if(v===undefined&&/^Wagers!A1:A5000$/.test(inp.range)) v=[["Date"]].concat(sheet["Wagers!A2:AF5000"].map(r=>[r[0]]));
    return {payload:{values:v||[]}}; } return {payload:{}}; }};
const errs=[];
const mk=()=>new JSDOM(html,{runScripts:"dangerously",pretendToBeVisual:true,url:"https://x.test/",beforeParse(w){ w.claude={use:async()=>mcp}; w.scrollTo=()=>{};
  w.addEventListener("error",e=>errs.push(String(e.error&&e.error.stack||e.message))); w.console.error=(...x)=>errs.push(x.join(" ")); }});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const dom=mk(), w=dom.window, d=w.document, $=s=>d.querySelector(s), click=e=>e.dispatchEvent(new w.MouseEvent("click",{bubbles:true}));
  await sleep(1200);
  // open parlay + failed legs read -> no open-bet sets (null, never an empty "all legs free" list)
  a.strictEqual(w.pbOpenLegSets(),null,"failed read -> null");
  // end to end: the Boost tab shows the held note, every card is held, nothing can be logged from a suggestion, Picks has no boost bet
  click($("#t-boost")); await sleep(1500);
  const pv=()=>$("#pbview").textContent;
  console.log("HELD:",pv().slice(0,300));
  a.ok(/couldn't be read just now, so boost suggestions are held/.test(pv()),"held note on the Boost tab");
  a.ok([...$("#pbview").querySelectorAll("[id^='pb-card-']")].length>0,"boost cards still listed");
  a.ok([...$("#pbview").querySelectorAll("[id^='pb-card-']")].every(c=>/Held until your open parlays' legs can be checked/.test(c.textContent)),"every card says it's held");
  a.ok(![...$("#pbview").querySelectorAll("button")].some(b=>/^Log this bet$|^Log it today anyway$|^Log it anyway$/.test(b.textContent)),"nothing to log from a held suggestion");
  click($("#t-picks")); await sleep(300);
  a.ok(![...d.querySelectorAll("#picks .card.pbpick")].length,"no boost bet on Picks while held");
  // the read works again: suggestions come back, and the open parlay's legs are blocked (not free)
  legsMode="ok"; click([...d.querySelectorAll("button")].find(b=>b.textContent==="Refresh")); await sleep(1500); click($("#t-boost")); await sleep(1500);
  const sets=w.pbOpenLegSets(); a.ok(Array.isArray(sets)&&sets.some(s=>s.size===2),"open parlay's 2 legs are in the no-repeat sets");
  a.ok(!/boost suggestions are held|Held until/.test(pv()),"held notes gone");
  console.log("AFTER:",pv().slice(0,300));
  // a read that hasn't answered yet (legs not loaded) is held too
  legsMode="hang"; const dom2=mk(), w2=dom2.window; await sleep(1500);
  a.strictEqual(w2.pbOpenLegSets(),null,"legs not loaded yet -> null");
  w2.document.querySelector("#t-boost").dispatchEvent(new w2.MouseEvent("click",{bubbles:true})); await sleep(1500);
  a.ok(/Checking the legs of your open parlays/.test(w2.document.querySelector("#pbview").textContent),"waiting note while legs load");
  // Parlay_Legs saves a prop leg's Selection as the bare player name: the no-repeat key of a saved prop matches the same prop suggested
  { const saved=w.pbKeyOf("A9 @ B9","Points","Joe X","over","Joe X"), sugg=w.pbLegKey({matchup:"A9 @ B9",market:"Points",side:"over",player:"Joe X",prop:true,sel:"Joe X Over 20.5 Points"});
    a.strictEqual(saved,sugg,"saved prop key = suggested prop key (bare player name)");
    const full=w.pbKeyOf("A9 @ B9","Points","Joe X Over 20.5 Points","over","Joe X Over 20.5 Points"); a.notStrictEqual(full,sugg,"a full selection text would NOT match, so the saved format matters"); }
  a.deepStrictEqual(errs,[],"no page errors");
  console.log("failclosed OK"); process.exit(0);
})().catch(e=>{ console.error(e); process.exit(1); });
