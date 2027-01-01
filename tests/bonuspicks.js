// Bonus bets on the Picks tab (Jan 1 2027): node tests/bonuspicks.js src/app.html  (needs jsdom). Fake sheet only.
// A bonus bet doesn't pay back its stake, so value per $1 = chance to win x (decimal - 1). One card per book with bonus left, above the picks;
// Log it writes the bet with its bonus part on Wagers Z (Stake Type Bonus when it's all bonus).
const {JSDOM}=require("jsdom"); const fs=require("fs"); const a=require("assert");
const html=fs.readFileSync(process.argv[2],"utf8");
const fx=JSON.parse(fs.readFileSync(__dirname+"/fixture.json","utf8"));
const today=Math.floor((Date.now()-7*3600e3)/86400e3)+25569;
const T0=Date.now(), ST=new Date(T0+6*3600e3).toISOString(), lgT=new Date(T0-5*60e3).toLocaleString("sv-SE",{timeZone:"America/Phoenix"}).slice(0,16);
// a Pinnacle_Lines row: book prices from col P in the order FanDuel, DraftKings, BetMGM, Fanatics, BetRivers, Caesars, Bally Bet, theScore, Hard Rock
const pl=(ev,sel,fair,prices)=>{ const r=[lgT,"nba","x","Away "+ev+" @ Home "+ev,"Moneyline",sel,"-110",String(fair),"","DraftKings","",ev,"home","",ST]; ["FanDuel","DraftKings","BetMGM","Fanatics","BetRivers","Caesars","Bally Bet","theScore Bet","Hard Rock Bet"].forEach(b=>r.push(prices[b]!=null?String(prices[b]):"")); return r; };
const sheet=Object.assign({},fx,{"Sharp_Scan!A2:X250":[],"Sharp_Scan!A2:X3000":[],
  "Pinnacle_Lines!A2:X1500":[pl("g1","Home g1",0.70,{DraftKings:-300}),pl("g2","Home g2",0.23,{DraftKings:300}),pl("g3","Home g3",0.47,{DraftKings:-110}),pl("g4","Home g4",0.37,{DraftKings:150}),
    pl("g5","Home g5",0.06,{DraftKings:1500}),pl("g6","Home g6",0.175,{DraftKings:450}),pl("m1","Home m1",0.19,{BetMGM:400}),pl("m2","Home m2",0.55,{BetMGM:-150})],"Parlay_Legs!A2:S2000":[],
  "Bonus_Bets!A2:E500":[[today-1,"BetMGM",20,"",""],[today-1,"DraftKings",20,today+3,""]],
  "Book_Limits!A2:I1000":[[46386,"Hard Rock Bet","NBA","Moneyline",-160,"",80,50,"bet slip"]]});
const errs=[], writes=[];
const mcp={callTool:async(srv,tool,inp)=>{ if(tool==="get_values"){ let v=sheet[inp.range];
    if(v===undefined&&inp.range==="Wagers!A1:A5000") v=[["Date"]].concat(sheet["Wagers!A2:AF5000"].map(r=>[r[0]]));
    if(v===undefined&&/^Wagers!E\d+:F\d+$/.test(inp.range)){ const x=writes.filter(y=>/^Wagers!A\d+:L\d+$/.test(y.range)).pop(); v=x?[[x.values[0][4],x.values[0][5]]]:[]; }
    return {payload:{values:v||[]}}; }
  writes.push({tool,range:inp.range,values:inp.values||inp.formulas}); return {payload:{}}; }};
const dom=new JSDOM(html,{runScripts:"dangerously",pretendToBeVisual:true,url:"https://x.test/",beforeParse(w){ w.claude={use:async()=>mcp}; w.scrollTo=()=>{};
  w.addEventListener("error",e=>errs.push(String(e.error&&e.error.stack||e.message))); w.console.error=(...x)=>errs.push(x.join(" ")); }});
