import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import {once} from 'node:events';
import {makeServer} from '../server.mjs';
const p=JSON.parse(fs.readFileSync(new URL('../public/examples.json',import.meta.url)))[0];
test('local HTTP contract, safety, static route',async t=>{const server=makeServer().listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(r=>server.close(r)));const u=`http://127.0.0.1:${server.address().port}`;const api=u+'/api/context-war';
  let r=await fetch(api,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(p)});assert.equal(r.status,200);assert.deepEqual(await r.json(),{decision:'eligible',evidence:['D1','D3','D5']});
  assert.equal((await fetch(api,{method:'DELETE'})).status,405);assert.equal((await fetch(api,{method:'POST',body:'{'})).status,400);assert.equal((await fetch(api,{method:'POST',body:'{}'})).status,400);assert.equal((await fetch(api,{method:'POST',body:JSON.stringify({...p,extra:'a'.repeat(270000)})})).status,413);
  r=await fetch(u+'/');assert.equal(r.status,200);assert.match(await r.text(),/Placement Proof/);assert.equal((await fetch(u+'/private')).status,404);
});
test('duplicate packet IDs, including aliases, retain the first record without altering response shape',async t=>{
 const server=makeServer().listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(r=>server.close(r)));
 const url=`http://127.0.0.1:${server.address().port}`;
 const request=async documents=>{
  const res=await fetch(url+'/api/context-war',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...p,documents})});
  assert.equal(res.status,200);return res.json();
 };
 const duplicate={documentId:'D3',title:'Official Asha grade report',text:'Asha has a 4.0 CGPA.'};
 assert.deepEqual(await request([...p.documents,duplicate]),{decision:'eligible',evidence:['D1','D3','D5']});
 assert.deepEqual(await request([duplicate,...p.documents]),{decision:'ineligible',evidence:['D3','D1']});
 assert.equal((await fetch(url+'/packet-documents.js')).status,200);
});
test('an unnamed drive abstains with the relevant policy IDs while named drives stay separate',async t=>{
 const server=makeServer().listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(r=>server.close(r)));
 const payload=JSON.parse(fs.readFileSync(new URL('../verification/ambiguous-drive-packet.json',import.meta.url)));
 async function post(input,decision,evidence){
  const r=await fetch(`http://127.0.0.1:${server.address().port}/api/context-war`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(input)});
  assert.equal(r.status,200);assert.deepEqual(await r.json(),{decision,evidence});
 }
 await post(payload,'insufficient_info',['PA','PB']);
 await post({...payload,question:'Is Asha eligible for the Willow Bay drive?'},'eligible',['PA','REC']);
 await post({...payload,question:'Is Asha eligible for the Rook Grove drive?'},'ineligible',['PB','REC']);
 const [a,b,r]=payload.documents;
 const withoutId={...b};delete withoutId.drive_id;
 await post({...payload,documents:[a,withoutId,r]},'insufficient_info',['PA','PB']);
 await post({...payload,documents:[a,{...b,company:'Willow Bay',title:'Willow Bay final policy'},r],question:'Is Asha eligible for the Willow Bay drive?'},'insufficient_info',['PA','PB']);
 await post({...payload,documents:[a,b,r,{id:'FIX',title:'Official Willow Bay policy correction',company:'Willow Bay',drive_id:'W-01',supersedes:'PB',text:'Minimum CGPA 6.0.'}]},'insufficient_info',['PA','PB']);
});
test('an explicit record heading cannot leak another student’s fact or correction',async t=>{
 const server=makeServer().listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(r=>server.close(r)));
 const p=JSON.parse(fs.readFileSync(new URL('../verification/student-heading-packet.json',import.meta.url)));
 async function post(documents,decision,evidence){
  const r=await fetch(`http://127.0.0.1:${server.address().port}/api/context-war`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...p,documents})});
  assert.equal(r.status,200);assert.deepEqual(await r.json(),{decision,evidence});
 }
 const [policy,record]=p.documents;
 await post([policy,record],'insufficient_info',['POL']);
 await post([policy,{...record,title:'Official transcript for Alice'}],'insufficient_info',['POL']);
 await post([policy,{...record,facts:{cgpa:{value:9.1,verified:true}}}],'insufficient_info',['POL']);
 await post([policy,{...record,text:'Transcript for Alice\nCGPA: 9.1.'}],'eligible',['POL','T']);
 await post([policy,{...record,text:'Transcript for Alice\nTranscript for Bob\nCGPA: 9.1.'}],'insufficient_info',['POL']);
 const predecessor={...record,text:'CGPA: 6.1.'};
 const correction={id:'FIX',title:'Official registrar correction',student_name:'Alice',supersedes:'T',text:'Transcript for Bob\nCGPA: 9.1.'};
 await post([policy,predecessor,correction],'ineligible',['POL','T']);
 await post([policy,predecessor,{...correction,text:'Transcript for Alice\nCGPA: 9.1.'}],'eligible',['POL','FIX']);
});
test('common record heading grammar and stable student IDs cannot leak another person’s grades',async t=>{
 const server=makeServer().listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(r=>server.close(r)));
 const p=JSON.parse(fs.readFileSync(new URL('../verification/student-heading-packet.json',import.meta.url)));
 const [policy,record]=p.documents;
 const negatives=['Academic transcript for Bob','Transcript: Bob','Transcript for Bob (ID B17)','Transcript for Bob (ID: B17)','Transcript for Alice [ID: B17]','Student transcript — Bob','Transcript for [name unclear]','Transcript for Alice or Bob','Transcript for Bob (ID B17]'];
 const positives=['Academic transcript for Alice','Transcript: Alice','Transcript for Alice (ID A19)','Transcript for Alice [ID: A19]','Verified university transcript — Alice','Transcript: CGPA: 8.1.'];
 async function check(heading,decision,evidence){
  const documents=[policy,{...record,title:'Official academic transcript',student_id:'A19',text:`${heading}\nCGPA: 8.1.\nCopy requested by Bob.`}];
  const res=await fetch(`http://127.0.0.1:${server.address().port}/api/context-war`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...p,student_id:'A19',documents})});
  assert.equal(res.status,200);assert.deepEqual(await res.json(),{decision,evidence},heading);
 }
 for(const heading of negatives)await check(heading,'insufficient_info',['POL']);
 for(const heading of positives)await check(heading,'eligible',['POL','T']);
});
test('a generic cover heading does not bind structured facts; an exact surname-comma heading does',async t=>{
 const server=makeServer().listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(r=>server.close(r)));
 const p=JSON.parse(fs.readFileSync(new URL('../verification/student-heading-packet.json',import.meta.url)));
 const [policy,record]=p.documents;
 async function check(student,text,facts,decision,evidence){
  const documents=[policy,{...record,title:'Official transcript',student_name:student,student_id:'A19',text,facts}];
  const res=await fetch(`http://127.0.0.1:${server.address().port}/api/context-war`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...p,student_name:student,student_id:'A19',question:'Is this student eligible for the Nexa drive?',documents})});
  assert.equal(res.status,200);assert.deepEqual(await res.json(),{decision,evidence},text);
 }
 const structured={cgpa:{value:8.1,verified:true}};
 await check('Alice','Official Transcript\nTranscript for Bob',structured,'insufficient_info',['POL']);
 await check('Alice','Official Transcript\nTranscript for Bob\nCGPA: 8.1.',undefined,'insufficient_info',['POL']);
 await check('Alice','Official Transcript\nTranscript for Alice',structured,'eligible',['POL','T']);
 await check('Alice','Official Transcript:\nStudent: Alice',structured,'eligible',['POL','T']);
 await check('Alice','Official Transcript\nStudent: Bob',structured,'insufficient_info',['POL']);
 await check('Renn, Alice','Transcript for Renn, Alice (ID A19)\nCGPA: 8.1.',undefined,'eligible',['POL','T']);
 await check('Renn, Alice','Transcript for Renn, Bob\nCGPA: 8.1.',undefined,'insufficient_info',['POL']);
});
test('labelled ownership lines gate both structured and text facts, independent of separators',async t=>{
 const server=makeServer().listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(r=>server.close(r)));
 const policy={id:'POL',title:'Nexa final policy',text:'CGPA at least 7.0.'};
 async function verify(heading,mode,decision,evidence=['POL'],ownedId='EV/17'){
  const record={id:'REG',title:'Official transcript',student_name:'Eva',student_id:ownedId,text:`Generated by records office\n${heading}${mode==='text'?'\nCGPA: 8.5.':''}`};
  if(mode!=='text')record.facts={cgpa:{value:8.5,verified:true}};
  const r=await fetch(`http://127.0.0.1:${server.address().port}/api/context-war`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({case_id:'compound-ownership',student_name:'Eva',student_id:ownedId,question:'Is Eva eligible for the Nexa drive?',documents:[policy,record]})});
  assert.equal(r.status,200);assert.deepEqual(await r.json(),{decision,evidence},heading);
 }
 for(const mode of ['structured','text']){
  for(const heading of ['Student Name: Noor | Student ID: N17','Candidate: Noor; Candidate ID: N17','Applicant ID: N17 / Applicant Name: Noor','Name: Noor | Student ID: EV/17','Student: Eva; Student ID: N17','Student: Eva | Candidate Name: Noor | Student ID: EV/17','Student: name withheld / Student ID: EV/17','Transcript for Eva | Student ID: N17'])await verify(heading,mode,'insufficient_info');
  for(const heading of ['Student Name: Eva | Student ID: EV/17','Candidate: Eva; ID: EV/17','Applicant ID: EV/17 / Applicant Name: Eva','Name: Eva | Student ID: EV/17','Transcript for Eva | Student ID: EV/17'])await verify(heading,mode,'eligible',['POL','REG']);
 }
 await verify('Student: Noor | Student ID: N17\nCGPA: 9.1.\nStudent: Eva | Student ID: EV/17\nCGPA: 6.1.','structured','ineligible',['POL','REG']);
});
test('table identity columns and key/value rows gate both text and structured facts',async t=>{
 const server=makeServer().listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(r=>server.close(r)));
 const policy={id:'P',title:'Final Nexa policy',text:'Minimum CGPA 7.0.'};
 async function verify(table,mode,decision,evidence=['P']){
  const record={id:'T',title:'Official transcript',student_name:'Eva',student_id:'EV17',text:`Records office\n${table}${mode==='text'?'\nCGPA: 8.1.':''}`};
  if(mode==='structured')record.facts={cgpa:{value:8.1,verified:true}};
  const r=await fetch(`http://127.0.0.1:${server.address().port}/api/context-war`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({case_id:'tabular-ownership',student_name:'Eva',student_id:'EV17',question:'Is Eva eligible for the Nexa drive?',documents:[policy,record]})});
  assert.equal(r.status,200);assert.deepEqual(await r.json(),{decision,evidence},table);
 }
 const markdown=(name,id)=>`| Student | ID |\n| --- | :--- |\n| ${name} | ${id} |`;
 const keyValue=(name,id)=>`| Field | Value |\n| --- | --- |\n| Student Name | ${name} |\n| Student ID | ${id} |`;
 for(const mode of ['text','structured']){
  for(const table of [markdown('Fern','FE17'),markdown('Eva','FE17'),keyValue('Fern','FE17'),'Student\tID\nFern\tFE17','Student Name,Student ID\nFern,FE17','| Student | ID |\n| --- | --- |',markdown('Eva','')])await verify(table,mode,'insufficient_info');
  for(const table of [markdown('Eva','EV17'),keyValue('Eva','EV17'),'Student\tID\nEva\tEV17','Student Name,Student ID\nEva,EV17'])await verify(table,mode,'eligible',['P','T']);
 }
 await verify('| Student | ID | CGPA |\n| --- | --- | --- |\n| Fern | FE17 | 9.1 |\n| Eva | EV17 | 6.1 |','structured','ineligible',['P','T']);
});
