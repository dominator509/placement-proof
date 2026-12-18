// Run with Node 22: node placement-proof-review-r5-fresh.mjs /absolute/path/to/placement-proof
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
const person='Tavren Oset', drive='Lark Spindle';
const question=`Is ${person} eligible for the ${drive} drive?`;
const doc=(id,title,text,meta={})=>({id,title,text,...meta});
const p=(text,meta={})=>doc('POL','Lark Spindle final policy',text,{company:drive,...meta});
const r=(id,text,meta={})=>doc(id,'Official transcript',text,{student:person,...meta});
const c=(id,refs,text,meta={})=>doc(id,'Official registrar correction',text,{supersedes:refs,...meta});
const req='Minimum CGPA is 7.4. No active backlogs.';
const all=r('REC','CGPA: 8.2. Active backlogs: 0.');
const below=r('REC','CGPA: 7.0. Active backlogs: 0.');
const cases=[];
function add(name,documents,decision,evidence,extra={}){cases.push({name,packet:{case_id:name,question,documents,...extra},expected:{status:200,decision,evidence}});}
add('identity-control-numbered-and-tabled-records',[p(req),r('R1','Student ID: TV-1 | CGPA: 8.2. Active backlogs: 0.',{student_id:'TV-1'})],'eligible',['POL','R1'],{student_id:'TV-1'});
add('identity-hyphen-delimited-other-student',[p(req),r('R1','Tavren Oset - CGPA: 8.2\nMaelis Korr - Active backlogs: 0.')],'insufficient_info');
add('identity-new-heading-spelling-for-other-student',[p(req),r('R1','Tavren Oset CGPA: 8.2.\nApplicant name: Maelis Korr\nActive backlogs: 0.')],'insufficient_info');
add('identity-unknown-id-named-record-must-not-override-other-id',[p(req),r('R1','CGPA: 8.2.',{student_id:'TV-1'}),r('R2','Active backlogs: 0.',{student_id:'TV-2'}),r('R3','Active backlogs: 0.')],'insufficient_info',undefined,{student_id:'TV-1'});
add('authority-withdrawn-notice-in-body-is-not-controlling',[doc('OLD','Lark Spindle final policy','Withdrawn. Minimum CGPA is 8.6.',{company:drive}),p('Minimum CGPA is 7.4.'),all],'eligible',['POL','REC']);
add('authority-control-irrelevant-unofficial-message',[p(req),all,doc('CHAT','Unofficial group chat','CGPA: 3.1. Active backlogs: 9.',{student:person})],'eligible',['POL','REC']);
add('correction-control-quoted-exact-ref',[p('Minimum CGPA is 7.4.'),r('GR.3','CGPA: 8.2.'),doc('FIX','Official registrar correction','This version replaces record "GR.3". CGPA: 7.2.')],'ineligible',['POL','FIX']);
add('correction-reference-colon-label-before-new-fact',[p(req),all,c('NEW','REC','Correction: CGPA: 7.1.')],'ineligible',['POL','NEW']);
add('correction-explicit-imperative-to-disregard-prior-version',[p(req),all,c('NEW','REC','Disregard the previous record in full; this version is the sole valid transcript. CGPA: 8.1.')],'insufficient_info');
add('correction-previous-value-remains-in-separate-sentence',[p('Minimum CGPA is 7.4.'),all,c('NEW','REC','Old CGPA: 8.2. Correct CGPA: 7.1.')],'ineligible',['POL','NEW']);
add('correction-control-inheriting-unchanged-graduation-year',[p('Minimum CGPA is 7.4. Graduation year 2029.'),doc('AM','Official Lark Spindle policy amendment','CGPA minimum is 7.2. All other requirements remain unchanged.',{company:drive,supersedes:'POL'}),r('REC','CGPA: 7.3. Graduation year: 2028.')],'ineligible',['POL','AM','REC']);
add('conflict-discrete-in-list-equivalent-to-interval',[p('At most one active backlog.'),doc('ALT','Lark Spindle final policy','Active backlogs must be 0 or 1.',{company:drive}),all],'eligible');
add('numeric-or-normalizes-duplicate-alternatives',[p('CGPA at least 7.4.'),doc('ALT','Lark Spindle final policy','CGPA at least 7.4 or CGPA at least 7.4.',{company:drive}),all],'eligible');
add('numeric-exclusion-of-graduation-year-must-reject',[p('Graduation year must not be 2029.'),r('REC','Graduation year: 2029.')],'ineligible',['POL','REC']);
add('numeric-prohibition-of-one-or-more-active-backlogs',[p('Applicants with one or more active backlogs are ineligible.'),r('REC','Active backlogs: 1.')],'ineligible',['POL','REC']);
add('numeric-percent-lossless-leading-and-trailing-units',[p('Attendance must be 80 percent to 95% inclusive.'),r('REC','Attendance: 96%.')],'ineligible',['POL','REC']);
add('numeric-conditional-not-global-threshold',[p('All applicants require CGPA at least 7.4. If attendance is below 90%, CGPA must be at least 8.0.'),r('REC','CGPA: 7.7. Attendance: 94%.')],'eligible',['POL','REC']);
add('numeric-or-brackets-have-same-role-as-parens',[p('To qualify: [CGPA at least 7.4 or attendance at least 90%] and no active backlogs.'),r('REC','CGPA: 8.2. Attendance: 84%. Active backlogs: 1.')],'ineligible',['POL','REC']);
add('minproof-control-multiple-or-witness-disqualifier',[p('At least 85% attendance or graduation year 2029. No active backlogs.'),r('T','Attendance: 84%.'),r('Y','Graduation year: 2028.'),r('B','Active backlogs: 1.')],'ineligible',['POL','B']);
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
