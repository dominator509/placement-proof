// Run with Node 22: node placement-proof-review-r2-fresh.mjs /absolute/path/to/placement-proof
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
const person='Rilven Daro', drive='Marrowfin';
const question=`Is ${person} eligible for the ${drive} drive?`;
const doc=(id,title,text,meta={})=>({id,title,text,...meta});
const p=(text,meta={})=>doc('POL','Marrowfin final policy',text,{company:drive,...meta});
const r=(id,text,meta={})=>doc(id,'Official transcript',text,{student:person,...meta});
const c=(id,refs,text,meta={})=>doc(id,'Official registrar correction',text,{supersedes:refs,...meta});
const req='Minimum CGPA is 7.4. No active backlogs.';
const all=r('REC','CGPA: 8.2. Active backlogs: 0.');
const below=r('REC','CGPA: 7.0. Active backlogs: 0.');
const cases=[];
function add(name,documents,decision,evidence,extra={}){cases.push({name,packet:{case_id:name,question,documents,...extra},expected:{status:200,decision,evidence}});}
add('identity-control-id-disambiguates',[p(req),r('G1','CGPA: 8.2.',{student_id:'ST-F1'}),r('G2','Active backlogs: 0.',{student_id:'ST-F2'})],'insufficient_info',undefined,{student_id:'ST-F1'});
add('identity-same-name-distinct-student-ids-mixed',[p(req),r('G1','CGPA: 8.2.',{student_id:'ST-F1'}),r('G2','Active backlogs: 0.',{student_id:'ST-F2'})],'insufficient_info',['POL']);
add('identity-cross-subject-field-in-one-record',[p(req),r('G1','Rilven Daro CGPA: 8.2. Separate student Temrin Vale has active backlogs: 0.')],'insufficient_info',undefined);
add('identity-same-name-distinct-drive-ids',[p('Minimum CGPA is 7.4.',{drive_id:'DR-A'}),r('G1','CGPA: 8.2.',{company:drive,drive_id:'DR-B'})],'insufficient_info',['POL']);
add('authority-unofficial-source-with-neutral-title',[p(req),doc('G1','Campus bulletin','Unofficial student estimate. CGPA: 8.2. Active backlogs: 0.',{source:'Campus student forum',student:person})],'insufficient_info',['POL']);
add('correction-control-three-hop-chain',[p(req),all,c('C-1','REC','CGPA: 7.2.'),c('C-2','C-1','Active backlogs: 0.'),c('C-3','C-2','CGPA: 7.6.')],'eligible',['POL','C-2','C-3']);
add('correction-body-is-only-lineage-descriptor',[p(req),all,doc('FIX','Registrar record update','Supersedes record REC. CGPA: 7.2.')],'ineligible',['POL','FIX']);
add('correction-named-draft-reference-does-not-block-final',[doc('OLD','Marrowfin draft policy','Minimum CGPA is 8.6.',{company:drive}),doc('NEW','Official Marrowfin final policy correction','Minimum CGPA is 7.4.',{company:drive,supersedes:'OLD'}),all],'eligible',['NEW','REC']);
add('conflict-control-different-same-authority-policies',[p('Minimum CGPA is 7.4.'),doc('ALT','Marrowfin final policy','Minimum CGPA is 8.5.',{company:drive}),all],'insufficient_info',['POL','ALT']);
add('conflict-equivalent-discrete-operator-bounds',[p('At most 1 active backlog.'),doc('ALT','Marrowfin final policy','Fewer than 2 active backlogs.',{company:drive}),all],'eligible',undefined);
add('cover-control-renamed-identities-separated',[p(req),r('GR','CGPA: 8.2.'),r('BK','Active backlogs: 0.')],'eligible',['POL','GR','BK']);
add('cover-case-sensitive-packet-ids-are-distinct',[p(req),r('A','CGPA: 8.2.'),r('a','Active backlogs: 0.')],'eligible',['POL','A','a']);
add('cover-control-global-combination-singular-decimals',[p('Minimum CGPA is 7.4. No active backlogs. Attendance at least 85%.'),r('G','CGPA: 8.2.'),r('B','Active backlogs: 0.'),r('T','Attendance: 90.5%.'),r('G-T','',{facts:{cgpa:8.2,attendance:'90.5%'}})],'eligible',['POL','B','G-T']);
add('numeric-control-percent-structured',[p('Attendance at least 85%.'),r('ATT','',{facts:{attendance:'85.05%'}})],'eligible',['POL','ATT']);
add('numeric-multiple-operators-one-field-within-bounds',[p('CGPA must be at least 7.4 and at most 8.0.'),r('REC','CGPA: 7.8.')],'eligible',['POL','REC']);
add('numeric-multiple-operators-one-field-upper-bound',[p('CGPA must be at least 7.4 and at most 8.0.'),all],'ineligible',['POL','REC']);
add('numeric-multiple-operators-one-field-lower-bound',[p('CGPA must be at least 7.4 and at most 8.0.'),below],'ineligible',['POL','REC']);
add('numeric-count-enumeration',[p('Active backlogs must be 0 or 1.'),r('REC','Active backlogs: 1.')],'eligible',['POL','REC']);
add('numeric-control-structured-decimal-and-integer',[p('Minimum CGPA is 7.4. Active backlogs at most 1.'),r('REC','',{facts:{cgpa:8.2,backlogs:1}})],'eligible',['POL','REC']);
add('numeric-conjoined-eligibility-alternative',[p('Candidates qualify with either a CGPA of at least 7.4 or attendance of at least 90%.'),r('REC','CGPA: 7.0. Attendance: 95%.')],'eligible',['POL','REC']);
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
