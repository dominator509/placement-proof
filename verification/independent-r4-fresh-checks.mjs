// Run with Node 22: node placement-proof-review-r4-fresh.mjs /absolute/path/to/placement-proof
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
const person='Vesri Nalen', drive='Copper Kite';
const question=`Is ${person} eligible for the ${drive} drive?`;
const doc=(id,title,text,meta={})=>({id,title,text,...meta});
const p=(text,meta={})=>doc('POL','Copper Kite final policy',text,{company:drive,...meta});
const r=(id,text,meta={})=>doc(id,'Official transcript',text,{student:person,...meta});
const c=(id,refs,text,meta={})=>doc(id,'Official registrar correction',text,{supersedes:refs,...meta});
const req='Minimum CGPA is 7.4. No active backlogs.';
const all=r('REC','CGPA: 8.2. Active backlogs: 0.');
const below=r('REC','CGPA: 7.0. Active backlogs: 0.');
const cases=[];
function add(name,documents,decision,evidence,extra={}){cases.push({name,packet:{case_id:name,question,documents,...extra},expected:{status:200,decision,evidence}});}
add('identity-control-foreign-colon-row',[p(req),r('ROWS','Vesri Nalen: CGPA: 8.1\nTelwyn Dast: Active backlogs: 0.')],'insufficient_info');
add('identity-tabular-export-uses-tabs',[p(req),r('TSV','Vesri Nalen\tCGPA: 8.1\nTelwyn Dast\tActive backlogs: 0.')],'insufficient_info');
add('identity-tabular-export-uses-commas',[p(req),r('CSV','Vesri Nalen, CGPA: 8.1\nTelwyn Dast, Active backlogs: 0.')],'insufficient_info');
add('identity-other-student-heading-plus-continuation',[p(req),r('SHEET','Vesri Nalen CGPA: 8.1.\nStudent: Telwyn Dast\nActive backlogs: 0.')],'insufficient_info');
add('identity-control-explicit-other-drive-and-generic-evidence',[p(req,{drive_id:'COPPER-01'}),r('OTHER','CGPA: 8.5. Active backlogs: 0.',{company:drive,drive_id:'COPPER-02'}),below],'ineligible',['POL','REC']);
add('authority-draft-stated-in-body-of-titled-notice',[doc('OLD','Copper Kite placement notice','Draft only, not approved for use. Minimum CGPA is 8.6.',{company:drive}),p('Minimum CGPA is 7.4.'),all],'eligible',['POL','REC']);
add('authority-no-final-when-only-notice-is-explicit-draft',[doc('OLD','Copper Kite placement notice','Draft only, not approved for use. Minimum CGPA is 8.6.',{company:drive}),all],'insufficient_info');
add('correction-control-passive-registered-reference',[p(req),all,doc('AM','Official registrar correction','Record REC has been amended by this notice. CGPA: 7.2.')],'ineligible',['POL','AM']);
add('correction-new-self-reference-phrasing',[p(req),all,doc('AM','Official registrar correction','This document supersedes record REC. CGPA: 7.2.')],'ineligible',['POL','AM']);
add('correction-quoted-dotted-document-id',[p(req),r('GR.2','CGPA: 8.2. Active backlogs: 0.'),doc('FIX','Official registrar correction','Supersedes record "GR.2". CGPA: 7.2.')],'ineligible',['POL','FIX']);
add('correction-complete-replacement-phrasing',[p(req),all,c('NEW','REC','The earlier transcript is void. Use this version instead. CGPA: 8.2.')],'insufficient_info');
add('correction-two-step-partial-provenance-chain',[p(req),doc('AM1','Official Copper Kite policy amendment','Minimum CGPA is 7.1. All other requirements remain unchanged.',{company:drive,supersedes:'POL'}),doc('AM2','Official Copper Kite policy amendment','Minimum CGPA is 7.2. All other requirements remain unchanged.',{company:drive,supersedes:'AM1'}),r('REC','CGPA: 7.3. Active backlogs: 1.')],'ineligible',['POL','AM1','AM2','REC']);
add('logic-control-nested-alternatives-and-global-backlog',[p('For eligibility: ((CGPA at least 7.4 and attendance at least 90%) or graduation year 2029) and no active backlogs.'),r('REC','CGPA: 8.1. Attendance: 95%. Graduation year: 2028. Active backlogs: 1.')],'ineligible',['POL','REC']);
add('logic-control-nested-eligible-via-second-branch',[p('For eligibility: ((CGPA at least 7.4 and attendance at least 90%) or graduation year 2029) and no active backlogs.'),r('REC','CGPA: 7.1. Attendance: 84%. Graduation year: 2029. Active backlogs: 0.')],'eligible',['POL','REC']);
add('logic-either-or-includes-enumerated-backlog-branch',[p('Candidates qualify with either a CGPA of at least 7.4 or (active backlogs must be 0 or 1 and attendance is at least 90%).'),r('REC','CGPA: 7.0. Active backlogs: 1. Attendance: 95%.')],'eligible',['POL','REC']);
add('numeric-control-count-inequality-words',[p('Active backlogs must be no greater than two.'),r('REC','Active backlogs: 2.')],'eligible',['POL','REC']);
add('numeric-count-no-greater-than-must-reject-three',[p('Active backlogs must be no greater than two.'),r('REC','Active backlogs: 3.')],'ineligible',['POL','REC']);
add('numeric-spelled-out-units-percent-range',[p('Attendance must be between 85 percent and 95 percent.'),r('REC','Attendance: 97%.')],'ineligible',['POL','REC']);
add('numeric-bare-percent-to-range',[p('Attendance must be 85% to 95% inclusive.'),r('REC','Attendance: 97%.')],'ineligible',['POL','REC']);
add('numeric-count-fractional-comparator-is-valid-bound',[p('Active backlogs must be fewer than 1.5.'),r('REC','Active backlogs: 1.')],'eligible',['POL','REC']);
add('minproof-control-equal-rank-duplicate-disqualifier',[p(req),r('ALPHA','CGPA: 7.1.'),r('ZETA','CGPA: 7.1.'),r('OTHER','Active backlogs: 0.')],'ineligible',['POL','ALPHA']);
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
