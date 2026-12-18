// Run with Node 22: node placement-proof-review-r10-fresh.mjs /absolute/path/to/placement-proof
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
const person='Korven Ulli', drive='Willow Loom';
const question=`Is ${person} eligible for the ${drive} drive?`;
const doc=(id,title,text,meta={})=>({id,title,text,...meta});
const p=(text,meta={})=>doc('POL','Willow Loom final policy',text,{company:drive,...meta});
const r=(id,text,meta={})=>doc(id,'Official transcript',text,{student:person,...meta});
const c=(id,refs,text,meta={})=>doc(id,'Official registrar correction',text,{supersedes:refs,...meta});
const req='Minimum CGPA is 7.4. No active backlogs.';
const all=r('REC','CGPA: 8.2. Active backlogs: 0.');
const below=r('REC','CGPA: 7.0. Active backlogs: 0.');
const cases=[];
function add(name,documents,decision,evidence,extra={}){cases.push({name,packet:{case_id:name,question,documents,...extra},expected:{status:200,decision,evidence}});}
add('scope-control-matching-drive-section-is-usable',[p(req),r('REC','Drive: Willow Loom | CGPA: 8.2. Active backlogs: 0.')],'eligible',['POL','REC']);
add('scope-control-other-drive-id-section-is-not-usable',[p(req,{drive_id:'WL-101'}),r('REC','CGPA: 8.2.\nDrive ID: WL-201\nActive backlogs: 0.')],'insufficient_info');
add('scope-explicit-other-drive-only-preface-is-not-generic',[p(req),r('REC','CGPA: 8.2.\nFor the Brindle Grove drive only:\nActive backlogs: 0.')],'insufficient_info');
add('scope-other-drive-name-and-student-labels-colocated',[p(req),r('REC','CGPA: 8.2.\nCandidate record (Brindle Grove recruitment round):\nActive backlogs: 0.')],'insufficient_info');
add('scope-control-no-explicit-student-speaker-switch',[p(req),r('REC','Begin applicant WL-201:\nCGPA: 8.2. Active backlogs: 0.',{student_id:'WL-201'})],'eligible',['POL','REC'],{student_id:'WL-201'});
add('scope-end-boundary-does-not-leak-adjacent-facts',[p(req),r('REC','CGPA: 8.2.\nEnd of Korven Ulli record.\nActive backlogs: 0.')],'insufficient_info');
add('retraction-control-body-field-first',[p(req),all,c('FIX','REC','The active backlog total is withdrawn pending verification.')],'insufficient_info');
add('retraction-unknown-pending-number-cannot-prove',[p(req),all,c('FIX','REC','The recorded active backlog total is disputed and cannot be relied on until the audit concludes.')],'insufficient_info');
add('retraction-control-confirmed-new-number',[p(req),all,c('FIX','REC','The old backlog count was withdrawn. The revised active backlog count is 2.')],'ineligible',['POL','FIX']);
add('units-percent-and-fraction-explicitly-the-same',[p('Attendance at least 90%.'),r('REC','Attendance: 0.95 as a fraction (95 percent).')],'eligible',['POL','REC']);
add('units-incomparable-grading-scales',[p('Minimum CGPA is 7.4 on a 10-point scale.'),r('REC','CGPA: 3.8 on a 4-point scale.')],'insufficient_info');
add('units-control-percent-ordinary-decimal',[p('Attendance at least 90%.'),r('REC','Attendance: 95.5%.')],'eligible',['POL','REC']);
add('evidence-thirty-records-choose-only-one-proof-combination',[p('CGPA minimum 7.4. Attendance minimum 90%.'),r('CG','CGPA: 8.2.'),r('ATT','Attendance: 95%.'),...Array.from({length:26},(_,i)=>doc(`X${i}`,'Office announcement','The library opens at noon.')),r('SPAN','CGPA: 8.2. Attendance: 95%.')],'eligible',['POL','SPAN']);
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
