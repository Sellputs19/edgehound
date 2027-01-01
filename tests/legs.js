// Leg status test (Dec 25 2026): node tests/legs.js src/app.html  (needs jsdom). Every open parlay with saved legs shows how many legs are left,
// and the title colors graded legs (won green with a check, lost red, push gray). Fake sheet only.
const {JSDOM}=require("jsdom"); const fs=require("fs"); const a=require("assert");
const html=fs.readFileSync(process.argv[2],"utf8");
const fx=JSON.parse(fs.readFileSync(__dirname+"/fixture.json","utf8"));
const now=Date.now(), iso=ms=>new Date(ms).toISOString().slice(0,19)+"Z", st=now+6*3600e3, base=fx["Wagers!A2:AF5000"], R0=base.length+2;
const W=(book,sel,odds,res,mkt)=>{ const r=Array(32).fill(""); Object.assign(r,{0:"12/25/26",1:"User",2:book,3:"Other",4:"A @ B + C @ D",5:sel,6:mkt||"Parlay",7:"0",8:String(odds),9:"$10",10:"Cash",11:res}); return r; };
const wag=[W("BetMGM","Under 214.5, Wyoming Cowboys ML, UNLV Rebels ML (15% boost)",530,"Pending"),                       // R0   1 left (hedge)
  W("Caesars","Green Bay Packers +3.5, Philadelphia Eagles +6.5, Wyoming Cowboys ML, San Antonio Spurs -4.5 (25% boost)",1517,"Pending"), // R0+1 2 of 4 left
  W("FanDuel","Los Angeles Rams ML, Green Bay Packers +3.5, Over 52.5 (30% boost)",1082,"Pending"),                        // R0+2 lost leg
  W("Caesars","Over 52.5, Seattle Seahawks -3.5, Green Bay Packers ML (25% boost)",800,"Pending"),                          // R0+3 none graded
  W("BetMGM","Jalen Brunson Over 5.5 Assists, Los Angeles Lakers ML, Davion Mitchell Over 2.5 Rebounds (20% boost)",693,"Pending"), // R0+4 push + won, all graded
  W("DraftKings","Three legs in words only",400,"Pending"),                                                                 // R0+5 title doesn't split: count only
  W("Caesars","Some parlay with no saved legs",900,"Pending"),                                                              // R0+6 nothing new
  W("FanDuel","Payton Pritchard (Celtics) Under 14.5 Points, Walker Kessler (Lakers) Under 12.5 Points, Golden State Warriors ML (30% boost)",1227,"Pending"), // R0+7 all won
  W("Caesars","B ML, A ML, C ML",500,"Pending")];                                                                          // R0+8 order differs from legs
