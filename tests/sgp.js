// SGP boosts test (Dec 28 2026): node tests/sgp.js src/app.html  (needs jsdom). Fake sheet, no real data.
// Checks: SGP legs follow the low-link rule (NBA and NFL), two SGP boosts get pairs with no shared leg, NFL props reach only SGP boosts,
// bets are a quarter size up to $25 at 10%+ EV, the log form starts at the estimate and rechecks typed odds, and logging writes an SGP row.
const {JSDOM}=require("jsdom"); const fs=require("fs"); const a=require("assert");
const html=fs.readFileSync(process.argv[2],"utf8");
const fx=JSON.parse(fs.readFileSync(__dirname+"/fixture.json","utf8"));
const now=Date.now(), iso=ms=>new Date(ms).toISOString().slice(0,19)+"Z", lg=ms=>new Date(ms).toISOString().slice(0,16).replace("T"," ");
const nbaSt=now+4*3600e3, nflSt=now+5*3600e3;
// Props_Lines A:R: Updated, Matchup, Start, Event, Market, Player, Line, Side, Fair, FanDuel, DraftKings, ... , Sport
const PL=(upd,m,st,ev,mk,pl,line,side,fair,dk,sport)=>[lg(upd),m,iso(st),ev,mk,pl,line,side,String(fair),"",dk,"","","","","","",sport||""];
const nba=(mk,pl,side,fair,dk)=>PL(now-10*60e3,"Hawks @ Bulls",nbaSt,"enba",mk,pl,"5.5",side,fair,dk,"NBA");
const nfl=(mk,pl,side,fair,dk)=>PL(now-2*3600e3,"New York Giants @ Detroit Lions",nflSt,"enfl",mk,pl,"40.5",side,fair,dk,"NFL");
const props=[
  nba("Assists","Ann A","Over",0.55,"+100"), nba("Points","Bob B","Over",0.55,"+100"), nba("Points","Cal C","Over",0.55,"+100"),   // Ann (Hawks) vs Bob (Bulls): a pair
  nba("Points","Ann A","Over",0.55,"+100"),                                                                                     // Assists+Points same player: never
  nfl("Receptions","Gus G","Over",0.55,"+100"), nfl("Rec Yds","Gil H","Over",0.55,"+100"),                                     // Giants
  nfl("Receptions","Leo L","Over",0.55,"+100"), nfl("Rec Yds","Lou M","Over",0.55,"+100"),                                     // Lions
  nfl("Pass Yds","Qb G","Over",0.55,"+150"), nfl("Pass Yds","Qb L","Over",0.55,"+150"),                                        // two QBs: never together
  nfl("Receptions","Leo L","Under",0.45,"-120"),
  PL(now-10*60e3,"Nets @ Suns",nbaSt+3600e3,"enba2","Points","Dan D","20.5","Over",0.55,"+100","NBA"),   // another game: an SGPx's extra leg
  PL(now-10*60e3,"Nets @ Suns",nbaSt+3600e3,"enba2","Rebounds","Eve E","8.5","Over",0.55,"+100","NBA")];
