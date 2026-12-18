// Run with Node 22: node placement-proof-review-r8-fresh.mjs /absolute/path/to/placement-proof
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
const person='Isvari Heth', drive='Juniper Wheel';
const question=`Is ${person} eligible for the ${drive} drive?`;
const doc=(id,title,text,meta={})=>({id,title,text,...meta});
const p=(text,meta={})=>doc('POL','Juniper Wheel final policy',text,{company:drive,...meta});
const r=(id,text,meta={})=>doc(id,'Official transcript',text,{student:person,...meta});
const c=(id,refs,text,meta={})=>doc(id,'Official registrar correction',text,{supersedes:refs,...meta});
const req='Minimum CGPA is 7.4. No active backlogs.';
const all=r('REC','CGPA: 8.2. Active backlogs: 0.');
const below=r('REC','CGPA: 7.0. Active backlogs: 0.');
const cases=[];
function add(name,documents,decision,evidence,extra={}){cases.push({name,packet:{case_id:name,question,documents,...extra},expected:{status:200,decision,evidence}});}
add('identity-control-markdown-table',[p(req),r('REC','| Student | CGPA | Active backlogs |\n| --- | --- | --- |\n| Isvari Heth | 8.2 | 0 |\n| Ravel Endor | 7.0 | 2 |')],'eligible',['POL','REC']);
add('identity-underlined-section-heading-is-boundary',[p(req),r('REC','CGPA: 8.2.\nApplicant: Ravel Endor\n-------------------\nActive backlogs: 0.')],'insufficient_info');
add('identity-bracketed-name-heading-is-boundary',[p(req),r('REC','CGPA: 8.2.\n[Applicant: Ravel Endor]\nActive backlogs: 0.')],'insufficient_info');
add('identity-inline-foreign-id-remarks-not-a-target-fact',[p(req),r('REC','CGPA: 8.2.\nSection II (Student JW-101B):\nActive backlogs: 0.',{student_id:'JW-101'})],'insufficient_info',undefined,{student_id:'JW-101'});
add('authority-control-blockquote-history-is-inactive',[p('Current policy. Minimum CGPA is 7.4.\n> Status: withdrawn. Minimum CGPA is 8.6.'),all],'eligible',['POL','REC']);
add('authority-valid-final-title-names-its-obsolete-draft',[doc('NEW','Juniper Wheel final policy replacing prior draft','Minimum CGPA is 7.4.',{company:drive}),all],'eligible',['NEW','REC']);
add('authority-quoted-historical-threshold-is-not-current',[p('Current minimum CGPA is 7.4. Prior policy used a minimum CGPA of 8.6.'),all],'eligible',['POL','REC']);
add('status-revocation-with-effective-language',[p('Minimum CGPA is 7.4.'),doc('OLD','Juniper Wheel final policy','Minimum CGPA is 8.6. Effective immediately, this circular is withdrawn.',{company:drive}),all],'eligible',['POL','REC']);
add('correction-control-target-linked-official-corrigendum',[p(req),all,doc('FIX','Official registrar corrigendum','This amendment corrects transcript REC. Revised CGPA: 7.2.')],'ineligible',['POL','FIX']);
add('correction-fact-first-reference-second-still-controls',[p(req),all,doc('FIX','Official registrar correction','CGPA: 7.2. The source for supersession is record REC, which this notice supersedes.')],'ineligible',['POL','FIX']);
add('logic-positive-then-negative-with-shared-student-subject',[p('Students must have CGPA at least 7.4 and are ineligible with two or more active backlogs.'),below],'ineligible',['POL','REC']);
add('logic-control-waiver-clearly-applicable',[p('No active backlogs unless CGPA is at least 9.0.'),r('REC','CGPA: 9.1. Active backlogs: 2.')],'eligible',['POL','REC']);
add('logic-and-also-disqualified-with-waiver',[p('Minimum CGPA is 7.4 and also candidates with two or more active backlogs are ineligible unless attendance is at least 95%.'),r('REC','CGPA: 7.0. Active backlogs: 2. Attendance: 98%.')],'ineligible',['POL','REC']);
add('logic-ordinary-words-excluded-from-not-a-negative-disposition',[p('The previous high-school grading record is excluded from the calculation. Minimum CGPA is 7.4.'),all],'eligible',['POL','REC']);
add('logic-exclusion-implies-no-eligible-candidate-with-backlogs',[p('Applicants with any active backlogs are ineligible.'),r('REC','Active backlogs: 1.')],'ineligible',['POL','REC']);
add('numeric-preceding-threshold-under-two-actual-count',[p('Active backlog count must stay under two.'),r('REC','Active backlogs: 2.')],'ineligible',['POL','REC']);
add('minproof-control-four-facts-two-combined-records',[p('CGPA at least 7.4. Attendance at least 85%. Graduation year 2029. No active backlogs.'),r('G','CGPA: 8.2.'),r('T','Attendance: 95%.'),r('Y','Graduation year: 2029.'),r('B','Active backlogs: 0.'),r('X','CGPA: 8.2. Graduation year: 2029.'),r('Z','Attendance: 95%. Active backlogs: 0.')],'eligible',['POL','X','Z']);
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
