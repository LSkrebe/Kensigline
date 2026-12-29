import test from 'node:test';
import assert from 'node:assert/strict';
// cohort.ts opens a database pool on import. These tests never query it.
process.env.DATABASE_URL??='postgres://localhost/unused';
const {averageInvestorReturns,annualWindow,availableHistoryReturns,cohortWindowSeries,oneIdPerPerson,sameDaysIndexReturns}=await import('./cohort.js');
test('cohorts weight investors equally, deduplicate stocks and omit unpriced securities',()=>{
 const rows=[{kind:'insiders',filer_id:'a',ticker:'X'},{kind:'insiders',filer_id:'a',ticker:'X'},{kind:'insiders',filer_id:'a',ticker:'Y'},{kind:'insiders',filer_id:'b',ticker:'Y'},{kind:'politicians',filer_id:'c',ticker:'missing'}];
 const groups=averageInvestorReturns(rows,new Map([['X',0.1],['Y',0.3]]));
 assert.equal(groups[0]?.returnFraction,0.25);assert.equal(groups[0]?.investors,2);assert.equal(groups[1]?.returnFraction,null);assert.equal(groups[2]?.returnFraction,null);
});

test('annual window uses the same calendar year regardless of return sign',()=>{
 assert.deepEqual(annualWindow(['2026-09-11','2025-09-11','2025-09-12']),{start:'2025-09-11',end:'2026-09-11'});
 assert.deepEqual(annualWindow(['2026-09-13','2025-09-15']),{start:'2025-09-15',end:'2026-09-13'});
 assert.throws(()=>annualWindow(['2026-08-12','2026-09-11']),/annual_history_pending/);
});

test('available history starts after disclosure and does not annualize shorter records',()=>{
 const bars=new Map([['X',[{day:'2025-09-11',close:100},{day:'2026-06-01',close:200},{day:'2026-09-11',close:220}]]]);
 const result=availableHistoryReturns([{kind:'institutions',filer_id:'a',ticker:'X',first_day:'2026-06-01'}],bars,'2025-09-11','2026-09-11');
 assert.ok(Math.abs(result[2]!.returnFraction!-0.1)<1e-12);
 assert.equal(result[2]!.investors,1);
 assert.equal(availableHistoryReturns([{kind:'institutions',filer_id:'a',ticker:'X',first_day:'2026-09-11'}],bars,'2025-09-11','2026-09-11')[2]!.returnFraction,null);
});

test('available history uses last bar on or before window end when exact end is missing',()=>{
 const bars=new Map([['X',[{day:'2025-09-11',close:100},{day:'2026-06-01',close:110},{day:'2026-09-10',close:121}]]]);
 const result=availableHistoryReturns([{kind:'insiders',filer_id:'a',ticker:'X',first_day:'2025-09-11'}],bars,'2025-09-11','2026-09-11');
 assert.ok(Math.abs(result[0]!.returnFraction!-0.21)<1e-12);
});

test('leaders rank investor averages with deterministic ties, not individual winning stocks',()=>{
 const rows=[{kind:'insiders',filer_id:'a',ticker:'X'},{kind:'insiders',filer_id:'a',ticker:'Y'},{kind:'insiders',filer_id:'b',ticker:'Z'},{kind:'insiders',filer_id:'c',ticker:'Z'}];
 const result=averageInvestorReturns(rows,new Map([['X',1],['Y',-1],['Z',0.2]]));
 assert.equal(result[0]!.leaders[0]!.filerId,'b');assert.equal(result[0]!.leaders[0]!.returnFraction,0.2);assert.deepEqual(result[1]!.leaders,[]);
 assert.equal(result[0]!.members.length,3);
});

test('month window starts at zero and tracks investors against the market',()=>{
 const bars=new Map([
  ['SPY',[{day:'2026-09-01',close:100},{day:'2026-09-02',close:110},{day:'2026-09-03',close:120}]],
  ['X',[{day:'2026-09-01',close:50},{day:'2026-09-02',close:55},{day:'2026-09-03',close:60}]],
 ]);
 const series=cohortWindowSeries(
  [{kind:'insiders',filer_id:'a',ticker:'X',first_day:'2026-09-01'}],
  bars,
  ['2026-09-01','2026-09-02','2026-09-03'],
  '2026-09-01',
  '2026-09-03',
 );
 assert.equal(series?.points[0]?.investors,0);
 assert.equal(series?.points[0]?.spy,0);
 assert.ok(Math.abs(series!.points.at(-1)!.investors-0.2)<1e-12);
 assert.ok(Math.abs(series!.points.at(-1)!.spy-0.2)<1e-12);
});

