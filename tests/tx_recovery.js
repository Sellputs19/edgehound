// EdgeHound.gs version 6 (Dec 29 2026, review 5): a save that stops partway finishes on a retry in the same rows, never twice.
// node tests/tx_recovery.js apps-script/EdgeHound.gs   (no packages needed). In-memory sheet; failures injected at each step.
const fs=require("fs"), vm=require("vm"), a=require("assert");
const src=fs.readFileSync(process.argv[2]||__dirname+"/../apps-script/EdgeHound.gs","utf8");
const col=s=>s.split("").reduce((n,c)=>n*26+c.charCodeAt(0)-64,0), letter=n=>{ let s=""; while(n>0){ const m=(n-1)%26; s=String.fromCharCode(65+m)+s; n=Math.floor((n-1)/26); } return s; };
function world(){
  const tabs={Wagers:[["Date","Model","Sportsbook","Sport","Matchup","Selection","Bet Type","Line","Odds","Stake","Stake Type","Result"],
                      ["12/1/26","Scan","FanDuel","NBA","A @ B","A","Moneyline","","-110","25","Cash","Win"]]};
  const props={}; let setN=0, failSet=new Set(), failDone=false;
  const cell=(t,r,c)=>((tabs[t]||[])[r-1]||[])[c-1];
  function range(t,r1,c1,nr,nc){ return {
    getDisplayValues(){ const out=[]; for(let i=0;i<nr;i++){ const row=[]; for(let j=0;j<nc;j++){ const v=cell(t,r1+i,c1+j); row.push(v==null?"":String(v)); } out.push(row); } return out; },
    setValues(g){ setN++; if(failSet.has(setN)) throw new Error("Service error: Spreadsheets"); g.forEach((row,i)=>row.forEach((v,j)=>{ const T=tabs[t]; while(T.length<r1+i) T.push([]); T[r1+i-1][c1+j-1]=v; })); return this; },
    setFormulas(g){ return this.setValues(g); }, getNumRows(){ return nr; }, getNumColumns(){ return nc; }, getColumn(){ return c1; }, getLastColumn(){ return c1+nc-1; },
    offset(dr,dc,r,c){ return range(t,r1+dr,c1+dc,r,c); }, getA1Notation(){ return letter(c1)+r1; }, setNumberFormat(){ return this; }, setFontWeight(){ return this; } }; }
  const ss={ getRange(a1){ const m=/^(?:'((?:[^']|'')+)'|([^!]+))!([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/.exec(a1); if(!m) throw new Error("bad range "+a1);
      const t=(m[1]||m[2]).replace(/''/g,"'"), c1=col(m[3]), r1=+m[4], c2=m[5]?col(m[5]):c1, r2=m[6]?+m[6]:r1; return range(t,r1,c1,r2-r1+1,c2-c1+1); },
    getSheetByName(n){ return tabs[n]?{}:null; }, insertSheet(n){ tabs[n]=[]; return { getRange:(r,c,nr,nc)=>range(n,r,c,nr,nc), setFrozenRows(){} }; } };
  const ctx={ console, JSON, Math, Date, String, Number, Array, Object, RegExp, Error,
    SpreadsheetApp:{ flush(){} },
    PropertiesService:{ getScriptProperties:()=>({ getProperty:k=>props[k]==null?null:props[k],
      setProperty:(k,v)=>{ if(k==="EH_TX_DONE"&&failDone){ failDone=false; throw new Error("Service error: Properties"); } props[k]=v; } }) },
    LockService:{ getScriptLock:()=>({ tryLock:()=>true, releaseLock(){} }) }, ContentService:{}, UrlFetchApp:{}, Utilities:{} };
  vm.createContext(ctx); vm.runInContext(src,ctx);
  return { tabs, props, tx:inp=>ctx.tx_(ss,inp), failAt:(...n)=>{ failSet=new Set(n.map(x=>setN+x)); }, failDone:()=>{ failDone=true; },
    rows:()=>tabs.Wagers.filter(r=>r&&r[0]).length-1 };
}
const bet=(id,who)=>({ id, append:{range:"Wagers!A1:A5000",first:1,max:5000},
  writes:[{range:"Wagers!A{r}:L{r}",values:[["12/29/26","Scan","BetMGM","NBA","C @ D",who||"C","Moneyline","","+120","30","Cash","Pending"]]},
          {range:"Wagers!AE{r}",values:[[2.4]]},{range:"Wagers!AF{r}",values:[[0]]}] });
