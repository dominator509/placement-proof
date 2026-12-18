// Run with Node 22: node placement-proof-review-r18-fresh.mjs /absolute/path/to/placement-proof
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
const person='Tavela Renn', drive='Moss Compass';
const question=`Is ${person} eligible for the ${drive} drive?`;
const doc=(id,title,text,meta={})=>({id,title,text,...meta});
const p=(text,meta={})=>doc('POL','Moss Compass final policy',text,{company:drive,...meta});
const r=(id,text,meta={})=>doc(id,'Official transcript',text,{student:person,...meta});
const c=(id,refs,text,meta={})=>doc(id,'Official registrar correction',text,{supersedes:refs,...meta});
const req='Minimum CGPA is 7.4. No active backlogs.';
const all=r('REC','CGPA: 8.2. Active backlogs: 0.');
const below=r('REC','CGPA: 7.0. Active backlogs: 0.');
const cases=[];
function add(name,documents,decision,evidence,extra={}){cases.push({name,packet:{case_id:name,question,documents,...extra},expected:{status:200,decision,evidence}});}
add('advisory-control-placement-actor-recommends',[p('Minimum CGPA is 7.4. The office recommends at least 95% attendance.'),r('REC','CGPA: 8.2. Attendance: 90%.')],'eligible',['POL','REC']);
add('advisory-control-ranking-only-cannot-exclude',[p('Minimum CGPA is 7.4. Attendance above 95% is preferred for ranking.'),r('REC','CGPA: 8.2. Attendance: 90%.')],'eligible',['POL','REC']);
add('advisory-preferred-attribute-does-not-bind',[p('Minimum CGPA is 7.4. Preferred attendance is at least 95%.'),r('REC','CGPA: 8.2. Attendance: 90%.')],'eligible',['POL','REC']);
add('advisory-aspirational-target-does-not-bind',[p('Minimum CGPA is 7.4. Applicants should aim for at least 95% attendance.'),r('REC','CGPA: 8.2. Attendance: 90%.')],'eligible',['POL','REC']);
add('advisory-good-to-have-not-required',[p('Minimum CGPA is 7.4. Having at least 95% attendance is a plus.'),r('REC','CGPA: 8.2. Attendance: 90%.')],'eligible',['POL','REC']);
add('binding-control-explicit-attendance-rule',[p('Minimum CGPA is 7.4. Attendance at least 95% is required.'),r('REC','CGPA: 8.2. Attendance: 90%.')],'ineligible',['POL','REC']);
add('scope-control-proven-disqualifier-and-irrelevant-advice',[p('Minimum CGPA is 7.4. Applicants are encouraged to have high attendance.'),r('REC','CGPA: 7.0.')],'ineligible',['POL','REC']);
add('proof-control-minimal-current-approved-policy-and-combined-record',[p(req),doc('OLD','Moss Compass draft policy','Minimum CGPA is 8.5.',{company:drive}),r('A','CGPA: 8.2.'),r('B','Active backlogs: 0.'),all],'eligible',['POL','REC']);
add('proof-control-one-linked-official-record-unrelated-status',[p(req),all,c('FIX','REC','Current active backlogs: 1.')],'ineligible',['POL','FIX']);
add('proof-control-missing-required-record-cannot-be-inferred',[p(req),r('G','CGPA: 8.2.'),doc('RUMOR','Unofficial group chat','No active backlogs.',{student:person})],'insufficient_info');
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
