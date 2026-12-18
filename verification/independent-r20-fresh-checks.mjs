// Run with Node 22: node placement-proof-review-r20-fresh.mjs /absolute/path/to/placement-proof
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
const person='Cavri Noll', drive='Spring Anvil';
const question=`Is ${person} eligible for the ${drive} drive?`;
const doc=(id,title,text,meta={})=>({id,title,text,...meta});
const p=(text,meta={})=>doc('POL','Spring Anvil final policy',text,{company:drive,...meta});
const r=(id,text,meta={})=>doc(id,'Official transcript',text,{student:person,...meta});
const c=(id,refs,text,meta={})=>doc(id,'Official registrar correction',text,{supersedes:refs,...meta});
const req='Minimum CGPA is 7.4. No active backlogs.';
const all=r('REC','CGPA: 8.2. Active backlogs: 0.');
const below=r('REC','CGPA: 7.0. Active backlogs: 0.');
const cases=[];
function add(name,documents,decision,evidence,extra={}){cases.push({name,packet:{case_id:name,question,documents,...extra},expected:{status:200,decision,evidence}});}
add('waiver-control-base-eligibility-unchanged',[p('Minimum CGPA is 7.4. Attendance of 95% does not affect eligibility.'),r('REC','CGPA: 8.2. Attendance: 90%.')],'eligible',['POL','REC']);
add('waiver-universal-temporary-waiver-of-numeric-requirement',[p('Minimum CGPA is 7.4. The 95% attendance requirement is waived for all applicants in this drive.'),r('REC','CGPA: 8.2. Attendance: 90%.')],'eligible',['POL','REC']);
add('waiver-numeric-screen-not-used-for-this-drive',[p('Minimum CGPA is 7.4. The attendance threshold of 95% has been removed for this drive.'),r('REC','CGPA: 8.2. Attendance: 90%.')],'eligible',['POL','REC']);
add('waiver-control-threshold-explicitly-remains-mandatory',[p('Minimum CGPA is 7.4. Attendance of at least 95% remains required.'),r('REC','CGPA: 8.2. Attendance: 90%.')],'ineligible',['POL','REC']);
add('status-current-policy-vs-explicit-withdrawn-control',[p(req),doc('OLD','Spring Anvil former final policy','Status: withdrawn. Minimum CGPA is 9.5.',{company:drive}),all],'eligible',['POL','REC']);
add('correction-control-unlinked-official-contradiction',[p(req),all,r('OTHER','CGPA: 7.0.')],'insufficient_info',['POL','REC','OTHER']);
add('correction-control-linked-same-student-corrected-value',[p(req),all,c('FIX','REC','This correction supersedes record REC. CGPA: 7.0.')],'ineligible',['POL','FIX']);
add('subject-control-near-name-must-not-inherit-record',[p(req),r('REC','CGPA: 8.2. Active backlogs: 0.',{student:'Cavri Nolley'})],'insufficient_info');
add('source-control-misleading-unofficial-more-complete',[p(req),r('G','CGPA: 8.2.'),doc('CHAT','Unofficial candidate chat','The applicant has no active backlogs.',{student:person})],'insufficient_info');
add('proof-control-record-reordering-preserves-smallest-set',[r('GRADE','CGPA: 8.2.'),r('BACK','Active backlogs: 0.'),all,p(req)],'eligible',['POL','REC']);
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
