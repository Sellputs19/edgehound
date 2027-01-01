// Odds screen and price path (Jan 1 2027, Kyle: "Build both"): node tests/odds.js src/app.html  (needs jsdom). Fake sheet only.
// Odds tab: games from Pinnacle_Lines, each book's price next to Pinnacle's no-vig price; a tap fills Other bet. Price path on a pick:
// Pinnacle fair and the book's price when the scan found it, at a Check price, and in the newest scan, with the way it moved.
const {JSDOM}=require("jsdom"); const fs=require("fs"); const a=require("assert");
const html=fs.readFileSync(process.argv[2],"utf8");
const fx=JSON.parse(fs.readFileSync(__dirname+"/fixture.json","utf8"));
const T0=Date.now(), ST=new Date(T0+5*3600e3).toISOString().slice(0,19)+"Z", lg=ms=>new Date(ms).toISOString().slice(0,16).replace("T"," ");
const found=T0-90*60e3, newest=T0-10*60e3, ev="fd7f";
const az=ms=>{ const d=new Date(ms-7*3600e3); let h=d.getUTCHours(), ap=h>=12?"PM":"AM"; h=h%12||12; return (d.getUTCMonth()+1)+"/"+d.getUTCDate()+"/"+String(d.getUTCFullYear()).slice(2)+" "+h+":"+String(d.getUTCMinutes()).padStart(2,"0")+" "+ap; };
// Pinnacle_Lines: book prices from col P in the order FanDuel, DraftKings, BetMGM, Fanatics, BetRivers, Caesars, Bally Bet, theScore, Hard Rock
const pl=(mkt,sel,pin,fair,side,line,prices)=>[lg(newest),"nba","Fri Jan 01 05:40 PM","Orlando Magic @ Detroit Pistons",mkt,sel,pin,fair,"","","",ev,side,line,ST].concat(prices);
const sheet=Object.assign({},fx,{
  "Sharp_Scan!A2:X250":[[lg(found),"nba","2027-01-01","Orlando Magic @ Detroit Pistons","Moneyline","Orlando Magic","BetRivers","235","0.3031","2.54","0.297","","","","",ev,ST,"","away","FALSE","Bally Bet","235","2.54","FALSE"]],
  "Pinnacle_Lines!A2:X1500":[pl("Moneyline","Orlando Magic","210","0.3067","away","",["210","212","210","210","235","205","235","210","210"]),
    pl("Moneyline","Detroit Pistons","-250","0.6933","home","",["-260","-258","-260","-260","-290","-250","-290","-260","-260"]),
    pl("Spread","Orlando Magic +6.5","-108","0.51","away","-6.5",["-110","","-112","-110","-105","","-105","",""]),
    pl("Spread","Detroit Pistons -6.5","-104","0.49","home","-6.5",["-110","","-108","-110","-115","","-115","",""]),
    [lg(newest),"ncaab","x","Old A @ Old B","Moneyline","Old B","-110","0.5","","","","old","home","",new Date(T0-3600e3).toISOString().slice(0,19)+"Z","-110"]],
  "Edge_Life!A2:M3000":[[ev+"|Moneyline||away","nba","Orlando Magic @ Detroit Pistons","Orlando Magic",lg(found),lg(newest),"2","2","Present","","235","235",ST]],
  "Price_Check!A2:N3000":[[az(T0-40*60e3),"NBA","Orlando Magic @ Detroit Pistons","Orlando Magic","BetRivers","235","230","1.2","+226","Bally Bet","235","ok","400",ev]]});
const errs=[], writes=[];
const mcp={callTool:async(srv,tool,inp)=>{ if(tool==="get_values"){ let v=sheet[inp.range];
    if(v===undefined&&inp.range==="Wagers!A1:A5000") v=[["Date"]].concat(sheet["Wagers!A2:AF5000"].map(r=>[r[0]]));
    return {payload:{values:v||[]}}; }
  writes.push({tool,range:inp.range,values:inp.values||inp.formulas}); return {payload:{}}; }};
const dom=new JSDOM(html,{runScripts:"dangerously",pretendToBeVisual:true,url:"https://x.test/",beforeParse(w){ w.claude={use:async()=>mcp}; w.scrollTo=()=>{}; w.localStorage.setItem("btp.rule",JSON.stringify("all"));   // every open pick, whatever its bar
  w.addEventListener("error",e=>errs.push(String(e.error&&e.error.stack||e.message))); w.console.error=(...x)=>errs.push(x.join(" ")); }});