const L=(row,book,n,mu,mkt,side,line,sel,price,res)=>[String(row),"2026-12-25 9:00",book,"+500",String(n),"ev"+row+n,"nba",mu,mkt,side,line==null?"":String(line),sel,String(price),iso(st),"","",res||"",""];
const legs=[L(R0,"BetMGM",1,"San Antonio Spurs @ New York Knicks","Total","under",214.5,"Under 214.5",-110),
  L(R0,"BetMGM",2,"Wyoming Cowboys @ Tulane Green Wave","Moneyline","away",null,"Wyoming Cowboys",-110,"Win"),
  L(R0,"BetMGM",3,"San Diego State Aztecs @ UNLV Rebels","Moneyline","home",null,"UNLV Rebels",-185,"Win"),
  L(R0+1,"Caesars",1,"Green Bay Packers @ Chicago Bears","Spread","away",-3.5,"Green Bay Packers +3.5",-114),
  L(R0+1,"Caesars",2,"Houston Texans @ Philadelphia Eagles","Spread","home",6.5,"Philadelphia Eagles +6.5",-105,"Win"),
  L(R0+1,"Caesars",3,"Wyoming Cowboys @ Tulane Green Wave","Moneyline","away",null,"Wyoming Cowboys",-114,"Win"),
  L(R0+1,"Caesars",4,"San Antonio Spurs @ New York Knicks","Spread","away",4.5,"San Antonio Spurs -4.5",-110),
  L(R0+2,"FanDuel",1,"Los Angeles Rams @ Seattle Seahawks","Moneyline","away",null,"Los Angeles Rams",176),
  L(R0+2,"FanDuel",2,"Green Bay Packers @ Chicago Bears","Spread","away",-3.5,"Green Bay Packers +3.5",-120,"Loss"),
  L(R0+2,"FanDuel",3,"Buffalo Bills @ Denver Broncos","Total","over",52.5,"Over 52.5",-115),
  L(R0+3,"Caesars",1,"Buffalo Bills @ Denver Broncos","Total","over",52.5,"Over 52.5",-112).map((v,i)=>i===14?"0.55":v).concat(["0.54"]),
  L(R0+3,"Caesars",2,"Los Angeles Rams @ Seattle Seahawks","Spread","home",-3.5,"Seattle Seahawks -3.5",-110),
  L(R0+3,"Caesars",3,"Green Bay Packers @ Chicago Bears","Moneyline","away",null,"Green Bay Packers",150),
  L(R0+4,"BetMGM",1,"San Antonio Spurs @ New York Knicks","Assists","Over",5.5,"Jalen Brunson",-120,"Win"),
  L(R0+4,"BetMGM",2,"Philadelphia 76ers @ Los Angeles Lakers","Moneyline","home",null,"Los Angeles Lakers",100,"Win"),
  L(R0+4,"BetMGM",3,"Miami Heat @ Boston Celtics","Rebounds","Over",2.5,"Davion Mitchell",-105,"Void"),
  L(R0+5,"DraftKings",1,"A @ B","Moneyline","home",null,"B",-110,"Win"), L(R0+5,"DraftKings",2,"C @ D","Moneyline","home",null,"D",-110),
  L(R0+5,"DraftKings",3,"E @ F","Moneyline","home",null,"F",-110),
  L(R0+7,"FanDuel",1,"Miami Heat @ Boston Celtics","Points","Under",14.5,"Payton Pritchard",106,"Win"),
  L(R0+7,"FanDuel",2,"Philadelphia 76ers @ Los Angeles Lakers","Points","Under",12.5,"Walker Kessler",-102,"Win"),
  L(R0+7,"FanDuel",3,"Denver Nuggets @ Golden State Warriors","Moneyline","home",null,"Golden State Warriors",166,"Win"),
  L(R0+8,"Caesars",1,"X @ A","Moneyline","home",null,"A",-110,"Win"), L(R0+8,"Caesars",2,"Y @ B","Moneyline","home",null,"B",-110),
  L(R0+8,"Caesars",3,"Z @ C","Moneyline","home",null,"C",-110).map((v,i)=>i===13?iso(now+3600e3):v)];   // C starts first: it's the next leg
const sheet=Object.assign({},fx,{"Wagers!A2:AF5000":base.concat(wag),"Parlay_Legs!A2:S2000":legs,"Pinnacle_Lines!A2:X1500":[],"Sharp_Scan!A2:X250":[],"Sharp_Scan!A2:X3000":[]});
const errs=[];
const mcp={callTool:async(srv,tool,inp)=>{ if(tool==="get_values"){ let v=sheet[inp.range];
    if(v===undefined&&inp.range==="Wagers!A1:A5000") v=[["Date"]].concat(sheet["Wagers!A2:AF5000"].map(r=>[r[0]]));
    return {payload:{values:v||[]}}; } return {payload:{}}; }};
const dom=new JSDOM(html,{runScripts:"dangerously",pretendToBeVisual:true,url:"https://x.test/",beforeParse(w){ w.claude={use:async()=>mcp}; w.scrollTo=()=>{};
  w.addEventListener("error",e=>errs.push(String(e.error&&e.error.stack||e.message))); w.console.error=(...x)=>errs.push(x.join(" ")); }});
