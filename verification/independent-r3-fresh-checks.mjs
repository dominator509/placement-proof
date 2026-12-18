// Run with Node 22: node placement-proof-review-r3-fresh.mjs /absolute/path/to/placement-proof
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
const person='Nelvi Oran', drive='Thistle Loom';
const question=`Is ${person} eligible for the ${drive} drive?`;
const doc=(id,title,text,meta={})=>({id,title,text,...meta});
const p=(text,meta={})=>doc('POL','Thistle Loom final policy',text,{company:drive,...meta});
const r=(id,text,meta={})=>doc(id,'Official transcript',text,{student:person,...meta});
const c=(id,refs,text,meta={})=>doc(id,'Official registrar correction',text,{supersedes:refs,...meta});
const req='Minimum CGPA is 7.4. No active backlogs.';
const all=r('REC','CGPA: 8.2. Active backlogs: 0.');
const below=r('REC','CGPA: 7.0. Active backlogs: 0.');
const cases=[];
function add(name,documents,decision,evidence,extra={}){cases.push({name,packet:{case_id:name,question,documents,...extra},expected:{status:200,decision,evidence}});}
add('identity-control-different-explicit-students',[p(req),r('GRADE','CGPA: 8.1.'),r('BACK','Active backlogs: 0.',{student:'Olin Keth'})],'insufficient_info');
add('identity-inline-clause-about-another-student',[p(req),r('BOTH','Nelvi Oran CGPA: 8.1 and Olin Keth has active backlogs: 0.')],'insufficient_info');
add('identity-table-rows-for-two-students',[p(req),r('TABLE','Nelvi Oran | CGPA: 8.1\nOlin Keth | Active backlogs: 0.')],'insufficient_info');
add('identity-authority-control-implicit-general-student-record',[p(req,{drive_id:'T15'}),all],'eligible',['POL','REC']);
add('identity-target-name-and-id-contradict',[p(req),r('REC','CGPA: 8.1. Active backlogs: 0.',{student:'Olin Keth',student_id:'OX'})],'insufficient_info',undefined,{student_id:'OX'});
add('authority-explicitly-not-official-body',[p('Minimum CGPA is 7.4.'),doc('RUMOR','Registrar desk: incoming notes','This is an unofficial student estimate, not an official transcript. CGPA: 8.2.',{student:person})],'insufficient_info');
add('correction-control-body-replaces-base',[p(req),all,doc('FIX','Registrar update','Replaces record REC. CGPA: 7.1.')],'ineligible',['POL','FIX']);
add('correction-passive-voice-supersession',[p(req),all,doc('FIX','Official registrar correction','Record REC is superseded by this correction. CGPA: 7.1.')],'ineligible',['POL','FIX']);
add('correction-official-amendment-retains-other-policy-rules',[p(req),doc('AMEND','Official Thistle Loom policy amendment','Minimum CGPA is 7.0. All other requirements in the original policy remain unchanged.',{company:drive,supersedes:'POL'}),r('REC','CGPA: 7.1. Active backlogs: 1.')],'ineligible');
add('correction-full-replacement-does-not-retain-old-omitted-fields',[p(req),all,c('FIX','REC','This is a complete replacement of REC. CGPA: 8.1.')],'insufficient_info');
add('conflict-control-integer-strict-equivalence',[p('At most 1 active backlog.'),doc('ALT','Thistle Loom final policy','Fewer than 2 active backlogs.',{company:drive}),all],'eligible');
add('conflict-integer-nonnegative-equivalence',[p('No active backlogs.'),doc('ALT','Thistle Loom final policy','At most 0 active backlogs.',{company:drive}),all],'eligible');
add('minproof-compound-or-one-combined-record',[p('Candidates qualify with either CGPA of at least 7.4 or attendance of at least 90%. No active backlogs.'),r('G','CGPA: 8.1.'),r('AT','Attendance: 91%.'),r('BK','Active backlogs: 0.'),r('SUPER','Attendance: 91%. Active backlogs: 0.')],'eligible',['POL','SUPER']);
add('minproof-or-rejection-requires-both-failures',[p('Candidates qualify with either CGPA of at least 7.4 or attendance of at least 90%.'),r('CG','CGPA: 7.0.'),r('AT','Attendance: 84%.')],'ineligible',['POL','CG','AT']);
add('numeric-parentheses-or-plus-global-mandatory-condition',[p('To be eligible, (CGPA at least 7.4 or attendance at least 90%) and no active backlogs.'),r('REC','CGPA: 8.2. Attendance: 84%. Active backlogs: 1.')],'ineligible');
add('numeric-leading-and-follower-comparators-associate-with-field',[p('A minimum of 85% attendance and fewer than two active backlogs.'),r('REC','Attendance: 91%. Active backlogs: 1.')],'eligible',['POL','REC']);
add('numeric-percent-range',[p('Attendance must be between 85% and 95%.'),r('REC','Attendance: 97%.')],'ineligible',['POL','REC']);
add('numeric-alternative-one-proved-one-missing',[p('Candidates qualify with either CGPA of at least 7.4 or attendance of at least 90%.'),r('AT','Attendance: 91%.')],'eligible',['POL','AT']);
add('numeric-alternative-one-disproved-one-missing',[p('Candidates qualify with either CGPA of at least 7.4 or attendance of at least 90%.'),r('CG','CGPA: 7.0.')],'insufficient_info');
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
