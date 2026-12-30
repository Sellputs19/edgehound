// Hedge test (Dec 25 2026): node tests/hedge.js src/app.html  (needs jsdom). Fake sheet shaped like the Dec 24 BetMGM parlay.
const {JSDOM}=require("jsdom"); const fs=require("fs"); const a=require("assert");
const html=fs.readFileSync(process.argv[2],"utf8");
const fx=JSON.parse(fs.readFileSync(__dirname+"/fixture.json","utf8"));
const now=Date.now(), iso=ms=>new Date(ms).toISOString().slice(0,19)+"Z", upd=new Date(now-30*60e3).toISOString().slice(0,16).replace("T"," ");
const st=now+12*3600e3, base=fx["Wagers!A2:AF5000"], R0=base.length+2;
const W=(book,sel,odds,stake,res,bonus)=>{ const r=Array(32).fill(""); Object.assign(r,{0:"12/24/26",1:"User",2:book,3:"Other",4:"A @ B + C @ D",5:sel,6:"Parlay",7:"0",8:String(odds),9:"$"+stake,10:"Cash",11:res,25:bonus||""}); return r; };
const wag=[W("BetMGM","Under 214.5, Wyoming ML, UNLV ML (15% boost)",530,20,"Pending"),   // R0: 1 leg left (total)
  W("Caesars","4 legs",1517,10,"Pending"),                                              // R0+1: 3 legs left: no button
  W("FanDuel","2 legs one lost",300,10,"Pending"),                                      // R0+2: a lost leg: no button
  W("DraftKings","Spread last leg",264,25,"Pending",25)];                                // R0+3: bonus bet, spread left
const L=(row,book,n,ev,sport,mu,mkt,side,line,sel,price,res)=>[String(row),"2026-12-24 10:12",book,"+530",String(n),ev,sport,mu,mkt,side,line==null?"":String(line),sel,String(price),iso(st),"","",res||"",""];
const legs=[L(R0,"BetMGM",1,"spk","nba","San Antonio Spurs @ New York Knicks","Total","under",214.5,"Under 214.5",-110),
  L(R0,"BetMGM",2,"wy","ncaaf","Wyoming Cowboys @ Tulane Green Wave","Moneyline","away",null,"Wyoming Cowboys",-110,"Win"),
  L(R0,"BetMGM",3,"un","ncaaf","San Diego State Aztecs @ UNLV Rebels","Moneyline","home",null,"UNLV Rebels",-185,"Win"),
  L(R0+1,"Caesars",1,"gb","nfl","Green Bay Packers @ Chicago Bears","Spread","away",-3.5,"Green Bay Packers +3.5",-114),
  L(R0+1,"Caesars",2,"wy","ncaaf","Wyoming Cowboys @ Tulane Green Wave","Moneyline","away",null,"Wyoming Cowboys",-114,"Win"),
  L(R0+1,"Caesars",3,"spk","nba","San Antonio Spurs @ New York Knicks","Spread","away",4.5,"San Antonio Spurs -4.5",-110),
  L(R0+1,"Caesars",4,"ph","nfl","Houston Texans @ Philadelphia Eagles","Spread","home",6.5,"Philadelphia Eagles +6.5",-105),
  L(R0+2,"FanDuel",1,"a","nba","A @ B","Moneyline","home",null,"B",-110,"Loss"), L(R0+2,"FanDuel",2,"spk","nba","San Antonio Spurs @ New York Knicks","Total","under",214.5,"Under 214.5",-110),
  L(R0+3,"DraftKings",1,"wy","ncaaf","Wyoming Cowboys @ Tulane Green Wave","Moneyline","away",null,"Wyoming Cowboys",-110,"Win"),
  L(R0+3,"DraftKings",2,"spk","nba","San Antonio Spurs @ New York Knicks","Spread","away",4.5,"San Antonio Spurs -4.5",-110)];
// Pinnacle_Lines A:X (books P:X = FanDuel, DraftKings, BetMGM, Fanatics, BetRivers, Caesars, Bally, theScore, Hard Rock)
const P=(mkt,sel,pin,fair,ev,side,line,bk)=>[upd,"nba","x","San Antonio Spurs @ New York Knicks",mkt,sel,String(pin),String(fair),"","","",ev,side,line==null?"":String(line),iso(st)].concat(bk.map(x=>x==null?"":String(x)));
const pin=[P("Total","Over 213.5",-115,0.5186,"spk","over",213.5,[-112,-110,-115,null,-114,-112,-112,-112,-111]),
  P("Total","Under 213.5",101,0.4814,"spk","under",213.5,[-108,-110,-105,null,-106,-108,-108,-108,-115]),
  P("Spread","New York Knicks +5.5",-112,0.5133,"spk","home",5.5,[-110,-112,-110,null,-110,-110,-110,-110,100]),
  P("Spread","San Antonio Spurs -5.5",-101,0.4867,"spk","away",5.5,[-110,-108,-110,null,-110,-105,-110,-110,-120])];