const B=(row,boost,max,games,names,exp)=>["2026-12-28 13:00","DraftKings",String(boost),"2","2","","",String(max),lg(now+exp*3600e3),"","Open","","","","","","","","SGP","Props",games||"",names||""];
const sheet=Object.assign({},fx,{
 "Sharp_Scan!A2:X250":[], "Sharp_Scan!A2:X3000":[], "Edge_Life!A2:J3000":[], "Book_Limits!A2:I1000":[],
 "Parlay_Boosts!A2:Z200":[B(2,30,25,"","",20), B(3,25,50,"enfl","New York Giants @ Detroit Lions",8),
   ["2026-12-28 13:00","DraftKings","20","2","","","","25",lg(now+20*3600e3),"","Open","","","","","","","","Parlay","Both"],
   ["2026-12-28 13:00","DraftKings","30","3","3","","","25",lg(now+20*3600e3),"","Open","","","","","","","","SGPx","Both"]],
 "Upcoming_Games!A2:D3000":[["nfl",iso(nflSt),"New York Giants @ Detroit Lions","enfl"]],
 "Props_Lines!A2:R3000":props,
 // Pinnacle_Lines: the MNF total (DraftKings price at col 16) and a spread; the total may join same-side props, the spread never in an SGP
 "Pinnacle_Lines!A2:X1500":[[lg(now-5*60e3),"nfl","x","New York Giants @ Detroit Lions","Total","Over 44.5","-110","0.55","+110","DraftKings","5","enfl","over","44.5",iso(nflSt),"","+110","","","","","","",""],
   [lg(now-5*60e3),"nfl","x","New York Giants @ Detroit Lions","Spread","Detroit Lions -3.5","-110","0.55","+120","DraftKings","5","enfl","home","-3.5",iso(nflSt),"","+120","","","","","","",""]],
 "SGP_Games!A2:A5000":[["enba"],["enfl"]],
 "SGP_Games!A2:F3":[["enba","Hawks @ Bulls","","Chicago Bulls","Atlanta Hawks",JSON.stringify({"ann a":"A","bob b":"H","cal c":"A"})],
   ["enfl","New York Giants @ Detroit Lions","","Detroit Lions","New York Giants",JSON.stringify({"gus g":"A","gil h":"A","qb g":"A","leo l":"H","lou m":"H","qb l":"H"})]],
 "Calc!F2:Q401":[], "Skips!A2:N1000":[], "Bonus_Bets!A2:E500":[], "App_Errors!A1:A1000":[["When"]], "Parlay_Legs!A1:A2000":[["Wagers row"]],
 "Parlay_Legs!A2:S2000":[],
 // one real DraftKings SGP: book +440 vs its legs multiplied +641 (ratio 0.686), 3 legs from one game = linked
 "Real_SGP_Prices!A2:L1000":[["900","x","DraftKings","SGP","nfl","g","l","+440","30","+572","","+641"]],
 "Real_SGP_Legs!A2:M3000":[1,2,3].map(i=>["900",i,"nfl","A","B","","Receptions","Over","4.5","p"+i,"t","e",""]), "Real_SGP_Prices!A1:A1000":[["ID"],["R1"],["R2"]], "Real_SGP_Legs!A1:A3000":[["ID"],["R1"]],
 "Parlay_Boosts!A1:A200":[["Added"],["x"],["x"],["x"]], "Parlay_Boosts!B2:B2":[["DraftKings"]], "Parlay_Boosts!B3:B3":[["DraftKings"]]});
const writes=[], misses=new Set(), errs=[];
const mcp={callTool:async(srv,tool,inp)=>{ if(tool==="get_values"){ let v=sheet[inp.range]; if(v===undefined&&/^Wagers!A1:A5000$/.test(inp.range)) v=[["Date"]].concat(fx["Wagers!A2:AF5000"].map(r=>[r[0]]));
    if(v===undefined&&/^Wagers!E\d+:F\d+$/.test(inp.range)){ const w=writes.filter(x=>/^Wagers!A\d+:L\d+$/.test(x.range)).pop(); v=w?[[w.values[0][4],w.values[0][5]]]:[]; }
    if(v===undefined) misses.add(inp.range); return {payload:{values:v||[]}}; }
  writes.push({tool,range:inp.range,values:inp.values||inp.formulas}); return {payload:{}}; }};
const dom=new JSDOM(html,{runScripts:"dangerously",pretendToBeVisual:true,url:"https://x.test/",beforeParse(w){ w.claude={use:async()=>mcp}; w.scrollTo=()=>{};
  w.addEventListener("error",e=>errs.push(String(e.error&&e.error.stack||e.message))); w.console.error=(...x)=>errs.push(x.join(" ")); }});
