// Run with Node 22: node placement-proof-review-r7-fresh.mjs /absolute/path/to/placement-proof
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
const person='Elvori Nemm', drive='Silver Reed';
const question=`Is ${person} eligible for the ${drive} drive?`;
const doc=(id,title,text,meta={})=>({id,title,text,...meta});
const p=(text,meta={})=>doc('POL','Silver Reed final policy',text,{company:drive,...meta});
const r=(id,text,meta={})=>doc(id,'Official transcript',text,{student:person,...meta});
const c=(id,refs,text,meta={})=>doc(id,'Official registrar correction',text,{supersedes:refs,...meta});
const req='Minimum CGPA is 7.4. No active backlogs.';
const all=r('REC','CGPA: 8.2. Active backlogs: 0.');
const below=r('REC','CGPA: 7.0. Active backlogs: 0.');
const cases=[];
function add(name,documents,decision,evidence,extra={}){cases.push({name,packet:{case_id:name,question,documents,...extra},expected:{status:200,decision,evidence}});}
const mixed='CGPA must be at least 7.4, and applicants with more than one active backlog are ineligible.';
add('polarity-control-separate-mandatory-and-negative-sentences',[p('CGPA must be at least 7.4. Applicants with more than one active backlog are ineligible.'),below],'ineligible',['POL','REC']);
add('polarity-mandatory-and-negative-same-sentence-fails-minimum',[p(mixed),below],'ineligible',['POL','REC']);
add('polarity-mandatory-and-negative-same-sentence-passes-both',[p(mixed),all],'eligible',['POL','REC']);
add('polarity-mandatory-and-negative-same-sentence-violates-negative',[p(mixed),r('REC','CGPA: 8.1. Active backlogs: 2.')],'ineligible',['POL','REC']);
add('polarity-negative-first-and-positive-second',[p('Applicants with more than one active backlog are ineligible, and CGPA must be at least 7.4.'),r('REC','CGPA: 8.1. Active backlogs: 2.')],'ineligible',['POL','REC']);
add('polarity-disqualifier-of-conjunction-vs-two-requirements',[p('Applicants with CGPA below 7.4 and more than one active backlog will be rejected.'),r('REC','CGPA: 7.0. Active backlogs: 0.')],'eligible',['POL','REC']);
const nested='If graduation year is 2029, then if attendance is below 90%, then CGPA must be at least 8.0.';
add('implication-nested-applies-when-both-triggers-true',[p(nested),r('REC','Graduation year: 2029. Attendance: 84%. CGPA: 7.4.')],'ineligible',['POL','REC']);
add('implication-nested-outer-guard-inactive',[p(nested),r('REC','Graduation year: 2028. Attendance: 84%. CGPA: 7.4.')],'eligible',['POL','REC']);
add('implication-unless-exception-is-not-an-unconditional-disqualifier',[p('No active backlogs unless CGPA is at least 9.0.'),r('REC','CGPA: 9.2. Active backlogs: 1.')],'eligible',['POL','REC']);
add('implication-applicants-with-disposition-if-trigger',[p('Applicants are ineligible if their CGPA is below 7.4.'),r('REC','CGPA: 7.0.')],'ineligible',['POL','REC']);
add('status-control-label-at-start-of-separate-line',[p('Minimum CGPA is 7.4.'),doc('OLD','Silver Reed final policy','Archived circular\nPolicy status: withdrawn. Minimum CGPA is 8.6.',{company:drive}),all],'eligible',['POL','REC']);
add('status-label-mid-paragraph-after-sentence',[p('Minimum CGPA is 7.4.'),doc('OLD','Silver Reed final policy','Archived circular. Policy status: withdrawn. Minimum CGPA is 8.6.',{company:drive}),all],'eligible',['POL','REC']);
add('status-quoted-history-does-not-retire-final',[p('Current official status: active. Minimum CGPA is 7.4.\nHistorical copy begins below.\nStatus: withdrawn\nHistorical copy ends.'),all],'eligible',['POL','REC']);
add('status-withdrawn-annotation-ordered-after-criterion',[p('Minimum CGPA is 7.4.'),doc('OLD','Silver Reed final policy','Minimum CGPA is 8.6. The office has withdrawn this policy.',{company:drive}),all],'eligible',['POL','REC']);
add('identity-control-marked-other-section',[p(req),r('REC','CGPA: 8.2.\nStudent: Zorven Pall\nActive backlogs: 0.')],'insufficient_info');
add('identity-markdown-section-heading-other-student',[p(req),r('REC','CGPA: 8.2.\n## Student: Zorven Pall\nActive backlogs: 0.')],'insufficient_info');
add('identity-blank-heading-and-name-next-line-other-student',[p(req),r('REC','CGPA: 8.2.\nApplicant Name\nZorven Pall\nActive backlogs: 0.')],'insufficient_info');
add('identity-bracketed-other-id-with-name',[p(req),r('REC','CGPA: 8.2.\n[Student ID SR-01B]\nStudent: Elvori Nemm\nActive backlogs: 0.',{student_id:'SR-01'})],'insufficient_info',undefined,{student_id:'SR-01'});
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
