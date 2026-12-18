// Run with Node 22: node placement-proof-review-r21-fresh.mjs /absolute/path/to/placement-proof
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
const person='Velari Fonn', drive='Granite Shoal';
const question=`Is ${person} eligible for the ${drive} drive?`;
const doc=(id,title,text,meta={})=>({id,title,text,...meta});
const p=(text,meta={})=>doc('POL','Granite Shoal final policy',text,{company:drive,...meta});
const r=(id,text,meta={})=>doc(id,'Official transcript',text,{student:person,...meta});
const c=(id,refs,text,meta={})=>doc(id,'Official registrar correction',text,{supersedes:refs,...meta});
const req='Minimum CGPA is 7.4. No active backlogs.';
const all=r('REC','CGPA: 8.2. Active backlogs: 0.');
const below=r('REC','CGPA: 7.0. Active backlogs: 0.');
const cases=[];
function add(name,documents,decision,evidence,extra={}){cases.push({name,packet:{case_id:name,question,documents,...extra},expected:{status:200,decision,evidence}});}
add('waiver-drive-wide-does-not-block',[p('Minimum CGPA is 7.4. The 95% attendance requirement has been suspended across the board.'),r('REC','CGPA: 8.2. Attendance: 90%.')],'eligible',['POL','REC']);
add('waiver-only-other-intake-not-assumed',[p('Minimum CGPA is 7.4. The attendance threshold of 95% was waived for last year’s drive.'),r('REC','CGPA: 8.2. Attendance: 90%.')],'insufficient_info');
add('waiver-unresolved-individual-exemption-is-not-global',[p('Minimum CGPA is 7.4. The 95% attendance requirement is waived for applicants with official medical exemptions.'),r('REC','CGPA: 8.2. Attendance: 90%.')],'insufficient_info');
add('waiver-ambiguous-attendance-not-needed-to-prove-cgpa-disqualifier',[p('Minimum CGPA is 7.4. The 95% attendance requirement is waived for applicants with official medical exemptions.'),r('REC','CGPA: 7.1. Attendance: 90%.')],'ineligible',['POL','REC']);
add('waiver-dropped-current-universal-criterion',[p('Minimum CGPA is 7.4. The 95% attendance threshold has been eliminated for this intake.'),r('REC','CGPA: 8.2. Attendance: 90%.')],'eligible',['POL','REC']);
add('policy-alternate-branch-and-necessary-backlogs',[p('Either CGPA at least 7.4 or attendance at least 90%. No active backlogs.'),r('A','CGPA: 7.0.'),r('B','Attendance: 95%. Active backlogs: 0.')],'eligible',['POL','B']);
add('evidence-control-wide-authority-conflict',[p(req),r('A','CGPA: 8.1. Active backlogs: 0.'),r('B','CGPA: 7.1.')],'insufficient_info',['POL','A','B']);
add('evidence-authoritative-partial-correction-and-inherited-criterion',[p(req),r('REC','CGPA: 8.2. Active backlogs: 2.'),c('FIX','REC','Officially corrected active backlogs: 0.')],'eligible',['POL','REC','FIX']);
add('evidence-final-policy-and-newly-verified-structured-values',[p(req),doc('OLD','Granite Shoal draft policy','Minimum CGPA 8.9.',{company:drive}),r('REC','',{facts:{cgpa:{value:8.2,verified:true},backlogs:{value:0,period:'this term'}}})],'eligible',['POL','REC']);
add('threshold-between-near-boundaries-outside',[p('Attendance must be between 85% and 95%.'),r('REC','Attendance: 95.1%.')],'ineligible',['POL','REC']);
add('scope-cross-target-id-no-proof-even-with-same-name',[p(req),r('REC','CGPA: 8.2. Active backlogs: 0.',{student_id:'GS-201'})],'insufficient_info',undefined,{student_id:'GS-101'});
add('source-control-chat-does-not-override-official-disqualifier',[p(req),r('G','CGPA: 7.0.'),doc('CHAT','Unofficial candidate message','CGPA: 9.9 and no active backlogs.',{student:person})],'ineligible',['POL','G']);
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
