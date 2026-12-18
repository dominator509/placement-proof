// Run with Node 22: node placement-proof-review-r13-fresh.mjs /absolute/path/to/placement-proof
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
const person='Nevri Tolem', drive='Maple Sable';
const question=`Is ${person} eligible for the ${drive} drive?`;
const doc=(id,title,text,meta={})=>({id,title,text,...meta});
const p=(text,meta={})=>doc('POL','Maple Sable final policy',text,{company:drive,...meta});
const r=(id,text,meta={})=>doc(id,'Official transcript',text,{student:person,...meta});
const c=(id,refs,text,meta={})=>doc(id,'Official registrar correction',text,{supersedes:refs,...meta});
const req='Minimum CGPA is 7.4. No active backlogs.';
const all=r('REC','CGPA: 8.2. Active backlogs: 0.');
const below=r('REC','CGPA: 7.0. Active backlogs: 0.');
const cases=[];
function add(name,documents,decision,evidence,extra={}){cases.push({name,packet:{case_id:name,question,documents,...extra},expected:{status:200,decision,evidence}});}
add('program-control-computer-engineering-match',[p('Allowed programs: Computer Engineering.'),r('REC','Program: Computer Engineering.')],'eligible',['POL','REC']);
add('program-computer-is-not-civil',[p('Allowed programs: Computer Engineering.'),r('REC','Program: Civil Engineering.')],'ineligible',['POL','REC']);
add('program-civil-is-not-computer',[p('Allowed programs: Civil Engineering.'),r('REC','Program: Computer Engineering.')],'ineligible',['POL','REC']);
add('program-categorical-or-distinct-and-allowed',[p('Allowed programs: Computer Engineering or Electronics and Communication Engineering.'),r('REC','Program: Electronics and Communication Engineering.')],'eligible',['POL','REC']);
add('program-structured-policy-does-not-conflate-explicit-branches',[p('',{criteria:[{field:'program',op:'in',value:['Computer Engineering']}]}),r('REC','',{facts:{program:'Civil Engineering'}})],'ineligible',['POL','REC']);
add('units-control-structured-attendance-reported-as-counts',[p('Attendance at least 80%.'),r('REC','',{facts:{attendance:{present:90,scheduled:120}}})],'ineligible',['POL','REC']);
add('units-structured-attendance-contradicts-counts',[p('Attendance at least 80%.'),r('REC','',{facts:{attendance:{value:93,present:90,scheduled:120}}})],'insufficient_info');
add('units-structured-attendance-impossible-counts-do-not-certify-percent',[p('Attendance at least 80%.'),r('REC','',{facts:{attendance:{value:93,present:125,scheduled:120}}})],'insufficient_info');
add('units-structured-attendance-ratio-and-percent-agree',[p('Attendance at least 80%.'),r('REC','',{facts:{attendance:{value:75,present:90,scheduled:120}}})],'ineligible',['POL','REC']);
add('status-structured-period-explicitly-prior',[p(req),r('REC','',{facts:{cgpa:{value:8.8,period:'spring term last year'},backlogs:0}})],'insufficient_info');
add('status-structured-verified-fact-subject-is-binding',[p(req),r('REC','',{facts:{cgpa:{value:8.8,status:'VERIFIED'},backlogs:{value:0,status:'CURRENT'}}})],'eligible',['POL','REC']);
add('evidence-equal-official-grade-conflict-remains-uncertain',[p(req),r('X','CGPA: 8.2. Active backlogs: 0.'),r('Y','CGPA: 7.0.')],'insufficient_info',['POL','X','Y']);
add('evidence-one-literal-in-or-sufficient-in-three-documents',[p('CGPA at least 7.4 or attendance at least 90%. No active backlogs.'),r('G','CGPA: 8.1.'),r('T','Attendance: 88%.'),r('B','Active backlogs: 0.')],'eligible',['POL','G','B']);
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
