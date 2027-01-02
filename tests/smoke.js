// EdgeHound smoke test (Dec 24 2026): node tests/smoke.js src/app.html  (needs jsdom: npm install jsdom). Fake sheet, no real data.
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
const writes=[];
const mcp={callTool:async(srv,tool,inp)=>{ if(tool==="get_values"){ let v=sheet[inp.range]; if(v===undefined&&/^Wagers!A1:A5000$/.test(inp.range)) v=[["Date"]].concat(fx["Wagers!A2:AF5000"].map(r=>[r[0]]));
    if(v===undefined&&/^Wagers!E\d+:F\d+$/.test(inp.range)){ const w=writes.filter(x=>/^Wagers!A\d+:L\d+$/.test(x.range)).pop(); v=w?[[w.values[0][4],w.values[0][5]]]:[]; }
    if(v===undefined&&!/Bankroll|Circa|Settings|Bonus/.test(inp.range)) misses.add(inp.range); return {payload:{values:v||[]}}; }
  writes.push({tool,range:inp.range,values:inp.values||inp.formulas}); return {payload:{}}; }};
const misses=new Set(), errs=[];
const dom=new JSDOM(html,{runScripts:"dangerously",pretendToBeVisual:true,url:"https://x.test/",beforeParse(w){ w.scrollTo=()=>{}; w.claude={use:async()=>mcp};
  w.addEventListener("error",e=>errs.push(String(e.error&&e.error.stack||e.message))); w.console.error=(...x)=>errs.push(x.join(" ")); }});