const w=dom.window, sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  await sleep(1500);
  const now=Date.now(), st=now+6*3600e3;
  const leg=(ev,sel,us,fair,book,sport,mkt)=>({event:ev, sport:sport||"nba", matchup:"Away "+ev+" @ Home "+ev, market:mkt||"Moneyline", side:"home", line:null, sel, book:book||"DraftKings", us, dec:w.toDec(us), fair, startMs:st, prop:false});
  const legs=[leg("g1","Home g1",-300,0.70),leg("g2","Home g2",300,0.23),leg("g3","Home g3",-110,0.47),leg("g4","Home g4",150,0.37),leg("g5","Home g5",1500,0.06),
    leg("g6","Home g6",450,0.175),leg("m1","Home m1",400,0.19,"BetMGM"),leg("m2","Home m2",-150,0.55,"BetMGM")];
  // value = chance x (decimal - 1): +450 at 17.5% keeps 78.75%; +1500 is left out (over +1100)
  let r=w.bnpFind("DraftKings",20,legs,now); console.log("DK:",r.straight.map(x=>x.legs[0].sel+" "+x.v.toFixed(4)+" $"+x.cash.toFixed(2)), "PARLAY:",r.parlay.map(x=>x.legs.length+" "+x.v.toFixed(3)+" "+x.pd.toFixed(2)));
  a.strictEqual(r.straight[0].legs[0].sel,"Home g6","best value first"); a.ok(Math.abs(r.straight[0].v-0.175*4.5)<1e-9,"value formula"); a.strictEqual(r.straight[0].stake,20);
  a.ok(Math.abs(r.straight[0].cash-0.175*4.5*20)<1e-9,"cash on $20"); a.ok(!r.straight.some(x=>x.legs[0].sel==="Home g5"),"over +1100 left out");
  a.ok(r.parlay.length>0&&r.parlay[0].v<r.straight[0].v,"with the books' margin on every leg, the parlay keeps less here"); a.ok(r.parlay.every(x=>x.pd<=12+1e-9&&new Set(x.legs.map(l=>l.event)).size===x.legs.length),"parlays: different games, +1100 or shorter");
  a.ok(r.straight.every(x=>w.bookKey(x.legs[0].book)===w.bookKey("DraftKings")),"only that book's prices");
  // Hard Rock: capped stake, no parlays
  const hr=[leg("h1","Home h1",-160,0.62,"Hard Rock Bet"),leg("h2","Home h2",-110,0.52,"Hard Rock Bet","nba","Total")];
  r=w.bnpFind("Hard Rock Bet",200,hr,now); a.strictEqual(JSON.stringify(r.straight.map(x=>x.legs[0].sel)),JSON.stringify(["Home h1"]),"Hard Rock needs a cap row"); a.strictEqual(r.straight[0].stake,80,"Hard Rock max"); a.strictEqual(r.parlay.length,0);
  // balances: both $20 books
  const bal=w.bnpBooks(); console.log("BAL:",bal.map(b=>b.book+" "+b.left)); a.strictEqual(bal.length,2,"two books with bonus left");
  // the Picks tab: a card per book above the picks
  // the Picks tab loads the prices itself (Pinnacle_Lines) and redraws
  w.renderPicks(); await sleep(1500);
  w.renderPicks(); let t=w.document.getElementById("picks").textContent; console.log("PICKS:",t.slice(0,700));
  a.ok(/Use your bonus bets/.test(t),"section shows"); a.ok(/\$20 bonus bet · BetMGM/.test(t)&&/\$20 bonus bet · DraftKings/.test(t),"one card per book");
  a.ok(/expires/.test(t),"DraftKings expiry shown"); a.ok(/Home g6 ML \+450/.test(t)&&/Home m1 ML \+400/.test(t),"top pick per book");
  a.ok(/keeps about 79% of a bonus bet/.test(t),"value shown"); a.ok(t.indexOf("Use your bonus bets")<t.indexOf("Picks",t.indexOf("Use your bonus bets")+5),"above the picks");
  // other options open up
  const more=[...w.document.querySelectorAll("#picks .bnpick")].filter(c=>/DraftKings/.test(c.textContent)).map(c=>c.querySelector("button.chip")).find(b=>b&&/Other options/.test(b.textContent)); a.ok(more,"other options button"); more.click();
  t=w.document.getElementById("picks").textContent; a.ok(/Home g2 ML \+300/.test(t),"other straight bets listed");
  // Log it: the DraftKings top pick, logged as a $20 bonus bet
  const card=[...w.document.querySelectorAll("#picks .bnpick")].find(c=>/DraftKings/.test(c.textContent)), lg=[...card.querySelectorAll("button")].find(b=>b.textContent==="Log it"); lg.click();
  const f=w.document.querySelector("#picks form.log"); a.ok(f,"log form opens"); a.strictEqual(w.document.getElementById("bnp-odds").value,"+450"); a.strictEqual(w.document.getElementById("bnp-stake").value,"20");
  writes.length=0; f.dispatchEvent(new w.Event("submit",{bubbles:true,cancelable:true})); await sleep(1200);
  const row=writes.find(x=>/^Wagers!A\d+:L\d+$/.test(x.range)), z=writes.find(x=>/^Wagers!Z\d+$/.test(x.range)); console.log("ROW:",JSON.stringify(row&&row.values), "Z:",JSON.stringify(z&&z.values));
  a.ok(row&&row.values[0][2]==="DraftKings"&&row.values[0][9]===20&&row.values[0][10]==="Bonus"&&row.values[0][8]===450,"Wagers row: DraftKings, $20, Bonus, +450");
  a.ok(z&&z.values[0][0]===20,"bonus part on Z");
  if(errs.length){ console.log("ERRORS",errs); process.exit(1); }
  console.log("BONUS PICKS TEST OK"); process.exit(0);
})().catch(e=>{ console.log("FAIL",e.message, errs); process.exit(1); });