const sheet=Object.assign({},fx,{"Wagers!A2:AF5000":base.concat(wag),"Parlay_Legs!A2:S2000":legs,"Pinnacle_Lines!A2:X1500":pin,"Sharp_Scan!A2:X250":[],"Sharp_Scan!A2:X3000":[]});
const errs=[];
const writes=[];
const mcp={callTool:async(srv,tool,inp)=>{ if(tool==="get_values"){ let v=sheet[inp.range];
    if(v===undefined&&inp.range==="Wagers!A1:A5000") v=[["Date"]].concat(sheet["Wagers!A2:AF5000"].map(r=>[r[0]]));
    if(v===undefined&&/^Wagers!E\d+:F\d+$/.test(inp.range)){ const x=writes.filter(y=>/^Wagers!A\d+:L\d+$/.test(y.range)).pop(); v=x?[[x.values[0][4],x.values[0][5]]]:[]; }
    return {payload:{values:v||[]}}; }
  writes.push({tool,range:inp.range,values:inp.values||inp.formulas}); return {payload:{}}; }};
const dom=new JSDOM(html,{runScripts:"dangerously",pretendToBeVisual:true,url:"https://x.test/",beforeParse(w){ w.claude={use:async()=>mcp}; w.scrollTo=()=>{};
  w.addEventListener("error",e=>errs.push(String(e.error&&e.error.stack||e.message))); w.console.error=(...x)=>errs.push(x.join(" ")); }});
