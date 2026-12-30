// Hard Rock caps and split (Dec 30 2026): node tests/hardrock.js src/app.html  (needs jsdom). Fake sheet only.
// Hard Rock shows only for a sport and market with its own cap row and a max stake of $30+; a bigger bet is split with the 2nd book.
const {JSDOM}=require("jsdom"); const fs=require("fs"); const a=require("assert");
const html=fs.readFileSync(process.argv[2],"utf8");
const fx=JSON.parse(fs.readFileSync(__dirname+"/fixture.json","utf8"));
const now=Date.now(), iso=ms=>new Date(ms).toISOString().slice(0,19)+"Z", lg=ms=>new Date(ms).toISOString().slice(0,16).replace("T"," "), st=now+5*3600e3;
const dec=us=>us>0?1+us/100:1+100/Math.abs(us);
// Sharp_Scan row: fair from the edge at the best price; 2nd book's edge from the same fair
const pick=(ev,sport,mkt,sel,book,price,edge,line,side,b2,p2,placed)=>{ const fair=(1+edge/100)/dec(price), e2=p2==null?"":Math.round((fair*dec(p2)-1)*1e4)/100;
  return [lg(now-30*60e3),sport,"2026-12-30","A"+ev+" @ B"+ev,mkt,sel,book,price,Math.round(fair*1e6)/1e6,edge,0.5,"","","","",ev,iso(st),line,side,placed?"TRUE":"FALSE",b2||"",p2==null?"":p2,e2,"FALSE"]; };
const scan=[pick("h1","nfl","Spread","H1 home -3.5","Hard Rock Bet",-110,6,"-3.5","home","Caesars",-115),
  pick("h2","nhl","Total","Over 6.5","Hard Rock Bet",-110,4,"6.5","over","BetMGM",-108),
  pick("h3","nfl","Spread","H3 home -3.5","Hard Rock Bet",-110,6,"-3.5","home","Caesars",-115,true)];
const sheet=Object.assign({},fx,{"Sharp_Scan!A2:X250":scan,"Sharp_Scan!A2:X3000":scan,"Pinnacle_Lines!A2:X1500":[],"Parlay_Legs!A2:S2000":[],
  "Book_Limits!A2:I1000":[[46386,"Hard Rock Bet","NFL","Spread",-110,"",123.75,112.5,"bet slip"],[46386,"Hard Rock Bet","NHL","Total",-110,"",27.5,25,"bet slip"],
    [46386,"Hard Rock Bet","EPL","Total",140,"",35.71,50,"off (not worth it)"],[46380,"Caesars","NFL","",-110,"",400,363.64,""]]});
const errs=[], writes=[];
const mcp={callTool:async(srv,tool,inp)=>{ if(tool==="get_values") return {payload:{values:sheet[inp.range]||[]}}; writes.push(inp); return {payload:{}}; }};
const dom=new JSDOM(html,{runScripts:"dangerously",pretendToBeVisual:true,url:"https://x.test/",beforeParse(w){ w.claude={use:async()=>mcp}; w.scrollTo=()=>{};
  w.addEventListener("error",e=>errs.push(String(e.error&&e.error.stack||e.message))); w.console.error=(...x)=>errs.push(x.join(" ")); }});
