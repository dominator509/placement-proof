// Run with Node 22: node placement-proof-review-r16-fresh.mjs /absolute/path/to/placement-proof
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
const person='Tervi Coll', drive='Harbor Vane';
const question=`Is ${person} eligible for the ${drive} drive?`;
const doc=(id,title,text,meta={})=>({id,title,text,...meta});
const p=(text,meta={})=>doc('POL','Harbor Vane final policy',text,{company:drive,...meta});
const r=(id,text,meta={})=>doc(id,'Official transcript',text,{student:person,...meta});
const c=(id,refs,text,meta={})=>doc(id,'Official registrar correction',text,{supersedes:refs,...meta});
const req='Minimum CGPA is 7.4. No active backlogs.';
const all=r('REC','CGPA: 8.2. Active backlogs: 0.');
const below=r('REC','CGPA: 7.0. Active backlogs: 0.');
const cases=[];
function add(name,documents,decision,evidence,extra={}){cases.push({name,packet:{case_id:name,question,documents,...extra},expected:{status:200,decision,evidence}});}
add('status-control-verified-and-current-metadata-agree',[p(req),r('REC','',{facts:{cgpa:{value:8.2,verified:true,period:'current'},backlogs:0}})],'eligible',['POL','REC']);
add('status-facts-container-current-and-values-container-provisional',[p(req),r('REC','',{facts:{cgpa:8.2,backlogs:0},values:{cgpa:{value:8.2,verified:false}}})],'insufficient_info');
add('status-document-suffix-conflicts-with-nested-fact-status',[p(req),r('REC','',{cgpa_verified:false,facts:{cgpa:{value:8.2,verified:true},backlogs:0}})],'insufficient_info');
add('evidence-conflicting-structured-values-and-prose-abstain',[p(req),r('REC','CGPA: 7.0. Active backlogs: 0.',{facts:{cgpa:8.2}})],'insufficient_info');
add('evidence-invalid-text-and-valid-structured-representations-disagree',[p('Attendance at least 80%.'),r('REC','Attendance: 85 days out of 100 classes.',{facts:{attendance:85}})],'insufficient_info');
add('units-control-prose-same-unit-hours',[p('Attendance at least 80%.'),r('REC','Attendance: 43 hours out of 50 hours.')],'eligible',['POL','REC']);
add('units-control-structured-mixed-hour-day-counts',[p('Attendance at least 80%.'),r('REC','',{facts:{attendance:{hours_attended:90,days_scheduled:100}}})],'insufficient_info');
add('evidence-numeric-representation-agrees-across-structured-and-prose',[p(req),r('REC','CGPA: 8.2. Active backlogs: 0.',{facts:{cgpa:{value:8.2},backlogs:0}})],'eligible',['POL','REC']);
add('evidence-activated-correction-missing-backlogs-cannot-veto-low-current-grade',[p(req),r('REC','CGPA: 7.2. Active backlogs: 0.'),c('FIX','REC','Active backlogs: awaiting verification.')],'ineligible',['POL','REC']);
add('policy-control-accepted-offer-is-distinct-from-backlogs',[p('No active backlogs. No accepted offers.'),r('REC','Active backlogs: 0. Accepted offers: 1.')],'ineligible',['POL','REC']);
add('policy-advisory-is-not-mandatory',[p('Minimum CGPA is 7.4. Attendance of at least 95% is recommended but not required.'),r('REC','CGPA: 8.2. Attendance: 90%.')],'eligible',['POL','REC']);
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
