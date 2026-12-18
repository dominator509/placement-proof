import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {assess} from '../lib/engine.mjs';
const [nexa,orion,nova]=JSON.parse(fs.readFileSync(new URL('../public/examples.json',import.meta.url)));
const result=p=>{const {decision,evidence}=assess(p);return {decision,evidence};};
const doc=(id,title,text)=>({id,title,text});
const packet=ds=>({case_id:'stress',question:'Is Asha eligible for the Nexa drive?',documents:ds});
const base=()=>structuredClone(nexa);
test('published illustrative case: three precise citations',()=> assert.deepEqual(result(nexa),{decision:'eligible',evidence:['D1','D3','D5']}));
test('official correction can reverse an answer',()=>assert.deepEqual(result(orion),{decision:'ineligible',evidence:['R1','R4']}));
test('conflicting equally authoritative facts are insufficient',()=>assert.deepEqual(result(nova),{decision:'insufficient_info',evidence:['N1','N3','N4']}));
test('proven disqualifier despite missing evidence',()=>{const p=base();p.documents=p.documents.filter(d=>d.id!=='D5');p.documents[2].text='Asha has a 6.9 CGPA.';assert.deepEqual(result(p),{decision:'ineligible',evidence:['D1','D3']});});
test('missing evidence is insufficient',()=>{const p=base();p.documents=p.documents.filter(d=>d.id!=='D5');assert.deepEqual(result(p),{decision:'insufficient_info',evidence:['D1','D3']});});
test('discard unrelated company and other student records',()=>{const p=base();p.documents.unshift(doc('X1','Acme official final policy','Acme CGPA minimum 9.0.'),doc('X2','Official Ashaana transcript','Ashaana has a 6.0 CGPA.'));assert.deepEqual(result(p),{decision:'eligible',evidence:['D1','D3','D5']});});
test('combined grades and backlog record wins over two records',()=>{const p=base();p.documents.push(doc('D6','Official Asha academic record','Asha has a 7.2 CGPA. Asha has no active backlogs.'));assert.deepEqual(result(p),{decision:'eligible',evidence:['D1','D6']});});
test('proof uses an inclusive minimum and maximum',()=>{const p=packet([doc('D1','Nexa final policy','CGPA at least 7.0. Active backlogs at most 1.'),doc('D2','Official Asha record','CGPA: 7.0. Active backlogs: 1.')]);assert.deepEqual(result(p),{decision:'eligible',evidence:['D1','D2']});});
test('does not mistake historical cleared backlogs for active',()=>{const p=packet([doc('D1','Nexa final policy','Minimum CGPA 7.0. Zero active backlogs.'),doc('D2','Official Asha grade report','CGPA: 7.1. Past backlogs: 2. Active backlogs: 0.')]);assert.deepEqual(result(p),{decision:'eligible',evidence:['D1','D2']});});
test('supports mapping and integer IDs',()=>{const p={question:'Is Asha eligible for Nexa?',documents:{1:{title:'Nexa Final Policy',text:'Minimum CGPA 7.0.'},2:{title:'Official Asha transcript',text:'CGPA 7.2.'}}};assert.deepEqual(result(p),{decision:'eligible',evidence:['1','2']});});
test('accepts structured rules and facts',()=>{const p=packet([{id:1,title:'Nexa final policy',criteria:[{field:'cgpa',op:'>=',value:7},{field:'program',op:'in',value:['CSE','ECE']}]},{id:2,title:'Official transcript',student:'Asha',facts:{cgpa:8,program:'Computer Science and Engineering'}}]);assert.deepEqual(result(p),{decision:'eligible',evidence:[1,2]});});
test('proof passes the 30-document packet and ignores distractors',()=>{const p=base();for(let i=p.documents.length;i<30;i++)p.documents.splice(i%3,0,doc(`J${i}`,'Unofficial group chat',`No one qualifies for Nexa. Asha's CGPA is 2.${i}.`));assert.deepEqual(result(p),{decision:'eligible',evidence:['D1','D3','D5']});});
test('bare draft cannot act as governing policy',()=>{const p=base();p.documents=p.documents.filter(d=>d.id!=='D1');assert.equal(result(p).decision,'insufficient_info');});
test('normalizes missing controlling policy to insufficient, with a unique evidence ID',()=>{const p=packet([doc('D8','Office announcement','Canteen hours posted.')]);assert.deepEqual(result(p),{decision:'insufficient_info',evidence:['D8']});});
test('student with graduation and branch requirements',()=>{const p=packet([doc('D1','Final Nexa policy','Allowed programs: CSE and ECE. Graduation year 2027.'),doc('D2','Official Asha transcript','Program: CSE. Graduation year: 2027.')]);assert.deepEqual(result(p),{decision:'eligible',evidence:['D1','D2']});});
test('current term GPA is not cumulative GPA',()=>{const p=packet([doc('D1','Final Nexa policy','CGPA of at least 7.0.'),doc('D2','Official Asha record','Current semester GPA: 8.0.')]);assert.equal(result(p).decision,'insufficient_info');});
test('class 10 and class 12 numbers are criteria labels, not thresholds',()=>{const p=packet([doc('D1','Final Nexa policy','Class 10: at least 70%. Class 12: at least 75%.'),doc('D2','Official Asha record','Class 10: 72%. Class 12: 76%.')]);assert.deepEqual(result(p),{decision:'eligible',evidence:['D1','D2']});});
test('broken correction cannot prove or disprove a known active record',()=>{const p=packet([doc('P1','Final Nexa policy','CGPA at least 7.0.'),doc('R1','Official Asha transcript','CGPA: 8.1.'),{id:'CX',title:'Official correction',student:'Asha',supersedes:'R-MISSING',text:'CGPA: 4.0.'}]);assert.deepEqual(result(p),{decision:'insufficient_info',evidence:['P1','CX']});});
test('correction to one field preserves the same record as witness of its other field',()=>{const p=packet([doc('P1','Final Nexa policy','CGPA at least 7.0. Zero active backlogs.'),doc('R1','Official Asha record','CGPA: 6.2. Active backlogs: 0.'),{id:'C1',title:'Official correction',supersedes:'R1',text:'CGPA: 7.5.'}]);assert.deepEqual(result(p),{decision:'eligible',evidence:['P1','R1','C1']});});
test('exact student and drive IDs bind records without relying on labels',()=>{const p={question:'Is this student eligible?',studentId:'Student-1',driveId:'Drive-1',documents:[{id:'P1',title:'Final policy',driveId:'Drive-1',text:'Minimum CGPA of 7.0.'},{id:'R1',title:'Official transcript',studentId:'Student-1',facts:{cgpa:7.7}},{id:'R2',title:'Official transcript',studentId:'Student-10',facts:{cgpa:4.4}}]};assert.deepEqual(result(p),{decision:'eligible',evidence:['P1','R1']});});
test('correction cycles cannot contribute proof',()=>{const p=packet([doc('P1','Final Nexa policy','CGPA at least 7.0.'),doc('R1','Official Asha record','CGPA: 8.2.'),{id:'C1',title:'Official correction',student:'Asha',supersedes:'C2',text:'CGPA: 4.1.'},{id:'C2',title:'Official correction',student:'Asha',supersedes:'C1',text:'CGPA: 8.1.'}]);assert.equal(result(p).decision,'insufficient_info');});
test('an identity with two same-name IDs cannot inherit an ID-less official fact when the case selects one',()=>{const p=packet([doc('P1','Final Nexa policy','CGPA at least 7.0. No active backlogs.'),{...doc('X1','Official Asha transcript','CGPA: 8.2.'),student_id:'ST-1'},{...doc('X2','Official Asha transcript','CGPA: 8.2.'),student_id:'ST-2'},doc('X3','Official Asha transcript','Active backlogs: 0.')]);p.student_id='ST-1';assert.deepEqual(result(p),{decision:'insufficient_info',evidence:['P1','X1']});});
test('case-insensitive textual reference is valid only for a unique document ID',()=>{const p=packet([doc('P1','Final Nexa policy','CGPA at least 7.0.'),doc('Rc','Official Asha transcript','CGPA 8.0.'),doc('rC','Official Asha transcript','CGPA 8.0.'),{...doc('X','Official correction for Asha','Supersedes record RC. CGPA: 4.4.') }]);assert.deepEqual(result(p),{decision:'insufficient_info',evidence:['P1','X']});});
test('official policy correction can replace a same-drive draft while draft alone cannot govern',()=>{const p=packet([doc('D','Draft Nexa policy','Minimum CGPA 8.8.'),{...doc('F','Official Final Nexa policy correction','Minimum CGPA 7.5.'),supersedes:'D'},doc('G','Official Asha transcript','CGPA 8.0.')]);assert.deepEqual(result(p),{decision:'eligible',evidence:['F','G']});});
test('single failure cannot disqualify under an OR with a missing alternative',()=>{const p=packet([doc('P1','Final Nexa policy','Candidates qualify with either CGPA of at least 8.5 or attendance of at least 95%.'),doc('G','Official Asha transcript','CGPA 7.8.')]);assert.deepEqual(result(p),{decision:'insufficient_info',evidence:['P1']});});
test('all alternatives failing requires a witness for each',()=>{const p=packet([doc('P1','Final Nexa policy','Candidates qualify with either CGPA of at least 8.5 or attendance of at least 95%.'),doc('G','Official Asha transcript','CGPA 7.8.'),doc('A','Official Asha record','Attendance: 91%.')]);assert.deepEqual(result(p),{decision:'ineligible',evidence:['P1','G','A']});});
test('an unmodeled OR alternative cannot be treated as a disqualifying conjunction',()=>{const p=packet([doc('P1','Final Nexa policy','Candidates qualify with either CGPA of at least 8.5 or a first-place research award.'),doc('G','Official Asha transcript','CGPA: 7.8.')]);assert.deepEqual(result(p),{decision:'insufficient_info',evidence:['P1']});});
test('ignores another student’s grade and backlog even under an otherwise authoritative title',()=>{const p=packet([doc('P1','Final Nexa policy','CGPA at least 7.0. No active backlogs.'),doc('R1','Official Asha record',"Asha's CGPA: 7.4. Separate student Ishan Malik has active backlogs: 0.")]);assert.deepEqual(result(p),{decision:'insufficient_info',evidence:['P1','R1']});});
test('inherited amended rule cites both policy documents and the disqualifier',()=>{const p=packet([doc('P1','Final Nexa policy','CGPA at least 7.0. No active backlogs.'),{...doc('P2','Official Nexa policy amendment','Minimum CGPA 7.5. All other requirements remain unchanged.'),supersedes:'P1'},doc('R','Official Asha transcript','CGPA: 7.9. Active backlogs: 1.')]);assert.deepEqual(result(p),{decision:'ineligible',evidence:['P1','P2','R']});});
test('ambiguous omission in a correction to a final policy cannot establish eligibility',()=>{const p=packet([doc('P1','Final Nexa policy','CGPA at least 7.0. No active backlogs.'),{...doc('P2','Official Nexa policy correction','Minimum CGPA 7.5.'),supersedes:'P1'},doc('R','Official Asha transcript','CGPA: 7.9. Active backlogs: 1.')]);assert.deepEqual(result(p),{decision:'insufficient_info',evidence:['P2']});});
test('full record replacement cannot use missing fields from ancestors',()=>{const p=packet([doc('P1','Final Nexa policy','CGPA at least 7.0. No active backlogs.'),doc('R1','Official Asha record','CGPA: 7.5. Active backlogs: 0.'),{...doc('R2','Official registrar correction','CGPA: 8.0.'),supersedes:'R1',correction_mode:'full'}]);assert.deepEqual(result(p),{decision:'insufficient_info',evidence:['P1','R2']});});
test('no stable ID match when the same ID explicitly contradicts the case name',()=>{const p=packet([doc('P1','Final Nexa policy','CGPA at least 7.0.'),{...doc('R1','Official transcript','CGPA: 7.5.'),student:'Ashar Patel',student_id:'S-1'}]);p.student_id='S-1';assert.deepEqual(result(p),{decision:'insufficient_info',evidence:['P1']});});
test('official transcript metadata must agree with explicit title identity',()=>{const p=packet([doc('P1','Final Nexa policy','CGPA at least 7.0.'),{...doc('R1','Official Jivan transcript','CGPA: 7.5.'),student:'Asha'}]);assert.deepEqual(result(p),{decision:'insufficient_info',evidence:['P1']});});
test('strict left threshold and inclusive right percent are parsed in separate contexts',()=>{const p=packet([doc('P1','Final Nexa policy','Fewer than two active backlogs and attendance must be at least 85%.'),doc('R1','Official Asha record','Attendance: 91%. Active backlogs: 1.')]);assert.deepEqual(result(p),{decision:'eligible',evidence:['P1','R1']});});
test('no policy can extract an eligible cutoff from partial unsupported compound text',()=>{const p=packet([doc('P1','Final Nexa policy','(CGPA at least 7.0 or special fellowship) and no active backlogs.'),doc('R1','Official Asha record','CGPA: 8.2. Active backlogs: 0.')]);assert.equal(result(p).decision,'insufficient_info');});
test('CSV blocks with a header isolate ownership and values',()=>{const p=packet([doc('P1','Final Nexa policy','CGPA at least 7.0. No active backlogs.'),doc('R1','Official Asha record','Student,CGPA,Active backlogs\nOther Student,8,0\nAsha,7.5,1')]);assert.deepEqual(result(p),{decision:'ineligible',evidence:['P1','R1']});});
test('heading ownership persists across continuation lines and can return to the named target',()=>{const p=packet([doc('P1','Final Nexa policy','CGPA at least 7.0. No active backlogs.'),doc('R1','Official Asha record','Student: Other Student\nCGPA: 4.1.\nStudent: Asha\nCGPA: 7.8.\nActive backlogs: 0.')]);assert.deepEqual(result(p),{decision:'eligible',evidence:['P1','R1']});});
test('explicit student ID sections cannot silently supply facts to a different known ID',()=>{const p=packet([doc('P1','Final Nexa policy','CGPA at least 7.0. No active backlogs.'),{...doc('R1','Official Asha record','Student ID: R1-A\nCGPA: 7.8.\nStudent ID: R1-AA\nActive backlogs: 0.'),student_id:'R1-A'}]);p.student_id='R1-A';assert.deepEqual(result(p),{decision:'insufficient_info',evidence:['P1','R1']});});
test('two chained partial amendments cite each continuity link',()=>{const p=packet([doc('P1','Final Nexa policy','CGPA at least 7.0. No active backlogs.'),{...doc('P2','Official Nexa policy amendment','Minimum CGPA 7.1. Everything else remains unchanged.'),supersedes:'P1'},{...doc('P3','Official Nexa policy amendment','Minimum CGPA 7.2. Everything else remains unchanged.'),supersedes:'P2'},doc('R','Official Asha transcript','CGPA: 7.9. Active backlogs: 1.')]);assert.deepEqual(result(p),{decision:'ineligible',evidence:['P1','P2','P3','R']});});
test('negated upper and lower clauses keep their own comparator meaning',()=>{const p=packet([doc('P1','Final Nexa policy','CGPA no lower than 7.4 and active backlogs no greater than two.'),doc('R1','Official Asha record','CGPA: 7.4. Active backlogs: 2.')]);assert.deepEqual(result(p),{decision:'eligible',evidence:['P1','R1']});});
test('whole-record invalidation does not reuse an older attendance fact',()=>{const p=packet([doc('P1','Final Nexa policy','Attendance at least 85% and CGPA at least 7.0.'),doc('R2.1','Official Asha record','CGPA: 7.2. Attendance: 86%.'),doc('F1','Official registrar update','This version supersedes record “R2.1”. The prior record is withdrawn. Use this version instead. CGPA: 7.9.')]);assert.deepEqual(result(p),{decision:'insufficient_info',evidence:['P1','F1']});});
test('a forbidden graduation year rejects its value but allows other years',()=>{
 const p=year=>packet([doc('P1','Final Nexa policy','Graduation year must not be 2029.'),doc('R1','Official Asha record',`Graduation year: ${year}.`)]);
 assert.deepEqual(result(p(2029)),{decision:'ineligible',evidence:['P1','R1']});
 assert.deepEqual(result(p(2028)),{decision:'eligible',evidence:['P1','R1']});
});
test('a disqualification predicate rejects positive backlogs and permits zero',()=>{
 const p=n=>packet([doc('P1','Final Nexa policy','Applicants with one or more active backlogs are ineligible.'),doc('R1','Official Asha record',`Active backlogs: ${n}.`)]);
 assert.equal(result(p(1)).decision,'ineligible');assert.equal(result(p(0)).decision,'eligible');
});
test('conditional threshold applies only when the antecedent is proved',()=>{
 const p=a=>packet([doc('P1','Final Nexa policy','Minimum CGPA of 7.4. If attendance is below 90%, CGPA must be at least 8.0.'),doc('R1','Official Asha record',`CGPA: 7.7. Attendance: ${a}%.`)]);
 assert.equal(result(p(85)).decision,'ineligible');assert.equal(result(p(95)).decision,'eligible');
});
test('a satisfied implication can instead be proved by its consequent',()=>{
 const p=packet([doc('P1','Final Nexa policy','If attendance is below 90%, CGPA must be at least 8.0.'),doc('R1','Official Asha record','CGPA: 8.2.')]);
 assert.deepEqual(result(p),{decision:'eligible',evidence:['P1','R1']});
});
test('can decline malformed bracket syntax instead of changing requirement meaning',()=>{
 const p=packet([doc('P1','Final Nexa policy','[CGPA at least 7.4 or attendance at least 90%) and no active backlogs.'),doc('R1','Official Asha record','CGPA: 8.2. Active backlogs: 0.')]);
 assert.equal(result(p).decision,'insufficient_info');
});
test('equivalent short integer interval and enumeration do not create a policy conflict',()=>{
 const p=packet([doc('P1','Final Nexa policy','Active backlogs at most two.'),doc('P2','Final Nexa policy','Active backlogs must be 0, 1 or 2.'),doc('R1','Official Asha record','Active backlogs: 2.')]);
 assert.equal(result(p).decision,'eligible');
});
test('official correction records with prior and current values cite only current evidence',()=>{
 const p=packet([doc('P1','Final Nexa policy','Minimum CGPA 7.4.'),doc('R1','Official Asha record','CGPA: 8.2.'),{...doc('R2','Official registrar correction','Prior CGPA: 8.2. Corrected CGPA: 7.1.'),supersedes:'R1'}]);
 assert.deepEqual(result(p),{decision:'ineligible',evidence:['P1','R2']});
});
test('unrecognized negative condition is not silently converted into a positive eligibility rule',()=>{
 const p=packet([doc('P1','Final Nexa policy','Except for qualifying exceptions, no candidate is eligible on CGPA alone.'),doc('R1','Official Asha record','CGPA: 8.2.')]);
 assert.equal(result(p).decision,'insufficient_info');
});
test('rejected-by wording cannot flip the polarity on either side of a grade floor',()=>{
 const p=g=>packet([doc('P1','Final Nexa policy','Candidates with CGPA below 7.4 will be rejected.'),doc('R1','Official Asha record',`CGPA: ${g}.`)]);
 assert.equal(result(p(7.3)).decision,'ineligible');assert.equal(result(p(7.4)).decision,'eligible');
});
test('not permitted to participate is a disqualifying disposition, not a positive threshold',()=>{
 const p=n=>packet([doc('P1','Final Nexa policy','Students with more than one active backlog are not permitted to participate.'),doc('R1','Official Asha record',`Active backlogs: ${n}.`)]);
 assert.equal(result(p(2)).decision,'ineligible');assert.equal(result(p(1)).decision,'eligible');
});
test('a trailing when condition applies only when its antecedent is true',()=>{
 const p=a=>packet([doc('P1','Final Nexa policy','CGPA must be at least 8.0 when attendance is below 90%.'),doc('R1','Official Asha record',`CGPA: 7.7. Attendance: ${a}%.`)]);
 assert.equal(result(p(85)).decision,'ineligible');assert.equal(result(p(95)).decision,'eligible');
});
test('a later named row cannot erase an explicit contrary ID heading',()=>{
 const p=packet([doc('P1','Final Nexa policy','CGPA at least 7.4. No active backlogs.'),{...doc('R1','Official Asha record','CGPA: 8.1.\nStudent ID: AX-2\nAsha: Active backlogs: 0.'),student_id:'AX-1'}]);p.student_id='AX-1';assert.deepEqual(result(p),{decision:'insufficient_info',evidence:['P1','R1']});
});
test('an invalid ID heading does not permit unlabeled evidence from its continuation',()=>{
 const p=packet([doc('P1','Final Nexa policy','CGPA at least 7.4. No active backlogs.'),{...doc('R1','Official Asha record','CGPA: 8.1.\nStudent ID: unresolved scope AX-2\nActive backlogs: 0.'),student_id:'AX-1'}]);p.student_id='AX-1';assert.equal(result(p).decision,'insufficient_info');
});
test('portions of a rejected phrase that cannot be classified never become obligations',()=>{
 const p=packet([doc('P1','Final Nexa policy','Minimum CGPA 7.4. Access forbidden in circumstances listed elsewhere, subject to separate review.'),doc('R1','Official Asha record','CGPA: 8.1.')]);assert.deepEqual(result(p),{decision:'insufficient_info',evidence:['P1']});
});
test('a controlling correction can restore a previously invalidated fact',()=>{
 const p=packet([doc('P1','Final Nexa policy','CGPA at least 7.4. No active backlogs.'),doc('R1','Official Asha record','CGPA: 8.2. Active backlogs: 0.'),{...doc('W','Official registrar correction','Previous CGPA: 8.2, retracted pending recalculation.'),supersedes:'R1'},{...doc('R2','Official registrar correction','Revised CGPA: 7.8.'),supersedes:'W'}]);assert.deepEqual(result(p),{decision:'eligible',evidence:['P1','R1','R2']});
});
test('a retired official student record is not a live fact after a named official successor',()=>{
 const p=packet([doc('P1','Final Nexa policy','CGPA at least 7.4.'),doc('R1','Official Asha transcript','Superseded by record R2. CGPA: 8.2.'),doc('R2','Official transcript','CGPA: 7.1.')]);assert.deepEqual(result(p),{decision:'ineligible',evidence:['P1','R2']});
});
test('mixed polarity coordination keeps two independent requirements in either order',()=>{
 const grammar=['CGPA must be at least 7.4, and applicants with more than one active backlog are ineligible.','Applicants with more than one active backlog are ineligible, and CGPA must be at least 7.4.'];
 for(const text of grammar)for(const [cgpa,backlogs,want] of [[7,0,'ineligible'],[8,2,'ineligible'],[8,0,'eligible']]){
  const p=packet([doc('P1','Final Nexa policy',text),doc('R1','Official Asha record',`CGPA: ${cgpa}. Active backlogs: ${backlogs}.`)]);assert.equal(result(p).decision,want);
 }
});
test('explicit waiver can satisfy a requirement but cannot make an unqualified case pass',()=>{
 const p=g=>packet([doc('P1','Final Nexa policy','No active backlogs unless CGPA is at least 9.0.'),doc('R1','Official Asha record',`CGPA: ${g}. Active backlogs: 1.`)]);
 assert.equal(result(p(9.2)).decision,'eligible');assert.equal(result(p(8.6)).decision,'ineligible');
});
test('a trailing ineligible-if rule rejects only its triggering cases',()=>{
 const p=g=>packet([doc('P1','Final Nexa policy','Applicants are ineligible if their CGPA is below 7.4.'),doc('R1','Official Asha record',`CGPA: ${g}.`)]);
 assert.equal(result(p(7)).decision,'ineligible');assert.equal(result(p(8)).decision,'eligible');
});
test('a historical policy excerpt cannot override current status or threshold',()=>{
 const p=packet([doc('P1','Final Nexa policy','Status: active. Minimum CGPA 7.4.\nHistorical copy begins below.\nStatus: withdrawn. Minimum CGPA 9.0.\nHistorical copy ends.'),doc('R1','Official Asha record','CGPA 8.0.')]);
 assert.deepEqual(result(p),{decision:'eligible',evidence:['P1','R1']});
});
test('withdrawal annotation after current text prevents its older competing rule from governing',()=>{
 const p=packet([doc('OLD','Final Nexa policy','Minimum CGPA 9.0. The registrar has withdrawn this policy.'),doc('P1','Final Nexa policy','Minimum CGPA 7.4.'),doc('R1','Official Asha record','CGPA 8.0.')]);
 assert.deepEqual(result(p),{decision:'eligible',evidence:['P1','R1']});
});
test('marked other-person heading and malformed name boundary both close prior scope',()=>{
 for(const heading of ['## Student: Other Person','**Applicant name:**\nOther Person','Applicant Name:\n????','[Student ID AX-2]']){
  const p=packet([doc('P1','Final Nexa policy','Minimum CGPA 7.4. No active backlogs.'),{...doc('R1','Official Asha record',`CGPA: 8.0.\n${heading}\nActive backlogs: 0.`),student_id:'AX-1'}]);p.student_id='AX-1';assert.equal(result(p).decision,'insufficient_info');
 }
});
test('embedded section holder cannot inherit the document’s student ID',()=>{
 const p=packet([doc('P1','Final Nexa policy','Minimum CGPA 7.4. No active backlogs.'),{...doc('R1','Official Asha transcript','CGPA: 8.0.\nSection III (Student AX-2):\nActive backlogs: 0.'),student_id:'AX-1'}]);p.student_id='AX-1';assert.equal(result(p).decision,'insufficient_info');
});
test('current final title mentioning retirement of a draft is authoritative',()=>{
 const p=packet([doc('P1','Nexa final policy replacing the obsolete draft','Current minimum CGPA is 7.4. Prior policy used a minimum CGPA of 9.5.'),doc('R1','Official Asha transcript','CGPA 8.0.')]);assert.deepEqual(result(p),{decision:'eligible',evidence:['P1','R1']});
});
test('a relative document reference establishes correction lineage without relying on clause order',()=>{
 const p=packet([doc('P1','Final Nexa policy','CGPA minimum 7.4.'),doc('BASE-1','Official Asha transcript','CGPA: 7.9.'),doc('F','Official registrar correction','CGPA: 7.1. Record BASE-1, which this update corrects.')]);assert.deepEqual(result(p),{decision:'ineligible',evidence:['P1','F']});
});
test('unresolved replacement cannot silently turn either record into proof',()=>{
 const p=packet([doc('P1','Final Nexa policy','CGPA minimum 7.4.'),doc('R1','Official Asha transcript','CGPA: 7.9.'),doc('F','Official correction for Asha','CGPA: 7.1. The notice supersedes an unspecified earlier record.')]);assert.equal(result(p).decision,'insufficient_info');
});
test('a waiver scoped to a negative condition does not waive another mandatory threshold',()=>{
 const p=packet([doc('P1','Final Nexa policy','Minimum CGPA is 7.4 and also candidates with two or more active backlogs are ineligible unless attendance is at least 95%.'),doc('R1','Official Asha record','CGPA: 7.1. Active backlogs: 2. Attendance: 98%.')]);assert.deepEqual(result(p),{decision:'ineligible',evidence:['P1','R1']});
});
test('any active backlog means a positive count and not zero for a denial statement',()=>{
 for(const [n,want] of [[0,'eligible'],[1,'ineligible']]){const p=packet([doc('P1','Final Nexa policy','Applicants with any active backlogs are ineligible.'),doc('R1','Official Asha record',`Active backlogs: ${n}.`)]);assert.equal(result(p).decision,want);}
});
test('explicit begin-applicant boundaries isolate records with different IDs',()=>{
 const p=packet([doc('P1','Final Nexa policy','Minimum CGPA 7.4. No active backlogs.'),{...doc('R1','Official Asha transcript','CGPA: 8.0.\nBegin applicant AX-2:\nActive backlogs: 0.'),student_id:'AX-1'}]);p.student_id='AX-1';assert.deepEqual(result(p),{decision:'insufficient_info',evidence:['P1','R1']});
});
test('named other-drive heading cannot prove the target drive even with matching student metadata',()=>{
 const p=packet([doc('P1','Final Nexa policy','Minimum CGPA 7.4.'),{...doc('R1','Official transcript','Aster Forage drive-specific applicant record. CGPA: 8.0.'),student:'Asha'}]);assert.deepEqual(result(p),{decision:'insufficient_info',evidence:['P1']});
});
test('matching drive-scoped records stay usable',()=>{
 const p=packet([doc('P1','Final Nexa policy','Minimum CGPA 7.4.'),{...doc('R1','Official transcript','Nexa drive-specific applicant record. CGPA: 8.0.'),student:'Asha'}]);assert.deepEqual(result(p),{decision:'eligible',evidence:['P1','R1']});
});
test('a named field retraction invalidates that field, not an independent disqualifying field',()=>{
 const p=g=>packet([doc('P1','Final Nexa policy','Minimum CGPA 7.4. No active backlogs.'),doc('R1','Official Asha record',`CGPA: ${g}. Active backlogs: 0.`),{...doc('FIX','Official registrar correction','Active backlogs: 0, figure withdrawn pending verification.'),supersedes:'R1'}]);
 assert.equal(result(p(8)).decision,'insufficient_info');assert.deepEqual(result(p(7)),{decision:'ineligible',evidence:['P1','R1']});
});
test('a driveround restriction is scoped even without the word only',()=>{
 const p=packet([doc('P1','Final Nexa policy','Minimum CGPA 7.4. No active backlogs.'),doc('R','Official Asha transcript','CGPA: 8.2.\nFor the Brindle Grove recruitment round:\nActive backlogs: 0.')]);assert.equal(result(p).decision,'insufficient_info');
});
test('scope terminator with a trailing record identifier closes the default subject',()=>{
 const p=packet([doc('P1','Final Nexa policy','Minimum CGPA 7.4. No active backlogs.'),doc('R','Official Asha transcript','CGPA: 8.2.\nEnd applicant AX-1.\nActive backlogs: 0.')]);assert.equal(result(p).decision,'insufficient_info');
});
test('an internally conflicting unit statement is not used as evidence',()=>{
 const p=packet([doc('P1','Final Nexa policy','Attendance minimum 90%.'),doc('R','Official Asha transcript','Attendance: 0.95 as a fraction (85 percent).')]);assert.deepEqual(result(p),{decision:'insufficient_info',evidence:['P1']});
});
test('explicitly equivalent fractional attendance is normalized exactly once',()=>{
 for(const input of [{text:'Attendance: 0.95 as a fraction (95 percent).'}, {facts:{attendance:{value:0.95,unit:'fraction'}}}]){
  const p=packet([doc('P1','Final Nexa policy','Attendance minimum 95%.'),{id:'R',title:'Official Asha transcript',...input}]);assert.deepEqual(result(p),{decision:'eligible',evidence:['P1','R']});
 }
});
test('two comparable four-point CGPA values are compared; ten vs four stays unknown',()=>{
 const r=doc('R','Official Asha transcript','CGPA: 3.8 on a 4-point scale.');
 assert.equal(result(packet([doc('P1','Final Nexa policy','CGPA at least 3.7 on a 4-point scale.'),r])).decision,'eligible');
 assert.equal(result(packet([doc('P1','Final Nexa policy','CGPA at least 7.4 on a 10-point scale.'),r])).decision,'insufficient_info');
});
test('an attendance count ratio is not its numerator, and invalid ratios cannot prove attendance',()=>{
 const p=(n,d)=>packet([doc('P1','Final Nexa policy','Attendance at least 80%.'),doc('R','Official Asha transcript',`Attendance: ${n} of ${d} scheduled days.`)]);
 assert.equal(result(p(90,120)).decision,'ineligible');assert.equal(result(p(96,120)).decision,'eligible');assert.equal(result(p(9,0)).decision,'insufficient_info');
});
test('percentage-first and fraction-first readings agree and contradictions abstain',()=>{
 const p=t=>packet([doc('P1','Final Nexa policy','Attendance at least 90%.'),doc('R','Official Asha transcript',`Attendance: ${t}.`)]);
 assert.equal(result(p('95% (0.95 as a fraction)')).decision,'eligible');assert.equal(result(p('95% (0.75 as a fraction)')).decision,'insufficient_info');
});
test('a historical GPA or provisional structured fact never proves a current threshold',()=>{
 const fixed=doc('P1','Final Nexa policy','Minimum CGPA 7.4.');
 const text=doc('R','Official Asha transcript','Previous CGPA: 8.2. Current cumulative grade is still unavailable.');
 assert.deepEqual(result(packet([fixed,text])),{decision:'insufficient_info',evidence:['P1']});
 const structured={...doc('R','Official Asha transcript',''),facts:{cgpa:{value:8.2,verified:false}}};
 assert.equal(result(packet([fixed,structured])).decision,'insufficient_info');
});
test('a linked office notice can make a field unknown without reporting a replacement number',()=>{
 const p=packet([doc('P1','Final Nexa policy','Minimum CGPA 7.4. No active backlogs.'),doc('R','Official Asha transcript','CGPA: 8.2. Active backlogs: 0.'),{...doc('FIX','Official registrar correction','Active backlogs: unknown until recalculation.'),supersedes:'R'}]);
 assert.deepEqual(result(p),{decision:'insufficient_info',evidence:['P1','FIX']});
});
test('a revised minimum still applies at the new cutoff, not as a range or ignored clause',()=>{
 const p=g=>packet([doc('P1','Final Nexa policy','CGPA threshold was reduced from 8.5 to 7.4. No active backlogs.'),doc('R','Official Asha transcript',`CGPA: ${g}. Active backlogs: 0.`)]);
 assert.equal(result(p(7.39)).decision,'ineligible');assert.equal(result(p(7.4)).decision,'eligible');
});
test('unrecognized fact status is not a positive witness; known current status is',()=>{
 const p=status=>packet([doc('P1','Final Nexa policy','CGPA minimum 7.4.'),{...doc('R','Official Asha transcript',''),facts:{cgpa:{value:8.2,status}}}]);
 assert.equal(result(p('experimental preview')).decision,'insufficient_info');assert.equal(result(p('draft')).decision,'insufficient_info');assert.equal(result(p('verified current')).decision,'eligible');
});
test('prior observation periods remain historical even if structured verification was once official',()=>{
 const p=packet([doc('P1','Final Nexa policy','CGPA minimum 7.4.'),{...doc('R','Official Asha transcript',''),facts:{cgpa:{value:8.2,status:'verified',period:'previous semester'}}}]);assert.equal(result(p).decision,'insufficient_info');
});
test('verification status binds to a fact regardless of word order or brackets',()=>{
 for(const note of ['(verification pending)','(pending verification)','(unofficial)']){
  const p=packet([doc('P1','Final Nexa policy','Minimum CGPA 7.4. No active backlogs.'),doc('R','Official Asha transcript',`CGPA: 8.2. Active backlogs: 0 ${note}.`)]);assert.equal(result(p).decision,'insufficient_info');
 }
});
test('a verified current correction restores a provisionally retracted value',()=>{
 const p=packet([doc('P1','Final Nexa policy','CGPA minimum 7.4. No active backlogs.'),doc('R','Official Asha transcript','CGPA: 8.2. Active backlogs: 0.'),{...doc('A','Official registrar correction','Backlogs are unknown until recalculation.'),supersedes:'R'},{...doc('B','Official registrar correction','Verified current active backlogs: 2.'),supersedes:'A'}]);assert.deepEqual(result(p),{decision:'ineligible',evidence:['P1','B']});
});
test('days present and scheduled days normalize together, not as a raw percent',()=>{
 const docs=[doc('P1','Final Nexa policy','Attendance minimum 80%.'),doc('R','Official Asha attendance ledger','Days present: 90. Days scheduled: 120.')];assert.equal(result(packet(docs)).decision,'ineligible');
 docs[1].text='Attendance: 90 days present.';assert.equal(result(packet(docs)).decision,'insufficient_info');
 docs[1]={...doc('R','Official Asha attendance ledger',''),facts:{attendance:{present:95,scheduled:100}}};assert.equal(result(packet(docs)).decision,'eligible');
});
test('computer engineering and civil engineering stay distinct in prose and explicit branches',()=>{
 for(const [expected,supplied] of [['Computer Engineering','Civil Engineering'],['Civil Engineering','Computer Engineering']]){
  const p=packet([doc('P1','Final Nexa policy',`Allowed programs: ${expected}.`),doc('R','Official Asha transcript',`Program: ${supplied}.`)]);assert.equal(result(p).decision,'ineligible');
  p.documents[0]={...doc('P1','Final Nexa policy',''),criteria:[{field:'program',op:'in',value:[expected]}]};p.documents[1]={...doc('R','Official Asha transcript',''),facts:{program:supplied}};assert.equal(result(p).decision,'ineligible');
 }
});
test('CE by itself is uncertain, but an explicit local expansion can prove its program',()=>{
 const p=packet([doc('P1','Final Nexa policy','Allowed programs: Civil Engineering.'),doc('R','Official Asha transcript','Program: CE.')]);assert.equal(result(p).decision,'insufficient_info');
 p.documents[1].text='Program: CE (Civil Engineering).';assert.equal(result(p).decision,'eligible');
 p.documents[1].text='Program: Computer Engineering (CE).';assert.equal(result(p).decision,'ineligible');
});
test('explicit structured percentages cannot overrule disagreeing or impossible raw counts',()=>{
 const p=(value,present,scheduled)=>packet([doc('P1','Final Nexa policy','Attendance at least 80%.'),{...doc('R','Official Asha transcript',''),facts:{attendance:{value,present,scheduled}}}]);
 assert.equal(result(p(93,90,120)).decision,'insufficient_info');assert.equal(result(p(93,125,120)).decision,'insufficient_info');assert.equal(result(p(75,90,120)).decision,'ineligible');assert.equal(result(p(90,108,120)).decision,'eligible');
});
test('a contradictory structured representation in an official record cannot be bypassed by its duplicate prose',()=>{
 const p=packet([doc('P1','Final Nexa policy','Attendance at least 80%.'),{...doc('R','Official Asha transcript','Attendance: 93%.'),facts:{attendance:{value:93,present:90,scheduled:120}}}]);
 assert.equal(result(p).decision,'insufficient_info');
});
test('a grade outside the declared scale cannot certify or disqualify on that rule',()=>{
 const p=value=>packet([doc('P1','Final Nexa policy','Minimum CGPA is 3.3 on a 4-point scale.'),doc('R1','Official Asha transcript',`CGPA: ${value} on a 4-point scale.`)]);
 assert.equal(result(p(8.2)).decision,'insufficient_info');assert.equal(result(p(4)).decision,'eligible');assert.equal(result(p(3.1)).decision,'ineligible');
});
test('a nonsensical controlling grade threshold above the stated scale abstains instead of failing the student',()=>{
 const p=packet([doc('P1','Final Nexa policy','Minimum CGPA is 8.4 on a 4-point scale.'),doc('R1','Official Asha transcript','CGPA: 3.8 on a 4-point scale.')]);assert.equal(result(p).decision,'insufficient_info');
});
test('named count aliases and alternative number/percentage representations must all agree',()=>{
 const p=attendance=>packet([doc('P1','Final Nexa policy','Attendance at least 80%.'),{...doc('R1','Official Asha transcript',''),facts:{attendance}}]);
 assert.equal(result(p({value:93,present:93,attended:60,scheduled:100})).decision,'insufficient_info');
 assert.equal(result(p({percent:93,present:93,scheduled:100,counts:{present:70,scheduled:100}})).decision,'insufficient_info');
 assert.equal(result(p({percent:93,counts:{numerator:93,denominator:100},fraction:0.93})).decision,'eligible');
 assert.equal(result(p({pct:93,present:75,scheduled:100})).decision,'insufficient_info');
});
test('contradictions crossing structured fact containers are not silently resolved by precedence',()=>{
 const p=packet([doc('P1','Final Nexa policy','Attendance at least 80%.'),{...doc('R1','Official Asha transcript',''),facts:{attendance:{percent:93}},fields:{attendance:{present:75,scheduled:100}}}]);assert.equal(result(p).decision,'insufficient_info');
});
test('verification and period aliases cannot override one another by field order',()=>{
 const p=cgpa=>packet([doc('P1','Final Nexa policy','Minimum CGPA 7.4.'),{...doc('R','Official Asha transcript',''),facts:{cgpa}}]);
 assert.equal(result(p({value:8.2,verified:false,status:'current'})).decision,'insufficient_info');
 assert.equal(result(p({value:8.2,observation_period:'previous semester',period:'current'})).decision,'insufficient_info');
 assert.equal(result(p({value:8.2,verified:true,status:'current',period:'current term'})).decision,'eligible');
});
test('explicitly declared count dimensions agree in both structured and prose paths',()=>{
 const fromText=text=>packet([doc('P1','Final Nexa policy','Attendance at least 75%.'),doc('R','Official Asha transcript',text)]);
 assert.equal(result(fromText('Attendance: 95 days of 120 classes.')).decision,'insufficient_info');
 assert.equal(result(fromText('Attendance: 95 classes of 120 classes.')).decision,'eligible');
 const fromData=attendance=>packet([doc('P1','Final Nexa policy','Attendance at least 75%.'),{...doc('R','Official Asha transcript',''),facts:{attendance}}]);
 assert.equal(result(fromData({days_present:95,sessions_scheduled:120})).decision,'insufficient_info');
 assert.equal(result(fromData({classes_present:95,classes_scheduled:120})).decision,'eligible');
});
test('a generic alias does not erase explicitly mismatched count units',()=>{
 const p=packet([doc('P1','Final Nexa policy','Attendance at least 75%.'),{...doc('R','Official Asha transcript',''),facts:{attendance:{present:95,scheduled:120,numerator_unit:'days',denominator_unit:'sessions',percent:79.1666666667}}}]);assert.equal(result(p).decision,'insufficient_info');
});
test('two textual attendance ratios cannot disagree even if both have valid domains',()=>{
 const p=packet([doc('P1','Final Nexa policy','Attendance at least 75%.'),doc('R','Official Asha transcript','Attendance: 95 classes of 120 classes (equivalently 60/100).')]);assert.equal(result(p).decision,'insufficient_info');
});
test('an advisory threshold is discarded before it can reject an otherwise qualified student',()=>{
 for(const rule of ['Minimum CGPA is 7.4. Attendance of at least 95% is recommended but not required.','CGPA must be at least 7.4 and attendance at least 95% is optional.']){
  const p=g=>packet([doc('P1','Final Nexa policy',rule),doc('R','Official Asha transcript',`CGPA: ${g}. Attendance: 90%.`)]);
  assert.equal(result(p(8.1)).decision,'eligible');assert.equal(result(p(7.2)).decision,'ineligible');
 }
});
test('structured nonbinding criteria do not become obligations',()=>{
 const p=packet([{...doc('P1','Final Nexa policy',''),criteria:[{field:'cgpa',op:'>=',value:7.4},{field:'attendance',op:'>=',value:95,required:false}]},doc('R','Official Asha transcript','CGPA: 8.1. Attendance: 90%.')]);assert.equal(result(p).decision,'eligible');
});
test('a contradictory document-level status cannot be bypassed with a verified nested value',()=>{
 const p=packet([doc('P1','Final Nexa policy','Minimum CGPA 7.4.'),{...doc('R','Official Asha transcript','CGPA: 8.1.'),cgpa_verified:false,facts:{cgpa:{value:8.1,verified:true}}}]);assert.equal(result(p).decision,'insufficient_info');
});
test('invalid prose representation blocks a sibling structured measurement, but a separate confirmed field can disqualify',()=>{
 const p=g=>packet([doc('P1','Final Nexa policy','Minimum CGPA 7.4. Attendance at least 80%.'),{...doc('R','Official Asha transcript',`CGPA: ${g}. Attendance: 85 days out of 100 classes.`),facts:{attendance:85}}]);
 assert.equal(result(p(8.1)).decision,'insufficient_info');assert.deepEqual(result(p(7.1)),{decision:'ineligible',evidence:['P1','R']});
});
test('actor encouragement and only-encouraged labels do not control the decision',()=>{
 for(const s of ['Applicants are encouraged to have at least 95% attendance.','Attendance of at least 95% is only encouraged.','The organizers recommend attendance of at least 95%.']){
  const p=packet([doc('P1','Final Nexa policy',`Minimum CGPA is 7.4. ${s}`),doc('R','Official Asha transcript','CGPA: 8.1. Attendance: 90%.')]);assert.equal(result(p).decision,'eligible');
 }
});
test('a comma does not let encouragement waive a different mandatory minimum',()=>{
 const p=packet([doc('P1','Final Nexa policy','Minimum CGPA is 7.4, applicants are strongly encouraged to have attendance of at least 95%.'),doc('R','Official Asha transcript','CGPA: 7.1. Attendance: 98%.')]);assert.deepEqual(result(p),{decision:'ineligible',evidence:['P1','R']});
});
test('explicit mandatory language is not softened by an advisory phrase in the same rule',()=>{
 const p=packet([doc('P1','Final Nexa policy','Attendance of at least 95% is required, not merely encouraged.'),doc('R','Official Asha transcript','Attendance: 90%.')]);assert.deepEqual(result(p),{decision:'ineligible',evidence:['P1','R']});
});
test('front-loaded preferences, aspirational targets, and bonus language are advisory',()=>{
 const p=text=>packet([doc('P1','Final Nexa policy',`Minimum CGPA 7.4. ${text}`),doc('R','Official Asha transcript','CGPA: 8.1. Attendance: 90%.')]);
 for(const text of ['Preferred attendance is at least 95%.','Students should aim for at least 95% attendance.','Having at least 95% attendance is a plus.','Attendance at least 95% counts only for ranking.'])assert.equal(result(p(text)).decision,'eligible');
});
test('unknown qualification intent cannot cause a threshold-based rejection',()=>{
 const p=packet([doc('P1','Final Nexa policy','Minimum CGPA 7.4. The 95% attendance ranking benchmark is under consideration.'),doc('R','Official Asha transcript','CGPA: 8.1. Attendance: 90%.')]);assert.equal(result(p).decision,'insufficient_info');
});
test('an explicit mandatory attendance rule still binds next to aspirational language',()=>{
 const p=packet([doc('P1','Final Nexa policy','Minimum CGPA 7.4. Despite the suggested target, attendance at least 95% is mandatory.'),doc('R','Official Asha transcript','CGPA: 8.1. Attendance: 90%.')]);assert.deepEqual(result(p),{decision:'ineligible',evidence:['P1','R']});
});
test('explicit negation of obligation cannot become an ordinary comparator',()=>{
 for(const statement of ['Applicants need not have attendance of at least 95%.','It is not mandatory to have attendance of at least 95%.','Attendance of at least 95% is no longer required.','Attendance of at least 95% is considered for shortlisting but is not an eligibility criterion.']){
  const p=packet([doc('P1','Final Nexa policy',`Minimum CGPA 7.4. ${statement}`),doc('R','Official Asha transcript','CGPA: 8.1. Attendance: 90%.')]);assert.equal(result(p).decision,'eligible');
 }
});
test('ambiguous unmodeled conditions on a waiver do not become binding by fallback',()=>{
 const p=packet([doc('P1','Final Nexa policy','Minimum CGPA 7.4. Attendance 95% is not required unless an exception review reverses the waiver.'),doc('R','Official Asha transcript','CGPA: 8.1. Attendance: 90%.')]);assert.equal(result(p).decision,'insufficient_info');
});
test('no-longer-required language does not remove a separately stated disqualifier',()=>{
 const p=packet([doc('P1','Final Nexa policy','Attendance of at least 95% is no longer compulsory, and CGPA must be at least 7.4.'),doc('R','Official Asha transcript','CGPA: 7.0. Attendance: 96%.')]);assert.deepEqual(result(p),{decision:'ineligible',evidence:['P1','R']});
});
test('an unconditionally retired criterion does not reject anyone in the current drive',()=>{
 const p=(s,g=8.2)=>packet([doc('P1','Final Nexa policy',`Minimum CGPA 7.4. ${s}`),doc('R','Official Asha transcript',`CGPA: ${g}. Attendance: 90%.`)]);
 for(const s of ['The 95% attendance requirement is waived for all applicants in this drive.','The attendance threshold of 95% has been removed for this drive.','The 95% attendance cutoff has been abolished.','The 95% attendance threshold is suspended drive-wide.']){
  assert.deepEqual(result(p(s)),{decision:'eligible',evidence:['P1','R']});
  assert.deepEqual(result(p(s,7.0)),{decision:'ineligible',evidence:['P1','R']});
 }
});
test('unnamed, individual, conditional and future waivers do not establish current drive-wide treatment',()=>{
 const p=s=>packet([doc('P1','Final Nexa policy',`Minimum CGPA 7.4. ${s}`),doc('R','Official Asha transcript','CGPA: 8.2. Attendance: 90%.')]);
 for(const s of ['The 95% attendance requirement is waived for Kiran Rao.','The 95% attendance requirement is waived.','The 95% attendance requirement may be waived for all applicants.','The 95% attendance threshold has been removed for the next drive.','The 95% attendance requirement is waived for all applicants if the committee approves.','The prior 95% attendance threshold was removed.'])assert.equal(result(p(s)).decision,'insufficient_info');
});
test('an attendance cutoff that remains required still rejects a verified shortfall',()=>{
 const p=s=>packet([doc('P1','Final Nexa policy',s),doc('R','Official Asha transcript','Attendance: 90%.')]);
 for(const s of ['Attendance of at least 95% remains required.','Attendance of at least 95% is not waived and remains mandatory.'])assert.deepEqual(result(p(s)),{decision:'ineligible',evidence:['P1','R']});
});
test('assertion provenance is not a subject name and cannot hide an authoritative correction',()=>{
 const p=s=>packet([doc('P1','Final Nexa policy','Minimum CGPA 7.4. No active backlogs.'),doc('R','Official Asha transcript','CGPA: 8.6. Active backlogs: 2.'),{...doc('FIX','Official registrar correction',s),supersedes:'R'}]);
 for(const s of ['Officially corrected active backlogs: 0.','Officially corrected: Active backlogs: 0.','Newly verified current active backlogs: 0.','Formally revised active backlogs: 0.'])assert.deepEqual(result(p(s)),{decision:'eligible',evidence:['P1','R','FIX']});
 assert.deepEqual(result(p('Officially corrected: Kiran Rao Active backlogs: 0.')),{decision:'ineligible',evidence:['P1','R']});
});
test('an unparseable correction blocks stale proof of that field but not other fields',()=>{
 const p=(g,text,facts)=>packet([doc('P1','Final Nexa policy','Minimum CGPA 7.4. No active backlogs.'),doc('R','Official Asha transcript',`CGPA: ${g}. Active backlogs: 2.`),{...doc('FIX','Official registrar correction',text),supersedes:'R',facts}]);
 for(const s of ['Officially corrected active backlogs: unformatted.','Active backlogs: -1.'])assert.deepEqual(result(p(8.6,s)),{decision:'insufficient_info',evidence:['P1','FIX']});
 assert.deepEqual(result(p(8.6,'',{backlogs:{value:'unformatted'}})),{decision:'insufficient_info',evidence:['P1','FIX']});
 assert.deepEqual(result(p(7.0,'Officially corrected active backlogs: unformatted.')),{decision:'ineligible',evidence:['P1','R']});
});
test('registrar attestations and corrected-figure labels precede field parsing, not ownership',()=>{
 const p=(s,n=2)=>packet([doc('P1','Final Nexa policy','Minimum CGPA 7.4. No active backlogs.'),doc('R','Official Asha transcript',`CGPA: 8.3. Active backlogs: ${n}.`),{...doc('FIX','Official registrar correction',s),supersedes:'R'}]);
 for(const s of ['Registrar-confirmed active backlogs: 0.','Exam cell attested active backlogs: 0.','Corrected figure: Active backlogs: 0.'])assert.deepEqual(result(p(s)),{decision:'eligible',evidence:['P1','R','FIX']});
 assert.deepEqual(result(p('Corrected figure: Active backlogs: awaiting audit.',0)),{decision:'insufficient_info',evidence:['P1','FIX']});
});
test('an opaque correction preamble does not reinstate a stale field or suppress separate proof',()=>{
 const p=(s,g=8.3)=>packet([doc('P1','Final Nexa policy','Minimum CGPA 7.4. No active backlogs.'),doc('R','Official Asha transcript',`CGPA: ${g}. Active backlogs: 2.`),{...doc('FIX','Official registrar correction',s),supersedes:'R'}]);
 const s='Annotation envelope: Active backlogs: format unavailable.';
 assert.deepEqual(result(p(s)),{decision:'insufficient_info',evidence:['P1','FIX']});
 assert.deepEqual(result(p(s,7.0)),{decision:'ineligible',evidence:['P1','R']});
 assert.deepEqual(result(p('Student: Kiran Rao; Active backlogs: 0.')),{decision:'ineligible',evidence:['P1','R']});
});