const w=dom.window, d=w.document, $=s=>d.querySelector(s), sleep=ms=>new Promise(r=>setTimeout(r,ms));
const click=e=>e.dispatchEvent(new w.MouseEvent("click",{bubbles:true}));
const type=(e,v)=>{ e.value=v; e.dispatchEvent(new w.Event("input",{bubbles:true})); };
(async()=>{
  await sleep(1200); click($("#t-open")); await sleep(500);
  a.ok($("#hedge-"+R0),"Hedge button on the 1-leg-left parlay"); a.ok(!$("#hedge-"+(R0+1)),"no button with 3 legs left"); a.ok(!$("#hedge-"+(R0+2)),"no button after a lost leg");
  a.ok(/1 leg left: Under 214\.5/.test($("#open").textContent),"leg line on card");
  // the math alone: $20 at +530 pays $126; Over -110 -> hedge 126/1.9091 = 66.00, locks 40.00
  const Pp=w.hedgeParlay({odds:530,stake:20,bonus:0,stakeType:"Cash"},{leg:{price:-110},voided:[]});
  a.strictEqual(Pp.R.toFixed(2),"126.00"); const H=Pp.R/w.toDec(-110); a.strictEqual(H.toFixed(2),"66.00"); a.strictEqual((Pp.W-H).toFixed(2),"40.00");
  click($("#hedge-"+R0)); await sleep(400);
  let t=$("#open").textContent; console.log("PREFILL:",t.slice(t.indexOf("Last leg"),t.indexOf("Last leg")+900));
  a.ok(/Over 213\.5 -110 DraftKings/.test(t),"best Over chip from the scan"); a.ok(/Over 213\.5 -111 Hard Rock Bet/.test(t),"Hard Rock offered again (back Dec 30)");
  a.ok(/Middle: if the total lands on 214, both bets win/.test(t),"middle at 214 with Over 213.5");
  // Kyle's own example: Over 214.5 at -110
  type($("#h-line-"+R0),"214.5"); type($("#h-odds-"+R0),"-110"); await sleep(50);
  t=$("#open").textContent; console.log("214.5:",t.slice(t.indexOf("Bet $"),t.indexOf("Bet $")+600));
  a.ok(/Bet \$66\.00 on Over 214\.5 -110 \(DraftKings\) to lock in \$40\.00 either way/.test(t),"lock line"); a.ok(!/Middle|Gap/.test(t));
  a.ok(/Letting it ride is worth about \$\d/.test(t),"ride verdict");
  // Placed it: logs Over 214.5 -110 $66.00 at DraftKings as a Total single with the game start
  a.strictEqual($("#h-stake-"+R0).value,"66.00","stake follows the calculator");
  click($("#h-place-"+R0)); await sleep(600);
  const wr=writes.find(x=>/^Wagers!A\d+:L\d+$/.test(x.range)); console.log("WRITES:",JSON.stringify(writes.map(x=>[x.range,x.values])));
  a.ok(wr,"Wagers row written"); const v=wr.values[0];
  a.deepStrictEqual([v[2],v[3],v[4],v[5],v[6],v[7],v[8],v[9],v[10],v[11]],["DraftKings","NBA","San Antonio Spurs @ New York Knicks","Over","Total",214.5,-110,66,"Cash","Pending"]);
  a.ok(writes.some(x=>/^Wagers!Y\d+$/.test(x.range)),"game start written"); a.ok(!$("#h-place-"+R0),"form closed after saving");
  a.ok(/Logged your hedge: Over 214\.5 -110 at DraftKings, \$66/.test($("#status").textContent),"status: "+$("#status").textContent);
  click($("#hedge-"+R0)); await sleep(300); type($("#h-line-"+R0),"214.5"); type($("#h-odds-"+R0),"-110"); await sleep(50);
  // a gap: Over 215.5
  type($("#h-line-"+R0),"215.5"); await sleep(50); t=$("#open").textContent; a.ok(/Gap: if the total lands on 215, both bets lose \(-\$\d/.test(t),"gap at 215");
  // partial hedge 50%
  const pc=$("#h-pct-"+R0); pc.value="50"; pc.dispatchEvent(new w.Event("input",{bubbles:true})); await sleep(50);
  t=$("#open").textContent; a.ok(/Hedge 50% of the full amount/.test(t)&&/Bet \$\d+\.\d\d on Over 215\.5/.test(t),"partial");
  console.log("PARTIAL:",t.slice(t.indexOf("Hedge 50%"),t.indexOf("Hedge 50%")+500));
  // typing the amount you bet moves the slider and every number (Dec 25): $20 of a $66.00 full hedge = 30%; +$86.00 if Under wins, -$1.82 if Over wins
  a.strictEqual($("#h-stake-"+R0).value,"33.00","slider fills the amount");
  type($("#h-stake-"+R0),"20"); await sleep(50); t=$("#open").textContent;
  a.strictEqual(pc.value,"30","typed amount moves the slider"); a.ok(/Hedge \$20\.00: 30% of the full \$66\.00/.test(t),"amount label: "+t.slice(t.indexOf("Hedge $"),t.indexOf("Hedge $")+60));
  a.ok(/Bet \$20\.00 on Over 215\.5 -110 \(DraftKings\): \+\$86\.00 if Under 214\.5 wins, -\$1\.82 if the other side wins/.test(t),"lead follows the typed amount");
  a.ok(/Hedge \$20\.00\+\$86\.00-\$1\.82/.test(t),"table row follows the typed amount");
  pc.value="50"; pc.dispatchEvent(new w.Event("input",{bubbles:true})); await sleep(50); a.strictEqual($("#h-stake-"+R0).value,"33.00","slider takes over again");
  // clearing the box keeps it empty while typing (Dec 25: it snapped back); typing 10 then applies; left empty, the slider fills it on blur
  const sb=$("#h-stake-"+R0); type(sb,""); await sleep(20); a.strictEqual(sb.value,"","box stays empty while typing");
  a.ok(/Bet \$33\.00 on Over 215\.5/.test($("#open").textContent),"numbers stay put while empty");
  type(sb,"1"); type(sb,"10"); await sleep(20); a.strictEqual(sb.value,"10"); a.ok(/Bet \$10\.00 on Over 215\.5/.test($("#open").textContent),"10 applies");
  type(sb,""); sb.dispatchEvent(new w.Event("blur")); await sleep(20); a.strictEqual(sb.value,"9.90","empty on leaving: the slider's amount (15%) comes back ("+sb.value+")");
  // bonus bet spread leg: $25 bonus at +264 -> win 66, lose 0, R = 66; Knicks +4.5 -110 -> H = 34.57, lock 31.43
  click($("#hedge-"+(R0+3))); await sleep(400); t=$("#open").textContent;
  a.ok(/Last leg: San Antonio Spurs -4\.5/.test(t)); type($("#h-line-"+(R0+3)),"4.5"); type($("#h-odds-"+(R0+3)),"-110"); await sleep(50);
  t=$("#open").textContent; console.log("BONUS:",t.slice(t.indexOf("Last leg: San"),t.indexOf("Last leg: San")+700));
  a.ok(/Bet \$34\.57 on New York Knicks \+4\.5 -110/.test(t)&&/lock in \$31\.43/.test(t),"bonus bet hedge");
  // spread gap: Knicks +3.5 -> Spurs win by 4: both lose
  type($("#h-line-"+(R0+3)),"3.5"); await sleep(50); t=$("#open").textContent; a.ok(/Gap: if the San Antonio Spurs win by 4, both bets lose/.test(t),"spread gap text");
  // EV check by hand at 214.5 same line: model mu from Over 213.5 fair .5186, sd 18
  const mu=213.5+18*w.nInv(0.5186), pU=w.nCdf((214.5-mu)/18), evR=pU*106-(1-pU)*20; console.log("pUnder 214.5",pU.toFixed(4),"evRide",evR.toFixed(2));
  if(errs.length){ console.log("ERRORS",errs); process.exit(1); }
  console.log("HEDGE TEST OK"); process.exit(0);
})().catch(e=>{ console.log("FAIL",e.message, errs); process.exit(1); });