const w=dom.window, d=w.document, $=s=>d.querySelector(s), sleep=ms=>new Promise(r=>setTimeout(r,ms));
const click=e=>e.dispatchEvent(new w.MouseEvent("click",{bubbles:true}));
const type=(e,v)=>{ e.value=v; e.dispatchEvent(new w.Event("input",{bubbles:true})); };
(async()=>{
  await sleep(1200);
  const cards=[...d.querySelectorAll("#picks .card")].map(c=>c.textContent);
  console.log("PICKS:",cards.map(c=>c.slice(0,160)));
  { const fo=w.oddsFromPayout(40,"266.98",40); a.ok(Math.abs(fo-567.45)<0.001,"History Fix payout: 266.98 paid on $40 -> +567.45, got "+fo);   // Dec 25: payout box once took this name
    const fb=w.oddsFromPayout(20,"35",15); a.ok(Math.abs(fb-100)<0.001,"Fix payout with a $5 bonus part: 35 paid on $15 cash, $20 stake -> +100, got "+fb); }
  { const td=Math.floor(w.azSerial(Date.now())), hb=w.betsIn([{row:1,start:td+1.5,result:"Loss"},{row:2,start:td+1.5,result:"Pending"},{row:3,start:td+0.5,result:"Win"}],td,td,td).map(x=>x.row);
    a.ok(hb.join()==="1,3","History: a bet graded before its game day shows today, an open one doesn't, got "+hb.join()); }
  { const td=Math.floor(w.azSerial(Date.now())), st=w.statsToday([{row:1,start:td+1.5,result:"Loss",profit:-10},{row:2,start:td+1.5,result:"Pending"},{row:3,start:td+0.5,result:"Win",profit:25.5},{row:4,start:td+0.6,result:"Pending"},{row:5,start:td-0.5,result:"Win",profit:9}],Date.now());
    a.ok(st&&st.pl===15.5&&st.w===1&&st.l===1&&st.pend===1,"Stats Today matches History's today, got "+JSON.stringify(st)); }
  a.ok(cards.some(c=>/T1 home/.test(c)),"pick 1 shown");
  a.ok(cards.some(c=>/T2 home/.test(c)&&/BetRivers/.test(c)&&/under its 5% bar/.test(c)),"pick 2 at 2nd book");
  a.ok(!cards.some(c=>/T3 home/.test(c)),"NBA under 3% hidden");
  a.ok(!cards.some(c=>/T4 home/.test(c)),"spread under 2.5% hidden");
  a.ok(cards.some(c=>/T5 home/.test(c)&&/gone by the/.test(c)),"pick 5 gone tag");
  a.ok(cards.some(c=>/T1 home/.test(c)&&/still there at the/.test(c)),"pick 1 still there");
  a.ok(/gone/.test([...d.querySelectorAll("#picks .card:not(.pbpick)")].pop().className),"gone sinks to bottom");
  // boost bets show with My Telegram alerts (Dec 24 2026); Skip hides one on Picks only, and the Boost bets view lists them alone
  const bp=()=>[...d.querySelectorAll("#picks .card.pbpick")];
  a.ok(bp().length>=1&&/boosted/.test(bp()[0].textContent),"boost bet under My Telegram alerts");
  const bpN=bp().length, bpFirst=bp()[0].textContent; click([...bp()[0].querySelectorAll("button")].find(b=>b.textContent==="Skip")); await sleep(50);
  a.ok(/stay in Boost > Your boosts/.test($("#picks").textContent)&&!bp().some(c=>c.textContent===bpFirst),"boost skip hides that bet on Picks");
  a.ok(bp().some(c=>/30% parlay boost/.test(c.textContent)&&c.textContent!==bpFirst),"next best bet for the skipped boost shows");
  { // Log this bet on that next best bet opens the Boost tab with the same legs and price (Dec 26: it showed the boost's overall best instead)
    const nb=bp().find(c=>/30% parlay boost/.test(c.textContent)), legTxt=[...nb.querySelectorAll("div")].filter(x=>/^• /.test(x.textContent)).map(x=>x.textContent), okTxt=nb.querySelector(".ok").textContent;
    click([...nb.querySelectorAll("button")].find(b=>b.textContent==="Log this bet")); await sleep(80);
    const fm=$("#pbview form.log"), card=fm&&fm.closest(".card"); a.ok(card,"log form open on the Boost tab");
    const cardLegs=[...card.querySelectorAll("div")].filter(x=>/^• /.test(x.textContent)).map(x=>x.textContent);
    a.deepStrictEqual(cardLegs,legTxt,"Boost tab shows the legs picked on Picks"); a.ok(card.querySelector(".ok").textContent===okTxt,"same price and EV");
    const want=(okTxt.match(/boosted ([+-]\d+)/)||[])[1]; a.ok(want&&Number(fm.querySelector("input").value)===Number(want),"form odds = the picked bet's boosted odds");
    click([...fm.querySelectorAll("button")].find(b=>b.textContent==="Cancel")); await sleep(30); click($("#t-picks")); await sleep(30); }
  { // swap one leg (Dec 26 2026): tap a leg on a boost bet card, Find new leg keeps the others and replaces only that one; the card keeps the swap
    const card=()=>bp().find(c=>/30% parlay boost/.test(c.textContent)), legsOf=c=>[...c.querySelectorAll(".pbleg")].map(x=>x.textContent);
    const before=legsOf(card()); a.ok(before.length>=2,"tappable legs on the boost card: "+before.length);
    { const eds=before.map(t=>Number((t.match(/edge ([+-]?\d+\.\d)%/)||[])[1])); a.ok(eds.every(x=>isFinite(x))&&eds.every((x,i)=>!i||x<=eds[i-1]),"legs show their edge, best first: "+eds.join(",")); }
    click(card().querySelectorAll(".pbleg")[0]); await sleep(20);
    const go=[...card().querySelectorAll("button")].find(b=>/^Find new leg/.test(b.textContent)); a.ok(go,"Find new leg button after a tap");
    click(go); await sleep(40); const after=legsOf(card()); console.log("SWAP:",JSON.stringify(before),"->",JSON.stringify(after), card().querySelector(".mu:last-child")&&card().textContent.slice(-120));
    if(after.length){ a.ok(after.length===before.length&&!after.includes(before[0])&&before.slice(1).every(x=>after.includes(x)),"only the tapped leg changed"); }
    else a.ok(/No other leg fits/.test(card().textContent),"says when no other leg fits");
    w.pbSwapsReset(); w.renderPicks(); await sleep(20); }
  { // escalating boost: 10% at 3 legs, +5% a leg, up to 55%; each leg count priced at its own boost
    const eb={kind:"parlay",boost:10,nmin:3,nmax:12,step:5,cap:55,book:"Caesars",bets:"both",sports:"",games:[]};
    a.ok(w.pbBoostAt(eb,3)===10&&w.pbBoostAt(eb,4)===15&&w.pbBoostAt(eb,12)===55&&w.pbBoostAt(eb,14)===55&&w.pbBoostAt({...eb,step:null},5)===10,"escalator boost by leg count");
    const L=[0,1,2,3,4,5,6,7].map(i=>({event:"x"+i,market:"Moneyline",sel:"S"+i,book:"Caesars",us:100,dec:2,fair:0.5,startMs:now+5*3600e3,sport:"nfl",prop:false}));
    const eb2=w.pbBest(eb,L,now), fl=w.pbBest({...eb,step:null},L,now);
    a.ok(eb2.legs.length===8&&eb2.boostPct===35&&Math.abs(eb2.pay-(1+(256-1)*1.35))<1e-9,"escalator picks the best leg count at its boost: "+eb2.legs.length+" legs "+eb2.boostPct+"%");
    a.ok(fl.legs.length===8&&fl.boostPct===10,"flat 10% boost tries up to 8 legs too (Dec 27): "+fl.legs.length+" legs"); }
  { // no repeats (Dec 26 2026): copies of one boost get different parlays, sharing at most 1 leg at 3 legs; open bets at any book are avoided
    const L=[0,1,2,3,4,5,6,7].map(i=>({event:"y"+i,market:"Moneyline",sel:"Team"+"ABCDEFGH"[i],matchup:"Away"+"ABCDEFGH"[i]+" @ Home"+"ABCDEFGH"[i],book:"Fanatics",us:100+i,dec:2+i/100,fair:0.5,startMs:now+5*3600e3,sport:"nfl",prop:false}));
    const cp=r=>({row:r,kind:"parlay",boost:20,nmin:3,nmax:3,book:"Fanatics",bets:"both",sports:"",games:[],expMs:now+9e6});
    const plan=w.pbAssign([cp(90),cp(91),cp(92)],L,now,false,[{row:1,result:"Win"}]), sets=[90,91,92].map(r=>plan.get(r)).map(b=>b&&b.legs.map(x=>x.sel));
    console.log("COPIES:",JSON.stringify(sets));
    a.ok(sets[0]&&sets[1]&&sets[0].length===3&&sets[1].length===3,"first two copies get a parlay");
    for(let i=0;i<2;i++) for(let j=i+1;j<2;j++) a.ok(sets[i].filter(x=>sets[j].includes(x)).length===0,"copies share no legs");
    a.ok(!sets[2],"a third copy finds nothing once no legs can be shared (8 legs, 3 each)");
    { const esc=r=>({row:r,kind:"parlay",boost:10,nmin:3,nmax:3,step:5,cap:55,book:"Fanatics",bets:"both",sports:"",games:[],expMs:now+5e6});   // expires first
      const pl=w.pbAssign([esc(80),cp(90),cp(91)],L,now,false,[{row:1,result:"Win"}]), e=pl.get(80).legs.map(x=>x.sel), f=pl.get(90).legs.map(x=>x.sel);
      const f9=pl.get(91).legs.map(x=>x.sel), both=f.concat(f9);
      a.ok(e.join()==="TeamH,TeamG,TeamF"&&both.includes("TeamH")&&both.includes("TeamG"),"an escalator takes the best legs and doesn't block them for a flat boost: "+e+" / "+f+" / "+f9);
      // smart sharing (Dec 27): the best legs go where they earn the most, not to the boost that expires first
      const small=Object.assign(cp(95),{maxBet:5,expMs:now+4e6}), big=Object.assign(cp(96),{maxBet:100,expMs:now+9e6}), sp=w.pbAssign([small,big],L,now,false,[{row:1,result:"Win"}]);
      const sb2=sp.get(96).legs.map(x=>x.sel).join(), ss2=sp.get(95).legs.map(x=>x.sel);
      a.ok(sb2==="TeamH,TeamG,TeamF"&&!ss2.some(x=>/TeamH|TeamG|TeamF/.test(x)),"the $100 boost gets the best legs over the $5 one that expires first: "+sb2+" / "+ss2);
      const ow=[{row:6000,result:"Pending",market:"Parlay"}], lb={6000:[{matchup:"AwayH @ HomeH",market:"Moneyline",sel:"TeamH",result:""},{matchup:"AwayG @ HomeG",market:"Moneyline",sel:"TeamG",result:""},{matchup:"AwayF @ HomeF",market:"Moneyline",sel:"TeamF",result:""}]};
      const e2=w.pbAssign([esc(80)],L,now,false,ow,lb).get(80).legs.map(x=>x.sel).sort().join();
      a.ok(e2!=="TeamF,TeamG,TeamH"&&/TeamH|TeamG/.test(e2),"an escalator reuses open legs but never the exact same open bet: "+e2);
      const f2=w.pbAssign([cp(90)],L,now,false,ow,lb,new Set([6000])).get(90).legs.map(x=>x.sel).join(), f3=w.pbAssign([cp(90)],L,now,false,ow,lb,new Set()).get(90).legs.map(x=>x.sel);
      a.ok(f2==="TeamH,TeamG,TeamE"&&!f3.some(x=>/TeamH|TeamG|TeamF/.test(x)),"a placed escalator bet doesn't block a flat boost, a placed flat bet does: "+f2+" / "+f3);
      const sw=[{row:6001,result:"Pending",market:"Moneyline",matchup:"AwayH @ HomeH",sel:"TeamH"}], f4=w.pbAssign([cp(90)],L,now,false,sw,{},new Set()).get(90).legs.map(x=>x.sel).join();
      a.ok(f4==="TeamH,TeamG,TeamF","an open straight bet doesn't block a flat parlay's legs: "+f4); }
    const ow=[{row:5000,result:"Pending",market:"Moneyline",matchup:"AwayH @ HomeH",sel:"TeamH",book:"BetMGM"}];   // an open single at another book
    const sb={row:93,kind:"single",boost:30,nmin:1,nmax:1,book:"Fanatics",bets:"both",sports:"",games:[],expMs:now+9e6};
    const one=w.pbAssign([sb],L,now,false,ow).get(93); a.ok(one&&one.legs[0].sel!=="TeamH","an open bet at another book isn't suggested again: "+(one&&one.legs[0].sel));
    { const pl=[{matchup:"AwayH @ HomeH",market:"Moneyline",sel:"TeamH",result:""},{matchup:"AwayG @ HomeG",market:"Moneyline",sel:"TeamG",result:""},{matchup:"AwayF @ HomeF",market:"Moneyline",sel:"TeamF",result:""}];
      const op=[{row:5001,result:"Pending",market:"Parlay"}], c3=cp(94), pick=lb=>w.pbAssign([c3],L,now,false,op,{5001:lb}).get(94).legs.map(x=>x.sel).sort().join();
      a.ok(pick(pl)!=="TeamF,TeamG,TeamH","an open parlay's legs aren't repeated");
      a.ok(pick(pl.map((x,i)=>i===2?{...x,result:"Loss"}:x))==="TeamF,TeamG,TeamH","after one of its legs loses, its other legs can be used again"); }
    a.ok(w.pbAssign([sb],L,now,false,[{row:1,result:"Win"}]).get(93).legs[0].sel==="TeamH","without it, that bet is the best"); }
  click([...$("#picks").querySelectorAll("button")].find(b=>b.textContent==="Show skipped")); await sleep(50);
  a.ok(bp().length===bpN,"show skipped");
  const rs=$("#p-rule"); rs.value="boosts"; rs.dispatchEvent(new w.Event("change")); await sleep(50);
  a.ok(bp().length===bpN&&!d.querySelector("#picks .card:not(.pbpick)"),"Boost bets view");
  rs.value="tg"; rs.dispatchEvent(new w.Event("change")); await sleep(50);
  a.ok(/Best value first/.test($("#rules").textContent),"sort chips");
  // limit caps Bally pick? pick5 Bally spread -108 edge 2.8 ; limit is NCAAB Bally win 14.5 -> stake cap floor(14.5/0.926)=15
  const c5=[...d.querySelectorAll("#picks .card")].find(c=>/T5 home/.test(c.textContent)); console.log("C5:",c5.textContent.slice(0,260));
  a.ok(/Bet \$15(?!\d)/.test(c5.textContent),"limit cap");
  // the card's bet is the one the log form starts with (Dec 30 2026, Kyle: card $55, form $60)
  { const pc=[...d.querySelectorAll("#picks .card:not(.pbpick)")].filter(c=>!c.classList.contains("placed")&&/Bet \$\d+/.test(c.textContent)), fails=[];
    for(const c of pc.slice(0,4)){ const cs=(c.textContent.match(/Bet \$(\d+)/)||[])[1], ce=(c.textContent.match(/Edge ([+-]\d+\.\d)%/)||[])[1];
      const bt=[...c.querySelectorAll("button")].find(x=>/^(I placed it|Log another)$/.test(x.textContent)); if(!bt) continue; click(bt); await sleep(60);
      const card=[...d.querySelectorAll("#picks .card")].find(x=>x.querySelector("form.log")); const f=card&&card.querySelector("form.log");
      const fs=f?[...f.querySelectorAll("input")][1].value:null, fe=card?(card.textContent.match(/: ([+-]\d+\.\d)% edge/)||[])[1]:null;
      console.log("CARD vs FORM:",cs,fs,"| edge",ce,fe); if(fs!==cs||(fe&&fe!==ce)) fails.push(cs+"/"+fs+" "+ce+"/"+fe);
      const cx=f&&[...f.querySelectorAll("button")].find(x=>x.textContent==="Cancel"); if(cx) click(cx); await sleep(30); }
    a.deepStrictEqual(fails,[],"card bet and edge match the form's recheck"); }
  { // the pick log form takes the book's payout too (Jan 1 2027, Kyle: "add total payout and to win like you did on the boosts")
    const c1=[...d.querySelectorAll("#picks .card:not(.pbpick)")].find(c=>/T1 home/.test(c.textContent));
    click([...c1.querySelectorAll("button")].find(x=>/^(I placed it|Log another)$/.test(x.textContent))); await sleep(60);
    const card=[...d.querySelectorAll("#picks .card")].find(x=>x.querySelector("form.log")), f=card.querySelector("form.log");
    const lab=re=>[...f.querySelectorAll("label")].find(l=>re.test(l.textContent)), oi=lab(/^Odds you got/).querySelector("input"), si=lab(/^Stake/).querySelector("input"),
      bi=lab(/^Bonus bet part/).querySelector("input"), pin=lab(/^Or the payout/).querySelector("input"), ps=lab(/^That payout is/).querySelector("select");
    type(si,"50"); type(pin,"115"); await sleep(20);
    a.ok(oi.value==="130"&&si.value==="50","pick form: total payout 115 on 50 -> +130, stake kept (got "+oi.value+" / "+si.value+")");
    a.ok(/Still a bet at \+130 BetRivers|at \+130 BetRivers/.test(card.textContent),"pick form: check box uses the payout's odds");
    a.ok(/That.s \+130 odds: \$65(\.00)? profit on \$50(\.00)?\. A win settles at exactly that\./.test(f.textContent),"pick form: payout note");
    ps.value="win"; ps.dispatchEvent(new w.Event("change")); type(pin,"48.5"); await sleep(20);
    a.ok(oi.value==="-103.0928","pick form: to win 48.50 on 50 -> -103.0928 (got "+oi.value+")");
    ps.value="total"; ps.dispatchEvent(new w.Event("change")); type(bi,"10"); type(pin,"100"); await sleep(20);
    a.ok(oi.value==="120","pick form: $100 total on $50 with a $10 bonus part -> $60 profit, +120 (got "+oi.value+")");
    type(si,"60"); await sleep(20); a.ok(oi.value==="-120"&&si.value==="60","pick form: a new stake redoes the odds and stays (got "+oi.value+" / "+si.value+")");
    type(si,"50"); type(pin,"115"); type(bi,""); await sleep(20);
    f.dispatchEvent(new w.Event("submit",{bubbles:true,cancelable:true})); await sleep(400);
    const wr=writes.filter(x=>/^Wagers!A\d+:L\d+$/.test(x.range)).pop();
    a.ok(wr&&wr.values[0][8]===130&&wr.values[0][9]===50,"pick form: logged at the payout's odds "+JSON.stringify(wr&&wr.values[0]));
  }
  // stats money limits + timing
  click($("#t-stats")); await sleep(300);
  click($("#st-sec-money")); await sleep(200);
  a.ok(/Book limits/.test($("#limitsview").textContent),"limits card");
  click([...$("#limitsview").querySelectorAll("button")].find(b=>/Add a limit/.test(b.textContent))); await sleep(50);
  const lf=$("#limitsview form"); const ins=[...lf.querySelectorAll("input")]; type(ins[0],"-110"); type(ins[1],"40"); await sleep(20);
  a.ok(/max win of \$36/.test(lf.textContent),lf.textContent);
  lf.dispatchEvent(new w.Event("submit",{bubbles:true,cancelable:true})); await sleep(300);
  console.log("LIM:",$("#limitsview").textContent.slice(0,300));
  a.ok(writes.some(x=>/^Book_Limits!A3:I3$/.test(x.range)),"limit written "+JSON.stringify(writes.map(x=>x.range)));
  // boost tab
  click($("#t-boost")); await sleep(1200);
  const pv=$("#pbview").textContent; console.log("PB:",pv.slice(0,600));
  a.ok(/FanDuel · 30% parlay boost/.test(pv),"boost card");
  a.ok(/• Joe X \(Blazers\) Over 20\.5 Points -110/.test(pv),"prop player's team from SGP_Games");
  a.ok(/Log this bet/.test(pv),"best found");
  { const pc=[...$("#pbview").querySelectorAll(".card")].find(c=>/30% parlay boost/.test(c.textContent));   // dollars-first order puts the profit boost on top now
    click([...pc.querySelectorAll("button")].find(b=>/Log this bet/.test(b.textContent))); await sleep(50); }
  const f=[...$("#pbview").querySelectorAll(".card")].find(c=>/30% parlay boost/.test(c.textContent)).querySelector("form");
  { // the odds he got reprice EV and the bet (Dec 24 2026)
    const [oi,si]=[...f.querySelectorAll("input")], o0=oi.value, s0=si.value, liveTxt=()=>[...f.querySelectorAll("p")].map(p=>p.textContent).find(t=>/^At [+-]\d+(\.\d+)?: EV/.test(t))||"";
    console.log("BOOST LOG FORM:",o0,s0,"|",liveTxt());
    await sleep(100); a.ok(/Prices checked just now|EV now/.test(f.textContent),"log form rechecks today's prices");
    a.ok(/^At \+\d+: EV \+\d+\.\d% · bet \$\d+\.$/.test(liveTxt()),"live EV at the suggested odds");
    type(oi,String(Math.max(100,Math.round(Number(o0)*0.6)))); await sleep(10); console.log("LOWER:",liveTxt(),"stake",si.value);
    a.ok(/under your 3% bar|isn't worth betting|EV \+/.test(liveTxt()),"live EV follows typed odds");
    type(si,"12"); type(oi,o0); await sleep(10);
    a.ok(si.value==="12","stake he typed is kept");
    { // payout instead of odds (Dec 25 2026): Caesars showed only "Pays $211.96 -> $262.45" on $10
      const pin=f.querySelectorAll("input")[2], ps=f.querySelector("select"); type(si,"10"); type(pin,"262.45"); await sleep(10);
      console.log("PAYOUT:",oi.value,si.value,"|",liveTxt());
      a.ok(oi.value==="2524.5"&&si.value==="10","total payout 262.45 on 10 -> +2524.5 (exact: pays $252.45), stake kept"); a.ok(/^At \+2524\.5: EV/.test(liveTxt()),"EV at the payout's odds");
      a.ok(/That's \+2524\.5 odds: \$252\.45 profit on \$10\. A win settles at exactly that\./.test(f.textContent),"payout note");
      ps.value="win"; ps.dispatchEvent(new w.Event("change")); await sleep(5); a.ok(oi.value==="2624.5","to win 262.45 -> +2624.5");
      type(pin,"5"); a.ok(oi.value==="-200","to win 5 on 10 -> -200");
      type(si,"20"); a.ok(oi.value==="-400","stake change re-figures the odds");
      ps.value="total"; ps.dispatchEvent(new w.Event("change")); a.ok(/not more than the stake/.test(f.textContent),"payout under stake");
      type(si,"10"); type(oi,o0); a.ok(pin.value===""&&!/That's/.test(f.textContent),"typing odds clears the payout"); }
    si.value=s0; }
  f.dispatchEvent(new w.Event("submit",{bubbles:true,cancelable:true})); await sleep(600);
  console.log("AFTER LOG:",$("#pbview").textContent.slice(0,300));
  console.log("WRITES:",JSON.stringify(writes.slice(-6)).slice(0,1500));
  a.ok(writes.some(x=>/^Parlay_Legs!A2:P3$/.test(x.range)),"legs written");
  { const wr=writes.filter(x=>/^Wagers!A\d+:L\d+$/.test(x.range)).pop(), pl=writes.filter(x=>/^Parlay_Legs!A2:P3$/.test(x.range)).pop();
    a.ok(/Joe X \(Blazers\) Over 20\.5 Points/.test(wr.values[0][5]),"team in the Wagers selection"); a.ok(pl.values.some(r=>r[11]==="Joe X"),"Parlay_Legs keeps the plain name"); }
  a.ok(writes.some(x=>/^Parlay_Boosts!K2$/.test(x.range)&&x.values[0][0]==="Used"),"boost used");
  { // EV when you bet and the boost % go on the Wagers row (Dec 25 2026, Stats > Boosts)
    const ae=writes.filter(x=>/^Wagers!AE\d+$/.test(x.range)).pop(), af=writes.filter(x=>/^Wagers!AF\d+$/.test(x.range)).pop();
    console.log("AE/AF:",JSON.stringify(ae),JSON.stringify(af));
    a.ok(ae&&typeof ae.values[0][0]==="number"&&ae.values[0][0]>0,"EV when bet saved"); a.ok(af&&af.values[0][0]===30,"boost % saved"); }
  // add boost form
  click([...$("#pbview").querySelectorAll("button")].find(b=>/Add a boost/.test(b.textContent))); await sleep(50);
  { const ef=[...$("#pbview").querySelectorAll("form")].pop(), lab=t=>[...ef.querySelectorAll("label")].find(l=>l.textContent.startsWith(t)), k=ef.querySelector("select[id$=kind]");
    a.ok(lab("Boost grows").classList.contains("hidden")&&lab("Boost tops out").classList.contains("hidden"),"escalator boxes hidden for a parlay boost");
    a.ok([...k.options].some(o=>o.textContent==="Escalator parlay boost"),"escalator in Boost type");
    k.value="escalator"; k.dispatchEvent(new w.Event("change")); a.ok(!lab("Boost grows").classList.contains("hidden")&&!lab("Boost tops out").classList.contains("hidden"),"escalator boxes show for an escalator");
    k.value="parlay"; k.dispatchEvent(new w.Event("change")); }
  const af=[...$("#pbview").querySelectorAll("form")].pop(); const ai=[...af.querySelectorAll("input")]; type(ai[0],"25"); 
  af.dispatchEvent(new w.Event("submit",{bubbles:true,cancelable:true})); await sleep(400);
  const nw=writes.filter(x=>/^Parlay_Boosts!A3:Z3$/.test(x.range)).pop(); console.log("NEW BOOST:",JSON.stringify(nw&&nw.values)); a.ok(nw,"boost added");
  a.ok(nw.values[0][20]===""&&nw.values[0][21]==="","no game = any game");
  a.ok(nw.values[0][9]==="","no sport tapped = any sport");
  { // sport chips (Dec 26 2026): All, then Soccer off = every sport but soccer, saved as words the scan reads
    click([...$("#pbview").querySelectorAll("button")].find(b=>/Add a boost/.test(b.textContent))); await sleep(50);
    const sf=[...$("#pbview").querySelectorAll("form")].pop(); type([...sf.querySelectorAll("input")][0],"10");
    const spc=t=>[...sf.querySelectorAll(".chseg .chip")].filter(c=>c.textContent===t).pop();
    click(spc("All")); await sleep(10); click(spc("Soccer")); await sleep(10);
    a.ok(/Only NFL, NCAAF, NBA, NCAAB, NHL, AHL, Euroleague\./.test(sf.textContent),"sport chips note");
    const n0=writes.length; sf.dispatchEvent(new w.Event("submit",{bubbles:true,cancelable:true})); await sleep(400);
    const sw=writes.slice(n0).filter(x=>/^Parlay_Boosts!A\d+:Z\d+$/.test(x.range)).pop(); console.log("SPORT BOOST:",JSON.stringify(sw&&sw.values));
    a.ok(sw&&sw.values[0][9]==="NFL, NCAAF, NBA, NCAAB, NHL, AHL, Euroleague","all but soccer saved");
    a.ok(w.pbSportFits(["nfl","ncaaf","nba","ncaab","nhl","ahl","euroleague"],"euroleague")&&!w.pbSportFits(["nfl","ncaaf","nba","ncaab","nhl","ahl","euroleague"],"epl"),"those words fit Euroleague, not EPL"); }
  { // Edit a saved boost (Dec 26 2026): same form filled in; Save changes rewrites B:J, L and S:X of that row only
    const card=[...$("#pbview").querySelectorAll(".card")].find(c=>/25% profit boost/.test(c.textContent)&&/only G2 @ H2/.test(c.textContent)&&[...c.querySelectorAll("button")].some(b=>b.textContent==="Edit"));
    a.ok(card,"Edit button on a boost card"); click([...card.querySelectorAll("button")].find(b=>b.textContent==="Edit")); await sleep(40);
    const ef=[...$("#pbview").querySelectorAll("form")].find(f=>/Save changes/.test(f.textContent)); a.ok(ef,"edit form open");
    const ins=[...ef.querySelectorAll("input")], pin=ins.find(i=>i.closest("label")&&/^Boost \(%\)/.test(i.closest("label").textContent));
    a.ok(pin&&pin.value==="25","boost % filled in ("+(pin&&pin.value)+")");
    a.ok([...ef.querySelectorAll(".chseg .chip")].some(c=>/^G2 @ H2/.test(c.textContent)),"picked game kept");
    type(pin,"35"); const n0=writes.length; ef.dispatchEvent(new w.Event("submit",{bubbles:true,cancelable:true})); await sleep(400);
    const ws=writes.slice(n0).map(x=>x.range); console.log("EDIT WRITES:",JSON.stringify(writes.slice(n0)));
    a.ok(ws.includes("Parlay_Boosts!B3:J3")&&ws.includes("Parlay_Boosts!L3")&&ws.includes("Parlay_Boosts!S3:X3")&&ws.includes("Parlay_Boosts!Z3")&&!ws.some(r=>/!A\d|!K\d|!M\d/.test(r)),"edit writes only the settings: "+ws.join(","));
    const bj=writes.slice(n0).find(x=>x.range==="Parlay_Boosts!B3:J3"); a.ok(bj.values[0][1]===35&&bj.values[0][0]==="FanDuel","new boost % saved");
    const sx=writes.slice(n0).find(x=>x.range==="Parlay_Boosts!S3:X3"); a.ok(sx.values[0][0]==="Single"&&sx.values[0][2]==="g2","kind and game kept"); }
  { // game-specific boost (Dec 24 2026): the card prices only its game; the form picks a game with taps and fills the expiry
    const gc=[...$("#pbview").querySelectorAll(".card")].find(c=>/25% profit boost/.test(c.textContent)&&/only G2 @ H2/.test(c.textContent));
    console.log("GAME BOOST:",gc&&gc.textContent.slice(0,240)); a.ok(gc,"game boost card");
    a.ok(/H2 ML -105/.test(gc.textContent)&&!/H1|H3|H4/.test(gc.textContent.replace(/G2 @ H2/g,"")),"only that game priced (NFL word ignored)");
    click([...$("#pbview").querySelectorAll("button")].find(b=>/Add a boost/.test(b.textContent))); await sleep(50);
    const gf=[...$("#pbview").querySelectorAll("form")].pop(); const pk=[...gf.querySelectorAll("button")].find(b=>b.textContent==="Pick a game");
    a.ok(pk,"Pick a game button"); click(pk); await sleep(20);
    const chips=[...gf.querySelectorAll(".chseg .chip")].map(c=>c.textContent); console.log("SPORT CHIPS:",chips); a.ok(chips.includes("NCAAF")&&chips.includes("All"),"sport chips");
    click([...gf.querySelectorAll(".chseg .chip")].find(c=>c.textContent==="NCAAF")); await sleep(20);
    const opts=[...gf.querySelectorAll("button b")].map(b=>b.textContent); console.log("GAMES:",opts); a.ok(opts.length===1&&opts[0]==="Iowa @ Notre Dame","sport chip filters the list");
    click([...gf.querySelectorAll("button")].find(b=>/Iowa @ Notre Dame/.test(b.textContent))); await sleep(20);
    a.ok([...gf.querySelectorAll(".chip")].some(c=>/Iowa @ Notre Dame/.test(c.textContent)),"picked game chip");
    const ex=gf.querySelector("input[type=datetime-local]").value; console.log("EXPIRES:",ex);
    a.ok(ex===new Date(now+50*3600e3).toLocaleString("sv-SE",{timeZone:"America/Phoenix"}).slice(0,16).replace(" ","T"),"expiry = game start");
    const gi=[...gf.querySelectorAll("input")]; type(gi.find(i=>i.inputMode==="decimal"),"25");
    gf.dispatchEvent(new w.Event("submit",{bubbles:true,cancelable:true})); await sleep(50);
    a.ok(/same game parlays can't be priced/.test(gf.textContent),"parlay on one game refused");
    const ks=gf.querySelector("#pb-kind"); ks.value="single"; ks.dispatchEvent(new w.Event("change"));
    gf.dispatchEvent(new w.Event("submit",{bubbles:true,cancelable:true})); await sleep(400);
    const gw=writes.filter(x=>/^Parlay_Boosts!A3:Z3$/.test(x.range)).pop(); console.log("GAME ROW:",JSON.stringify(gw.values));
    a.ok(gw.values[0][20]==="u1"&&gw.values[0][21]==="Iowa @ Notre Dame"&&gw.values[0][18]==="Single","game saved on U:V");
  }
  // bonus card
  a.ok(/Best use of a bonus bet/.test($("#pbview").textContent)); a.ok(!/Book shows/.test($("#pbview").textContent),"no note text in books");
  // timing missed card
  { // bankroll chart counts betting money in the bank like the Dashboard (Dec 27 2026)
    const E=[{day:46370,type:"Deposit",amt:1000},{day:46384,type:"Withdrawal",amt:200},{day:46385,type:"Deposit",amt:50}];
    const z=w.chBankroll([],E,46386,null).pop(), b=w.chBankroll([],E,46386,{from:46383,adj:0}).pop(), t=w.chBankroll([],E,46386,{from:46383,adj:-150}).pop();
    a.ok(z.dep===850&&b.dep===1000&&b.bank===1000&&b.pot===150&&t.dep===850,"bank money counted, a take-home lowers both: "+[z.dep,b.dep,b.pot,t.dep].join(",")); }
  { // CLV, EV when bet and Circa on placed bets (Dec 27 2026)
    const cr=w.parseCircaRows([["e1|Total|51.5|under","2026-12-27 20:00","nfl","Tennessee Titans @ Las Vegas Raiders","Under 51.5","BetMGM","102","0.5","0.505","2","0.52","5"],
      ["e2|Moneyline||away","2026-12-27 20:00","ahl","A @ B","A","Bally Bet","-110","0.53"]]);
    const t1=w.betEdgeLine({market:"Total",matchup:"Tennessee Titans @ Las Vegas Raiders",sel:"Under",line:"51.5",odds:102,clv:3.1,closeFair:0.51,evBet:null},true,cr).textContent;
    a.ok(/CLV \+3\.10%/.test(t1)&&/close -104 fair/.test(t1)&&/Circa agreed \+2\.01%/.test(t1)&&/CLV vs Circa \+5\.04%/.test(t1),"open bet shows CLV and Circa: "+t1);
    const t2=w.betEdgeLine({market:"Moneyline",matchup:"A @ B",sel:"A",line:"",odds:-110,clv:null},true,cr).textContent;
    a.ok(t2==="CLV pending","no Circa price and no close yet: "+t2);
    a.ok(w.betEdgeLine({market:"Parlay",matchup:"x",sel:"y",odds:500,clv:null},false,cr)===null,"settled bet with no data shows nothing");
    const t3=w.betEdgeLine({market:"Parlay",matchup:"x",sel:"y",odds:500,clv:-2.5,closeFair:0.1,evBet:8.2},false,cr).textContent;
    a.ok(t3==="CLV -2.50% · EV when bet +8.20%","parlay CLV and EV, no close price: "+t3); }
  { // Dec 27 2026 boost upgrades: max winnings cap, shaky fair prices, recheck on Log this bet, Stats by book and type
    const L2=[0,1,2].map(i=>({event:"m"+i,market:"Moneyline",sel:"T"+i,matchup:"A"+i+" @ H"+i,book:"FanDuel",us:150,dec:2.5,fair:0.45,startMs:now+3*3600e3,sport:"nba",prop:false}));
    const r0=w.pbScore({boost:50,nmin:3,nmax:3,maxBet:100},L2), r1=w.pbScore({boost:50,nmin:3,nmax:3,maxBet:100,maxWin:50},L2);
    // review fix Dec 28 2026: the price stays the full boost and the bet stops where the cap starts (capAt)
    const b1={boost:50,nmin:3,nmax:3,maxBet:100,maxWin:50}, st1=w.pbBetFor(b1,r1);
    a.ok(r0&&r1&&r1.capped&&!r0.capped&&Math.abs(r1.pay-r0.pay)<1e-9&&Math.abs(r1.ev-r0.ev)<1e-9,"max extra winnings keeps the full boosted price: "+(r0&&r0.pay.toFixed(2))+" vs "+(r1&&r1.pay.toFixed(2)));
    a.ok(r1.capAt>0&&st1>=1&&st1<=Math.max(1,Math.floor(r1.capAt))&&st1*(r1.pd-1)*0.5<=50+1e-9,"capped bet held to the cap: $"+st1+" (cap starts at $"+(r1.capAt||0).toFixed(2)+")");
    a.ok(w.pbBetFor({boost:50,nmin:3,nmax:3,maxBet:100},r0)===w.pbStake(r0.ev,r0.pay,100),"no cap: same bet as before");
    // review fix: football key numbers in hedge notes, cash out fair value, Other-bet parlay legs, {W} fill
    a.ok(/3 and 7/.test(w.hedgeKeyNote({market:"Spread",sport:"nfl"},[{ks:[3,-7,5]}])),"key-number note on an NFL middle");
    a.ok(w.hedgeKeyNote({market:"Spread",sport:"nba"},[{ks:[3]}])===""&&w.hedgeKeyNote({market:"Total",sport:"nfl"},[{ks:[7]}])==="","no key-number note outside football spreads");
    const pinR=[{event:"e1",market:"Moneyline",side:"home",line:"",fair:0.6,sel:"Hawks",matchup:"Nets @ Hawks",startUtc:new Date(now+3600e3).toISOString()}];
    const fv=w.cashOutFair({row:9001,odds:300,stake:50,bonus:0,market:"Parlay"},pinR,{9001:[{market:"Moneyline",event:"e1",side:"home",line:null,result:"",startMs:now+3600e3},{market:"Spread",result:"Win"}]},now);
    a.ok(fv&&Math.abs(fv.p-0.6)<1e-9&&Math.abs(fv.fair-120)<0.01,"cash out fair value: one leg won, one left at 60%: $"+(fv&&fv.fair));
    a.ok(w.cashOutFair({row:9002,odds:300,stake:50,market:"Parlay"},pinR,{9002:[{market:"Moneyline",event:"e1",side:"home",result:"",startMs:now-60e3}]},now)===null,"no fair value once the game started");
    a.ok(/keeps about 16\.7%/.test(w.cashKeepText(100,{fair:120})),"what the book keeps: "+w.cashKeepText(100,{fair:120}));
    const lr=w.plLegsRows([{sel:"Hawks",market:"Moneyline",event:"e1",side:"home",pinLine:"",startUtc:new Date(now+3600e3).toISOString(),sport:"nba",matchup:"Nets @ Hawks",odds:-120,fair:0.6},{sel:"Typed leg",market:"Other"}],{book:"FanDuel",odds:250});
    a.ok(lr.length===2&&lr[0][0]==="{W}"&&lr[0][5]==="e1"&&lr[0][8]==="Moneyline"&&lr[0][9]==="home"&&lr[1][8]==="Other"&&lr[1][5]==="","Other-bet parlay legs: Pinnacle leg keeps its game, typed leg is Other");
    { // exposure readout (Dec 28 2026): parlay stake counts on each of its games; no cap
      const ow=[{row:1,market:"Moneyline",matchup:"Packers @ Bears",stake:20,bonus:0},{row:2,market:"Parlay",matchup:"Packers @ Bears + Texans @ Eagles",stake:40,bonus:0},{row:3,market:"Parlay",matchup:"x",stake:10,bonus:0}];
      const x=w.openExposure(ow,{3:[{matchup:"Packers @ Bears"},{matchup:"Rams @ Seahawks"},{matchup:"Packers @ Bears"}]},1000);
      a.ok(x.risk===70&&Math.abs(x.pct-7)<1e-9&&x.top.name==="Packers @ Bears"&&x.top.amt===70&&x.top.singles===1&&x.top.parlays===2,"exposure: "+JSON.stringify(x));
      a.ok(/All open bets: \$70\.00 cash at risk \(7\.0% of your bankroll\)\. Most on one game: Packers @ Bears, \$70\.00 \(1 single, 2 parlays\)\./.test(w.exposureText(x)),"exposure text: "+w.exposureText(x)); }
    const fw=w.fillW({writes:[{values:[["{W}","x"]]},{values:[["{W}"]]}]},77); a.ok(fw.writes[0].values[0][0]===77&&fw.writes[1].values[0][0]===77,"{W} filled with the Wagers row");
    a.ok(w.pbShaky({sport:"ncaab",startMs:now+3600e3}).length===1&&w.pbShaky({sport:"nba",startMs:now+20*3600e3}).length===1&&!w.pbShaky({sport:"nba",startMs:now+3600e3}).length,"shaky fair prices flagged");
    click($("#t-stats")); await sleep(100); click($("#st-sec-boost")); await sleep(300);
    const sb=($("#statsview")||$("#stats")||d.body).textContent; a.ok(!/Boosted bets by book/.test(sb)||/Boosted bets by boost type/.test(sb),"stats boost tables"); }
  click($("#t-stats")); await sleep(100); click($("#st-sec-timing")); await sleep(600);
  console.log("TIMING:", $("#timing").textContent.slice(-420)); a.ok(/Picks you bet vs missed/.test($("#timing").textContent),"missed card");
  // error log
  w.eval("setTimeout(()=>{ throw new Error('test boom'); },0)"); await sleep(300);
  a.ok(writes.some(x=>/^App_Errors!A2:F2$/.test(x.range)),"error logged");
  console.log("misses:",[...misses]); console.log("ERRS:",errs.filter(e=>!/test boom/.test(e)));
  a.strictEqual(errs.filter(e=>!/test boom/.test(e)).length,0);
  { // Other bet form takes a payout too; a bonus-bet part isn't paid back
    click($("#t-add")); await sleep(50); const E=$("#addform").elements, pin=[...$("#addform").querySelectorAll("label")].find(l=>/Or the payout/.test(l.textContent)).querySelector("input");
    type(E.stake,"10"); type(pin,"25"); a.ok(E.odds.value==="150","Other bet: 25 back on 10 -> +150");
    type(E.bonus,"10"); a.ok(E.odds.value==="250","Other bet: bonus bet, 25 back -> +250");
    type(E.bonus,""); type(E.odds,"-110"); a.ok(pin.value==="","Other bet: odds typed clears payout"); }
  console.log("ALL OK"); process.exit(0);
})().catch(e=>{ console.log("FAIL",e.message); console.log("ERRS:",errs); process.exit(1); });
