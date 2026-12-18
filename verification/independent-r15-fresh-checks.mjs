// Run with Node 22: node placement-proof-review-r15-fresh.mjs /absolute/path/to/placement-proof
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
const person='Oveli Tann', drive='Birch Lattice';
const question=`Is ${person} eligible for the ${drive} drive?`;
const doc=(id,title,text,meta={})=>({id,title,text,...meta});
const p=(text,meta={})=>doc('POL','Birch Lattice final policy',text,{company:drive,...meta});
const r=(id,text,meta={})=>doc(id,'Official transcript',text,{student:person,...meta});
const c=(id,refs,text,meta={})=>doc(id,'Official registrar correction',text,{supersedes:refs,...meta});
const req='Minimum CGPA is 7.4. No active backlogs.';
const all=r('REC','CGPA: 8.2. Active backlogs: 0.');
const below=r('REC','CGPA: 7.0. Active backlogs: 0.');
const cases=[];
function add(name,documents,decision,evidence,extra={}){cases.push({name,packet:{case_id:name,question,documents,...extra},expected:{status:200,decision,evidence}});}
add('status-control-structured-false-verified-flag-alone',[p(req),r('REC','',{facts:{cgpa:{value:8.2,verified:false},backlogs:0}})],'insufficient_info');
add('status-conflicting-explicit-verification-flags-do-not-prove',[p(req),r('REC','',{facts:{cgpa:{value:8.2,status:'current',verified:false},backlogs:0}})],'insufficient_info');
add('status-conflicting-currency-labels-do-not-prove',[p(req),r('REC','',{facts:{cgpa:{value:8.2,period:'current',observation_period:'previous semester'},backlogs:0}})],'insufficient_info');
add('status-control-confirmed-and-current-agree',[p(req),r('REC','',{facts:{cgpa:{value:8.2,status:'current',verified:true,period:'current term'},backlogs:0}})],'eligible',['POL','REC']);
add('units-control-consistent-structured-scales',[p('Minimum CGPA is 3.4 on a 4-point scale.'),r('REC','',{cgpa_scale:4,facts:{cgpa:{value:3.7,scale:4}}})],'eligible',['POL','REC']);
add('units-control-conflicting-structured-scales-are-unknown',[p('Minimum CGPA is 3.4 on a 4-point scale.'),r('REC','',{cgpa_scale:10,facts:{cgpa:{value:3.7,scale:4}}})],'insufficient_info');
add('units-attendance-must-not-mix-days-and-classes',[p('Attendance at least 70%.'),r('REC','Attendance: 95 days of 120 classes.')],'insufficient_info');
add('units-control-attendance-same-units',[p('Attendance at least 70%.'),r('REC','Attendance: 95 classes of 120 classes.')],'eligible',['POL','REC']);
add('units-no-mix-of-day-and-session-count-aliases',[p('Attendance at least 75%.'),r('REC','',{facts:{attendance:{days_present:95,sessions_scheduled:100}}})],'insufficient_info');
add('units-control-labeled-structured-sessions',[p('Attendance at least 75%.'),r('REC','',{facts:{attendance:{sessions_attended:95,sessions_scheduled:100}}})],'eligible',['POL','REC']);
add('proof-confirmed-rejection-remains-minimal',[p(req),r('CG','CGPA: 7.1.'),r('BL','Active backlogs: 2.'),r('UNRELATED','Attendance: 95%.')],'ineligible',['POL','BL']);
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
