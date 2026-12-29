// Boost timing test (Dec 29 2026): node tests/wait.js src/app.html  (needs jsdom). Fake sheet only.
// A boost that expires today gets first pick of today's legs; a boost with days left only takes a bet that beats waiting, and otherwise
// its card says to wait (with a way to log today's bet anyway).
const {JSDOM}=require("jsdom"); const fs=require("fs"); const a=require("assert");
const html=fs.readFileSync(process.argv[2],"utf8");
const fx=JSON.parse(fs.readFileSync(__dirname+"/fixture.json","utf8"));
const sheet=Object.assign({},fx,{"Sharp_Scan!A2:X250":[],"Sharp_Scan!A2:X3000":[],"Pinnacle_Lines!A2:X1500":[],"Parlay_Legs!A2:S2000":[]});
const errs=[];
const mcp={callTool:async(srv,tool,inp)=>{ if(tool==="get_values") return {payload:{values:sheet[inp.range]||[]}}; return {payload:{}}; }};
const dom=new JSDOM(html,{runScripts:"dangerously",pretendToBeVisual:true,url:"https://x.test/",beforeParse(w){ w.claude={use:async()=>mcp}; w.scrollTo=()=>{};
  w.addEventListener("error",e=>errs.push(String(e.error&&e.error.stack||e.message))); w.console.error=(...x)=>errs.push(x.join(" ")); }});
const w=dom.window, sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  await sleep(1200);
  const now=Date.now(), st=now+3*3600e3;
  const leg=(id,fair)=>({event:"e"+id, sport:"nhl", matchup:"Team "+id+" @ Home "+id, market:"Moneyline", side:"away", line:null, sel:"Team "+id, book:"FanDuel", us:100, dec:2, fair, startMs:st});
  const boost=(row,expMs)=>({row, book:"FanDuel", kind:"parlay", sports:"", bets:"both", boost:20, nmin:2, nmax:2, mlo:null, mtot:null, maxBet:100, maxWin:null, expMs, status:"Open", games:[], step:0, cap:0, expires:""});
  const today=boost(91,now+2.5*3600e3), friday=boost(90,now+5*864e5);
  a.ok(!w.pbCanWait(today,now)&&w.pbCanWait(friday,now),"today's boost can't wait; one with days left can");
  const wt=w.pbWait(friday,now); console.log("WAIT BAR:",JSON.stringify(wt)); a.ok(wt&&wt.pct>=w.pbBar(friday),"wait bar at least the boost bar");
  // two great legs and two weak ones: both boosts want the great pair; the boost that expires today gets it
  const legs=[leg("A",0.6),leg("B",0.6),leg("C",0.45),leg("D",0.45)];
  const plan=w.pbAssign([friday,today],legs,now,false), pt=plan.get(91), pf=plan.get(90), keys=r=>r?r.legs.map(x=>x.sel).sort().join("+"):"none";
  console.log("PLAN today:",keys(pt),pt&&pt.ev,"friday:",keys(pf),pf&&pf.ev,pf&&pf.wait?"WAIT":"");
  a.strictEqual(keys(pt),"Team A+Team B","the boost expiring today takes the best pair");
  a.ok(!pf||!pf.legs.some(x=>/Team [AB]$/.test(x.sel))||pf.ev*100<w.pbBar(friday),"the Friday boost doesn't take today's best legs");
  // a bet over the bar but under the wait bar: the Friday boost waits, a boost expiring today would take it
  const meh=[leg("E",0.476),leg("F",0.476)];
  const pw=w.pbAssign([friday],meh,now+60e3,false).get(90), pn=w.pbAssign([today],meh,now+120e3,false).get(91);
  console.log("MEH friday:",pw&&pw.ev,pw&&pw.wait?"WAIT":"","today:",pn&&pn.ev,pn&&pn.wait?"WAIT":"");
  a.ok(pw&&pw.ev*100>=w.pbBar(friday)&&pw.ev<wt.ev&&pw.wait,"Friday boost marked to wait on a bet under the wait bar");
  a.ok(pn&&!pn.wait,"today's boost takes the same bet");
  const txt=w.pbWaitText(friday,pw); console.log("TEXT:",txt); a.ok(/^Wait, better chances before \w+day\./.test(txt),"wait text names the day");
  // a strong bet: the Friday boost uses it today
  const big=w.pbAssign([friday],[leg("G",0.6),leg("H",0.6)],now+180e3,false).get(90); a.ok(big&&!big.wait,"a strong bet is used now");
  if(errs.length){ console.log("ERRORS",errs); process.exit(1); }
  console.log("WAIT TEST OK"); process.exit(0);
})().catch(e=>{ console.log("FAIL",e.message, errs); process.exit(1); });
