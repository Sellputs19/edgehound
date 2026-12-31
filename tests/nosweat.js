// No sweat bet finder (Dec 31 2026): node tests/nosweat.js src/app.html  (needs jsdom). Fake sheet only.
// A losing no sweat bet comes back as a bonus bet, so value = chance x decimal - 1 + chance to lose x bonus value; longer prices get more
// from the refund. Parlays and SGPs only when the offer allows them; the bet is logged with Wagers AH = refund; a loss shows as a bonus credit.
const {JSDOM}=require("jsdom"); const fs=require("fs"); const a=require("assert");
const html=fs.readFileSync(process.argv[2],"utf8");
const fx=JSON.parse(fs.readFileSync(__dirname+"/fixture.json","utf8"));
const sheet=Object.assign({},fx,{"Sharp_Scan!A2:X250":[],"Sharp_Scan!A2:X3000":[],"Pinnacle_Lines!A2:X1500":[],"Parlay_Legs!A2:S2000":[],
  "Book_Limits!A2:I1000":[[46386,"Hard Rock Bet","NBA","Moneyline",-160,"",80,50,"bet slip"]]});
const errs=[], writes=[];
const mcp={callTool:async(srv,tool,inp)=>{ if(tool==="get_values"){ let v=sheet[inp.range];
    if(v===undefined&&inp.range==="Wagers!A1:A5000") v=[["Date"]].concat(sheet["Wagers!A2:AF5000"].map(r=>[r[0]]));
    if(v===undefined&&/^Wagers!E\d+:F\d+$/.test(inp.range)){ const x=writes.filter(y=>/^Wagers!A\d+:L\d+$/.test(y.range)).pop(); v=x?[[x.values[0][4],x.values[0][5]]]:[]; }
    return {payload:{values:v||[]}}; }
  writes.push({tool,range:inp.range,values:inp.values||inp.formulas}); return {payload:{}}; }};
const dom=new JSDOM(html,{runScripts:"dangerously",pretendToBeVisual:true,url:"https://x.test/",beforeParse(w){ w.claude={use:async()=>mcp}; w.scrollTo=()=>{}; w.localStorage.setItem("btp.nsSet",JSON.stringify({book:"FanDuel",max:"25",types:"parlay"}));
  w.addEventListener("error",e=>errs.push(String(e.error&&e.error.stack||e.message))); w.console.error=(...x)=>errs.push(x.join(" ")); }});
