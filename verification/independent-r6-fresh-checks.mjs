// Run with Node 22: node placement-proof-review-r6-fresh.mjs /absolute/path/to/placement-proof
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
const person='Maruvi Seln', drive='Alder Coil';
const question=`Is ${person} eligible for the ${drive} drive?`;
const doc=(id,title,text,meta={})=>({id,title,text,...meta});
const p=(text,meta={})=>doc('POL','Alder Coil final policy',text,{company:drive,...meta});
const r=(id,text,meta={})=>doc(id,'Official transcript',text,{student:person,...meta});
const c=(id,refs,text,meta={})=>doc(id,'Official registrar correction',text,{supersedes:refs,...meta});
const req='Minimum CGPA is 7.4. No active backlogs.';
const all=r('REC','CGPA: 8.2. Active backlogs: 0.');
const below=r('REC','CGPA: 7.0. Active backlogs: 0.');
const cases=[];
function add(name,documents,decision,evidence,extra={}){cases.push({name,packet:{case_id:name,question,documents,...extra},expected:{status:200,decision,evidence}});}
add('identity-control-exact-id-with-labeled-name-and-facts',[p(req),r('REC','Student ID: AL-01\nApplicant name: Maruvi Seln\nCGPA: 8.2. Active backlogs: 0.',{student_id:'AL-01'})],'eligible',['POL','REC'],{student_id:'AL-01'});
add('identity-name-heading-must-not-erase-foreign-id',[p(req),r('REC','CGPA: 8.2.\nStudent ID: AL-01B\nApplicant name: Maruvi Seln\nActive backlogs: 0.',{student_id:'AL-01'})],'insufficient_info',undefined,{student_id:'AL-01'});
add('identity-space-separated-id-boundary',[p(req),r('REC','CGPA: 8.2.\nRoll number AL-01B\nActive backlogs: 0.',{student_id:'AL-01'})],'insufficient_info',undefined,{student_id:'AL-01'});
add('identity-control-foreign-id-row-vs-exact-id',[p(req),r('REC','Student ID, CGPA, active backlogs\nAL-01, 8.2, 0\nAL-01B, 6.9, 2',{student_id:'AL-01'})],'eligible',['POL','REC'],{student_id:'AL-01'});
add('authority-control-status-rescinded',[p('Minimum CGPA is 7.4.'),doc('OLD','Alder Coil final policy','Status: rescinded. Minimum CGPA is 8.6.',{company:drive}),all],'eligible',['POL','REC']);
add('authority-self-superseded-by-current-policy',[p('Minimum CGPA is 7.4.'),doc('OLD','Alder Coil final policy','Superseded by policy POL. Minimum CGPA is 8.6.',{company:drive}),all],'eligible',['POL','REC']);
add('authority-withdrawal-status-after-title-line',[p('Minimum CGPA is 7.4.'),doc('OLD','Alder Coil final policy','Alder Coil final placement circular\nStatus: withdrawn. Minimum CGPA is 8.6.',{company:drive}),all],'eligible',['POL','REC']);
add('correction-control-explicit-old-then-new',[p(req),all,c('FIX','REC','Previous CGPA: 8.2. Revised CGPA: 7.1.')],'ineligible',['POL','FIX']);
add('correction-later-valid-fact-resolves-earlier-invalidated-field',[p(req),all,c('WITHDRAW','REC','Previous CGPA: 8.2, retracted pending recalculation.'),c('FIX','WITHDRAW','Revised CGPA: 7.7.')],'eligible');
add('negative-control-plain-disqualification',[p('Candidates with more than one active backlog are disqualified.'),r('REC','Active backlogs: 2.')],'ineligible',['POL','REC']);
add('negative-control-plain-disqualification-permitted-side',[p('Candidates with more than one active backlog are disqualified.'),r('REC','Active backlogs: 1.')],'eligible',['POL','REC']);
add('negative-will-be-rejected-must-not-invert-requirement',[p('Candidates with CGPA below 7.4 will be rejected.'),r('REC','CGPA: 7.0.')],'ineligible',['POL','REC']);
add('negative-is-not-permitted-must-not-invert-requirement',[p('Students with more than one active backlog are not permitted to participate.'),r('REC','Active backlogs: 2.')],'ineligible',['POL','REC']);
add('implication-control-if-active-antecedent',[p('If attendance is below 90%, then CGPA must be at least 8.0.'),r('REC','CGPA: 7.5. Attendance: 88%.')],'ineligible',['POL','REC']);
add('implication-trailing-when-is-not-unconditional',[p('Graduation year 2029. CGPA must be at least 8.0 when attendance is below 90%.'),r('REC','Graduation year: 2029. CGPA: 7.7. Attendance: 94%.')],'eligible',['POL','REC']);
add('implication-does-not-make-exception-trigger-a-requirement',[p('CGPA at least 7.4. A minimum attendance of 95% applies to students with a CGPA below 8.0.'),r('REC','CGPA: 8.3. Attendance: 91%.')],'eligible',['POL','REC']);
add('minproof-negative-clause-requires-one-independent-disqualifier',[p('No active backlogs. If attendance is below 90%, then CGPA must be at least 8.0.'),r('G','CGPA: 7.8.'),r('T','Attendance: 85%.'),r('B','Active backlogs: 1.')],'ineligible',['POL','B']);
let pass=0, fail=0;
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
  }catch{console.log(`FAIL ${name} expected ${JSON.stringify(expected)} got ${JSON.stringify(actual)}`);fail++;}
 }
 console.log(`${pass} passed, ${fail} failed`);if(fail)process.exitCode=1;
}finally{await new Promise(r=>server.close(r));}