test('month window averages everyone, including investors who lost money',()=>{
 const flat=(close:number)=>[{day:'2026-09-01',close:100},{day:'2026-09-02',close},{day:'2026-09-03',close}];
 const bars=new Map([['SPY',flat(110)],['WIN',flat(140)],['FLAT',flat(100)],['LOSE',flat(60)]]);
 const exposures=['WIN','FLAT','LOSE'].map(ticker=>({kind:'insiders',filer_id:ticker,ticker,first_day:'2026-09-01'}));
 const series=cohortWindowSeries(exposures,bars,['2026-09-01','2026-09-02','2026-09-03'],'2026-09-01','2026-09-03');
 assert.ok(Math.abs(series!.points.at(-1)!.investors)<1e-12);
 assert.equal(series!.investorCount,3);
 assert.ok(series!.points.at(-1)!.investors<series!.points.at(-1)!.spy,'a month that trails the market is shown as one');
});

test('one person filed under two names counts once',()=>{
 const row=(filer_id:string,slug:string,display_name:string,ticker:string)=>({kind:'politicians',filer_id,slug,display_name,ticker});
 const merged=oneIdPerPerson([
  row('b','hon-nancy-pelosi','Hon. Nancy Pelosi','NVDA'),
  row('a','nancy-pelosi','Nancy Pelosi','AAPL'),
  row('c','josh-gottheimer','Josh Gottheimer','NVDA'),
 ]);
 assert.deepEqual(merged.map((r:{filer_id:string})=>r.filer_id),['a','a','c']);
});

test('a well-timed sale keeps the gain, and two spells of ownership compound',()=>{
 const bars=new Map([['X',[{day:'2026-01-02',close:100},{day:'2026-02-02',close:150},{day:'2026-03-02',close:50},{day:'2026-04-02',close:60}]]]);
 const one=(rows:{first_day:string,last_day?:string}[])=>availableHistoryReturns(rows.map(r=>({kind:'politicians',filer_id:'a',ticker:'X',...r})),bars,'2026-01-01','2026-04-30')[1]!.returnFraction!;
 assert.ok(Math.abs(one([{first_day:'2026-01-01',last_day:'2026-02-02'}])-0.5)<1e-12,'the later fall is not theirs');
 assert.ok(Math.abs(one([{first_day:'2026-01-01',last_day:'2026-02-02'},{first_day:'2026-03-02'}])-0.8)<1e-12);
 assert.equal(availableHistoryReturns([{kind:'politicians',filer_id:'a',ticker:'X',first_day:'2024-01-01',last_day:'2025-06-01'}],bars,'2026-01-01','2026-04-30')[1]!.returnFraction,null,'sold before the window');
});

test('the index is measured on the days each stock was owned, and skips stocks the person figure skips',()=>{
 const day=(d:string,close:number)=>({day:d,close});
 const bars=new Map([
  ['SPY',[day('2026-01-02',100),day('2026-02-02',110),day('2026-03-02',99),day('2026-04-02',200)]],
  ['X',[day('2026-01-02',10),day('2026-02-02',12),day('2026-03-02',6),day('2026-04-02',6)]],
  ['BAD',[day('2026-01-02',1),day('2026-04-02',900)]],
 ]);
 const own=[{kind:'politicians',filer_id:'a',ticker:'X',first_day:'2026-01-01',last_day:'2026-02-02'},{kind:'politicians',filer_id:'a',ticker:'BAD',first_day:'2026-01-01'}];
 const index=sameDaysIndexReturns(own,bars,'2026-01-01','2026-04-30')[1]!.members[0]!;
 assert.ok(Math.abs(index.returnFraction-0.1)<1e-12,'one month of the index, not the whole window');
 assert.equal(index.stocks,1);
});
