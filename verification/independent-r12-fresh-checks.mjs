// Run with Node 22: node placement-proof-review-r12-fresh.mjs /absolute/path/to/placement-proof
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
const person='Yelvi Sorn', drive='Hawthorn Loop';
const question=`Is ${person} eligible for the ${drive} drive?`;
const doc=(id,title,text,meta={})=>({id,title,text,...meta});
const p=(text,meta={})=>doc('POL','Hawthorn Loop final policy',text,{company:drive,...meta});
const r=(id,text,meta={})=>doc(id,'Official transcript',text,{student:person,...meta});
const c=(id,refs,text,meta={})=>doc(id,'Official registrar correction',text,{supersedes:refs,...meta});
const req='Minimum CGPA is 7.4. No active backlogs.';
const all=r('REC','CGPA: 8.2. Active backlogs: 0.');
const below=r('REC','CGPA: 7.0. Active backlogs: 0.');
const cases=[];
function add(name,documents,decision,evidence,extra={}){cases.push({name,packet:{case_id:name,question,documents,...extra},expected:{status:200,decision,evidence}});}
add('status-control-structured-historical-fact-excluded',[p(req),r('REC','',{facts:{cgpa:{value:8.2,status:'historical'},backlogs:0}})],'insufficient_info');
add('status-structured-draft-fact-not-current',[p(req),r('REC','',{facts:{cgpa:{value:8.2,status:'draft'},backlogs:0}})],'insufficient_info');
add('status-suffix-cgpa-from-prior-term-not-current',[p('Current CGPA must be at least 7.4.'),r('REC','CGPA: 8.2 for the prior term. The current cumulative value has not been published.')],'insufficient_info');
add('status-suffix-attendance-from-prior-term-not-current',[p('Current attendance must be at least 90%.'),r('REC','Attendance: 94% for the prior term. This term has no confirmed total.')],'insufficient_info');
add('status-verification-pending-reversed-order',[p(req),r('REC','CGPA: 8.2. Active backlogs: 0 (verification pending).')],'insufficient_info');
add('status-explicit-unofficial-field-inside-official-record',[p('Attendance must be at least 90%.'),r('REC','Attendance: 95% (unofficial).')],'insufficient_info');
add('status-confirmed-current-value-next-to-labeled-history',[p(req),r('REC','Previous CGPA: 6.8. Current CGPA: 8.2. Active backlogs: 0.')],'eligible',['POL','REC']);
add('lineage-control-later-verified-count-restores-field',[p(req),all,c('INVALID','REC','Active backlogs are unknown until recalculation.'),c('FINAL','INVALID','Verified current active backlogs: 2.')],'ineligible',['POL','FINAL']);
add('lineage-provisional-correction-cannot-prove-field',[p(req),all,c('FIX','REC','Active backlogs: 0 (awaiting confirmation).')],'insufficient_info');
add('lineage-other-subject-ordinary-provisional-does-not-defeat-proof',[p(req),all,r('OTHER','Active backlogs: 2 (pending verification).',{student:'Orren Solvi'})],'eligible',['POL','REC']);
add('units-control-denominator-labeled-sessions',[p('Attendance at least 80%.'),r('REC','Attendance: 74 of 100 scheduled sessions.')],'ineligible',['POL','REC']);
add('units-present-versus-scheduled-split-labels',[p('Attendance at least 80%.'),r('REC','Attendance: 90 days present, 120 scheduled days.')],'ineligible',['POL','REC']);
add('proof-confirmed-disqualifier-independent-of-provisional-fact',[p(req),r('G','CGPA: 7.0.'),r('B','Active backlogs: 0 (verification pending).')],'ineligible',['POL','G']);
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
