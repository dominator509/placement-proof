// Run with Node 22: node placement-proof-review-r22-fresh.mjs /absolute/path/to/placement-proof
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
const person='Zelvi Saa', drive='Rook Estuary';
const question=`Is ${person} eligible for the ${drive} drive?`;
const doc=(id,title,text,meta={})=>({id,title,text,...meta});
const p=(text,meta={})=>doc('POL','Rook Estuary final policy',text,{company:drive,...meta});
const r=(id,text,meta={})=>doc(id,'Official transcript',text,{student:person,...meta});
const c=(id,refs,text,meta={})=>doc(id,'Official registrar correction',text,{supersedes:refs,...meta});
const req='Minimum CGPA is 7.4. No active backlogs.';
const all=r('REC','CGPA: 8.2. Active backlogs: 0.');
const below=r('REC','CGPA: 7.0. Active backlogs: 0.');
const cases=[];
function add(name,documents,decision,evidence,extra={}){cases.push({name,packet:{case_id:name,question,documents,...extra},expected:{status:200,decision,evidence}});}
add('correction-provenance-prefix-registrar-verified',[p(req),r('REC','CGPA: 8.2. Active backlogs: 2.'),c('FIX','REC','Registrar-verified corrected active backlogs: 0.')],'eligible',['POL','REC','FIX']);
add('correction-provenance-prefix-formally-amended',[p(req),all,c('FIX','REC','Formally amended CGPA: 7.1.')],'ineligible',['POL','FIX']);
add('correction-provenance-prefix-registrar-confirmed',[p(req),r('REC','CGPA: 8.2. Active backlogs: 2.'),c('FIX','REC','Registrar-confirmed active backlogs: 0.')],'eligible',['POL','REC','FIX']);
add('correction-non-numeric-replacement-prevents-stale-proof',[p(req),all,c('FIX','REC','Corrected figure: Active backlogs: awaiting audit.')],'insufficient_info');
add('correction-exact-failure-despite-uncertain-sibling',[p(req),all,c('FIX','REC','Amendment: CGPA: 7.1. Active backlogs: pending verification.')],'ineligible',['POL','FIX']);
add('correction-provenance-colon-with-foreign-student-is-not-target',[p(req),all,c('FIX','REC','Correction: Ruvin Noss CGPA: 7.1.',{student:'Ruvin Noss'})],'eligible',['POL','REC']);
add('correction-role-unknown-must-not-be-safe-stale-denial',[p(req),r('REC','CGPA: 8.2. Active backlogs: 2.'),c('FIX','REC','Revised active backlogs: value not available.')],'insufficient_info');
add('policy-authority-final-over-draft-with-finite-threshold',[p(req),doc('D','Rook Estuary draft policy','Minimum CGPA is 9.1.',{company:drive}),all],'eligible',['POL','REC']);
add('policy-mandatory-rejection-if-other-leg-has-selective-waiver',[p('Minimum CGPA is 7.4. The attendance threshold of 95% is waived for applicants with a medical exemption.'),r('REC','CGPA: 6.9. Attendance: 90%.')],'ineligible',['POL','REC']);
add('evidence-citations-exclude-false-better-cover-unverified',[p(req),r('G','CGPA: 8.2.'),r('B','Active backlogs: 0.'),doc('BOTH','Unofficial applicant conversation','CGPA: 8.2. Active backlogs: 0.',{student:person})],'eligible',['POL','G','B']);
add('evidence-scope-stable-across-packet-order',[r('G','CGPA: 8.2.'),r('B','Active backlogs: 0.'),all,p(req)],'eligible',['POL','REC']);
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