const w=dom.window, d=w.document, $=s=>d.querySelector(s), sleep=ms=>new Promise(r=>setTimeout(r,ms));
const click=e=>e.dispatchEvent(new w.MouseEvent("click",{bubbles:true}));
(async()=>{
  await sleep(1500);
  // ---- Odds tab ----
  click($("#t-odds")); await sleep(400);
  const gs=[...d.querySelectorAll("#ods-list .ods-g")]; console.log("GAMES:",gs.map(x=>x.textContent));
  a.strictEqual(gs.length,1,"one game still to start (the started one is left out)");
  a.ok(/Best vs Pinnacle: Orlando Magic \+235 at BetRivers \(\+2\.7%\)/.test(gs[0].textContent),"best price vs Pinnacle on the game row");
  a.ok(/1 scan pick/.test(gs[0].textContent),"the game row says the scan has a pick on it");
  click(gs[0]); await sleep(50);
  const tabs=[...d.querySelectorAll("#ods-list .ods-t table")]; a.strictEqual(tabs.length,2,"moneyline and spread tables");
  const ml=tabs[0].textContent; a.ok(/Fair \(no vig\)\+226/.test(ml),"fair price +226 from Pinnacle's 0.3067");
  const best=[...tabs[0].querySelectorAll(".ods-c.best")].map(b=>b.textContent); console.log("BEST:",best);
  a.ok(best.includes("+235+2.7%")&&best.includes("-250-2.9%"),"best price per side is shaded");
  a.ok([...tabs[0].querySelectorAll(".ods-c.bar")].length===0,"NBA bar 3%: +2.7% doesn't clear it");
  a.ok(/theScore Bet.*hidden on Picks/.test(tabs[0].textContent),"hidden book marked");
  a.ok(/Scan pick/.test($("#ods-list").textContent),"scan pick on this game listed");
  // price path from the odds screen
  click([...d.querySelectorAll("#ods-list button")].find(b=>b.textContent==="Price path")); await sleep(300);
  a.ok(/Moving your way: Pinnacle's fair price went from \+230 to \+226/.test($("#ods-list .path").textContent),"price path on the odds screen");
  // tap a price: Other bet filled in
  const br=[...tabs[0].querySelectorAll("tr")].find(r=>/^BetRivers/.test(r.textContent)).querySelector(".ods-c"); click(br); await sleep(60);
  const E=$("#addform").elements; a.ok(!$("#v-add").classList.contains("hidden"),"Other bet opens");
  a.deepStrictEqual([E.matchup.value,E.sel.value,E.market.value,E.book.value,E.odds.value,E.sport.value],["Orlando Magic @ Detroit Pistons","Orlando Magic","Moneyline","BetRivers","235","NBA"],"form filled from the tapped price");
  click($("#t-odds")); await sleep(30); click([...d.querySelectorAll("#ods-list .ods-t table")][1].querySelector("tr:nth-child(4) .ods-c")); await sleep(40);
  a.deepStrictEqual([E.sel.value,E.market.value,E.line.value,E.book.value,E.odds.value],["Orlando Magic","Spread","6.5","FanDuel","-110"],"spread: your own side's line");
  // ---- Price path on the Picks tab ----
  click($("#t-picks")); await sleep(30);
  const card=()=>[...d.querySelectorAll("#picks .card")].find(c=>/Orlando Magic/.test(c.textContent));
  const pbtn=card()&&[...card().querySelectorAll("button")].find(b=>b.textContent==="Price path");
  a.ok(pbtn,"Price path button on the pick card"); click(pbtn); await sleep(300);
  const pt=card().querySelector(".path"); a.ok(pt,"price path panel"); console.log("PATH:",pt.textContent.slice(0,400));
  a.ok(/Moving your way: Pinnacle's fair price went from \+230 to \+226/.test(pt.textContent),"moved toward the pick");
  a.ok(/BetRivers still has \+235, so the edge is \+2\.7% now/.test(pt.textContent),"book price and edge now");
  const rows=[...pt.querySelectorAll("tr")].slice(1).map(r=>r.children[0].firstChild.textContent); a.deepStrictEqual(rows,["Scan found it","Your price check","Newest scan"],"points in time order");
  a.ok(pt.querySelector("svg polyline"),"chart drawn");
  a.ok(/2 of the 2 scans/.test(pt.textContent),"Edge_Life scans present");
  a.ok(!writes.length,"nothing written to the sheet: "+JSON.stringify(writes.slice(0,2)));
  if(errs.length){ console.error("ERRORS:",errs); process.exit(1); }
  console.log("odds ok"); process.exit(0);
})().catch(e=>{ console.error(e); console.error("ERRORS:",errs); process.exit(1); });
