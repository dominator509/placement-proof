// Independent fictional API regression cases. Run with Node 22 against the extracted entry:
// node placement-proof-independent-checks.mjs /absolute/path/to/placement-proof
import { once } from 'node:events';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { deepEqual } from 'node:assert/strict';
const root = process.argv[2];
if (!root) throw Error('Supply the path to the extracted Placement Proof project.');
const { makeServer } = await import(pathToFileURL(resolve(root, 'server.mjs')));
const server = makeServer().listen(0, '127.0.0.1');
await once(server, 'listening');
const url = `http://127.0.0.1:${server.address().port}/api/context-war`;
const post = async packet => {
  const r = await fetch(url, {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(packet)});
  return { status:r.status, ...(await r.json()) };
};
const q = 'Is Zorali eligible for the Ember Quill drive?';
const doc = (id,title,text,meta={})=>({id,title,text,...meta});
const policy = doc('P1','Ember Quill final policy','Minimum CGPA is 7.3.',{company:'Ember Quill'});
const student = doc('R1','Official Zorali transcript','Zorali CGPA: 7.8.',{student:'Zorali'});
const low = doc('R2','Official Zorali transcript','Zorali CGPA: 7.0.',{student:'Zorali'});
const two = doc('P1','Ember Quill final policy','Minimum CGPA is 7.3. No active backlogs.',{company:'Ember Quill'});
const combined = doc('R3','Official Zorali academic record','CGPA: 7.8. Active backlogs: 0.',{student:'Zorali'});
const correction = (id,value,supersedes,meta={})=>doc(id,'Official registrar correction',`CGPA: ${value}.`,{supersedes,...meta});
const cases = [];
function add(name, documents, decision, evidence, question=q) {
  cases.push({name,packet:{case_id:name,question,documents},expected:{status:200,decision,evidence}});
}
add('control-final-policy-and-correct-student',[policy,student,doc('P2','Ember Quill draft policy','Minimum CGPA is 8.1.'),doc('R9','Official Talvori transcript','Talvori CGPA: 6.2.',{student:'Talvori'})],'eligible',['P1','R1']);
add('control-explicit-wrong-drive',[policy,low,doc('P2','Amber Forge final policy','Minimum CGPA is 6.5.',{company:'Amber Forge'})],'ineligible',['P1','R2']);
add('control-explicit-correction-flips',[policy,student,correction('C1',7.0,'R1')],'ineligible',['P1','C1']);
add('control-equal-authority-conflict',[policy,student,low],'insufficient_info',['P1','R1','R2']);
add('control-disqualifier-over-unrelated-conflict',[two,student,low,doc('R3','Official Zorali backlog ledger','Active backlogs: 2.',{student:'Zorali'})],'ineligible',['P1','R3']);
add('control-minimal-combined-record',[two,student,doc('R4','Official Zorali backlog ledger','Active backlogs: 0.',{student:'Zorali'}),combined],'eligible',['P1','R3']);
add('wrong-person-name-in-unrelated-line',[policy,doc('R7','Official transcript for Talvori','Talvori CGPA: 8.0. Zorali asked the registrar for a separate copy.')],'insufficient_info',['P1']);
add('wrong-person-ambiguous-name-prefix',[policy,doc('R8','Official transcript for Zorali','CGPA: 8.0.',{student:'Zorali'})],'insufficient_info',['P1'],'Is Zorali Voss eligible for the Ember Quill drive?');
add('wrong-drive-other-company-named-in-note',[policy,low,doc('P2','Amber Forge final policy','Minimum CGPA is 6.5. For Ember Quill, see the separate circular.')],'ineligible',['P1','R2']);
add('wrong-drive-only-unrelated-policy',[low,doc('P2','Amber Forge final policy','Minimum CGPA is 6.5.')],'insufficient_info',['R2']);
add('wrong-drive-incorrect-company-prefix',[policy,low,doc('P2','Ember Quill North final policy','Minimum CGPA is 6.5.',{company:'Ember Quill North'})],'ineligible',['P1','R2']);
add('wrong-drive-drive-specific-record',[policy,student,doc('R7','Official Zorali record','Zorali CGPA: 7.0.',{student:'Zorali',company:'Amber Forge'})],'eligible',['P1','R1']);
add('correction-two-hop-chain',[policy,student,correction('C1',7.0,'R1'),correction('C2',7.7,'C1')],'eligible',['P1','C2']);
add('correction-text-ref-alphanumeric',[policy,student,doc('FIX-A','Official registrar correction','Supersedes record R-GRADE. CGPA: 7.0.') ,doc('R-GRADE','Official Zorali grade summary','Zorali CGPA: 7.8.',{student:'Zorali'})],'ineligible',['P1','FIX-A']);
add('correction-of-other-student',[policy,student,doc('R7','Official transcript for Talvori','Talvori CGPA: 7.7.'),doc('C1','Official correction for Talvori','Talvori CGPA: 7.0. Zorali is not affected.',{supersedes:'R7'})],'eligible',['P1','R1']);
add('correction-not-official',[policy,student,doc('C1','Unofficial student note','I think there should be a correction. CGPA: 7.0.',{student:'Zorali',supersedes:'R1'})],'eligible',['P1','R1']);
add('correction-cascading-status',[policy,student,doc('R5','Official registrar correction','CGPA: 7.0.',{student:'Zorali',supersedes:'R1'}),doc('R6','Official registrar correction','CGPA: 7.6.',{supersedes:'R5'})],'eligible',['P1','R6']);
add('conflict-secondary-sources-not-authoritative',[policy,doc('R7','Personal recollection','CGPA: 7.9.',{student:'Zorali'})],'insufficient_info',['P1']);
add('conflict-equivalent-policy-predicates',[policy,doc('P2','Ember Quill final policy','',{company:'Ember Quill',criteria:[{field:'cgpa',op:'>=',value:7.3},{field:'cgpa',op:'>=',value:7}]}),student],'eligible',['P1','R1']);
add('conflict-second-pair-smaller-proof',[two,student,low,doc('R5','Official Zorali backlog ledger','Active backlogs: 2. Active backlogs: 0.',{student:'Zorali'})],'insufficient_info',['P1','R5']);
add('plain-unverified-note-is-not-a-transcript',[policy,doc('R8','Student estimate','CGPA: 8.0.',{student:'Zorali'})],'insufficient_info',['P1']);
add('parsing-structured-decimal-fact',[policy,doc('R8','Official Zorali transcript','',{student:'Zorali',facts:{cgpa:7.8}})],'eligible',['P1','R8']);
add('parsing-missing-conjoined-requirement',[doc('P1','Ember Quill final policy','Minimum CGPA is 7.3 and a published campus research paper is required.'),student],'insufficient_info',['P1']);
add('parsing-grade-scale-before-threshold',[doc('P1','Ember Quill final policy','On a 10-point scale, CGPA must be at least 7.3.'),student],'eligible',['P1','R1']);
const reqs=[{field:'cgpa',op:'>=',value:7.3},{field:'backlogs',op:'=',value:0},{field:'grad_year',op:'=',value:2028},{field:'attendance',op:'>=',value:75},{field:'arrears',op:'=',value:0},{field:'tenth_percentage',op:'>=',value:70}];
const fs={cgpa:8,backlogs:0,grad_year:2028,attendance:80,arrears:0};
const stressPolicy=doc('PM','Ember Quill final policy','',{company:'Ember Quill',criteria:reqs});
const partials=Array.from({length:28},(_,i)=>doc(`X${`${i+1}`.padStart(2,'0')}`,'Official Zorali duplicate record','',{student:'Zorali',facts:fs}));
const full=doc('Z9','Official Zorali comprehensive record','',{student:'Zorali',facts:{...fs,tenth_percentage:82}});
add('minimal-evidence-30-docs-late-single-combined',[stressPolicy,...partials,full],'eligible',['PM','Z9']);
add('minimal-evidence-same-packet-combined-first',[stressPolicy,full,...partials],'eligible',['PM','Z9']);
let pass=0, fail=0;
function canonical(result) { return {...result,evidence:[...(result.evidence??[])].sort()}; }
try {
  for(const { name, packet, expected } of cases) {
    const result = await post(packet);
    const ids=new Set(packet.documents.map(x=>x.id));
    if(result.status!==200 || Object.keys(result).sort().join(',')!=='decision,evidence,status' || !Array.isArray(result.evidence) || !result.evidence.length || result.evidence.length>5 || new Set(result.evidence).size!==result.evidence.length || result.evidence.some(id=>!ids.has(id))) {
      console.log(`FAIL ${name}: invalid response: ${JSON.stringify(result)}`); fail++; continue;
    }
    try {deepEqual(canonical(result),canonical(expected));console.log(`PASS ${name}`);pass++;}
    catch{console.log(`FAIL ${name} expected ${JSON.stringify(expected)} got ${JSON.stringify(result)}`);fail++;}
  }
  console.log(`${pass} passed, ${fail} failed`);
  if(fail) process.exitCode=1;
} finally { await new Promise(r=>server.close(r)); }
