// Boost vs open bet test (Dec 30 2026): node tests/opp.js src/app.html  (needs jsdom). Fake sheet only.
// A boost bet on the other side of an open straight bet shows a note with what the two pay together, and a same-game option within 1 point of
// EV that doesn't go against the open bet is suggested instead.
const {JSDOM}=require("jsdom"); const fs=require("fs"); const a=require("assert");
const html=fs.readFileSync(process.argv[2],"utf8");
const fx=JSON.parse(fs.readFileSync(__dirname+"/fixture.json","utf8"));
const W=()=>{ const r=Array(32).fill(""); Object.assign(r,{0:"12/30/26",1:"User",2:"DraftKings",3:"NCAA Football",4:"Miami Hurricanes @ Utah Utes",5:"Miami Hurricanes",6:"Moneyline",7:"0",8:"121",9:"$50.00",10:"Cash",11:"Pending"}); return r; };
const sheet=Object.assign({},fx,{"Wagers!A2:AF5000":fx["Wagers!A2:AF5000"].concat([W()]),"Sharp_Scan!A2:X250":[],"Sharp_Scan!A2:X3000":[],"Pinnacle_Lines!A2:X1500":[],"Parlay_Legs!A2:S2000":[]});
const errs=[];
const mcp={callTool:async(srv,tool,inp)=>{ if(tool==="get_values") return {payload:{values:sheet[inp.range]||[]}}; return {payload:{}}; }};
const dom=new JSDOM(html,{runScripts:"dangerously",pretendToBeVisual:true,url:"https://x.test/",beforeParse(w){ w.claude={use:async()=>mcp}; w.scrollTo=()=>{};
  w.addEventListener("error",e=>errs.push(String(e.error&&e.error.stack||e.message))); w.console.error=(...x)=>errs.push(x.join(" ")); }});
const w=dom.window, sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  await sleep(1200);
  const now=Date.now(), st=now+8*3600e3;
  const leg=(sel,side,us,fair,mkt,line,ev)=>({event:ev||"emu", sport:"ncaaf", matchup:ev?"Other A @ Other B":"Miami Hurricanes @ Utah Utes", market:mkt||"Moneyline", side, line:line==null?null:line, sel, book:"FanDuel", us, dec:w.toDec(us), fair, startMs:st, prop:false});
  const b={row:120, book:"FanDuel", kind:"single", sports:"", bets:"both", boost:50, nmin:1, nmax:1, mlo:-200, mtot:null, maxBet:10, maxWin:null, expMs:now+10*3600e3, status:"Open", games:[], step:0, cap:0, expires:""};
  // Miami -125 at FanDuel: Utah is clearly better (16.6% vs 10.3%), so Utah stays, with the note
  const legsA=[leg("Utah Utes","home",-110,0.4934), leg("Miami Hurricanes","away",-125,0.5013), leg("Utah Utes -3.5","home",120,0.30,"Spread",-3.5)];
  const ba=w.pbBest(b,legsA,now); console.log("A:",ba.legs[0].sel,ba.ev.toFixed(4),ba.opp);
  a.strictEqual(ba.legs[0].sel,"Utah Utes","clear EV gap: the other side is still suggested"); a.ok(ba.opp,"marked opposite");
  const card=w.pbCard(b,legsA,now,ba), t=card.textContent; console.log("CARD:",t.slice(0,600));
  a.ok(/Opposite your open bet\. You have Miami Hurricanes moneyline \+121 at DraftKings, \$50 open, and this bet has Utah Utes\./.test(t),"names the open bet");
  const stake=Number((t.match(/bet \$(\d+)/)||[])[1]); a.ok(stake>0,"stake on card: "+stake);
  const bw=Math.round(stake*(ba.pay-1)*100)/100, f=v=>(v<0?"-\\$":"\\+\\$")+Math.abs(v).toFixed(2).replace(".","\\.");
  a.ok(new RegExp("Together: "+f(60.5-stake)+" if Miami Hurricanes wins, "+f(bw-50)+" if Utah Utes wins").test(t),"combined numbers");
  // Miami -114: within 1 point of Utah's EV, so the bet that doesn't go against the open one is suggested
  const legsB=[leg("Utah Utes","home",-110,0.4934), leg("Miami Hurricanes","away",-114,0.5013)];
  const bb=w.pbBest(b,legsB,now); console.log("B:",bb.legs[0].sel,bb.ev.toFixed(4),bb.opp);
  a.strictEqual(bb.legs[0].sel,"Miami Hurricanes","close call: the same side as the open bet"); a.ok(!w.pbOppBox(b,bb,10),"no note on that one");
  // a parlay with the other side as a leg gets the short note
  const p={row:121, book:"FanDuel", kind:"parlay", sports:"", bets:"both", boost:30, nmin:2, nmax:2, mlo:null, mtot:null, maxBet:10, maxWin:null, expMs:now+10*3600e3, status:"Open", games:[], step:0, cap:0, expires:""};
  const pr={legs:[legsA[0], leg("Other B","home",-110,0.55,"Moneyline",null,"eo")], ev:0.1, pay:4.5};
  const pt=w.pbOppBox(p,pr,10).textContent; console.log("PARLAY:",pt); a.ok(/this bet has Utah Utes as a leg\. When your open bet wins, this parlay loses/.test(pt));
  // singles see every option in a game (the 2-per-game cap is for parlays)
  const many=[leg("Utah Utes","home",-110,0.40), leg("Utah Utes -3.5","home",120,0.30,"Spread",-3.5), leg("Over 50.5","over",-110,0.40,"Total",50.5), leg("Miami Hurricanes","away",-110,0.60)];
  a.strictEqual(w.pbBest(b,many,now).legs[0].sel,"Miami Hurricanes","the best single in the game is found even when it isn't in the top two");
  if(errs.length){ console.log("ERRORS",errs); process.exit(1); }
  console.log("OPP TEST OK"); process.exit(0);
})().catch(e=>{ console.log("FAIL",e.message, errs); process.exit(1); });
