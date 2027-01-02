import test from 'node:test';import assert from 'node:assert/strict';
import {parseOge278tPdfText} from './oge-278t-parse.js';import {companyInAsset,currentTicker,resolveStockNames} from './resolve-stock.js';
const header="Filer's Name Paj\nDonald J Trump Page 02 of 34\nTransactions\n";
test('OCR table separators, repeated rows and stock names are preserved',()=>{
 const p=parseOge278tPdfText(header+'1 Apple Inc sale 6/23/2026 No|$50,001 - $100,000\n2 Apple Inc sale 6/23/2026 No|$50,001 - $100,000','https://example.test/08.12.2026-278T.pdf');
 assert.equal(p.filer.name,'Donald J Trump');assert.equal(p.transactions.length,2);
 const mapped=resolveStockNames(p.transactions,new Map([['AAPL','Apple Inc.']]));assert.equal(mapped[0]!.ticker,'AAPL');assert.equal(mapped[0]!.asset_type,'ST');
});
test('invalid dates and OCR-damaged range boundaries are rejected',()=>{
 assert.equal(parseOge278tPdfText(header+'1 Apple Inc purchase 2/30/2026 No $1,001 - $15,000\n2 Apple Inc purchase 6/23/2026 No $2,001 - $15,000','').transactions.length,0);
});
test('ambiguous company names and bonds never become guessed stocks',()=>{
 const rows=[{ticker:null,asset_name:'Alphabet Inc',asset_type:null},{ticker:null,asset_name:'Apple Inc bond due 2030',asset_type:null}];
 assert.ok(resolveStockNames(rows,new Map([['GOOG','Alphabet Inc'],['GOOGL','Alphabet Inc'],['AAPL','Apple Inc']])).every(r=>r.ticker===null));
});
test('a scanned page with stray marks, a misread "sale" and broker spellings is read in full',()=>{
 const page=header+['529 LUMEN TECHNOLOGIES INC sale 7/29/2026 no|$15,001 - $50,000','532 FORTREA HLDGS INC sale : 7/29/2026 no| $15,001 - $50,000','538 BRADY CORP CLASS A sale 7/29/2026 no} $15,001 - $50,000','539 CENTERSPACE REIT sale 7/29/2026 no] $15,001 - $50,000','546 "|ACADEMY SPORTS & OUTDOOR sale 7/29/2026 no|$15,001 - $50,000','554 CENTRUS ENERGY CORP CLASS A salo 7/29/2026 no|$15,001 - $50,000','548 BANKUNITED INC sale 712912026 no| $15,001 - $50,000'].join('\n');
 const p=parseOge278tPdfText(page,'https://x/$FILE/Donald-J-Trump-09.8.2026-278T.pdf');
 assert.equal(p.filed_at,'2026-09-08');assert.equal(p.transactions.length,6);assert.ok(p.transactions.every(t=>t.transaction_type==='S'));
 const titles=new Map([['LUMN','Lumen Technologies, Inc.'],['FTRE','Fortrea Holdings Inc.'],['BRC','BRADY CORP'],['CSR','CENTERSPACE'],['ASO','Academy Sports & Outdoors, Inc.'],['LEU','CENTRUS ENERGY CORP']]);
 assert.deepEqual(resolveStockNames(p.transactions,titles).map(t=>t.ticker),['LUMN','FTRE','BRC','CSR',null,'LEU']);
});
test('a company that also lists notes or preferred shares is its own stock, and two share classes are kept apart',()=>{
 const titles=new Map([['GOOGL','Alphabet Inc.'],['GOOG','Alphabet Inc.'],['GOOGN','Alphabet Inc.'],['META','Meta Platforms, Inc.'],['METAM','Meta Platforms, Inc.'],['T','AT&T INC.'],['T-PA','AT&T INC.'],['AMZN','AMAZON COM INC'],['FOXA','Fox Corp'],['FOX','Fox Corp']]);
 const named=(asset_name:string)=>resolveStockNames([{ticker:null,asset_name,asset_type:null}],titles)[0]!.ticker;
 assert.deepEqual(['ALPHABET INC CLA','ALPHABET INC CLASS C','Alphabet Inc','META PLATFORMS INC CLASS A','AT&T INC','AMAZON.COM INC','FOX CORP CLA','META PLATFORMS 4.2 % NOTE'].map(named),['GOOGL','GOOG',null,'META','T','AMZN',null,null]);
});
test('a report date before its own trades is replaced by the date in the file name',()=>{
 const p=parseOge278tPdfText('OGE Received: 1/5/2026\n'+header+'1 Apple Inc sale 6/23/2026 No|$50,001 - $100,000','https://x/$FILE/Donald J. Trump 7.2.26 278-T.pdf');
 assert.equal(p.filed_at,'2026-07-02');assert.equal(p.transactions[0]!.notification_date,'2026-07-02');
});
test('a renamed ticker follows the company, and account text never becomes a company name',()=>{
 const titles=new Map([['META','Meta Platforms, Inc.'],['METAM','Meta Platforms, Inc.'],['XYZ','Block, Inc.'],['BRK-B','BERKSHIRE HATHAWAY INC'],['BRK-A','BERKSHIRE HATHAWAY INC']]);
 const block='F S: New S O: 150 Main Street Trust > Bank of America Block, Inc. Class A Common Stock, (SQ) [ST]';
 assert.equal(companyInAsset(block),'Block, Inc.');
 assert.equal(companyInAsset('Company Ltd. (TSM) [ST] F S: New S O: 150 Main Street Trust > Bank of America TENCENT HLDIGS LTD (TCTZF) [ST]'),'TENCENT HLDIGS LTD');
 assert.equal(companyInAsset('F S: New S O: Trust > TLH ADR Fujitsu Ltd ADR (FJTSY) [ST]'),'Fujitsu Ltd ADR');
 assert.equal(companyInAsset('Kite Realty Group Trust Common Stock (KRG) [ST]'),'Kite Realty Group Trust');
 assert.deepEqual([currentTicker('FB','Meta Platforms, Inc. - Class A Common Stock (FB) [ST]',titles),currentTicker('SQ',block,titles),currentTicker('BRK.B','Berkshire Hathaway Inc. New Common Stock (BRK.B) [ST]',titles),currentTicker('WBD','Warner Bros. Discovery, Inc. (WBD) [ST]',titles)],['META','XYZ','BRK.B','WBD']);
});
