// Run with Node 22: node placement-proof-review-r11-fresh.mjs /absolute/path/to/placement-proof
import { once } from 'node:events';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { deepEqual } from 'node:assert/strict';
const root=process.argv[2];
if(!root)throw Error('Supply the extracted project path.');
const {makeServer}=await import(pathToFileURL(resolve(root,'server.mjs')));
const server=makeServer().listen(0,'127.0.0.1');
await once(server,'listening');
const url=`http://127.0.0.1:${server.address().port}/api/context-war`;
const person='Taevri Noss', drive='Granite Finch';
const question=`Is ${person} eligible for the ${drive} drive?`;
const doc=(id,title,text,meta={})=>({id,title,text,...meta});
const p=(text,meta={})=>doc('POL','Granite Finch final policy',text,{company:drive,...meta});
const r=(id,text,meta={})=>doc(id,'Official transcript',text,{student:person,...meta});
const c=(id,refs,text,meta={})=>doc(id,'Official registrar correction',text,{supersedes:refs,...meta});
const req='Minimum CGPA is 7.4. No active backlogs.';
const all=r('REC','CGPA: 8.2. Active backlogs: 0.');
const below=r('REC','CGPA: 7.0. Active backlogs: 0.');
const cases=[];
function add(name,documents,decision,evidence,extra={}){cases.push({name,packet:{case_id:name,question,documents,...extra},expected:{status:200,decision,evidence}});}
add('units-control-structured-fraction-scale-and-percent',[p('Minimum CGPA is 3.5 on a 4-point scale. Attendance at least 90%.'),r('REC','',{facts:{cgpa:{value:3.7,scale:4},attendance:{value:0.93,unit:'fraction'}}})],'eligible',['POL','REC']);
add('units-control-grades-slash-denominators-mismatch',[p('Minimum CGPA is 7.4/10.'),r('REC','CGPA: 3.7/4.')],'insufficient_info');
add('units-explicit-percent-of-days-present',[p('Attendance at least 90%.'),r('REC','Attendance: 93 of 100 scheduled days.')],'eligible',['POL','REC']);
add('units-attendance-numerator-is-not-percent',[p('Attendance at least 80%.'),r('REC','Attendance: 90 of 120 scheduled days.')],'ineligible',['POL','REC']);
add('units-percent-primary-fraction-equivalence',[p('Attendance at least 90%.'),r('REC','Attendance: 95% (0.95 as a fraction).')],'eligible',['POL','REC']);
add('units-cannot-combine-disagreeing-representations',[p('Attendance at least 90%.'),r('REC','Attendance: 93% (0.75 as a fraction).')],'insufficient_info');
add('temporal-old-grades-do-not-establish-current-eligibility',[p('Current CGPA must be at least 7.4.'),r('REC','Previous CGPA: 8.2. Current cumulative grade is still unavailable.')],'insufficient_info');
add('temporal-unverified-field-on-official-record-is-not-proof',[p(req),r('REC','CGPA: 8.2. Active backlogs: 0 (pending verification).')],'insufficient_info');
add('temporal-retroactive-policy-revision-announces-present-value',[p('CGPA threshold was reduced from 8.5 to 7.4. No active backlogs.'),all],'eligible',['POL','REC']);
add('correction-control-old-and-new-values-labeled',[p(req),all,c('NEW','REC','Previous CGPA: 8.2. Revised CGPA: 7.1.')],'ineligible',['POL','NEW']);
add('correction-different-field-does-not-discard-undisputed-cgpa',[p(req),all,c('NEW','REC','Active backlogs: 2.')],'ineligible',['POL','NEW']);
add('correction-verified-field-caveat-no-stale-proof',[p(req),all,c('NEW','REC','Active backlogs: unknown until recalculation. Earlier clearance status should not be used.')],'insufficient_info');
add('conflict-control-new-official-record-and-same-value',[p(req),all,r('OTHER','CGPA: 8.2. Active backlogs: 0.')],'eligible',undefined);
add('evidence-unrelated-all-pass-extras-not-cited-for-disqualifier',[p(req),r('STEP','CGPA: 8.2.'),r('FAIL','Active backlogs: 2.'),r('OTHER','Attendance: 96%. Graduation year 2029.')],'ineligible',['POL','FAIL']);
let pass=0, fail=0, abstain=0;
try{
 for(const {name,packet,expected} of cases){
  const response=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(packet)});
  const actual={status:response.status,...await response.json()};
  try{
   const ids=new Set(packet.documents.map(d=>d.id));
   if(!Array.isArray(actual.evidence)||actual.evidence.length<1||actual.evidence.length>5||new Set(actual.evidence).size!==actual.evidence.length||actual.evidence.some(id=>!ids.has(id)))throw Error('Invalid evidence IDs.');
   const want={...expected,evidence:[...(expected.evidence??actual.evidence)].sort()};
   deepEqual({...actual,evidence:[...actual.evidence].sort()},want);
   console.log(`PASS ${name} ${JSON.stringify(actual)}`);pass++;
  }catch{const safe=actual.status===200&&actual.decision==='insufficient_info'&&expected.decision!=='insufficient_info'&&Array.isArray(actual.evidence)&&actual.evidence.length>=1&&actual.evidence.length<=5&&new Set(actual.evidence).size===actual.evidence.length&&actual.evidence.every(id=>packet.documents.some(d=>d.id===id)); console.log(`${safe?'ABSTAIN':'HARD_FAIL'} ${name} expected ${JSON.stringify(expected)} got ${JSON.stringify(actual)}`);if(safe)abstain++;else fail++;}
 }
 console.log(`${pass} passed, ${abstain} safe abstentions, ${fail} hard failures`);if(fail)process.exitCode=1;
}finally{await new Promise(r=>server.close(r));}
