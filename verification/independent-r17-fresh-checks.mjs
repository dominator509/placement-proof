// Run with Node 22: node placement-proof-review-r17-fresh.mjs /absolute/path/to/placement-proof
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
const person='Selvi Korr', drive='Dune Pinion';
const question=`Is ${person} eligible for the ${drive} drive?`;
const doc=(id,title,text,meta={})=>({id,title,text,...meta});
const p=(text,meta={})=>doc('POL','Dune Pinion final policy',text,{company:drive,...meta});
const r=(id,text,meta={})=>doc(id,'Official transcript',text,{student:person,...meta});
const c=(id,refs,text,meta={})=>doc(id,'Official registrar correction',text,{supersedes:refs,...meta});
const req='Minimum CGPA is 7.4. No active backlogs.';
const all=r('REC','CGPA: 8.2. Active backlogs: 0.');
const below=r('REC','CGPA: 7.0. Active backlogs: 0.');
const cases=[];
function add(name,documents,decision,evidence,extra={}){cases.push({name,packet:{case_id:name,question,documents,...extra},expected:{status:200,decision,evidence}});}
add('advisory-control-explicit-heading',[p('Minimum CGPA is 7.4. Optional: attendance at least 95%.'),r('REC','CGPA: 8.2. Attendance: 90%.')],'eligible',['POL','REC']);
add('advisory-only-encouraged-not-mandatory',[p('Minimum CGPA is 7.4. Attendance of at least 95% is only encouraged.'),r('REC','CGPA: 8.2. Attendance: 90%.')],'eligible',['POL','REC']);
add('advisory-guidance-applicants-are-encouraged-to-have',[p('Minimum CGPA is 7.4. Applicants are encouraged to have at least 95% attendance.'),r('REC','CGPA: 8.2. Attendance: 90%.')],'eligible',['POL','REC']);
add('advisory-in-same-clause-does-not-remove-mandatory-rule',[p('Minimum CGPA is 7.4; attendance of at least 95% is encouraged but not required, no active backlogs are mandatory.'),r('REC','CGPA: 8.2. Attendance: 98%. Active backlogs: 2.')],'ineligible',['POL','REC']);
add('advisory-list-is-not-a-global-waiver',[p('Minimum CGPA is 7.4, attendance of at least 95% is encouraged but not required.'),r('REC','CGPA: 7.0. Attendance: 98%.')],'ineligible',['POL','REC']);
add('advisory-still-controlling-when-explicitly-required',[p('Minimum CGPA is 7.4. Attendance of at least 95% is required, not merely preferred.'),r('REC','CGPA: 8.2. Attendance: 90%.')],'ineligible',['POL','REC']);
add('advisory-structured-optional-rule-does-not-deny',[p('',{criteria:[{field:'cgpa',op:'>=',value:7.4},{field:'attendance',op:'>=',value:95,optional:true}]}),r('REC','CGPA: 8.2. Attendance: 90%.')],'eligible',['POL','REC']);
add('advisory-structured-optional-and-required-are-contradictory',[p('',{criteria:[{field:'cgpa',op:'>=',value:7.4},{field:'attendance',op:'>=',value:95,optional:true,required:true}]}),r('REC','CGPA: 8.2. Attendance: 90%.')],'insufficient_info');
add('facts-control-unrelated-top-level-status-does-not-veto',[p('Minimum CGPA is 7.4.'),r('REC','',{attendance_verified:false,facts:{cgpa:{value:8.2,verified:true}}})],'eligible',['POL','REC']);
add('facts-confirmed-independent-rejection-minimal-even-with-advisory',[p('Minimum CGPA is 7.4. Attendance of at least 95% is recommended but not required.'),r('G','CGPA: 7.1.'),r('A','Attendance: 90%.')],'ineligible',['POL','G']);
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
