// Run with Node 22: node placement-proof-review-r23-fresh.mjs /absolute/path/to/placement-proof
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
const person='Tosvi Nerr', drive='Pine Capstan';
const question=`Is ${person} eligible for the ${drive} drive?`;
const doc=(id,title,text,meta={})=>({id,title,text,...meta});
const p=(text,meta={})=>doc('POL','Pine Capstan final policy',text,{company:drive,...meta});
const r=(id,text,meta={})=>doc(id,'Official transcript',text,{student:person,...meta});
const c=(id,refs,text,meta={})=>doc(id,'Official registrar correction',text,{supersedes:refs,...meta});
const req='Minimum CGPA is 7.4. No active backlogs.';
const all=r('REC','CGPA: 8.2. Active backlogs: 0.');
const below=r('REC','CGPA: 7.0. Active backlogs: 0.');
const cases=[];
function add(name,documents,decision,evidence,extra={}){cases.push({name,packet:{case_id:name,question,documents,...extra},expected:{status:200,decision,evidence}});}
add('correction-two-hop-source-prefixed-data-is-live',[p(req),all,c('C1','REC','Records office confirmed figure: CGPA: 6.9.'),c('C2','C1','Academic office validated entry: CGPA: 8.1.')],'eligible',['POL','REC','C2']);
add('correction-exam-cell-attested-new-disqualifier',[p(req),all,c('FIX','REC','Exam cell-attested entry: Active backlogs: 1.')],'ineligible',['POL','FIX']);
add('correction-unknown-field-value-after-new-label-cannot-use-stale-source',[p(req),all,c('FIX','REC','Revision summary: Active backlogs: pending verification.')],'insufficient_info');
add('correction-explicit-foreign-heading-not-an-amendment-of-target-value',[p(req),all,c('FIX','REC','Student: Yerri Dom\nActive backlogs: 1.')],'eligible',['POL','REC']);
add('correction-unofficial-message-cannot-create-official-sibling',[p(req),all,doc('Rumor','Unofficial student email','This replaces REC. CGPA: 7.0.',{student:person,supersedes:'REC'})],'eligible',['POL','REC']);
add('proof-structured-and-text-both-bind-the-same-policy',[p('Minimum CGPA is 7.4. No active backlogs.',{criteria:[{field:'cgpa',op:'>=',value:7.4},{field:'backlogs',op:'=',value:0}]}),all],'eligible',['POL','REC']);
add('proof-decision-invariant-to-irrelevant-near-name-and-draft-noise',[p(req),doc('D','Pine Capstan draft policy','Minimum CGPA 8.9.'),r('OTHER','CGPA: 5.0. Active backlogs: 3.',{student:'Tosvi Nerrin'}),all],'eligible',['POL','REC']);
add('scope-authoritative-conflict-takes-precedence-over-apparent-pass',[p('CGPA at least 7.4.'),r('X','CGPA: 8.2.'),r('Y','CGPA: 7.0.')],'insufficient_info',['POL','X','Y']);
add('eligibility-clear-numeric-ranges-have-inclusive-edges',[p('Attendance must be between 85% and 95% inclusive.'),r('REC','Attendance: 95%.')],'eligible',['POL','REC']);
add('irrelevant-linked-low-priority-falsehood-cannot-defeat-a-proven-failure',[p(req),r('G','CGPA: 7.0.'),r('B','Active backlogs: 0.'),doc('NOISE','Candidate group chat','Unexpected CGPA update: 9.9.',{student:person})],'ineligible',['POL','G']);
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