const w=dom.window, d=w.document, $=s=>d.querySelector(s), sleep=ms=>new Promise(r=>setTimeout(r,ms));
const click=e=>e.dispatchEvent(new w.MouseEvent("click",{bubbles:true}));
(async()=>{
  await sleep(1300);
  const rs=$("#p-rule"); if(rs){ rs.value="all"; rs.dispatchEvent(new w.Event("change")); await sleep(80); }   // a rule that shows every pick
  const card=t=>[...d.querySelectorAll("#picks .card")].find(c=>c.textContent.includes(t));
  const c1=card("H1 home -3.5"), c2=card("Over 6.5"); a.ok(c1&&c2,"both picks show");
  console.log("C1:",c1.textContent.slice(0,330)); console.log("C2:",c2.textContent.slice(0,330));
  // NFL spread: Hard Rock's max ($112.50 to win at -110 = $123), the rest at Caesars
  a.ok(/-110\s*Hard Rock Bet/.test(c1.textContent)&&/Bet \$123(?!\d)/.test(c1.textContent),"Hard Rock's max on the card");
  const m=c1.textContent.match(/Hard Rock's max\. Then \$(\d+) at Caesars -115/); a.ok(m&&+m[1]>0&&+m[1]%5===0,"the rest at Caesars: "+(m&&m[1]));
  // NHL total: Hard Rock's max is $27, under $30, so the pick shows at its 2nd book
  a.ok(/-108\s*BetMGM/.test(c2.textContent)&&/Best was Hard Rock Bet -110 \(Hard Rock's max here is \$27\)/.test(c2.textContent),"NHL total at BetMGM");
  // log form: Hard Rock first with its max, a note on the split
  click([...c1.querySelectorAll("button")].find(b=>/^(I placed it|Log another)$/.test(b.textContent))); await sleep(80);
  let f=card("H1 home -3.5").querySelector("form.log"), [oi,si]=[...f.querySelectorAll("input")], sel=f.querySelector("select[name=which]");
  console.log("FORM1:",sel.value,oi.value,si.value,"|",f.textContent.match(/Hard Rock takes[^.]*\.[^.]*\./));
  a.strictEqual(sel.value,"1"); a.strictEqual(si.value,"123","Hard Rock's max in the stake box"); a.ok(/Hard Rock takes at most \$123 here\. Log \$123 at Hard Rock, then tap Log another for \$\d+ at Caesars\./.test(f.textContent));
  click([...f.querySelectorAll("button")].find(b=>b.textContent==="Cancel")); await sleep(40);
  // the same pick once Hard Rock's part is placed: the form opens on Caesars with the rest
  const c3=card("H3 home -3.5"); click([...c3.querySelectorAll("button")].find(b=>/^(I placed it|Log another)$/.test(b.textContent))); await sleep(80);
  f=card("H3 home -3.5").querySelector("form.log"); [oi,si]=[...f.querySelectorAll("input")]; sel=f.querySelector("select[name=which]");
  console.log("FORM2:",sel.value,oi.value,si.value); a.strictEqual(sel.value,"2"); a.strictEqual(oi.value,"-115"); a.strictEqual(si.value,m[1],"the rest at Caesars");
  // helpers
  a.ok(w.hrOk({book:"Hard Rock Bet",sport:"nfl",market:"Spread",price:-110})&&!w.hrOk({book:"Hard Rock Bet",sport:"nfl",market:"Total",price:-110}),"needs its own market row");
  a.ok(!w.hrOk({book:"Hard Rock Bet",sport:"epl",market:"Total",price:-110}),"off row"); a.strictEqual(w.hrWhy({book:"Hard Rock Bet",sport:"epl",market:"Total",price:-110}),"Hard Rock is off for this market");
  a.strictEqual(w.capStake(200,"Caesars","nfl",-110,"Total"),200,"other books: any-market row by sport still applies"); a.strictEqual(w.capStake(500,"Caesars","nfl",-110,"Total"),400);
  // Stats > Money > Book limits: a Market column and picker
  click($("#t-stats")); await sleep(250); const mb=$("#st-sec-money"); if(mb){ click(mb); await sleep(200); }
  const lv=$("#limitsview"); a.ok(lv&&/Market/.test(lv.textContent)&&/Spread/.test(lv.textContent),"limits table has markets");
  click([...lv.querySelectorAll("button")].find(b=>/Add a limit/.test(b.textContent))); await sleep(40);
  const lf=$("#limitsview form"), sels=[...lf.querySelectorAll("select")]; a.strictEqual(sels.length,3,"book, sport and market");
  sels[0].value="Hard Rock Bet"; sels[1].value="NFL"; sels[2].value="Total"; const ins=[...lf.querySelectorAll("input")];
  ins[0].value="-110"; ins[1].value="100"; lf.dispatchEvent(new w.Event("submit",{bubbles:true,cancelable:true})); await sleep(300);
  const wr=writes.find(x=>/^Book_Limits!/.test(x.range)); console.log("LIMIT ROW:",JSON.stringify(wr&&wr.values));
  a.ok(wr&&wr.values[0][1]==="Hard Rock Bet"&&wr.values[0][2]==="NFL"&&wr.values[0][3]==="Total"&&wr.values[0][6]===100,"saved with its market");
  a.ok(w.hrOk({book:"Hard Rock Bet",sport:"nfl",market:"Total",price:-110}),"the new cap counts at once");
  // live price check: Hard Rock takes theScore's place in the call when the pick or its 2nd book is Hard Rock (still 10 books, 1 credit)
  const lbH=w.liveBooks("basketball_nba",{book:"Hard Rock Bet",book2:"BetMGM"}), lb2=w.liveBooks("basketball_nba",{book:"BetMGM",book2:"Hard Rock Bet"}), lbN=w.liveBooks("basketball_nba",{book:"BetMGM",book2:"Caesars"});
  a.ok(/hardrockbet/.test(lbH)&&!/espnbet/.test(lbH)&&/hardrockbet/.test(lb2)&&/espnbet/.test(lbN)&&!/hardrockbet/.test(lbN),"live check books");
  a.strictEqual(lbH.split(",").length,9,"9 books before the second sharp");
  if(errs.length){ console.log("ERRORS",errs); process.exit(1); }
  console.log("HARD ROCK TEST OK"); process.exit(0);
})().catch(e=>{ console.log("FAIL",e.message, errs); process.exit(1); });
