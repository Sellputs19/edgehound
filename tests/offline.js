// Review fix (Dec 28 2026): a parlay logged with no signal keeps its legs. Logs a 2-leg parlay on Other bet while the script is
// unreachable, then brings the signal back and checks the bet went in first and its Parlay_Legs rows right after, with the bet's row.
// node tests/offline.js src/app.html  (needs jsdom)
const {JSDOM}=require("jsdom"); const fs=require("fs"); const a=require("assert");
const html=fs.readFileSync(process.argv[2],"utf8"), fx=JSON.parse(fs.readFileSync(__dirname+"/fixture.json","utf8"));
const now=Date.now(), iso=ms=>new Date(ms).toISOString().slice(0,19)+"Z", st=now+5*3600e3;
const sheet=Object.assign({},fx,{"Sharp_Scan!A2:X250":[],"Sharp_Scan!A2:X3000":[],"Pinnacle_Lines!A2:X1500":[],"Parlay_Legs!A2:S2000":[]});
let offline=true; const txs=[];
const mcp={version:2, hello:async()=>2,
  callTool:async(srv,tool,inp)=>{ if(tool==="get_values") return {payload:{values:sheet[inp.range]||[]}}; return {payload:{}}; },
  tx:async inp=>{ if(offline) throw {message:"no signal",code:"offline"}; txs.push(JSON.parse(JSON.stringify(inp)));
    const wag=/^Wagers/.test((inp.append||{}).range||""), r=wag?777:50;
    return {row:r, back:wag?[[["Bears @ Lions + Nets @ Hawks","x"]]]:[]}; }};
const legs=[{sel:"Lions",market:"Moneyline",line:0,odds:-150,matchup:"Bears @ Lions",sport:"nfl",start:"",fair:0.58,pin:-150,event:"ev1",side:"home",pinLine:"",startUtc:iso(st),pinSel:"Lions"},
            {sel:"Hawks",market:"Moneyline",line:0,odds:120,matchup:"Nets @ Hawks",sport:"nba",start:"",fair:0.46,pin:120,event:"ev2",side:"home",pinLine:"",startUtc:iso(st),pinSel:"Hawks"}];
const errs=[];
const dom=new JSDOM(html,{runScripts:"dangerously",pretendToBeVisual:true,url:"https://x.test/",beforeParse(w){ w.claude={use:async()=>mcp}; w.scrollTo=()=>{};
  w.localStorage.setItem("btp.parlay",JSON.stringify({kind:"parlay",legs,game:""}));
  w.addEventListener("error",e=>errs.push(String(e.error&&e.error.stack||e.message))); w.console.error=(...x)=>errs.push(x.join(" ")); }});
const w=dom.window, d=w.document, $=s=>d.querySelector(s), sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  await sleep(1200);
  const f=$("#addform"), E=f.elements; E.odds.value="250"; E.stake.value="20";
  f.dispatchEvent(new w.Event("submit",{bubbles:true,cancelable:true})); await sleep(400);
  const q=JSON.parse(w.localStorage.getItem("btp.queue")||"[]");
  a.ok(q.length===1&&q[0].then&&q[0].then.writes[0].values.length===2,"saved on the phone with its legs step waiting: "+JSON.stringify(q.map(x=>x.kind)));
  a.ok(/legs save right after/.test($("#addmsg").textContent),"message: "+$("#addmsg").textContent);
  offline=false; w.dispatchEvent(new w.Event("online")); await sleep(1500);
  console.log("TX:",JSON.stringify(txs.map(t=>[t.id&&t.id.slice(-1),(t.append||{}).range])));
  a.ok(txs.length===2&&/^Wagers/.test(txs[0].append.range)&&/^Parlay_Legs/.test(txs[1].append.range),"bet first, then its legs");
  const rows=txs[1].writes[0].values;
  a.ok(rows.every(r=>r[0]===777)&&rows[0][5]==="ev1"&&rows[0][8]==="Moneyline"&&rows[0][9]==="home"&&rows[1][5]==="ev2"&&txs[1].id===txs[0].id+"L","legs carry the bet's row 777, game ids and sides; legs id = bet id + L");
  a.ok(JSON.parse(w.localStorage.getItem("btp.queue")||"[]").length===0,"nothing left waiting");
  console.log("ERRS:",errs); a.strictEqual(errs.filter(e=>!/scrollTo/.test(e)).length,0);
  console.log("OFFLINE TEST OK"); process.exit(0);
})().catch(e=>{ console.log("FAIL",e.message); process.exit(1); });