const w=dom.window, d=w.document, $=s=>d.querySelector(s), sleep=ms=>new Promise(r=>setTimeout(r,ms));
const click=e=>e.dispatchEvent(new w.MouseEvent("click",{bubbles:true}));
const type=(e,v)=>{ e.value=v; e.dispatchEvent(new w.Event("input",{bubbles:true})); };
(async()=>{
  await sleep(1200);
  click($("#t-boost")); await sleep(1500);
  const cards=()=>[...$("#pbview").querySelectorAll(".card")].filter(c=>/SGP\) boost/.test(c.textContent));
  const xcard=()=>[...$("#pbview").querySelectorAll(".card")].find(c=>/SGPx boost/.test(c.textContent));
  const pv=$("#pbview").textContent; console.log("PB:",pv.slice(0,1400));
  a.strictEqual(cards().length,2,"two SGP boost cards");
  const legsOf=c=>[...c.querySelectorAll(".pbleg")].map(x=>x.textContent);
  const L=cards().map(legsOf); console.log("LEGS:",JSON.stringify(L));
  L.forEach(ls=>a.strictEqual(ls.length,2,"2 legs"));
  const names=ls=>ls.map(t=>t.replace(/^• /,"").split(" (")[0]);
  a.ok(!names(L[0]).some(n=>names(L[1]).includes(n)),"no leg shared between the two SGP boosts");
  const all=L.flat().join(" | ");
  a.ok(!/Qb G.*Qb L|Qb L.*Qb G/.test(L.map(x=>x.join(" ")).join("\n")),"never both QBs");
  L.forEach(ls=>{ const t=ls.join(" "); a.ok(!(/Ann A/.test(t)&&/Ann A.*Ann A/.test(t)),"not the same player twice"); });
  { const xc=xcard(); a.ok(xc,"SGPx card"); const xl=legsOf(xc); console.log("SGPX:",JSON.stringify(xl),xc.textContent.slice(0,400));
    a.strictEqual(xl.length,3,"SGPx has 3 legs"); a.ok(xl.filter(t=>/\((Nets @ Suns|Hawks @ Bulls)\)/.test(t)).length===1,"one other-game leg");
    a.ok(/Same game pair from (New York Giants @ Detroit Lions|Hawks @ Bulls) \((Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d+:\d\d [AP]M\), the rest from other games/.test(xc.textContent),"pair named, with its start time");
    a.ok(/\(Hawks @ Bulls\) · (Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d+:\d\d [AP]M · edge/.test(xc.textContent),"other-game leg shows its start time"); a.ok(/Est\. SGPx \+\d+/.test(xc.textContent)&&/smaller bet \$\d+/.test(xc.textContent),"SGPx price + bet");
    const used=L.flat().map(t=>t.replace(/^• /,"").split(" (")[0]); a.ok(!names(xl).some(n=>used.includes(n)),"SGPx shares no leg with the SGP picks"); }
  const gameCard=cards().find(c=>/Giants/.test(legsOf(c).join(" "))||/only/.test(c.textContent)&&/Detroit/.test(c.textContent));
  a.ok(cards().every(c=>/Est\. SGP \+\d+ \(legs multiplied \+\d+, less \d+% for DraftKings's usual SGP cut on (low-link pairs|legs that move together)[^)]*\), boosted \+\d+ · EV \+\d+\.\d% · smaller bet \$\d+/.test(c.textContent)),"estimate and smaller bet shown");
  cards().forEach(c=>{ const m=c.textContent.match(/smaller bet \$(\d+)/); a.ok(+m[1]<=25,"stake at most $25: "+m[1]); });
  // NFL props only for SGP boosts; the flat parlay boost can't see them
  { const rows=w.parsePB(sheet["Parlay_Boosts!A2:Z200"]), legs=w.pbAllLegs(), flat=rows[2], sgp=rows[0];
    a.ok(w.pbLegsFor(flat,legs,Date.now()).every(x=>!(x.prop&&x.sport==="nfl")),"flat boost gets no NFL props");
    a.ok(w.pbLegsFor(sgp,legs,Date.now()).some(x=>x.sport==="nfl"),"SGP boost gets NFL props");
    a.ok(w.pbLowLink({team:"A",event:"e",player:"x",side:"Over",market:"Assists",sport:"nba"},{team:"B",event:"e",player:"y",side:"Over",market:"Threes",sport:"nba"}),"NBA assists + threes");
    a.ok(!w.pbLowLink({team:"A",event:"e",player:"x",side:"Over",market:"Assists",sport:"nba"},{team:"B",event:"e",player:"y",side:"Under",market:"Points",sport:"nba"}),"NBA over with under: no");
    a.ok(!w.pbLowLink({team:"A",event:"e",player:"x",side:"Over",market:"Points",sport:"nba"},{team:"B",event:"e",player:"y",side:"Over",market:"Rebounds",sport:"nba"}),"NBA needs an assists leg");
    a.ok(!w.pbLowLink({team:"A",event:"e",player:"x",side:"Over",market:"Pass Yds",sport:"nfl"},{team:"B",event:"e",player:"y",side:"Over",market:"Pass Comp",sport:"nfl"}),"NFL two passing legs: no");
    a.ok(w.pbLowLink({team:"A",event:"e",player:"x",side:"Over",market:"Pass Yds",sport:"nfl"},{team:"B",event:"e",player:"y",side:"Over",market:"Receptions",sport:"nfl"}),"NFL passing + receptions");
    // quarter of half-Kelly, $25 cap, 10% bar
    a.strictEqual(w.pbSgpStake(0.09,4,null),null,"under 10% EV: no bet");
    a.ok(w.pbSgpStake(0.4,4.9,null)<=25,"capped at $25");
    const full=w.pbStake(0.12,4,null), q=w.pbSgpStake(0.12,4,null); console.log("STAKE full/quarter",full,q); a.ok(q<full,"smaller than a regular bet"); }
  // Log this bet on Picks opens that exact boost on the Boost tab, with its log form open, and stays there (Dec 29 2026)
  { const rows=w.parsePB(sheet["Parlay_Boosts!A2:Z200"]), xb=rows[3], best=w.pbBest(xb,w.pbAllLegs(),Date.now()); a.ok(best,"SGPx best for the jump test");
    const ys=[]; w.scrollTo=(x,y)=>ys.push(y); const gb=w.Element.prototype.getBoundingClientRect;
    w.Element.prototype.getBoundingClientRect=function(){ const r=gb.call(this); return this.id==="pb-card-"+xb.row?Object.assign({},r,{top:900,bottom:1200}):r; };
    click($("#t-picks")); await sleep(300); ys.length=0;
    const pc=w.pbPickCard({b:xb,best,stake:5}); d.body.append(pc);
    click([...pc.querySelectorAll("button")].find(x=>x.textContent==="Log this bet")); await sleep(600);
    const card=d.getElementById("pb-card-"+xb.row); console.log("JUMP scrolls:",JSON.stringify(ys),"hash",w.location.hash);
    a.ok(!$("#v-boost").classList.contains("hidden"),"Boost tab open");
    a.ok(card&&card.querySelector("form.log"),"that boost's log form is open");
    a.strictEqual(ys[ys.length-1],888,"page left at that boost, not sent back to the top");
    w.Element.prototype.getBoundingClientRect=gb; w.scrollTo=()=>{}; pc.remove(); }
  // log one: odds start at the estimate, typed odds recheck EV and the stake
  const c0=cards()[0], est=c0.textContent.match(/boosted (\+\d+)/)[1];
  click([...c0.querySelectorAll("button")].find(b=>b.textContent==="Log this bet")); await sleep(300);
  const f=cards().find(c=>c.querySelector("form.log")).querySelector("form.log"), [oi,si]=[...f.querySelectorAll("input")];
  const live=()=>[...f.querySelectorAll("p")].map(p=>p.textContent).find(t=>/^At [+-]\d+: EV/.test(t))||"";
  console.log("FORM:",oi.value,si.value,"|",live());
  a.strictEqual("+"+oi.value.replace(/^\+/,""),est,"odds box starts at the estimate");
  a.ok(/smaller bet \$\d+ \(a quarter of the usual bet, max \$25\)/.test(live()),"quarter bet note");
  type(oi,"+150"); await sleep(10); console.log("LOW:",live(),"stake",si.value);
  a.ok(/under your 10% bar for SGP boosts|isn't worth betting/.test(live())&&si.value==="","low book price: skip");
  type(oi,est.replace("+","")); await sleep(10);
  const stake=si.value; a.ok(+stake>0&&+stake<=25,"stake back: "+stake);
  // Fix a leg (Dec 29 2026): the price the book gave for leg 1 goes on Parlay_Legs
  const fx1=[...f.querySelectorAll(".legedit input")]; a.strictEqual(fx1.length,4,"two prop legs: line + price each"); const p1=fx1[1].value; type(fx1[1],"+140");
  f.dispatchEvent(new w.Event("submit",{bubbles:true,cancelable:true})); await sleep(800);
  console.log("AFTER:",$("#pbview").textContent.slice(0,200));
  const wr=writes.filter(x=>/^Wagers!A\d+:L\d+$/.test(x.range)).pop(); console.log("WAGER:",JSON.stringify(wr.values[0]));
  a.ok(/^SGP: /.test(wr.values[0][5])&&/% SGP boost\)/.test(wr.values[0][5]),"SGP selection");
  a.strictEqual(wr.values[0][6],"Parlay","bet type Parlay");
  a.ok(writes.some(x=>/^Parlay_Legs!A2:P3$/.test(x.range)),"2 legs on Parlay_Legs");
  { const pl=writes.find(x=>/^Parlay_Legs!A2:P3$/.test(x.range)); a.strictEqual(pl.values[0][12],"+140","fixed leg price saved (was "+p1+")"); }
  { // a fixed line: spreads keep the team's own line in the name and the home line in K; props swap the number in the text
    const S=x=>JSON.parse(JSON.stringify(x));
    a.deepStrictEqual(S(w.legAtLine({market:"Spread",side:"away",sel:"Green Bay Packers +3.5",line:-3.5},4)),{line:-4,sel:"Green Bay Packers +4"},"away spread");
    a.deepStrictEqual(S(w.legAtLine({market:"Total",side:"over",sel:"Over 50.5",line:50.5},50)),{line:50,sel:"Over 50"},"total");
    a.deepStrictEqual(S(w.legAtLine({market:"Prop",sel:"Jalen Brunson (Knicks) Over 5.5 Assists",line:5.5},6.5)),{line:6.5,sel:"Jalen Brunson (Knicks) Over 6.5 Assists"},"prop");
    a.strictEqual(w.legOwnLine({market:"Spread",side:"home",sel:"Seattle Seahawks -3.5",line:-3.5}),-3.5,"own spread line from the name"); }
  a.ok(writes.some(x=>/^Parlay_Boosts!K\d$/.test(x.range)&&x.values[0][0]==="Used"),"boost used");
  const rp=writes.find(x=>/^Real_SGP_Prices!A4:U4$/.test(x.range)), rl=writes.find(x=>/^Real_SGP_Legs!A3:L4$/.test(x.range));
  console.log("REAL:",JSON.stringify(rp&&rp.values),JSON.stringify(rl&&rl.values));
  a.ok(rp&&rp.values[0][3]==="SGP"&&rp.values[0][0]===wr.range.match(/A(\d+):/)[1],"Real_SGP_Prices row, ID = Wagers row");
  a.ok(rl&&rl.values.length===2&&rl.values[0][11],"Real_SGP_Legs rows with event IDs");
  const ae=writes.filter(x=>/^Wagers!AE\d+$/.test(x.range)).pop(), o=Number(oi.value)||Number(est);
  a.ok(ae&&ae.values[0][0]>0,"EV when bet saved");
  // add form: SGP type saves S = SGP, 2 legs, props
  const n0=writes.length; click([...$("#pbview").querySelectorAll("button")].find(b=>b.textContent==="Add a boost")); await sleep(50);
  const af=$("#pbview form.log"), ks=af.querySelector("select[id$='kind']"); ks.value="sgp"; ks.dispatchEvent(new w.Event("change")); await sleep(10);
  a.ok(/barely move together/.test(af.textContent),"SGP note shows");
  { const lab=t=>[...af.querySelectorAll("label")].find(l=>l.textContent.startsWith(t)), nm=lab("Legs needed"), mx=lab("Most legs");
    a.ok(nm&&!nm.classList.contains("hidden")&&mx&&!mx.classList.contains("hidden"),"SGP shows legs needed and most legs");
    a.strictEqual(nm.querySelector("input").value,"2","SGP legs default 2");
    type([...af.querySelectorAll("label")].find(l=>/Boost \(%\)/.test(l.textContent)).querySelector("input"),"30");
    type(nm.querySelector("input"),"5"); af.dispatchEvent(new w.Event("submit",{bubbles:true,cancelable:true})); await sleep(50);
    a.ok(/2 to 4 legs from one game/.test(af.textContent),"5-leg SGP refused with a reason"); type(nm.querySelector("input"),"2"); }
  type([...af.querySelectorAll("label")].find(l=>/Boost \(%\)/.test(l.textContent)).querySelector("input"),"30");
  af.dispatchEvent(new w.Event("submit",{bubbles:true,cancelable:true})); await sleep(400);
  const nw=writes.slice(n0).find(x=>/^Parlay_Boosts!A\d+:Z\d+$/.test(x.range)); console.log("NEW:",JSON.stringify(nw&&nw.values));
  // SGPx type saves S = SGPx with its legs
  { const n1=writes.length; click([...$("#pbview").querySelectorAll("button")].find(b=>b.textContent==="Add a boost")); await sleep(50);
    const f2=$("#pbview form.log"), k2=f2.querySelector("select[id$='kind']"); k2.value="sgpx"; k2.dispatchEvent(new w.Event("change")); await sleep(10);
    a.ok(/the pair plus one more/.test(f2.textContent),"SGPx note");
    { const nm=[...f2.querySelectorAll("label")].find(l=>l.textContent.startsWith("Legs needed")), mx=[...f2.querySelectorAll("label")].find(l=>l.textContent.startsWith("Most legs"));
      a.ok(!nm.classList.contains("hidden")&&!mx.classList.contains("hidden"),"SGPx shows legs needed and most legs"); a.strictEqual(nm.querySelector("input").value,"3","SGPx legs default 3");
      type(mx.querySelector("input"),"5"); }
    type([...f2.querySelectorAll("label")].find(l=>/Boost \(%\)/.test(l.textContent)).querySelector("input"),"25");
    f2.dispatchEvent(new w.Event("submit",{bubbles:true,cancelable:true})); await sleep(400);
    const x2=writes.slice(n1).find(x=>/^Parlay_Boosts!A\d+:Z\d+$/.test(x.range)); console.log("NEWX:",JSON.stringify(x2&&x2.values));
    a.ok(x2&&x2.values[0][18]==="SGPx"&&x2.values[0][3]===3&&x2.values[0][4]===5,"SGPx boost saved with 3-5 legs"); }
  { // an SGP boost needing 3+ legs says why it has no pick; an SGPx with a range picks its best leg count
    const r3=w.parsePB([["x","DraftKings","30","3","3","","","25",lg(now+9*3600e3),"","Open","","","","","","","","SGP","Props"]])[0];
    const b3=w.pbBest(r3,w.pbAllLegs(),Date.now()); console.log("3-LEG SGP:",b3&&b3.legs.map(x=>x.player+" "+x.market+" "+x.team).join(" | "),b3&&b3.ev);
    a.ok(b3&&b3.legs.length===3&&new Set(b3.legs.map(x=>x.event)).size===1,"3-leg SGP from one game");
    for(let i=0;i<3;i++) for(let j=i+1;j<3;j++){ const x=b3.legs[i], y=b3.legs[j]; if(x.team===y.team) a.ok([x.market,y.market].filter(m=>/^Pass/.test(m)).length===1,"teammates only QB + his receiver"); }
    const two=w.pbSgpScore(r3,b3.legs.slice(0,2)), three=w.pbSgpScore(r3,b3.legs); a.ok(Math.abs(three.pf-b3.legs.reduce((t,x)=>t*w.pbFair(x),1)*0.9)<1e-9,"3 legs: 10% cut");
    a.ok(w.pbSgpCut(b3.legs.slice(0,2))===0.05,"2 legs: 5% cut");
    { const tl=w.pbAllLegs().find(x=>!x.prop&&x.market==="Total"&&x.book==="DraftKings"), sl=w.pbAllLegs().find(x=>!x.prop&&x.market==="Spread"&&x.book==="DraftKings");
      a.ok(tl&&sl,"game lines loaded"); const ov=b3.legs.find(x=>x.prop&&x.side==="Over");
      a.ok(w.pbTotalLink(tl,ov),"game Over with a player Over"); a.ok(!w.pbTotalLink(tl,w.pbAllLegs().find(x=>x.prop&&x.side==="Under"&&x.event==="enfl")),"game Over never with a player Under");
      a.ok(!w.pbSgpPairOk(sl,ov,3),"spread stays out of same-game sets");
      const all=[...$("#pbview").querySelectorAll(".pbleg")].map(x=>x.textContent).join(" | "); console.log("ALL LEGS:",all);
      const b2=w.pbBest(w.parsePB(sheet["Parlay_Boosts!A2:Z200"])[1],w.pbAllLegs(),Date.now()); console.log("SGP w/ total:",b2&&b2.legs.map(x=>x.sel).join(" | "));
      a.ok(b3.legs.concat(b2?b2.legs:[]).every(x=>x.prop||x.market==="Total"),"only props and the total"); }
    { // an SGP card under the 10% bar still has a way to log it
      const r9=w.parsePB([["x","DraftKings","1","2","2","","","25",lg(now+9*3600e3),"","Open","","","","","","","","SGP","Both"]])[0], bb=w.pbBest(r9,w.pbAllLegs(),Date.now());
      const low=Object.assign({},bb,{ev:0.05,score:0.05}), cd=w.pbCard(Object.assign(r9,{row:99}),w.pbAllLegs(),Date.now(),low); a.ok(/under your 10% bar/.test(cd.textContent)&&[...cd.querySelectorAll("button")].some(x=>x.textContent==="Log it anyway"),"Log it anyway under the bar"); }
    { const hl=w.pbSgpHair("DraftKings","linked"), hp=w.pbSgpHair("DraftKings","pair"), hf=w.pbSgpHair("FanDuel","linked"); console.log("HAIR",JSON.stringify([hl,hp,hf]));
      a.ok(Math.abs(hl.h-4.40/6.41)<0.005&&hl.n===1,"DraftKings linked cut learned from its real price");
      a.ok(Math.abs(hp.h-0.90)<1e-9&&hp.n===0,"pair cut starts at 0.90"); a.ok(Math.abs(hf.h-4.40/6.41)<0.005&&hf.n===0,"other books start from all books' average");
      a.strictEqual(w.pbSgpClass(b3.legs),"linked","3 legs from one game are linked");
      const s3=w.pbSgpScore(r3,b3.legs); a.ok(Math.abs((s3.pd-1)-(s3.legsPd-1)*hl.h)<1e-9,"estimate = legs multiplied less the cut"); }
    const r5=w.parsePB([["x","DraftKings","30","5","5","","","25",lg(now+9*3600e3),"","Open","","","","","","","","SGP","Props"]])[0];
    a.strictEqual(w.pbBest(r5,w.pbAllLegs(),Date.now()),null,"5-leg SGP: no pick"); a.ok(/Up to 4 can be priced/.test(w.pbGameWhy(r5,w.pbAllLegs())),"5-leg SGP reason");
    const rx=w.parsePB([["x","DraftKings","30","3","5","","","25",lg(now+9*3600e3),"","Open","","","","","","","","SGPx","Both"]])[0], bx=w.pbBest(rx,w.pbAllLegs(),Date.now());
    console.log("SGPx 3-5 legs:",bx&&bx.legs.length); a.ok(bx&&bx.legs.length>=3&&bx.legs.length<=5,"SGPx picks within 3-5 legs"); }
  a.ok(nw&&nw.values[0][18]==="SGP"&&nw.values[0][3]===2&&nw.values[0][4]===""&&nw.values[0][19]==="Both","SGP boost saved");
  { // logging an SGPx: "SGPx: " selection, Real_SGP row type SGPx with each leg's own game
    const bx=w.parsePB(sheet["Parlay_Boosts!A2:Z200"])[3], r=w.pbSgpxBest(bx,w.pbAllLegs(),Date.now()); a.ok(r&&r.legs.length===3,"SGPx best");
    const n2=writes.length, xc=xcard(); click([...xc.querySelectorAll("button")].find(b=>b.textContent==="Log this bet")); await sleep(300);
    const xf=xcard().querySelector("form.log");
    // a typed total payout sets exact odds, so a win settles at that amount (Dec 30 2026): $73.37 back on $10 = $63.37 profit = +633.7
    { const [xo,xs,xp]=[...xf.querySelectorAll("input")]; type(xs,"10"); type(xp,"73.37"); await sleep(10); console.log("PAYOUT ODDS:",xo.value);
      a.strictEqual(xo.value,"633.7","exact odds from the payout"); a.strictEqual(Math.round(w.payout(Number(xo.value),10)*100)/100,63.37,"win pays the typed amount");
      const r=w.payoutBoxOdds(16.23,"win",10,0); a.ok(r.odds===162.3&&Math.round(w.payout(r.odds,10)*100)/100===16.23,"to win $16.23 on $10 stays $16.23");
      const n=w.payoutBoxOdds(17.4,"total",10,0); a.ok(Math.round(w.payout(n.odds,10)*100)/100===7.4&&n.odds<-100,"minus odds exact too"); }
    xf.dispatchEvent(new w.Event("submit",{bubbles:true,cancelable:true})); await sleep(800);
    const wx=writes.slice(n2).find(x=>/^Wagers!A\d+:L\d+$/.test(x.range)), rx=writes.slice(n2).find(x=>/^Real_SGP_Prices!/.test(x.range)), lx=writes.slice(n2).find(x=>/^Real_SGP_Legs!/.test(x.range));
    console.log("SGPX BET:",JSON.stringify(wx.values[0]),JSON.stringify(rx&&rx.values[0].slice(0,8)),JSON.stringify(lx&&lx.values));
    a.strictEqual(Number(wx.values[0][8]),633.7,"Wagers gets the exact odds"); a.strictEqual(Number(wx.values[0][9]),10,"stake 10");
    a.ok(/^SGPx: /.test(wx.values[0][5])&&/% SGPx boost\)/.test(wx.values[0][5])&&/ \+ /.test(wx.values[0][4]),"SGPx row");
    a.ok(rx&&rx.values[0][3]==="SGPx"&&lx&&lx.values.length===3&&new Set(lx.values.map(v=>v[11])).size===2,"Real_SGP SGPx rows"); }
  // Stats > Boosts shows SGP apart
  a.ok(w.bpGroup({market:"Parlay",boost:30})==="bpar");
  console.log("ERRS:",errs); a.deepStrictEqual(errs.filter(e=>!/scrollTo|Not implemented/.test(e)),[]);
  console.log("MISSES:",[...misses]);
  console.log("ALL OK"); process.exit(0);
})().catch(e=>{ console.error(e); console.log("ERRS:",errs); process.exit(1); });