const w=dom.window, sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  await sleep(1200);
  const now=Date.now(), st=now+6*3600e3;
  const leg=(ev,sel,us,fair,sport,mkt,book)=>({event:ev, sport:sport||"nba", matchup:"Away "+ev+" @ Home "+ev, market:mkt||"Moneyline", side:"home", line:null, sel, book:book||"FanDuel", us, dec:w.toDec(us), fair, startMs:st, prop:false});
  // the value formula: +300 that wins 24% (fair 25% less a hair) at 70% refund value
  a.ok(Math.abs(w.nsEv(0.25,4,0.7)-(0.25*4-1+0.75*0.7))<1e-12,"formula");
  // a fair-priced favorite vs a fair-priced long shot: the long shot gets more from the refund
  const legs=[leg("g1","Home g1",-300,0.74),leg("g2","Home g2",300,0.24),leg("g3","Home g3",-110,0.51),leg("g4","Home g4",150,0.39),leg("g5","Away g5",120,0.44),leg("g6","Home g6",200,0.32,"nfl")];
  const o={book:"FanDuel", max:50, sports:"", game:"", types:"straight", mlo:null, bv:0.7};
  let r=w.nsFind(o,legs,now); console.log("STRAIGHT:",r.straight.map(x=>x.legs[0].sel+" "+x.ev.toFixed(3)));
  a.strictEqual(r.straight[0].legs[0].sel,"Home g2","longest price ranks first"); a.strictEqual(r.parlay.length,0,"no parlays when straight only"); a.strictEqual(r.straight[0].stake,50);
  a.ok(Math.abs(r.straight[0].value-r.straight[0].ev*50)<1e-9,"value in dollars");
  // sport and game filters
  r=w.nsFind(Object.assign({},o,{sports:"NFL"}),legs,now); a.strictEqual(JSON.stringify(r.straight.map(x=>x.legs[0].sel)),JSON.stringify(["Home g6"]),"sport filter");
  r=w.nsFind(Object.assign({},o,{game:"home g4"}),legs,now); a.strictEqual(JSON.stringify(r.straight.map(x=>x.legs[0].sel)),JSON.stringify(["Home g4"]),"game filter");
  r=w.nsFind(Object.assign({},o,{ev:"g4"}),legs,now); a.strictEqual(JSON.stringify(r.straight.map(x=>x.legs[0].sel)),JSON.stringify(["Home g4"]),"picked game filter");
  // tap-to-pick lists: sports and games at that book, soonest game first, with Any first
  { const ch=w.nsChoices(legs,"FanDuel","",now); a.strictEqual(ch.sports[0][0],"","any sport first"); a.ok(ch.sports.some(x=>x[0]==="nfl")&&ch.sports.some(x=>x[0]==="nba"),"sports listed");
    a.strictEqual(ch.games[0][0],"","any game first"); a.ok(ch.games.length>2,"games listed");
    const nf=w.nsChoices(legs,"FanDuel","nfl",now); a.ok(nf.games.slice(1).every(x=>legs.some(l=>String(l.event)===x[0]&&l.sport==="nfl")),"sport narrows games"); }
  // minimum odds for the whole bet
  r=w.nsFind(Object.assign({},o,{mlo:-150}),legs,now); a.ok(!r.straight.some(x=>x.legs[0].sel==="Home g1"),"-300 is under a -150 minimum");
  // parlays allowed: legs from different games, and the best parlay beats the best straight bet here
  r=w.nsFind(Object.assign({},o,{types:"parlay"}),legs,now); console.log("PARLAY:",r.parlay.map(x=>x.legs.length+" "+x.ev.toFixed(3)));
  a.ok(r.parlay.length>0,"parlays found"); a.ok(r.parlay.every(x=>new Set(x.legs.map(l=>l.event)).size===x.legs.length),"different games");
  a.ok(r.parlay[0].ev>r.straight[0].ev,"a parlay loses more often, so it gets more from the refund");
  r=w.nsFind(Object.assign({},o,{types:"sgp"}),legs,now); a.ok(Array.isArray(r.sgp)&&r.parlay.length>0,"SGP allowed runs without props on hand");
  // another book's prices aren't used
  r=w.nsFind(Object.assign({},o,{book:"BetMGM"}),legs,now); a.strictEqual(r.straight.length,0,"only the offer's book");
  // Hard Rock: only markets with a cap row and a $30+ max; the stake stops at its max
  const hr=[leg("h1","Home h1",-160,0.62,"nba","Moneyline","Hard Rock Bet"),leg("h2","Over 220",-110,0.52,"nba","Total","Hard Rock Bet")];
  r=w.nsFind(Object.assign({},o,{book:"Hard Rock Bet", max:100}),hr,now); console.log("HR:",r.straight.map(x=>x.legs[0].sel+" $"+x.stake));
  a.strictEqual(JSON.stringify(r.straight.map(x=>x.legs[0].sel)),JSON.stringify(["Home h1"]),"no total without a cap row"); a.strictEqual(r.straight[0].stake,80,"Hard Rock's max at -160 for $50 to win");
  // the card: shows the ranking and a Log it
  const card=w.nsCard(legs,now), t=card.textContent; console.log("CARD:",t.slice(0,500));
  a.ok(/Best use of a no sweat bet/.test(t)&&/Straight bets/.test(t)&&/Parlays/.test(t),"sections"); a.ok(/Wins 24% of the time/.test(t),"win chance shown");
  a.ok(/counts as 70% of its face/.test(t),"bonus value default named");
  // logging: Wagers row plus AH = the refund
  writes.length=0; const rr=w.nsFind(Object.assign({},o,{max:25}),legs,now).straight[0], form=w.nsLogForm(Object.assign({},o,{max:25}),rr,false); w.document.body.append(form);
  a.strictEqual(form.querySelector("input").value,"+300","odds filled in"); form.dispatchEvent(new w.Event("submit",{bubbles:true,cancelable:true})); await sleep(900);
  const all=JSON.stringify(writes);
  console.log("WRITES:",all.slice(0,600)); a.ok(/Wagers!AH/.test(all)&&/25/.test(all),"AH written with the refund");
  // stats group and the bonus credit from a loss
  a.strictEqual(w.bpGroup({market:"Moneyline",nsw:25}),"nsw"); a.strictEqual(w.bpGroup({market:"Parlay",nsw:25,boost:0}),"nsw");
  const cr=w.nsCredits([{row:900,book:"FanDuel",nsw:25,stake:30,result:"Loss",day:46387},{row:901,book:"FanDuel",nsw:25,stake:25,result:"Win",day:46387},{row:902,book:"BetMGM",stake:25,result:"Loss",day:46387}]);
  a.strictEqual(cr.length,1,"only lost no sweat bets"); a.strictEqual(cr[0].amt,25,"refund stops at the offer's limit"); a.strictEqual(cr[0].key,w.bookKey("FanDuel"));
  if(errs.length){ console.log("ERRORS",errs); process.exit(1); }
  console.log("NO SWEAT TEST OK"); process.exit(0);
})().catch(e=>{ console.log("FAIL",e.message, errs); process.exit(1); });
