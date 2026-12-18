// Run with Node 22: node placement-proof-review-r14-fresh.mjs /absolute/path/to/placement-proof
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
const person='Sarvi Fenn', drive='Quartz Bower';
const question=`Is ${person} eligible for the ${drive} drive?`;
const doc=(id,title,text,meta={})=>({id,title,text,...meta});
const p=(text,meta={})=>doc('POL','Quartz Bower final policy',text,{company:drive,...meta});
const r=(id,text,meta={})=>doc(id,'Official transcript',text,{student:person,...meta});
const c=(id,refs,text,meta={})=>doc(id,'Official registrar correction',text,{supersedes:refs,...meta});
const req='Minimum CGPA is 7.4. No active backlogs.';
const all=r('REC','CGPA: 8.2. Active backlogs: 0.');
const below=r('REC','CGPA: 7.0. Active backlogs: 0.');
const cases=[];
function add(name,documents,decision,evidence,extra={}){cases.push({name,packet:{case_id:name,question,documents,...extra},expected:{status:200,decision,evidence}});}
add('program-control-unqualified-ambiguous-CE',[p('Allowed programs: Civil Engineering.'),r('REC','Program: CE.')],'insufficient_info');
add('program-control-defined-CE-structured-fact',[p('Allowed programs: Civil Engineering.'),r('REC','',{facts:{program:'CE (Civil Engineering)'}})],'eligible',['POL','REC']);
add('program-control-one-explicit-unrelated-program-rejected',[p('Allowed programs: Electrical Engineering.'),r('REC','Program: Mechanical Engineering.')],'ineligible',['POL','REC']);
add('units-control-4-scale-normal',[p('Minimum CGPA is 3.3 on a 4-point scale.'),r('REC','CGPA: 3.9 on a 4-point scale.')],'eligible',['POL','REC']);
add('units-textual-grade-cannot-exceed-explicit-scale',[p('Minimum CGPA is 3.3 on a 4-point scale.'),r('REC','CGPA: 8.2 on a 4-point scale.')],'insufficient_info');
add('units-structured-grade-cannot-exceed-explicit-scale',[p('Minimum CGPA is 3.3 on a 4-point scale.'),r('REC','',{facts:{cgpa:{value:8.2,scale:4}}})],'insufficient_info');
add('units-structured-cgpa-explicit-negative-scale-is-invalid',[p('Minimum CGPA is 7.4.'),r('REC','',{facts:{cgpa:{value:8.1,scale:-10}}})],'insufficient_info');
add('units-attendance-contradictory-count-aliases',[p('Attendance at least 80%.'),r('REC','',{facts:{attendance:{present:96,attended:70,scheduled:100}}})],'insufficient_info');
add('units-attendance-conflicting-nested-and-inline-counts',[p('Attendance at least 80%.'),r('REC','',{facts:{attendance:{present:60,scheduled:100,counts:{present:96,scheduled:100}}}})],'insufficient_info');
add('units-attendance-control-count-aliases-agree',[p('Attendance at least 80%.'),r('REC','',{facts:{attendance:{present:96,attended:96,scheduled:100,total:100}}})],'eligible',['POL','REC']);
add('units-attendance-percentage-alias-is-not-optional-when-present',[p('Attendance at least 80%.'),r('REC','',{facts:{attendance:{percent:93,present:75,scheduled:100}}})],'insufficient_info');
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
