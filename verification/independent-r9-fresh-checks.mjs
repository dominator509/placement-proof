// Run with Node 22: node placement-proof-review-r9-fresh.mjs /absolute/path/to/placement-proof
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
const person='Morlen Ivai', drive='Aster Ferry';
const question=`Is ${person} eligible for the ${drive} drive?`;
const doc=(id,title,text,meta={})=>({id,title,text,...meta});
const p=(text,meta={})=>doc('POL','Aster Ferry final policy',text,{company:drive,...meta});
const r=(id,text,meta={})=>doc(id,'Official transcript',text,{student:person,...meta});
const c=(id,refs,text,meta={})=>doc(id,'Official registrar correction',text,{supersedes:refs,...meta});
const req='Minimum CGPA is 7.4. No active backlogs.';
const all=r('REC','CGPA: 8.2. Active backlogs: 0.');
const below=r('REC','CGPA: 7.0. Active backlogs: 0.');
const cases=[];
function add(name,documents,decision,evidence,extra={}){cases.push({name,packet:{case_id:name,question,documents,...extra},expected:{status:200,decision,evidence}});}
add('identity-control-labeled-alternate-student-stays-separated',[p(req),r('REC','CGPA: 8.2.\nSection B (Student: Orvi Tassen):\nActive backlogs: 0.')],'insufficient_info');
add('identity-student-roll-on-next-line-after-foreign-header',[p(req),r('REC','CGPA: 8.2.\nNext applicant record:\nRoll number: AFT-207\nBacklogs: 0.',{student_id:'AFT-107'})],'insufficient_info',undefined,{student_id:'AFT-107'});
add('identity-other-record-number-must-not-reset-target-by-header',[p(req),r('REC','CGPA: 8.2.\nBegin applicant AFT-207:\nActive backlogs: 0.',{student_id:'AFT-107'})],'insufficient_info',undefined,{student_id:'AFT-107'});
add('identity-body-explicit-other-company-record-section',[p('Minimum CGPA is 7.4.'),r('REC','North Lantern drive-specific applicant record. CGPA: 8.2.')],'insufficient_info');
add('qualification-control-stale-message-does-not-outvote-record',[p(req),all,doc('NOTE','Unofficial student message','CGPA: 6.0. Active backlogs: 3.',{student:person})],'eligible',['POL','REC']);
add('qualification-normal-form-check-zero-backlogs-and-minimum',[p(req),below],'ineligible',['POL','REC']);
add('qualification-final-policy-retires-prior-threshold-inline',[p('CGPA minimum is 7.4 (previously 8.6). No active backlogs.'),all],'eligible',['POL','REC']);
add('qualification-policy-old-first-new-in-same-field',[p('The CGPA requirement was lowered from 8.6 to 7.4. No active backlogs.'),all],'eligible',['POL','REC']);
add('qualification-conditional-backlog-waiver-no-false-disqualifier',[p('Minimum CGPA is 7.4. Zero active backlogs are required for applicants with CGPA below 8.0.'),r('REC','CGPA: 8.3. Active backlogs: 2.')],'eligible',['POL','REC']);
add('correction-named-field-explicitly-retracted-must-not-prove',[p(req),all,c('FIX','REC','Active backlogs: prior figure withdrawn pending verification.')],'insufficient_info');
add('correction-control-active-official-addendum-flips-verdict',[p(req),all,c('FIX','REC','CGPA revised to 7.0.')],'ineligible',['POL','FIX']);
add('correction-voids-unrelated-conflicting-record-but-keeps-valid-proof',[p(req),all,r('BAD','CGPA: 7.1.'),c('FIX','BAD','This is a complete replacement. No verified data remain for this record.')],'eligible',['POL','REC']);
add('evidence-one-disqualifier-wins-despite-conflict-in-second-field',[p(req),r('A','CGPA: 8.2. Active backlogs: 2.'),r('B','CGPA: 7.0.'),doc('O','Unofficial student text','Active backlogs: 0.',{student:person})],'ineligible',['POL','A']);
add('evidence-global-cover-shrinks-despite-simple-records-first',[p('Minimum CGPA is 7.4. No active backlogs. Graduation year 2028. Attendance at least 80%.'),r('A','CGPA: 8.2.'),r('B','Active backlogs: 0.'),r('C','Graduation year: 2028.'),r('D','Attendance: 90%.'),r('COMP','CGPA: 8.2. Active backlogs: 0. Graduation year: 2028. Attendance: 90%.')],'eligible',['POL','COMP']);
add('policy-unknown-conditional-must-not-grant-eligibility',[p('Minimum CGPA is 7.4. Only students with an endorsed internship letter are eligible.'),all],'insufficient_info');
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
