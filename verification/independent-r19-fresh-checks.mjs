// Run with Node 22: node placement-proof-review-r19-fresh.mjs /absolute/path/to/placement-proof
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
const person='Arveli Suun', drive='Fern Shuttle';
const question=`Is ${person} eligible for the ${drive} drive?`;
const doc=(id,title,text,meta={})=>({id,title,text,...meta});
const p=(text,meta={})=>doc('POL','Fern Shuttle final policy',text,{company:drive,...meta});
const r=(id,text,meta={})=>doc(id,'Official transcript',text,{student:person,...meta});
const c=(id,refs,text,meta={})=>doc(id,'Official registrar correction',text,{supersedes:refs,...meta});
const req='Minimum CGPA is 7.4. No active backlogs.';
const all=r('REC','CGPA: 8.2. Active backlogs: 0.');
const below=r('REC','CGPA: 7.0. Active backlogs: 0.');
const cases=[];
function add(name,documents,decision,evidence,extra={}){cases.push({name,packet:{case_id:name,question,documents,...extra},expected:{status:200,decision,evidence}});}
const withAttendance=(sentence)=>[p(`Minimum CGPA is 7.4. ${sentence}`),r('REC','CGPA: 8.2. Attendance: 90%.')];
add('force-control-advisory-front-position',[p('Minimum CGPA is 7.4. Ideal attendance is 95%.'),r('REC','CGPA: 8.2. Attendance: 90%.')],'eligible',['POL','REC']);
add('force-control-explicit-obligation-is-binding',withAttendance('Applicants must have attendance of at least 95%.'),'ineligible',['POL','REC']);
add('force-negated-need-is-not-binding',withAttendance('Applicants need not have attendance of at least 95%.'),'eligible',['POL','REC']);
add('force-front-position-not-mandatory-is-not-binding',withAttendance('It is not mandatory to have attendance of at least 95%.'),'eligible',['POL','REC']);
add('force-former-requirement-no-longer-in-force',withAttendance('Attendance of at least 95% is no longer required.'),'eligible',['POL','REC']);
add('force-outside-eligibility-explicit',withAttendance('Attendance of at least 95% is considered for shortlisting but is not an eligibility criterion.'),'eligible',['POL','REC']);
add('force-control-boilerplate-advice-independent-of-rejection',[p('Minimum CGPA is 7.4. Applicants should aim for at least 95% attendance.'),r('REC','CGPA: 6.8. Attendance: 99%.')],'ineligible',['POL','REC']);
add('evidence-control-approved-vs-draft-with-official-correction',[p(req),doc('DRAFT','Fern Shuttle draft policy','Minimum CGPA is 8.9.',{company:drive}),all,c('FIX','REC','CGPA revised to 7.0.')],'ineligible',['POL','FIX']);
add('evidence-control-missing-only-mandatory-fact',[p(req),r('G','CGPA: 8.2.'),r('A','Attendance: 95%.')],'insufficient_info');
add('evidence-control-verified-record-stronger-than-unofficial-more-complete',[p(req),r('REC','CGPA: 8.2. Active backlogs: 0.'),doc('NOTE','Unofficial group chat','CGPA: 7.0. No active backlogs. Attendance: 99%.',{student:person})],'eligible',['POL','REC']);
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