const ok=(res,m)=>a.ok(res&&!res.error,m+": "+JSON.stringify(res));
const part=(res,m)=>a.strictEqual(res&&res.code,"partial",m+": "+JSON.stringify(res));

{ const W=world(); W.failAt(1); part(W.tx(bet("b1")),"fails before the first write");
  a.strictEqual(W.rows(),1,"nothing written"); const r=W.tx(bet("b1")); ok(r,"retry"); a.strictEqual(r.row,3); a.ok(r.resumed);
  a.strictEqual(W.rows(),2,"one bet"); a.strictEqual(W.tabs.Wagers[2][30],2.4,"later step written"); }

{ const W=world(); W.failAt(2); part(W.tx(bet("b2")),"fails between two writes (bet row in, others not)");
  a.strictEqual(W.rows(),2); a.strictEqual(W.tabs.Wagers[2][30],undefined);
  const r=W.tx(bet("b2")); ok(r,"retry"); a.strictEqual(r.row,3,"same row, not a new one"); a.strictEqual(W.rows(),2,"still one bet");
  a.strictEqual(W.tabs.Wagers[2][30],2.4); a.strictEqual(W.tabs.Wagers[2][31],0); }

{ const W=world(); W.failAt(3); part(W.tx(bet("b3")),"fails after the bet row and one more step");
  const r=W.tx(bet("b3")); ok(r,"retry"); a.strictEqual(r.row,3); a.strictEqual(W.rows(),2); a.strictEqual(W.tabs.Wagers[2][31],0); }

{ const W=world(); W.failDone(); const r1=W.tx(bet("b4")); ok(r1,"every write in, completion record fails: still a success"); a.strictEqual(r1.row,3);
  const r2=W.tx(bet("b4")); ok(r2,"retry"); a.strictEqual(r2.row,3,"same row"); a.strictEqual(W.rows(),2,"no second bet");
  const r3=W.tx(bet("b4")); ok(r3,"and again"); a.ok(r3.again,"now recorded as done"); a.strictEqual(W.rows(),2); }

{ const W=world(); W.failAt(2); part(W.tx(bet("b5")),"first try fails partway");
  W.failAt(1); part(W.tx(bet("b5")),"the retry fails too"); a.strictEqual(W.rows(),2);
  const r=W.tx(bet("b5")); ok(r,"third try"); a.strictEqual(r.row,3); a.strictEqual(W.rows(),2,"one bet after two failures"); }

{ const W=world(); W.failAt(1); part(W.tx(bet("b6","C")),"fails before any write; its row stays reserved");
  const o=W.tx(bet("other","E")); ok(o,"another save meanwhile"); a.strictEqual(o.row,4,"goes below the reserved row");
  const r=W.tx(bet("b6","C")); ok(r,"retry"); a.strictEqual(r.row,3,"fills its own row"); a.strictEqual(W.tabs.Wagers[2][5],"C"); a.strictEqual(W.tabs.Wagers[3][5],"E");
  a.strictEqual(W.rows(),3,"two bets, no duplicates"); }

{ const W=world(); const settle=id=>({ id, checks:[{range:"Wagers!E2:L2",col:7,is:["","Pending"]}],
    writes:[{range:"Wagers!L2",values:[["Loss"]]},{range:"Wagers!P2",values:[[true]]}] });
  W.tabs.Wagers[1][11]="Pending"; W.failAt(2); part(W.tx(settle("s1")),"settle fails after the result is written");
  const r=W.tx(settle("s1")); ok(r,"retry skips the checks it already passed"); a.strictEqual(W.tabs.Wagers[1][15],true);
  const fresh=W.tx(settle("s2")); a.strictEqual(fresh.code,"check","a new save still checks"); }

{ const W=world(); W.failAt(2); a.throws(()=>W.tx(Object.assign(bet(""),{id:""})),/Service error/,"a save with no id fails as before"); }
console.log("tx_recovery OK");