const w=dom.window, d=w.document, $=s=>d.querySelector(s), sleep=ms=>new Promise(r=>setTimeout(r,ms));
const click=e=>e.dispatchEvent(new w.MouseEvent("click",{bubbles:true}));
const line=r=>{ const e=$("#plegs-"+r); return e?e.textContent:null; };
const spans=r=>{ const t=$("#ptitle-"+r); return t?[...t.querySelectorAll("span")].map(s=>s.className+":"+s.textContent):null; };
(async()=>{
  await sleep(1200); click($("#t-open")); await sleep(500);
  for(let i=0;i<=8;i++) console.log(R0+i, JSON.stringify(line(R0+i)), JSON.stringify(spans(R0+i)), $("#ptitle-"+(R0+i))?$("#ptitle-"+(R0+i)).textContent:"");
  a.strictEqual(line(R0),"1 leg left: Under 214.5 · San Antonio Spurs @ New York Knicks"); a.ok($("#hedge-"+R0),"Hedge still there");
  a.deepStrictEqual(spans(R0),["lg-won:Wyoming Cowboys ML","lg-won:UNLV Rebels ML"]);
  a.strictEqual($("#ptitle-"+R0).textContent,"Under 214.5, Wyoming Cowboys ML, UNLV Rebels ML (15% boost)");
  a.strictEqual(line(R0+1),"2 of 4 legs left · 2 won · next: Green Bay Packers +3.5"); a.ok(!$("#hedge-"+(R0+1)));
  a.deepStrictEqual(spans(R0+1),["lg-won:Philadelphia Eagles +6.5","lg-won:Wyoming Cowboys ML"]);
  a.strictEqual(line(R0+2),"Lost leg: Green Bay Packers +3.5. The next scan marks this parlay a loss."); a.ok($("#plegs-"+(R0+2)).classList.contains("neg"));
  a.deepStrictEqual(spans(R0+2),["lg-lost:Green Bay Packers +3.5"]); a.ok(!$("#hedge-"+(R0+2)));
  a.strictEqual(line(R0+3),"3 legs, none graded yet · next: Over 52.5"); a.strictEqual(spans(R0+3),null,"plain title when nothing graded");
  a.strictEqual(line(R0+4),"All legs graded: 2 won, 1 leg pushed or void (drops out of the parlay). Settle this one by hand.");
  a.deepStrictEqual(spans(R0+4),["lg-won:Jalen Brunson Over 5.5 Assists","lg-won:Los Angeles Lakers ML","lg-push:Davion Mitchell Over 2.5 Rebounds"]);
  a.strictEqual(line(R0+5),"2 of 3 legs left · 1 won · next: D"); a.strictEqual(spans(R0+5),null,"title that doesn't split stays plain");
  a.strictEqual(line(R0+6),null,"no saved legs: nothing new"); a.strictEqual(spans(R0+6),null);
  a.strictEqual(line(R0+7),"All 3 legs won. The next scan marks this parlay a win.");
  a.deepStrictEqual(spans(R0+8),["lg-won:A ML"],"matched by selection, not order");
  a.strictEqual(line(R0+8),"2 of 3 legs left · 1 won · next: C ML");
  // Open bets sorts parlays by their next leg without a result (Dec 29 2026): C starts in an hour, the other parlays' legs in 6 hours
  { const cards=[...$("#open").querySelectorAll(".card")], at=r=>cards.findIndex(c=>c.querySelector("#plegs-"+r));
    console.log("ORDER:",[R0,R0+1,R0+3,R0+8].map(at)); a.ok(at(R0+8)>=0&&at(R0+8)<at(R0+1)&&at(R0+8)<at(R0)&&at(R0+8)<at(R0+3),"parlay with the soonest next leg first");
    const top=cards[at(R0+8)].querySelector(".top .when").textContent; console.log("WHEN:",top); a.ok(/^Next leg (Mon|Tue|Wed|Thu|Fri|Sat|Sun)/.test(top)||/^Next leg \d/.test(top),"shows the next leg's time"); }
  { // Show legs (Dec 27 2026): folded by default, one row per leg with price, edge when bet, CLV, and the won/lost mark
    const card=$("#plegs-"+(R0+3)).closest(".card"), det=card.querySelector("details.legs");
    a.ok(det&&!det.open&&/Show legs \(3\)/.test(det.querySelector("summary").textContent),"legs folded by default");
    const rows=[...det.querySelectorAll(".leg")].map(x=>x.textContent); console.log("LEG ROWS:",JSON.stringify(rows));
    a.ok(/^Over 52\.5 -112/.test(rows[0])&&/edge \+2\.2%/.test(rows[0])&&/CLV \+4\.1%/.test(rows[0]),"leg row: price, edge when bet, CLV");
    a.ok(/CLV pending/.test(rows[1])&&!/edge/.test(rows[1]),"no fair saved: no edge; CLV pending");
    a.ok(/^✓ Jalen Brunson Over 5\.5 Assists -120/.test([...$("#plegs-"+(R0+4)).closest(".card").querySelectorAll("details.legs .leg")][0].textContent),"prop leg label");
    const lost=$("#plegs-"+(R0+2)).closest(".card").querySelector("details.legs .lg-lost"); a.ok(lost&&/^✗ /.test(lost.textContent),"lost leg marked"); }
  { // Edit legs on an open parlay (Dec 29 2026): a leg's line and price as the book gave them -> Parlay_Legs K:M and the bet's name on Wagers F
    const wrote=[], all=sheet["Wagers!A2:AF5000"], old=mcp.callTool;
    mcp.callTool=async(srv,tool,inp)=>{ if(tool==="get_values"){ let m=/^Wagers!A(\d+):L\1$/.exec(inp.range); if(m){ const r=all[+m[1]-2]; return {payload:{values:r?[r.slice(0,12)]:[]}}; }
        m=/^Parlay_Legs!A(\d+):M\1$/.exec(inp.range); if(m){ const r=legs[+m[1]-2]; return {payload:{values:r?[r.slice(0,13)]:[]}}; } return old(srv,tool,inp); }
      if(tool==="update_values"){ wrote.push([inp.range,inp.values[0]]); return {payload:{}}; } return old(srv,tool,inp); };
    const card=$("#plegs-"+(R0+3)).closest(".card"), eb=[...card.querySelectorAll("button")].find(b=>b.textContent==="Edit legs"); a.ok(eb,"open parlay has Edit legs");
    click(eb); await sleep(50);
    const f=$("#plegs-"+(R0+3)).closest(".card").querySelector("form"), ins=[...f.querySelectorAll(".legedit input")];
    a.strictEqual(ins.length,5,"line+price, line+price, price (ML)"); a.deepStrictEqual(Array.from(ins,i=>i.value),["52.5","-112","-3.5","-110","+150"],"boxes start at the saved line and price");
    ins[0].value="52"; ins[2].value="-4"; ins[4].value="+145";
    f.dispatchEvent(new w.Event("submit",{bubbles:true,cancelable:true})); await sleep(400);
    const pr=n=>{ const i=legs.findIndex(r=>r[0]===String(R0+3)&&r[4]===String(n)); return i+2; };
    const by=Object.fromEntries(wrote.map(([r,v])=>[r,JSON.parse(JSON.stringify(v))])); console.log("EDIT WRITES:",JSON.stringify(wrote));
    a.deepStrictEqual(by["Parlay_Legs!K"+pr(1)+":M"+pr(1)],[52,"Over 52","-112"],"total: line and selection");
    a.deepStrictEqual(by["Parlay_Legs!K"+pr(2)+":M"+pr(2)],[-4,"Seattle Seahawks -4","-110"],"home spread: K holds the home line");
    a.deepStrictEqual(by["Parlay_Legs!K"+pr(3)+":M"+pr(3)],["","Green Bay Packers","+145"],"moneyline: price only");
    a.deepStrictEqual(by["Wagers!F"+(R0+3)],["Over 52, Seattle Seahawks -4, Green Bay Packers ML (25% boost)"],"bet name follows the new lines");
    mcp.callTool=old; }
  { // History cards get the same Show legs list (open bets show there too under All)
    w.document.querySelector("#t-hist").click(); await new Promise(r=>setTimeout(r,300));
    const s=w.document.querySelector("#h-frame"); s.value="m3";   // last 3 months, not current month: the fixture bets are from December, so "month" found none in January (Jan 1 2027)
    s.dispatchEvent(new w.Event("change",{bubbles:true})); await new Promise(r=>setTimeout(r,100)); w.document.querySelectorAll("#hist details:not(.legs)").forEach(x=>{ x.open=true; x.dispatchEvent(new w.Event("toggle")); }); await new Promise(r=>setTimeout(r,100));
    const n=w.document.querySelectorAll("#hist details.legs").length; console.log("HIST LEGS BOXES:",n); a.ok(n>=1,"History cards show legs"); }
  if(errs.length){ console.log("ERRORS",errs); process.exit(1); }
  console.log("LEGS TEST OK"); process.exit(0);
})().catch(e=>{ console.log("FAIL",e.message, errs); process.exit(1); });
