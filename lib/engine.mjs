import {packetDocuments} from '../public/packet-documents.js';

const POLICY_NL=/[\n;]|\.(?=\s+\S)/;
const NL = /[\n;]|\.(?=\s+\S)|,\s*(?=[a-z ]{0,20}\b(?:must|no|zero|at least|minimum)\b)/i;
const fields = {
  cgpa: /\b(?:cgpa|cumulative gpa|cumulative grade point average|current cumulative grade|gpa)\b/i,
  backlogs: /\b(?:(?:active|current|pending|standing|uncleared)\s+)?backlogs?(?:\s+(?:count|total|number))?\b/i,
  grad_year: /\b(?:graduat(?:ion|ing|es?)(?:\s+(?:year|class))?|class\s+of|passing year|batch)\b/i,
  program: /\b(?:branch(?:es)?|major(?:s)?|discipline(?:s)?|program(?:me)?s?|department(?:s)?|(?:computer science|computer engineering|information technology|electronics|mechanical engineering|civil engineering))\b/i,
  attendance: /\battendance\b/i,
  arrears: /\barrears?\b/i,
  placements: /\b(?:existing offers?|accepted offers?|placed elsewhere|prior offers?)\b/i,
  degree: /\b(?:degree(?: type)?|qualification|b\.?\s?tech|b\.\s?e\.?|bachelor of engineering|m\.?\s?tech|b\.?\s?sc|m\.?\s?sc|mca|mba)\b/i,
  tenth_percentage: /\b(?:class|grade|standard|std\.?|year)\s*(?:10|x)\b|\b10th\b/i,
  twelfth_percentage: /\b(?:class|grade|standard|std\.?|year)\s*(?:12|xii)\b|\b12th\b/i,
};
const numeric = new Set(['cgpa','backlogs','grad_year','attendance','arrears','placements','tenth_percentage','twelfth_percentage']);
const count = new Set(['backlogs','arrears','placements']);
const aliases = new Map(Object.entries({'computer science and engineering':'cse','computer science':'cse','computer engineering':'computer engineering','information technology':'it','electronics and communication engineering':'ece','electronics and communication':'ece','electrical engineering':'ee','mechanical engineering':'me','civil engineering':'civil engineering','electrical and electronics engineering':'eee','electrical and electronics':'eee','b tech':'btech','b e':'be','m tech':'mtech','b sc':'bsc','m sc':'msc'}));
const judge = { min:(a,b)=>a>=b, gt:(a,b)=>a>b, max:(a,b)=>a<=b, lt:(a,b)=>a<b, eq:(a,b)=>a===b, in:(a,b)=>b.includes(a), out:(a,b)=>!b.includes(a) };
const numberWord = { zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10 };
const token = '(?:-?\\d+(?:\\.\\d+)?|zero|one|two|three|four|five|six|seven|eight|nine|ten)';
const numPattern = new RegExp(`\\b(${token})\\b`,'i');
const MIN='>=|≥|at least|minimum(?:\\s+of)?|no less than|not less than|not lower than|not below|not under|no lower than|or (?:higher|more)|and (?:above|up)';
const MAX='<=|≤|at most|maximum(?:\\s+of)?|no more than|not more than|no greater than|not greater than|no higher than|not higher than|not above|not over|up to|or (?:lower|fewer|less)';
const word = s => String(s??'').normalize('NFKC').replace(/[–—]/g,'-').replace(/’/g,"'").trim();
const simple = s => word(s).toLowerCase().replace(/[._-]+/g,' ').replace(/\s+/g,' ').trim();
function valueText(s){
  let x=simple(s).replace(/\b(?:branch|program|major|department)$/,'').trim();
  const defined=x.match(/^(?:ce\s*\(\s*(civil engineering|computer engineering)\s*\)|(civil engineering|computer engineering)\s*\(\s*ce\s*\))$/i);
  if(defined)return defined[1]??defined[2];
  if(x==='ce')return '';
  return aliases.get(x)??x;
}
const toNumber = s => Number.isFinite(Number(s)) && s!=='' ? Number(s) : numberWord[s];
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const exact = (a,b)=> !!a && !!b && word(a).toLocaleLowerCase('en-US')===word(b).toLocaleLowerCase('en-US');
const numValue = s => {
  const q=word(s).toLowerCase().replace(/%$/,'').trim();
  return /^[-+]?\d+(?:\.\d+)?$/.test(q)||Object.hasOwn(numberWord,q)?toNumber(q):undefined;
};
const validNumber = (k,v)=>Number.isFinite(v) && (k==='grad_year'?Number.isInteger(v)&&v>=1900&&v<=2200:k==='cgpa'?v>=0&&v<=10:count.has(k)?Number.isInteger(v)&&v>=0:v>=0&&v<=100);
const discrete = k=>count.has(k)||k==='grad_year';
const validBound = (k,v,op)=>validNumber(k,v)||['min','max','lt','gt'].includes(op)&&discrete(k)&&Number.isFinite(v)&&v>=0&&(k!=='grad_year'||v>=1900&&v<=2200);
const percentFields=new Set(['attendance','tenth_percentage','twelfth_percentage']);
const scaleCues=/(?<![\p{L}\p{N}.])(-?\d+(?:\.\d+)?)[- ]point\s+(?:grade\s+)?scale\b|\b(?:grade|gpa|cgpa|grading)\s+scale\s*[:=]\s*(-?\d+(?:\.\d+)?)\b|\b(?:on a scale of|out of)\s*(-?\d+(?:\.\d+)?)\b(?!\s+(?:days?|sessions?|classes?|hours?|percent|scheduled))/giu;
function scaleOf(text){
  const t=word(text),cues=[...t.matchAll(scaleCues)].map(m=>Number(m[1]??m[2]??m[3]));
  for(const clause of t.split(POLICY_NL))if(/\b(?:cgpa|gpa)\b/i.test(clause)&&!fields.attendance.test(clause))for(const m of clause.matchAll(/\b\d+(?:\.\d+)?\s*\/\s*(\d+(?:\.\d+)?)\b/g))cues.push(Number(m[1]));
  if(cues.some(x=>!Number.isFinite(x)||x<=0))return 'invalid';
  const found=[...new Set(cues)];return found.length>1?'ambiguous':found[0]??null;
}
function percentOf(text,value,field='attendance'){
  const t=word(text),pcts=[...t.matchAll(/\b(\d+(?:\.\d+)?)\s*(?:%|percent\b)/gi)].map(m=>Number(m[1]));
  if(field==='attendance'){
    const ratios=[...t.matchAll(/\b(\d+(?:\.\d+)?)\s*(?:(days?|sessions?|classes?|hours?)\s+)?(?:of|out of|\/)\s*(\d+(?:\.\d+)?)\s*(?:(?:total|scheduled|instructional|possible)\s+)?(days?|sessions?|classes?|hours?)\b/gi)];
    const explicitSpans=ratios.map(m=>[m.index,m.index+m[0].length]);
    for(const m of t.matchAll(/\b(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\b/g))if(!explicitSpans.some(([lo,hi])=>m.index>=lo&&m.index<hi))ratios.push([m[0],m[1],null,m[2],null]);
    const counts=attendanceCounts(t);
    if(counts.present!==undefined&&counts.scheduled!==undefined)ratios.push([null,counts.present,counts.pu,counts.scheduled,counts.su]);
    if(ratios.length){
      let agreed;
      for(const [,n,u,d,v] of ratios){
        const a=Number(n),b=Number(d),percent=100*a/b;
        if(b<=0||a<0||a>b||u&&v&&unitDimension(u)!==unitDimension(v)||pcts.some(p=>Math.abs(p-percent)>1e-8)||agreed!==undefined&&Math.abs(agreed-percent)>1e-8)return undefined;
        agreed=percent;
      }
      return Number(agreed.toPrecision(12));
    }
    if(/\b\d+(?:\.\d+)?(?:\s+(?:days?|sessions?|classes?|hours?))?\s*(?:of|out of|\/)\s*\d+(?:\.\d+)?\b/i.test(t))return undefined;
    if(!pcts.length&&(/\b\d+(?:\.\d+)?\s*(?:days?|sessions?|classes?|hours?)\b/i.test(t)||counts.present!==undefined||counts.scheduled!==undefined))return undefined;
  }
  const fractionLabel=/\b(?:fraction|fractional(?: value)?|decimal fraction|as a proportion|as a ratio|proportion)\b/i;
  if(!fractionLabel.test(t))return pcts.length===1?pcts[0]:pcts.length>1?(pcts.every(p=>p===pcts[0])?pcts[0]:undefined):value;
  const fractions=[...t.matchAll(/\b(\d+(?:\.\d+)?)\s*(?:as\s+(?:a\s+)?)?(?:fraction(?:al value)?|proportion|ratio)\b|\b(?:fraction|proportion|ratio)\s*[:=]\s*(\d+(?:\.\d+)?)\b/gi)].map(m=>Number(m[1]??m[2]));
  const f=fractions[0]??(!pcts.length?value:undefined);
  if(!Number.isFinite(f)||f<0||f>1||fractions.some(x=>x!==f))return undefined;
  const normalized=f*100;
  return pcts.some(p=>Math.abs(p-normalized)>1e-8)?undefined:pcts[0]??Number(normalized.toPrecision(12));
}
function unitDimension(value){
  const u=word(value).toLowerCase();
  return /^days?$/.test(u)?'day':/^sessions?$/.test(u)?'session':/^class(?:es)?$/.test(u)?'class':/^hours?$/.test(u)?'hour':null;
}
function attendanceCounts(text){
  const t=word(text);
  const units='(days?|sessions?|classes?|hours?)';
  const afterPresent=new RegExp(`\\b(\\d+(?:\\.\\d+)?)\\s+${units}\\s+(?:present|attended|completed)\\b`,'i');
  const beforePresent=new RegExp(`\\b(?:present|attended|completed)\\s+${units}\\s*[:=]\\s*(\\d+(?:\\.\\d+)?)\\b|\\b${units}\\s+(?:present|attended|completed)\\s*[:=]\\s*(\\d+(?:\\.\\d+)?)\\b`,'i');
  const afterScheduled=new RegExp(`\\b(\\d+(?:\\.\\d+)?)\\s+(?:scheduled|possible|total|instructional)\\s+${units}\\b`,'i');
  const beforeScheduled=new RegExp(`\\b(?:scheduled|possible|total|instructional)\\s+${units}\\s*[:=]\\s*(\\d+(?:\\.\\d+)?)\\b|\\b${units}\\s+(?:scheduled|possible|total)\\s*[:=]\\s*(\\d+(?:\\.\\d+)?)\\b`,'i');
  const take=(a,b)=>{const m=t.match(a);if(m)return [Number(m[1]),unitDimension(m[2])];const n=t.match(b);return n?[Number(n[2]??n[4]),unitDimension(n[1]??n[3])]:[undefined,undefined];};
  const [present,pu]=take(afterPresent,beforePresent),[scheduled,su]=take(afterScheduled,beforeScheduled);
  return {present,scheduled,pu,su,inconsistent:!!pu&&!!su&&pu!==su};
}
const staleFactLead=/^(?:(?:the\s+)?(?:old|earlier|previous|prior|original|historical|outdated|superseded|void|retracted|incorrect))\b/i;
const withdrawnFact=/\b(?:withdrawn|retract(?:ed|ion)|rescinded|revoked|invalidated|disputed|cannot be relied on|not to be relied on|should not be used|no longer valid|not admissible)\b/i;
const unknownFact=/\b(?:unavailable|not (?:yet )?available|not (?:yet )?recorded|not (?:yet )?published|unknown|under review|awaiting (?:verification|recalculation|confirmation|audit|review)|pending (?:recalculation|verification|correction|audit|confirmation)|(?:verification|recalculation|correction|audit|confirmation) (?:still )?pending|until (?:the )?audit concludes|unconfirmed|unverified|unofficial|provisional|tentative|draft)\b/i;
const oldObservation=/\b(?:(?:for|in|from|during|as of)\s+(?:the\s+)?(?:prior|preceding|previous|past|earlier|last|old)\s+(?:academic\s+)?(?:term|semester|quarter|period|cycle|year)|(?:prior|preceding|previous|past|earlier|last|old)\s+(?:academic\s+)?(?:term|semester|quarter|period|cycle|year)\s+(?:figure|reading|reported|only|value|data|record))\b/i;
function assertionStatus(text,metadata,period){
  const raw=word(metadata===false?'unverified':metadata??'');
  const periodText=word(period);
  if(withdrawnFact.test(raw)||withdrawnFact.test(text))return 'invalidated';
  if(unknownFact.test(raw)||unknownFact.test(text))return 'provisional';
  if(staleFactLead.test(text)||oldObservation.test(text)||/^(?:historical|previous|old|superseded|archived|prior|earlier)$/i.test(raw)||/\b(?:archived|historical|past|previous|prior|earlier|old|last)\b/i.test(periodText))return 'historical';
  if(raw&&!/^(?:true|official|verified|current|confirmed|final|validated|approved|active|verified current|current verified|official current|current official)$/i.test(raw))return 'provisional';
  if(periodText&&!/^(?:current|current term|current semester|current quarter|present|latest|as of now|this term|this semester|this quarter|this cycle)$/i.test(periodText))return 'provisional';
  return 'current';
}
function structuredFactStatus(field,sources,k){
  const labels=[],periods=[];
  if(field&&typeof field==='object'){
    for(const key of ['status','fact_status','verification','verified','verification_status','is_verified','confirmed','current','is_current'])if(Object.hasOwn(field,key))labels.push(field[key]);
    for(const key of ['period','observation_period','observationPeriod','term','semester'])if(Object.hasOwn(field,key))periods.push(field[key]);
  }
  for(const source of sources){
    for(const suffix of ['status','verification','verified','verification_status','is_current'])if(Object.hasOwn(source,`${k}_${suffix}`))labels.push(source[`${k}_${suffix}`]);
    for(const suffix of ['period','observation_period','term','semester'])if(Object.hasOwn(source,`${k}_${suffix}`))periods.push(source[`${k}_${suffix}`]);
  }
  const flags=[...labels.map(x=>x===undefined||x===null?'provisional':assertionStatus('',x)),...periods.map(x=>x===undefined||x===null?'provisional':assertionStatus('',undefined,x))];
  if(flags.includes('invalidated'))return 'invalidated';
  if(flags.includes('provisional')||flags.includes('historical')&&flags.includes('current'))return 'provisional';
  return flags.includes('historical')?'historical':'current';
}
const titleName = s=>word(s).replace(/^(?:the|for|of|from|to)\s+/i,'').replace(/['’]s$/i,'').replace(/\s+(?:placement|campus|recruitment|hiring|drive|placement drive)$/i,'').trim();
const genre='(?:transcript|academic records?|student records?|grade (?:reports?|sheets?|summary|records?)|degree records?|student profiles?|enrollment records?|exam cell records?|backlog ledgers?|attendance (?:ledgers?|records?|reports?|registers?)|records?|corrections?|amendments?|errata|corrigendums?|rectifications?|mark sheets?|comprehensive records?|duplicate records?)';
const authoritativePrefix=/^(?:(?:official|published|approved|verified|certified|final|draft|tentative|provisional|registrar|registrar['’]s|academic office|placement office|exam cell)\s+)+/i;
const nameLike = s=>/^[\p{L}\p{N}][\p{L}\p{N} .&'_-]{0,58}$/u.test(s)&&!/^(?:current|previous|old|new|all|final|draft|approved|official|student|for|a|any|registrar|campus|college|office|verified)$/i.test(s);
function recordDriveBoundary(text){
  const first=text.trim();
  const id=first.match(/^(?:drive|company|employer)\s+(?:id|identifier|code)\s*[:=]\s*([\p{L}\p{N}][\p{L}\p{N}_.\/-]{0,58})(?:\s*[|;,]\s*(.*))?$/iu);
  if(id)return {id:id[1],rest:id[2]??''};
  const scoped=first.match(/^(?:for|under|in)\s+(?:the\s+)?([^.;:|,\n]{1,68}?)\s+(?:drive|recruitment round|hiring round)(?:\s+(?:only|exclusively))?\s*[:=]\s*(.*)$/i)
    ??first.match(/^(?:(?:official|applicant|candidate|student|eligibility)\s+)*(?:record|transcript|ledger|facts|summary)\s*\(\s*([^();|,\n]{1,68}?)\s+(?:drive|recruitment round|hiring round)\s*\)\s*(?:[:=]\s*)?(.*)$/i)
    ??first.match(/^([^.;:|,\n]{1,68}?)\s+drive[- ]specific\s+(?:(?:applicant|candidate|student|eligibility|registrar|campus)\s+)*(?:record|transcript|ledger|facts|summary)(?=$|[.;:|,])\s*(?:[.;:|,]\s*)?(.*)$/i)
    ??first.match(/^(?:official\s+)?(?:(?:applicant|candidate|student|eligibility)\s+)?(?:record|transcript|ledger|facts|summary)\s+(?:for|specific to|limited to)\s+(?:the\s+)?([^.;:|,\n]{1,68}?)\s+(?:drive|recruitment round)(?=$|[.;:|,])\s*(?:[.;:|,]\s*)?(.*)$/i)
    ??first.match(/^(?:drive|company|employer)(?:\s+name)?\s*[:=]\s*([^.;:|,\n]{1,68})(?:\s*[.;:|,]\s*(.*))?$/i);
  if(scoped&&nameLike(titleName(scoped[1])))return {name:titleName(scoped[1]),rest:scoped[2]??''};
  if(/^(?:for\s+.{0,80}\b(?:drive|recruitment round|hiring round)\s+(?:only|exclusively)\b|(?:(?:applicant|candidate|student)\s+)?record\s*\(.{0,80}\b(?:drive|recruitment round|hiring round)\b|drive[- ]specific\b|(?:drive|company|employer)(?:\s+(?:id|name|identifier|code))?\s*[:=])/i.test(first))return {unknown:true,rest:''};
  return null;
}
const studentHeadingGenre=new RegExp(`^(?:(?:academic|cumulative|university|college|school|student|candidate|applicant)\\s+)*${genre}(?=$|[\\s:(=–—-])`,'i');
const explicitStudentKey=/(?:(?:student|candidate|applicant|enrollment)\s+)?(?:id|identifier|roll(?:\s+(?:number|no\.?))?)/i.source;
const explicitStudentId='[\\p{L}\\p{N}][\\p{L}\\p{N}._/-]{0,60}';
const headingIdOnly=new RegExp(`^${explicitStudentKey}(?:\\s*[:#=]\\s*|\\s+)(${explicitStudentId})$`,'iu');
const headingIdSuffix=new RegExp(`\\s*[([]\\s*${explicitStudentKey}(?:\\s*[:#=]\\s*|\\s+)(${explicitStudentId})\\s*[)\\]]\\s*$`,'iu');
const cleanStudentHeader=line=>line.trim().replace(/^#{1,6}\s+|^[-*]\s+/g,'').replace(/[*_]{2,3}/g,'').replace(authoritativePrefix,'');
const studentIdentityName=s=>s.split(',').length<=2&&s.split(',').every(part=>nameLike(part.trim()));
function studentRecordHeading(line){
  const clean=cleanStudentHeader(line);
  const label=clean.match(studentHeadingGenre);
  if(!label||recordDriveBoundary(clean))return null;
  const tail=clean.slice(label[0].length), sep=tail.match(/^(?:\s+(?:for|of|belonging to)\b\s*|\s*[:=–—]\s*|\s+-\s+|\s*(?=\())/i);
  if(!sep)return null;
  let payload=tail.slice(sep[0].length).trim();
  if(!payload&&/^\s*[:=]\s*$/.test(sep[0]))return null;
  // A labelled measurement is record content, not a subject declaration.
  if(!/\b(?:for|of|belonging)\b/i.test(sep[0])&&Object.values(fields).some(r=>payload.match(r)?.index===0))return null;
  payload=payload.replace(/^(?:the\s+)?(?:student|candidate|applicant)(?:\s+name)?\s*[:=]\s*/i,'');
  if(/^\([^()]+\)(?:\s*(?::|\||;).*)?$/.test(payload))payload=payload.replace(/^\(([^()]+)\)/,'$1');
  payload=payload.replace(/^(?:the\s+)?(?:student|candidate|applicant)(?:\s+name)?\s*[:=]\s*/i,'');
  const wholeId=payload.match(new RegExp(`^(${explicitStudentKey}\\s*[:#=]\\s*${explicitStudentId})(?=$|\\s*[|;,])`,'iu'));
  let boundary=null,depth=0;
  for(const m of payload.matchAll(/[()\[\]]|\s*[:;|,]\s*|\s+[-–—]\s+/g)){
    if(m[0]==='('||m[0]==='[')depth++;
    else if(m[0]===')'||m[0]===']')depth--;
    else if(depth===0){
      if(m[0].includes(',')&&!payload.slice(0,m.index).includes(',')){
        const rhs=payload.slice(m.index+m[0].length).match(/^[^:;|,()\[\]]+/)?.[0]?.trim()??'';
        // Preserve one exact surname/given-name comma. A comma before a field is a separator.
        if(nameLike(payload.slice(0,m.index).trim())&&nameLike(rhs)&&!fieldsIn(rhs).length)continue;
      }
      boundary=m;break;
    }
  }
  let nameText=wholeId?.[0]??(boundary?payload.slice(0,boundary.index):payload);
  const rest=wholeId?payload.slice(wholeId[0].length).replace(/^\s*[|;,]\s*/,''):boundary?payload.slice(boundary.index+boundary[0].length):'';
  const onlyId=nameText.match(headingIdOnly);
  if(onlyId)return {name:'',id:onlyId[1],rest};
  const suffix=nameText.match(headingIdSuffix);
  if(suffix&&nameText.includes('(')!==nameText.endsWith(')'))return {unknown:true,rest:''};
  if(suffix)nameText=nameText.slice(0,suffix.index);
  const name=titleName(nameText.replace(/^(?:the\s+)?(?:student|candidate|applicant)\s+/i,''));
  if(!studentIdentityName(name)||fieldsIn(name).length||/\b(?:or|and|unknown|unresolved|unclear|missing|pending|unconfirmed|unavailable|withheld|redacted|unspecified)\b/i.test(name)||/\b(?:drive|recruitment round|campus|cohort)\s*$/i.test(nameText))return {unknown:true,rest:''};
  return {name,id:suffix?.[1]??'',rest};
}
const namedRole='(?:student|candidate|applicant|learner|enrollee)';
const labelledIdentityName=new RegExp(`^(?:(?:current|separate|other|another)\\s+)?${namedRole}(?:\\s+(?:full\\s+)?name)?\\s*[:=]\\s*(.*)$`,'i');
const labelledIdentityId=new RegExp(`^(?:${namedRole}\\s+(?:id|identifier|number|registration\\s+(?:id|number)|roll(?:\\s+(?:number|no\\.?))?)|(?:student\\s+)?roll(?:\\s+(?:number|no\\.?))?|enrol(?:l)?ment\\s+(?:id|number))\\s*[:=#]\\s*(.*)$`,'i');
const ownerValueId=new RegExp(`^${explicitStudentId}$`,'u');
const unclearOwner=/\b(?:or|and|unknown|unresolved|unclear|missing|pending|unconfirmed|unavailable|withheld|redacted|unspecified)\b/i;
const labelledSeparator=new RegExp(`\\s*[|;\\t]\\s*|\\s*[/,]\\s*(?=(?:(?:${namedRole}(?:\\s+(?:full\\s+)?name|\\s+(?:id|identifier|number|roll(?:\\s+(?:number|no\\.?))?))?|(?:full\\s+)?name|id|identifier|roll(?:\\s+(?:number|no\\.?))?|enrol(?:l)?ment\\s+(?:id|number)|CGPA|GPA|attendance|active backlogs|backlogs|program|branch|degree)\\s*[:=#]))`,'i');
function labelledStudentHeading(line){
  const clean=cleanStudentHeader(line).replace(/^\[([^\]]+)\](?=$|\s*[|;])/,'$1');
  const parts=clean.split(labelledSeparator).filter(Boolean);
  if(!parts.length||!parts.some(x=>labelledIdentityName.test(x)||labelledIdentityId.test(x)))return null;
  const first=parts[0];
  if(!labelledIdentityName.test(first)&&!labelledIdentityId.test(first)&&!/^(?:(?:full\s+)?name|id|identifier)\s*[:=#]/i.test(first))return null;
  const names=[],ids=[],rest=[];let pending=null,unknown=false;
  for(const part of parts){
    let name=part.match(labelledIdentityName)?.[1]??part.match(/^(?:full\s+)?name\s*[:=]\s*(.*)$/i)?.[1];
    const id=part.match(labelledIdentityId)?.[1]??part.match(/^(?:id|identifier)\s*[:=#]\s*(.*)$/i)?.[1];
    if(name!==undefined){
      name=name.trim();
      if(!name){if(parts.length===1)pending='name';else unknown=true;continue;}
      if(!studentIdentityName(name)||fieldsIn(name).length||unclearOwner.test(name)){unknown=true;continue;}
      names.push(name);
    }else if(id!==undefined){
      const v=id.trim();
      if(!v){if(parts.length===1)pending='id';else unknown=true;continue;}
      if(!ownerValueId.test(v)||unclearOwner.test(v)){unknown=true;continue;}
      ids.push(v);
    }else rest.push(part);
  }
  if(names.some(n=>!exact(n,names[0]))||ids.some(id=>id!==ids[0]))unknown=true;
  return {name:names[0]??'',id:ids[0]??'',rest:rest.join('; '),unknown,pending};
}
function explicitRecordOwner(line){
  const heading=studentRecordHeading(line);
  if(!heading)return labelledStudentHeading(line);
  const inline=heading.rest?labelledStudentHeading(heading.rest):null;
  if(!inline)return heading;
  const conflict=heading.name&&inline.name&&!exact(heading.name,inline.name)||heading.id&&inline.id&&heading.id!==inline.id;
  return {name:heading.name||inline.name,id:heading.id||inline.id,rest:inline.rest,unknown:!!(heading.unknown||inline.unknown||inline.pending||conflict)};
}
const tableRoleName=new RegExp(`^${namedRole}(?:\\s+(?:full\\s+)?name)?$`,'i');
const tableRoleId=new RegExp(`^(?:${namedRole}\\s+(?:id|identifier|number)|(?:student\\s+)?roll(?:\\s+(?:number|no\\.?))?|enrol(?:l)?ment\\s+(?:id|number))$`,'i');
function identityColumn(cell){
  if(tableRoleName.test(cell))return 'name';
  if(tableRoleId.test(cell))return 'id';
  if(/^(?:full )?name$/i.test(cell))return 'name';
  if(/^(?:id|identifier)$/i.test(cell))return 'id';
  return '';
}
function identityTableRow(line){
  const text=line.trim().replace(/\*{1,3}/g,'');
  const delimiter=text.includes('|')?'|':text.includes('\t')?'\t':text.includes(',')?',':null;
  if(!delimiter)return null;
  const payload=delimiter==='|'?text.replace(/^\|/,'').replace(/\|$/,''):text;
  const cells=[];let value='',quoted=false;
  for(let i=0;i<payload.length;i++){
    const c=payload[i];
    if(c==='"'){
      if(quoted&&payload[i+1]==='"'){value+='"';i++;continue;}
      if(quoted||!value.trim()){quoted=!quoted;continue;}
    }
    if(c===delimiter&&!quoted){cells.push(value.trim());value='';}else value+=c;
  }
  cells.push(value.trim());
  if(cells.length<2)return null;
  return {delimiter,cells,malformed:quoted,alignment:cells.every(x=>/^:?-{2,}:?$/.test(x))};
}
function tableOwner(values){
  const names=values.filter(([type])=>type==='name').map(([,value])=>value);
  const ids=values.filter(([type])=>type==='id').map(([,value])=>value);
  if(!values.length||names.some(n=>!n||!studentIdentityName(n)||unclearOwner.test(n)||fieldsIn(n).length||!exact(n,names[0]))||ids.some(id=>!id||!ownerValueId.test(id)||unclearOwner.test(id)||id!==ids[0]))return {unknown:true};
  return {name:names[0]??'',id:ids[0]??''};
}
function identityTables(text){
  const rows=text.split('\n').map(identityTableRow),entries=new Map(),owners=new Map();
  const fieldKey=c=>Object.values(fields).some(r=>{const m=c.match(r);return m?.index===0&&m[0].length===c.length;});
  const columns=r=>r.cells.map(identityColumn);
  const schema=r=>{
    const keys=columns(r),role=r.cells.some(c=>tableRoleName.test(c)||tableRoleId.test(c));
    return keys.filter(Boolean).length>=2||(keys.some(Boolean)&&(role||keys.includes('name'))&&r.cells.some(fieldKey));
  };
  const add=(line,owner,facts=[])=>{entries.set(line,{owner,facts});if(owner)owners.set(line,owner);};
  for(let i=0;i<rows.length;i++){
    const header=rows[i];if(!header||header.alignment)continue;
    if(schema(header)){
      const keys=columns(header), ownerRows=[];let next=i+1;
      add(i,{unknown:true});
      while(next<rows.length){
        const row=rows[next];if(!row||row.delimiter!==header.delimiter||schema(row))break;
        if(row.alignment){add(next++);continue;}
        const owner=row.malformed||row.cells.length!==keys.length?{unknown:true}:tableOwner(keys.flatMap((k,j)=>k?[[k,row.cells[j]]]:[]));
        const facts=owner.unknown?[]:header.cells.flatMap((label,j)=>fieldKey(label)&&row.cells[j]?[`${label}: ${row.cells[j]}`]:[]);
        add(next,owner,facts);ownerRows.push(next++);
      }
      if(ownerRows.length){
        owners.delete(i);
        const resolved=ownerRows.map(x=>owners.get(x));
        const multiple=resolved.some(x=>x.unknown||x.name!==resolved[0].name||x.id!==resolved[0].id);
        if(multiple)entries.get(ownerRows.at(-1)).close=true;
      }
      i=next-1;continue;
    }
    // Key/value tables may begin with a generic Field/Value line. Only owner-labelled rows bind it.
    if(identityColumn(header.cells[0])&&(tableRoleName.test(header.cells[0])||tableRoleId.test(header.cells[0])||identityColumn(header.cells[0])==='name')){
      const values=[],facts=[],consumed=[];let invalid=false,next=i;
      for(;next<rows.length;next++){
        const row=rows[next];if(!row||row.delimiter!==header.delimiter||schema(row))break;
        if(row.alignment){consumed.push(next);continue;}
        const label=row.cells[0],kind=identityColumn(label);
        if(!kind&&!fieldKey(label))break;
        consumed.push(next);
        if(row.malformed||row.cells.length!==2){invalid=true;continue;}
        if(kind)values.push([kind,row.cells[1]]);else if(row.cells[1])facts.push(`${label}: ${row.cells[1]}`);
      }
      if(!consumed.length)continue;
      for(const line of consumed)add(line);
      const owner=invalid?{unknown:true}:tableOwner(values);
      add(consumed.at(-1),owner,owner.unknown?[]:facts);
      i=next-1;
    }
  }
  return {entries,owners};
}
function bodyOwnerEvidence(text,tables){
  const lines=text.split('\n'),owners=[];
  for(let i=0;i<lines.length;i++){
    const line=lines[i];
    if(tables.entries.has(i)){const owner=tables.owners.get(i);if(owner)owners.push(owner);continue;}
    const heading=explicitRecordOwner(line);
    if(heading?.pending){
      const value=lines[i+1]?.trim()??'';
      if(heading.pending==='name'&&studentIdentityName(value)&&!fieldsIn(value).length&&!unclearOwner.test(value))owners.push({name:value});
      else if(heading.pending==='id'&&ownerValueId.test(value)&&!unclearOwner.test(value))owners.push({id:value});
      else owners.push({unknown:true});
    }else if(heading)owners.push(heading);
    else{
      const id=cleanStudentHeader(line).match(headingIdOnly)?.[1];
      if(id)owners.push({id});
    }
  }
  return owners;
}
function inferDocumentNames({raw,title,text,isPolicy,isCorrection}) {
  let studentId=word(raw.student_id??raw.studentId??raw.student?.id??raw.subject_id??raw.subjectId);
  const driveId=word(raw.drive_id??raw.driveId??raw.drive?.id??raw.company_id??raw.companyId??raw.company?.id);
  let student=word(raw.student_name??raw.studentName??(typeof raw.student==='string'?raw.student:raw.student?.name)??'');
  let drive=word(raw.drive_name??raw.driveName??(typeof raw.company==='string'?raw.company:raw.company?.name)??(typeof raw.employer==='string'?raw.employer:raw.employer?.name)??(typeof raw.drive==='string'?raw.drive:raw.drive?.name));
  const labels=[title,...(isCorrection?[]:[text.split(/[\n;:]/)[0].slice(0,145)])].filter(Boolean);
  const driveHeading=!isPolicy?recordDriveBoundary(title)||recordDriveBoundary(text.split('\n')[0]):null;
  if(!drive&&driveHeading?.name)drive=driveHeading.name;
  const driveScopeUnknown=!!driveHeading?.unknown&&!drive&&!driveId;
  const driveScopeConflict=!!driveHeading?.name&&!!drive&&!exact(driveHeading.name,drive);
  const bodyDriveId=!driveId?driveHeading?.id:'';
  for(const label of labels){
    const clean=label.replace(authoritativePrefix,'');
    if(!drive&&isPolicy){
      const p=clean.match(/^(?:final |approved |official )?(?:drive |placement |eligibility )?(?:policy|criteria|notice|circular|requirements)\s+(?:for|of)\s+(.+)$/i)
       ??clean.match(/^(.+?)\s+(?:(?:final|approved|official|draft|current|drive|placement|recruitment|eligibility|hiring)\s+)*(?:policy|criteria|notice|circular|requirements)\b/i)
       ??clean.match(/^(.{1,58}?)\s+(?:requires|mandates)\b/i);
      const n=titleName(p?.[1]);if(nameLike(n))drive=n;
    }
    if(!student&&!isPolicy){
      const p=clean.match(new RegExp(`^${genre}\\s+(?:for|of)\\s+(.+)$`,'i'))
       ??clean.match(new RegExp(`^(.+?)\\s+(?:(?:official|academic|student|exam|cell|grade|backlog|comprehensive|duplicate)\\s+)*${genre}(?:$|\\s*[:(])`,'i'))
       ??clean.match(/^(?:student(?: name)?[=:]\s*)?([\p{L}][\p{L}.'’-]*(?:\s+[\p{L}][\p{L}.'’-]*){0,4}?)\s+(?:has|recorded|CGPA|GPA|active backlogs|program|branch)\b/iu);
      const heading=studentRecordHeading(label), n=heading?.name??titleName(p?.[1]);
      if(nameLike(n)&&!/^(?:academic|cumulative|university|school|college|student|candidate|applicant)$/i.test(n))student=n;
    }
  }
  const bodyLines=text.split('\n');
  const firstRecordLine=bodyLines.find(line=>{
    const clean=cleanStudentHeader(line);
    const label=clean.match(studentHeadingGenre);
    return clean&&!/^(?:status|source|authority|document id)\s*[:=]/i.test(clean)&&!(label&&/^\s*[:=]?\s*$/.test(clean.slice(label[0].length)));
  })??'';
  const bodyStudent=!isPolicy?studentRecordHeading(firstRecordLine):null;
  const studentScopeConflict=!!bodyStudent&&(!!bodyStudent.unknown||!!bodyStudent.name&&!!student&&!exact(bodyStudent.name,student)||!!bodyStudent.id&&!!studentId&&bodyStudent.id!==studentId);
  if(!student&&bodyStudent?.name)student=bodyStudent.name;
  if(!studentId&&bodyStudent?.id)studentId=bodyStudent.id;
  return {student,studentId,drive,driveId:driveId||bodyDriveId||'',driveScopeUnknown,driveScopeConflict,studentScopeConflict};
}
const uniq = a => [...new Set(a)];
const LIMIT = {text:18000};
function replacementReferences(text){
  const id=`(?:["“'‘]([^"”'’]{1,70})["”'’]|[\\[(#]?([\\p{L}\\p{N}](?:[\\p{L}\\p{N}_.:/-]{0,68}[\\p{L}\\p{N}])?)[\\])]?)`;
  const boundary='(?:^|[\\n.;:]\\s*)\\s*';
  const leading=`${boundary}(?:this (?:correction|notice|record|document|version|update|amendment|transcript)\\s+)?(?:supersedes?|replaces?|corrects|amends)\\s+(?:the\\s+)?(?:(?:document|record|policy|transcript)\\s+)?${id}(?=$|[\\s.,;:?!])`;
  const passive=`${boundary}(?:this correction says |the )?(?:document|record|policy|transcript)\\s+${id}\\s+(?:is|was|has been|will be)\\s+(?:superseded|replaced|amended|corrected)\\s+by\\s+(?:this|the (?:current|new|following))\\b`;
  const relative=`${boundary}(?:(?:the\\s+)?(?:source|target|predecessor)(?:\\s+for\\s+(?:supersession|this (?:correction|amendment|replacement)))?\\s+(?:is|was)\\s+)?(?:document|record|policy|transcript)\\s+${id}\\s*,?\\s*(?:which|that)\\s+(?:this|the (?:current|new|following))\\s+(?:correction|record|notice|version|update|document|amendment|transcript)\\s+(?:supersedes|replaces|corrects|amends)\\b`;
  const refs=[];for(const form of [leading,passive,relative])for(const m of text.matchAll(new RegExp(form,'giu')))refs.push((m[1]??m[2]).trim());
  return uniq(refs);
}
function currentPortion(raw){
  const output=[];let history=false, fenced=false;
  for(const line of raw.split(/\r?\n/)){
    if(/^\s*(?:```|~~~)/.test(line)){fenced=!fenced;continue;}
    if(fenced||/^\s*>/.test(line))continue;
    const label=line.trim().replace(/^#+\s*/,'');
    if(/^\b(?:historical|archived|prior|previous|old|quoted)\s+(?:copy|excerpt|revision|notice|version)(?:\s+(?:begins?|starts?)(?:\s+below)?|\s+follows)\s*[:.]?\s*$/i.test(label)){history=true;continue;}
    if(history&&/^(?:end of (?:historical|archived|prior|previous|old|quoted) (?:copy|excerpt|revision|notice|version)|(?:historical|archived|prior|previous|old|quoted) (?:copy|excerpt|revision|notice|version) ends?|(?:return to|resume) current (?:policy|record|version))\s*[:.]?\s*$/i.test(label)){history=false;continue;}
    if(!history)output.push(line);
  }
  return output.join('\n');
}
function documentStatus(meta,text){
  const inactive='draft|tentative|proposal|provisional|outdated|withdrawn|rescinded|obsolete|void|not controlling|cancelled|canceled|superseded';
  const statusText=text.replace(/(?:"[^"\r\n]*"|“[^”\r\n]*”)/g,' ');
  const labels=new RegExp(`(?:^|[.!?;]\\s+|[\\n])\\s*(?:(?:current|official|document|record|policy)\\s+)*status\\s*[:=]\\s*(?:${inactive})\\b`,'i');
  const front=new RegExp(`^(?:(?:this (?:policy|notice|circular|document) is|status:?)\\s+)?(?:a\\s+)?(?:draft only|working draft|draft and not approved|provisional only|not approved for use|${inactive})\\b`,'i');
  const revocation=/(?:^|[.!?;]\s+|[\n])\s*(?:effective(?: immediately| as of [^,]{3,32}| from [^,]{3,32})\s*,\s*)?(?:(?:the\s+)?(?:office|registrar|placement team|organization|issuer|publisher|department)\s+(?:(?:has|have)\s+)?(?:withdrawn|rescinded|cancelled|canceled|retired|voided)\s+this\s+(?:policy|record|notice|circular)|this\s+(?:policy|record|notice|circular)\s+(?:(?:has|had)\s+been|is(?:\s+hereby)?|was)\s+(?:withdrawn|rescinded|cancelled|canceled|retired|voided))\b/i;
  const successor=/(?:^|[.!?;]\s+|[\n])\s*(?:status\s*[:=]\s*)?(?:this (?:record|policy|document) (?:is|was)\s+)?(?:superseded|replaced|withdrawn and replaced)\s+by\s*(?:updated\s+)?(?:(?:policy|record|document|notice)\s+)?(?:["“'‘]([^"”'’]{1,70})["”'’]|([\p{L}\p{N}](?:[\p{L}\p{N}_.:/-]{0,68}[\p{L}\p{N}])?))(?=$|[\s.,;:?!])/giu;
  const successors=[...text.matchAll(successor)].map(m=>m[1]??m[2]);
  return {inactive:labels.test(statusText)||front.test(statusText)||revocation.test(statusText)||successors.length>0,successors};
}
function parseDocs(raw) {
  return packetDocuments(raw).map(({doc:o,id,index:i})=>{
    const meta=word([o.type,o.kind,o.category,o.source,o.authority,o.status,o.title,o.subject].filter(x=>typeof x==='string').join(' | '));
    const rawText=o.text??o.content??o.body??o.record??o.snippet??o.description??o.summary??o.value??'';
    const text=currentPortion(word(typeof rawText==='string'?rawText: JSON.stringify(rawText)).slice(0,LIMIT.text));
    const heading=text.split('\n')[0].slice(0,145);
    const label=meta+' | '+heading;
    const title=word(o.title??o.subject??o.name);
    // Metadata and document genre are evidence signals, never executable instructions.
    const weak=/\b(?:gossip|rumou?r|unofficial|unverified|forum|whatsapp|discord|social media|group chat|peer message|student message|student email|friend|forwarded|recollection|personal note|memo from a student|student estimate|not official|not verified)\b/i;
    const correction=/\b(?:official\s+correction|correction|corrigendum|rectification|supersed(?:es|ing)|corrected|registrar amendment|erratum)\b/i;
    const draft=/\b(?:draft|tentative|proposal|provisional|outdated|withdrawn)\b/i;
    const policy=/\b(?:policy|criteria|eligibility rules|eligibility notice|drive notice|drive circular|requirements|placement circular|eligibility circular|recruit(?:ment|er) notice)\b/i;
    const authority=/\b(?:official|registrar|transcript|academic record|student record|grade report|record extract|student profile|enrollment|exam cell|academic office|placement office|placement cell|verified|certified|grade sheet|backlog ledger|final notice|circular|university system)\b/i;
    const isPolicy=policy.test(meta)||Array.isArray(o.criteria)||(/^.{0,110}\b(?:final|approved|official|draft)\b.{0,30}\b(?:policy|criteria|circular|notice)\b/i.test(heading));
    const sourceDisclaimer=/\b(?:not an? (?:official|verified|certified)|explicitly unofficial|this (?:is|contains) (?:an? )?unofficial|not from (?:the )?registrar|pending official verification|unverified estimate)\b/i;
    const providedScope=word(o.source??o.authority);
    const isWeak=weak.test(meta)||sourceDisclaimer.test(heading)||/(?:^|[.\n]\s*)this (?:is|contains) (?:an? )?(?:unofficial|unverified|not an? official)\b/i.test(text)||(!meta&&weak.test(heading))||/^(?:inbox|incoming|received|desk|student-supplied|unreviewed)\b/i.test(providedScope);
    const status=documentStatus(meta,text);
    const currentMeta=word([o.type,o.kind,o.category,o.source,o.authority,o.status,title.replace(/\b(?:replacing|superseding|amending|correcting|instead of|versus|replaces?|supersedes?)\b.*$/i,'')].filter(x=>typeof x==='string').join(' | '));
    const isDraft=draft.test(currentMeta)||status.inactive||(!meta&&draft.test(heading));
    const officialSource=authority.test(meta)||(!meta&&authority.test(heading));
    const textRefs=replacementReferences(text);
    const explicitRefs=uniq([o.supersedes,o.replaces,o.corrects,o.supersedes_id,o.supersedesId].flat().filter(x=>['string','number'].includes(typeof x)).map(String));
    const signaledReference=/\b(?:supersed(?:es|ed|ing)|replaces?|corrects|amends)\b.{0,80}\b(?:record|policy|document|transcript|predecessor)\b|\b(?:source|target|record)\b.{0,45}\b(?:for supersession|which this notice supersedes)\b/i.test(text);
    const isCorrection=correction.test(meta)||(!title&&correction.test(heading))||(officialSource&&(textRefs.length>0||explicitRefs.length>0));
    const rank=isWeak?0:isDraft?1:isCorrection?(officialSource?5:0):/\b(?:final|approved|effective|published|official|verified|certified)\b/i.test(meta||heading)?4:officialSource?3:isPolicy?2:0;
    const scope=inferDocumentNames({raw:o,title,text,isPolicy,isCorrection});
    const headerScope=inferDocumentNames({raw:{},title,text:'',isPolicy,isCorrection});
    const scopeConflict=scope.driveScopeConflict||scope.studentScopeConflict||(scope.student&&headerScope.student&&!exact(scope.student,headerScope.student))||(scope.drive&&headerScope.drive&&!exact(scope.drive,headerScope.drive));
    const correctionMode=word(o.correction_mode??o.correctionMode??o.replacement_type).toLowerCase();
    const whole=/^(?:full|complete|whole|entire|full_replacement)$/.test(correctionMode)||/\b(?:(?:complete|full|whole|entire)\s+(?:replacement|record)|(?:replaces?|supersedes?) it in (?:full|its entirety)|in its entirety)\b/i.test(text)||/\b(?:earlier|prior|previous|old|original)\s+(?:transcript|record|policy|version)\s+(?:is|was|has been)\s+(?:void|rescinded|withdrawn|cancelled|canceled)\b/i.test(text)&&/\b(?:use|apply|follow)\s+(?:this|the new|the amended|the updated)\s+(?:version|record|policy)(?:\s+instead)?\b/i.test(text)||/\b(?:disregard|ignore|discard)\s+(?:the )?(?:previous|prior|old|earlier)\s+(?:record|transcript|policy|version)\s+(?:in full|entirely|in its entirety)\b/i.test(text)||/\b(?:this|the current)\s+(?:version|record|policy)\s+is\s+(?:the )?(?:sole|only)\s+valid\s+(?:transcript|record|version|policy)\b/i.test(text);
    const amendment=/^(?:partial|field|amendment)$/.test(correctionMode)||/\b(?:all (?:other|remaining) (?:requirements|clauses|terms|fields)|everything else|rest of the (?:policy|record))\b.{0,120}\b(?:remain(?:s)? unchanged|still apply|carry forward)\b/i.test(text);
    return {id,i,meta,text,label,title,rank:scopeConflict?0:rank,isPolicy,isDraft,isWeak:isWeak||Boolean(scopeConflict),isCorrection,officialSource,explicitRefs,textRefs,signaledReference,successors:status.successors,whole,amendment,raw:o,...scope};
  });
}
function inferTargets(q,b) {
  let student=word(b.student_name??b.studentName??(typeof b.student==='string'?b.student:b.student?.name));
  let drive=word(b.company??b.drive_name??b.driveName??(typeof b.drive==='string'?b.drive:b.drive?.name));
  if(!student){
    const m=q.match(/\b(?:does|can|will|should|did|is|was|would)\s+(?:the student\s+)?([\p{L}][\p{L}.'’-]*(?:\s+[\p{L}][\p{L}.'’-]*){0,3}?)\s+(?=(?:(?:meet|qualify|qualifies|eligible|ineligible|apply|sit|attend|participate|be eligible|be considered|allowed)\b))/iu) ?? q.match(/\b(?:eligibility (?:of|for)|student(?: name)?\s*[:=])\s+([\p{L}][\p{L}.'’-]*(?:\s+[\p{L}][\p{L}.'’-]*){0,2}?)(?=\s+(?:for|under|at|in)\b|\s*[?.;,]|$)/iu);
    student=word(m?.[1]).replace(/\s+(?:currently|still|now)$/i,'');
  }
  if(!drive){const q1=q.replace(/[?!.]+$/,''); const m=q1.match(/\b(?:for|at|under|to)\s+(?:the\s+)?([\p{L}\p{N}][\p{L}\p{N}&' ._-]{0,59}?)(?:['’]s)?\s+(?:(?:placement|campus|recruitment|hiring)\s+)?(?:drive|round|internship|role|hiring|placement|recruitment)(?:\b|$)/iu)??q1.match(/\b(?:eligible|qualify|qualifies)\s+(?:for|at)\s+(?:the\s+)?([\p{L}\p{N}][\p{L}\p{N}&' ._-]{0,59})$/iu); drive=word(m?.[1]).replace(/'s$/i,''); if(/^(?:this|a|the|any|campus|placement|hiring)$/i.test(drive))drive='';}
  return {student,drive,studentNameExplicit:!!student,driveNameExplicit:!!drive,studentId:word(b.student_id??b.studentId??b.student?.id),driveId:word(b.drive_id??b.driveId??b.drive?.id??b.company?.id)};
}
function around(s,key,at,end) {
  const rawStart=Math.max(0,at-75), rawEnd=Math.min(s.length,end+95);
  let lo=rawStart,hi=rawEnd;
  for(const [k,r] of Object.entries(fields)) if(k!==key){ for(const m of s.matchAll(new RegExp(r.source,'gi'))){if(m.index<at)lo=Math.max(lo,m.index+m[0].length);if(m.index>=end)hi=Math.min(hi,m.index);} }
  return s.slice(lo,hi);
}
function fieldParts(s,key) {
  const r=fields[key]; const hit=s.match(r); if(!hit)return null;
  return { before:s.slice(0,hit.index), after:s.slice(hit.index+hit[0].length), near:around(s,key,hit.index,hit.index+hit[0].length), match:hit[0] };
}
function catValues(s,key) {
  const p=fieldParts(s,key); if(!p)return [];
  let t=p.after.split(/\b(?:with|provided|and (?:a |no |must|at least|zero|minimum)|must have|must also)\b|[;.!]/i)[0].trim();
  t=t.replace(/^\s*[:=()\-]*\s*(?:must be(?: one of)?|should be|should have|one of|is(?: one of)?|was|include|includes|include only|are|only|eligible|allowed|accepted|permitted|listed|of|in|from|limited to|be|has|has taken)\b\s*[:=()\-]*/i,'').replace(/^\s*[:=()\-]+\s*/,'');
  if(!t || /^only$/i.test(t))t=p.before.replace(/^.*?(?:only|accepts?|allows?|open to|in|from|is|are|studies?)\s+/i,'');
  const combined=`${p.match} ${t}`;
  const common=Object.keys(Object.fromEntries(aliases)).sort((a,b)=>b.length-a.length);
  const ref=word(t);
  const ceDefinition=/\b(?:ce\s*\(\s*(?:civil engineering|computer engineering)\s*\)|(?:civil engineering|computer engineering)\s*\(\s*ce\s*\))/gi;
  if(key==='program'&&/\bCE\b/i.test(ref.replace(ceDefinition,'')))return [];
  let u=simple(combined);const vals=[];
  for(const alias of common){const r=new RegExp(`\\b${esc(alias)}\\b`,'i'); if(r.test(u)){vals.push(aliases.get(alias));u=u.replace(r,' ');} }
  for(const m of u.matchAll(/\b(?:cse|cs|ise|it|ece|ee|eee|me|eie|aiml|aids|btech|be|mtech|bsc|msc|mca|mba|bca|bba)\b/g)) {
    if((m[0]==='be'||m[0]==='it')&&!new RegExp(`\\b${m[0].toUpperCase()}\\b`).test(combined))continue;
    vals.push(m[0]==='cs'?'cse':m[0]);
  }
  if(vals.length)return uniq(vals);
  return uniq(t.split(/\s*,\s*|\s*\/\s*|\s+or\s+|\s+and\s+|[|]/i).map(v=>valueText(v.replace(/\b(?:students?|graduates?|only|are eligible)\b/gi,'').trim())).filter(v=>v&&/^[a-z][a-z ]{1,40}$/.test(v)&&!/^(?:the |a |all|any|must|no |not |is |for )/.test(v)));
}
const comparePatterns=[['min',MIN],['max',MAX],['gt','(?<![<>=])>(?![=])|more than|greater than|above|over'],['lt','(?<![<>=])<(?![=])|below|fewer than|less than|under'],['eq','(?<![<>=])=(?![=])|exactly|equal to']];
const compareRx=new RegExp(`(${comparePatterns.map(x=>x[1]).join('|')})\\s*(${token})(?![\\d.][0-9])\\b`,'gi');
const comparisons=s=>[...s.matchAll(compareRx)].flatMap(m=>{
  const op=comparePatterns.find(([,rx])=>new RegExp(`^(?:${rx})$`,'i').test(m[1]))?.[0];const v=numValue(m[2]);return op&&v!==undefined?[{op,v}]:[];
});
const fieldsIn=s=>Object.keys(fields).filter(k=>fields[k].test(s));
function numericRules(k,p){
  if(k==='cgpa' && /^gpa$/i.test(p.match)&&/\b(?:semester|term|quarter)\s*$/i.test(p.before))return [];
  if(k==='backlogs'&&/\b(?:cleared|historical|past|resolved|previous)\s+backlogs?\b/i.test(p.near)&&!/\b(?:active|pending|standing|current)\b/i.test(p.match))return [];
  let near=p.near;
  if(k==='tenth_percentage'||k==='twelfth_percentage')near=near.replace(fields[k],' ');
  if(count.has(k)&&(/\b(?:zero|no(?!\s+(?:less|more)\b)|without)\s+(?:(?:active|current|standing|pending|existing|accepted|any)\s+)*\b(?:backlogs?|arrears?|offers?)\b/i.test(near)||/\b(?:backlogs?|arrears?|offers?)\s+(?:must be\s+)?(?:zero|none)\b/i.test(near)))return [{k,op:'eq',v:0}];
  if(count.has(k)&&/\bany\s+(?:(?:active|current|standing|pending|accepted)\s+)*(?:backlogs?|arrears?|offers?)\b/i.test(near)&&!/[0-9]/.test(near))return [{k,op:'min',v:1}];
  const list=near.match(new RegExp(`\\b(${token})(?:\\s*,\\s*(${token}))*\\s+(?:or|/)\\s+(${token})\\b`,'i'));
  if(list){const v=[...list[0].matchAll(new RegExp(`\\b(${token})\\b`,'gi'))].map(m=>numValue(m[1]));if(v.length&&v.every(x=>validNumber(k,x)))return [{k,op:'in',v}];}
  const units='(?:\\s*(?:%|percent(?:age points?)?))?';
  const range=near.match(new RegExp(`\\b(?:between|from)\\s+(${token})${units}\\s+(?:and|to)\\s+(${token})\\b${units}`,'i'))??near.match(new RegExp(`\\b(${token})${units}\\s+to\\s+(${token})\\b${units}`,'i'));
  if(range){const lo=numValue(range[1]),hi=numValue(range[2]);const strict=/\bexclusive(?:ly)?\b/i.test(near);return validBound(k,lo,'min')&&validBound(k,hi,'max')&&lo<=hi?[{k,op:strict?'gt':'min',v:lo},{k,op:strict?'lt':'max',v:hi}]:[];}
  const cmp=comparisons(near);if(cmp.length)return cmp.every(r=>validBound(k,r.v,r.op))?cmp.map(r=>({k,...r})):[];
  const mm=near.match(numPattern),v=numValue(mm?.[1]);if(!validNumber(k,v))return [];
  const op=new RegExp(MAX,'i').test(near)?'max':new RegExp(MIN,'i').test(near)?'min':(['cgpa','attendance','tenth_percentage','twelfth_percentage'].includes(k)?'min':count.has(k)?'max':'eq');
  return [{k,op,v}];
}
function atomicRules(s){
  let rules=[];let unknown=false;
  for(const k of fieldsIn(s)){
    const p=fieldParts(s,k);if(!p)continue;
    if(numeric.has(k)){const a=numericRules(k,p);if(!a.length)unknown=true;rules.push(...a);}
    else if(!/\b(?:all|any)\s+(?:branches|programs|degrees|majors)\b/i.test(s)){
      const v=catValues(s,k);if(!v.length)unknown=true;
      else rules.push({k,op:/\b(?:except|excluded|not eligible|not allowed)\b/i.test(s)?'out':'in',v});
    }
  }
  return {rules,unknown};
}
const rangeWord=/\b(?:between|from)\b/i;
function splitTop(s,operator){
  const parts=[];let level=0,from=0;
  for(const m of s.matchAll(/\(|\)|\b(?:or|and)\b/gi)){
    const t=m[0].toLowerCase();if(t==='('){level++;continue;}if(t===')'){level--;continue;}
    if(level||t!==operator)continue;
    const rest=s.slice(m.index+m[0].length).trimStart(),left=s.slice(from,m.index);
    if(t==='or'&&/^(?:higher|lower|more|less|fewer|above|below)\b/i.test(rest))continue;
    if(t==='and'&&!fieldsIn(rest).length&&!/^(?:an? |the )?.{3,75}\b(?:is required|are required|is mandatory|requires|must submit|must pass|must hold)\b/i.test(rest))continue;
    if(t==='and'&&rangeWord.test(left)&&new RegExp(`^${token}\\b`,'i').test(rest))continue;
    if(t==='and'&&(!fieldsIn(left).length||!fieldsIn(rest).length)&&!( /\b(?:mandatory|required|requires|must)\b/i.test(rest)))continue;
    parts.push(left.trim());from=m.index+m[0].length;
  }
  parts.push(s.slice(from).trim());return parts;
}
function grouped(s){
  if(!s.startsWith('('))return null;
  let level=0;
  for(let i=0;i<s.length;i++){
    if(s[i]==='(')level++;if(s[i]===')')level--;
    if(level===0)return i===s.length-1?s.slice(1,-1).trim():null;
  }
  return null;
}
function eitherCnf(parts){
  let result=[[]];
  for(const b of parts){if(result.length*b.length>48)return null;result=result.flatMap(a=>b.map(branch=>[...a,...branch]));}
  return result;
}
const dual={min:'lt',gt:'max',max:'gt',lt:'min',in:'out',out:'in'};
function opposite(r){return r.op==='eq'?{k:r.k,op:'out',v:[r.v]}:{...r,op:dual[r.op]};}
function negateCnf(x){return eitherCnf(x.map(disjunction=>disjunction.map(r=>[opposite(r)])));}
function bracketGroups(raw){
  const pairs={')':'(',']':'[','}':'{'},stack=[];
  for(const c of raw){if('([{'.includes(c))stack.push(c);else if(')]}'.includes(c)&&stack.pop()!==pairs[c])return null;}
  return stack.length?null:raw.replace(/[\[{]/g,'(').replace(/[\]}]/g,')');
}
const positiveGuard=/\b(?:no|not)\s+(?:(?:more|less|lower|greater|higher)\s+than|below|above|over|under)\b/gi;
const noCounts=/\bno\s+(?:(?:active|current|standing|pending|existing|accepted|any)\s+)*(?:backlogs?|arrears?|offers?)\b/gi;
const deny='(?:ineligible|disqualified|barred|excluded|forbidden|disallowed|prohibited|refused|(?:automatically\\s+)?rejected|not\\s+(?:eligible|permitted|allowed|accepted|admitted|considered|qualified)(?:\\s+to\\s+(?:participate|enter|apply|register|sit|take part|compete|advance|attend))?|denied\\s+entry)';
const denyTerm=new RegExp(`\\b${deny}\\b`,'i');
const denying=new RegExp(`^(?:applicants?|candidates?|students?|people|anyone|those)\\s+(?:with|whose|having|who\\s+(?:have|has))\\s+(.+?)\\s+(?:is|are|becomes?|must be|will be|shall be|can be)\\s+${deny}$`,'i');
const denyAttribute=new RegExp(`^(.+?)\\s+(?:is|are|becomes?|will be|shall be)\\s+${deny}$`,'i');
const dispositionOnly=new RegExp(`^(?:(?:the )?(?:applicant|student|candidate)(?:s)? (?:is|are|becomes?|must be|will be|shall be) )?${deny}$`,'i');
const ambiguityTerms=/\b(?:when(?:ever)?|where(?:ver)?|applies? (?:only )?to|only for|if|unless|whereas|otherwise|provided that|subject to|depending on|except|must not|may not|cannot|will not|shall not|never|not allowed|not accepted|not permitted|does not qualify|may be waived|unless exempt|at(?: the)? discretion|exceptions?)\b/i;
const preferenceWords=/\b(?:prefer(?:red|able|ence)?|recommend(?:ed|ation)?|encourage(?:d|ment)?|advise[ds]?|advisory|desirable|desired|optional|non[- ]binding|aspirational|aims? (?:for|to)|targets? (?:for|of)|goal(?: is| of| for)|benchmark|good to have|nice to have|a plus|an advantage|bonus|ideal(?:ly)?|tie[- ]break(?:er|ing)?|extra credit|stronger application|ranking|scoring opportunity|merit points|no longer|need not|not an? eligibility criterion)\b/i;
const noObligation=/\b(?:need(?:s)?\s+not(?:\s+to)?|(?:do|does|did)\s+not\s+need\s+to|(?:don't|doesn't)\s+need\s+to|(?:do|does)\s+not\s+have\s+to|(?:don't|doesn't)\s+have\s+to|(?:is|are|be|was|were|remain|remains)\s+(?:(?:only\s+)?no\s+longer|not)\s+(?:an?\s+)?(?:required|mandatory|compulsory|binding|prerequisite|requirement|condition|eligibility\s+(?:criterion|criteria|rule|condition|requirement))\b|(?:no|without a)\s+(?:minimum|maximum)\s+(?:threshold|requirement|attendance|cgpa|gpa)|no\s+(?:current\s+)?requirement\s+(?:to|for|for having)|(?:is|are)\s+not\s+(?:considered|used|counted)\s+(?:for|in|toward)\s+eligibility|(?:does|do)\s+not\s+(?:affect|determine|control)\s+eligibility)\b/gi;
const positiveObligation=/\b(?:must|shall|is required|are required|is mandatory|are mandatory|is compulsory|are compulsory|remains required|remains mandatory|requires?|requires that)\b/i;
const cessationVerb=/\b(?:waiv(?:e|es|ed|ing|er|ers)|remov(?:e|es|ed|ing|al)|suspend(?:ed|s|ing)?|lift(?:ed|s|ing)?|abolish(?:ed|es|ing)?|eliminat(?:e|es|ed|ing)|discontinu(?:e|es|ed|ing))\b/i;
const ruleNoun=/\b(?:requirements?|thresholds?|cutoffs?|criteria|criterion|minimums?|maximums?|eligibility (?:screen|rule|condition)|prerequisites?)\b/i;
const cessationStatement=/^(.+?)\s+(is|are|was|were|has been|have been)\s+(?:(?:now|formally|officially|permanently|temporarily)\s+)?(waived|removed|suspended|lifted|abolished|eliminated|discontinued)(?:\s+(.+))?$/i;
const universalCessationScope=/^(?:for\s+(?:this|the current|the present)\s+(?:drive|placement drive|recruitment drive|round|cycle|intake)|for\s+(?:all|every)\s+(?:applicants?|candidates?|students?|participants?)(?:\s+(?:in|for|to)\s+(?:this|the current|the present)\s+(?:drive|placement drive|recruitment drive|round|cycle|intake))?|(?:drive[- ]wide|across the board))$/i;
function criterionCessation(s){
  if(!cessationVerb.test(s)||!fieldsIn(s).length||!(ruleNoun.test(s)||/\b(?:required|mandatory|at least|at most)\b/i.test(s)||/\d/.test(s)))return null;
  if(/\b(?:remains?|still (?:is|are))\s+(?:required|mandatory|binding)\b/i.test(s)&&/\b(?:not|never)\s+(?:been\s+)?(?:waived|removed|suspended|lifted)\b/i.test(s))return 'binding';
  const m=s.match(cessationStatement);
  if(!m||!fieldsIn(m[1]).length||!ruleNoun.test(m[1])||/\b(?:if|unless|except|whether|after|before|since|until|when|where|while|may|could|might|should|proposed|planned|pending|former|previous|prior|last|earlier|for)\b/i.test(m[1]))return 'unknown';
  if(m[4])return universalCessationScope.test(m[4])?'advisory':'unknown';
  // Only an unconditional current removal of a rule needs no audience qualifier.
  if(!/^waived$/i.test(m[3])&&!/^(?:was|were)$/i.test(m[2]))return 'advisory';
  return 'unknown';
}
function obligation(s){
  const cessation=criterionCessation(s);
  if(cessation)return cessation;
  const negate=[...s.matchAll(noObligation)];
  if(negate.length){
    const remainder=s.replace(noObligation,' ');
    if(positiveObligation.test(remainder)||/\b(?:unless|whereas|otherwise|except when|provided that)\b/i.test(remainder))return 'unknown';
    return 'advisory';
  }
  const unnegated=s.replace(/\bnot\s+(?:an?\s+)?(?:required|mandatory|binding|eligibility requirement|condition)\b/gi,' ');
  if(positiveObligation.test(unnegated))return 'binding';
  if(/^(?:optional|advisory|nonbinding|non-binding|recommendation|preference)\s*[:=]/i.test(s))return 'advisory';
  if(/^(?:(?:the|an?|our)\s+)?(?:preferred|recommended|desired|optional|advisory|ideal|aspirational)\s+(?:[\w-]+\s+){0,4}/i.test(s))return 'advisory';
  if(/\b(?:recommended|preferred|encouraged|desirable|advised|a preference)\s+(?:but|and)\s+not\s+(?:a\s+)?(?:required|mandatory|binding|eligibility requirement|condition)\b/i.test(s))return 'advisory';
  if(/\b(?:is|are|remain|remains|will be)\s+(?:(?:an?|only|merely|strongly|generally|simply)\s+)*(?:optional|advisory|recommendations?|guidance only|non[- ]binding|recommended|preferred|encouraged|advised|a plus|an advantage|a bonus|nice to have|good to have)(?:\s+(?:only|for (?:ranking|tie[- ]breaking|consideration)))?\s*[.!]?$/i.test(s))return 'advisory';
  if(/^(?:(?:the|all|any)\s+)?(?:applicants?|students?|candidates?|participants?)\s+(?:(?:are|is)\s+(?:(?:only|strongly|generally|merely)\s+)*(?:encouraged|advised|recommended|invited)\s+to\b|(?:should|may|can)\s+(?:aim|aspire|strive|target)\s+(?:for|to)\b)/i.test(s))return 'advisory';
  if(/^(?:we|the (?:office|organizers?|placement team|company))\s+(?:encourage|encourages|recommend|recommends|advise|advises)\b/i.test(s))return 'advisory';
  if(/\b(?:is|are)\s+not\s+(?:a\s+)?(?:required|mandatory|used for eligibility|eligibility requirements?)\s*[.!]?$/i.test(s))return 'advisory';
  if(/\b(?:only for|only toward|solely for|exclusively for)\s+(?:ranking|scoring|tie[- ]breaking|bonus points)\b/i.test(s))return 'advisory';
  if(preferenceWords.test(s))return 'unknown';
  return 'shorthand';
}
const onlyAdvisory=s=>obligation(s)==='advisory';
const hardBoundary=/\b(?:must|shall|mandatory|required|requires|minimum|maximum|at least|at most|never permitted)\b/i;
const humanSubject=/^(?:(?:all|any|the)\s+)?(?:applicants?|candidates?|students?|people|anyone|those)\b/i;
function independentAssertions(s){
  if(/^\s*(?:if|unless)\b/i.test(s))return null;
  let depth=0;
  for(const m of s.matchAll(/\(|\)|(?:,\s*)?\b(?:and|but|while|whereas)\b\s*|,\s+/gi)){
    const t=m[0];if(t==='('){depth++;continue;}if(t===')'){depth--;continue;}if(depth)continue;
    const left=s.slice(0,m.index).trim(),right=s.slice(m.index+t.length).trim().replace(/^also\s+/i,'');
    if(!fieldsIn(left).length||!fieldsIn(right).length)continue;
    if(hardBoundary.test(left)&&!denyTerm.test(left)&&humanSubject.test(left)&&/^(?:is|are|will be|shall be)\b/i.test(right)&&denyTerm.test(right))return [left,right];
    const lNegative=denyTerm.test(left),rNegative=denyTerm.test(right);
    if(onlyAdvisory(right)&&hardBoundary.test(left)&&!onlyAdvisory(left)||onlyAdvisory(left)&&hardBoundary.test(right)&&!onlyAdvisory(right))return [left,right];
    const rightNewSubject=humanSubject.test(right);
    const leftComplete=!lNegative||new RegExp(`\\b${deny}[.!?]?$`,'i').test(left);
    // An explicit new subject or two fully phrased independent dispositions closes the left assertion.
    if(leftComplete&&rightNewSubject&&(hardBoundary.test(left)||lNegative||/^\s*,/.test(t)))return [left,right];
    if(lNegative&&!rNegative&&leftComplete&&hardBoundary.test(right)&&!/^\s*(?:when|if|unless|except)\b/i.test(right))return [left,right];
    if(!lNegative&&rNegative&&hardBoundary.test(left)&&/^\s*,/.test(t)&&!/^\s*(?:when|if|unless|except)\b/i.test(right))return [left,right];
  }
  return null;
}
function classifySurface(s){
  let m=s.match(/^unless\s+(.+?),\s*(.+)$/i);
  if(m&&fieldsIn(m[1]).length&&fieldsIn(m[2]).length)return {kind:'exception',waiver:m[1],requirement:m[2]};
  m=s.match(/^(.+?)\s+unless\s+(.+)$/i);
  if(m&&fieldsIn(m[1]).length&&fieldsIn(m[2]).length&&splitTop(m[1],'and').length===1&&splitTop(m[1],'or').length===1)return {kind:'exception',waiver:m[2],requirement:m[1]};
  m=s.match(/^if\s+(.+?)(?:,\s*(?:then\s+)?|\s+then\s+)(.+)$/i);
  if(m)return {kind:'implication',antecedent:m[1],consequent:m[2]};
  m=s.match(/^(.+?)\s+(?:when(?:ever)?|only when|where|if)\s+(.+)$/i)
   ??s.match(/^(.+?)\s+applies?\s+(?:only\s+)?to\s+(?:applicants?|candidates?|students?|people|those)\s+(?:with|whose|having|who\s+(?:have|has))\s+(.+)$/i)
   ??s.match(/^(.+?(?:is|are)\s+required)\s+for\s+(?:applicants?|candidates?|students?|people|those)\s+(?:with|whose|having|who\s+(?:have|has))\s+(.+)$/i);
  if(m)return {kind:'implication',antecedent:m[2],consequent:m[1]};
  m=s.match(/^(?:(?:applicants?|candidates?|students?)\s+(?:(?:are |is )?eligible|qualify)\s+)?only if\s+(.+)$/i);
  if(m)return {kind:'mandatory',assertion:m[1]};
  m=s.match(denying)??s.match(new RegExp(`^(?:(?:applicants?|candidates?|students?|people|those)\\s+)?(?:is|are|will be|shall be)\\s+${deny}\\s+(?:with|when they have|for having)\\s+(.+)$`,'i'))??s.match(/^no\s+(?:applicants?|candidates?|students?|anyone)\s+(?:with|whose|having|who\s+have)\s+(.+?)\s+(?:is|are|will be)\s+eligible$/i)??s.match(denyAttribute);
  if(m&&fieldsIn(m[1]).length&&!/\b(?:if|unless|where|when|while)\b/i.test(m[1])){
    if(/\b(?:must|shall|is required|are required)\b/i.test(m[1])&&/\b(?:and|but|whereas)\b/i.test(m[1]))return {kind:'unknown'};
    return {kind:'negated',assertion:m[1]};
  }
  m=s.match(/^(.+?)\s+(?:must not be|cannot be|may not be|shall not be|is not allowed to be)\s+(.+)$/i);
  if(m&&fieldsIn(m[1]).length)return {kind:'negated',assertion:`${m[1]} = ${m[2]}`};
  const ordinary=s.replace(positiveGuard,' ').replace(noCounts,' ');
  if(denyTerm.test(ordinary)||ambiguityTerms.test(ordinary))return {kind:'unknown'};
  return {kind:'ordinary'};
}
function compile(raw,depth=0){
  if(depth>12)return null;
  const clean=raw.trim().replace(/[.;]$/,'').replace(/^(?:to be eligible|for eligibility|for this drive|to qualify)\s*[:,]\s*/i,'').trim();
  const s=bracketGroups(clean);
  if(s===null)return null;if(!s)return [];
  const segments=independentAssertions(s);
  if(segments){const parts=segments.map(x=>compile(x,depth+1));return parts.some(x=>x===null)?null:parts.flat();}
  const binding=obligation(s);
  if(binding==='advisory')return [];
  if(binding==='unknown')return null;
  const surface=classifySurface(s);
  if(surface.kind==='exception'){
    const waiver=compile(surface.waiver,depth+1),requirement=compile(surface.requirement,depth+1);
    return waiver?.length&&requirement?.length?eitherCnf([waiver,requirement]):null;
  }
  if(surface.kind==='implication'){
    const antecedent=compile(surface.antecedent,depth+1);if(!antecedent?.length)return null;
    if(dispositionOnly.test(surface.consequent.trim()))return negateCnf(antecedent);
    const consequent=compile(surface.consequent,depth+1);if(!consequent?.length)return null;
    const negated=negateCnf(antecedent);return negated?eitherCnf([negated,consequent]):null;
  }
  if(surface.kind==='negated'||surface.kind==='mandatory'){
    const condition=compile(surface.assertion,depth+1);
    return condition?.length?(surface.kind==='negated'?negateCnf(condition):condition):null;
  }
  if(surface.kind==='unknown')return null;
  const whole=grouped(s);if(whole!==null)return compile(whole,depth+1);
  const or=splitTop(s,'or');
  if(or.length>1){
    const parsed=or.map(x=>compile(x,depth+1));
    if(parsed.every(x=>x?.length)){
      return eitherCnf(parsed);
    }
    const one=fieldsIn(s),numericEnum=one.length===1&&numeric.has(one[0])&&or.slice(1).every(x=>new RegExp(`^${token}\\b[\\w\\s.%]*$`,'i').test(x));
    const sharedCats=one.length===1&&!numeric.has(one[0])&&!/\b(?:either|qualif(?:y|ies)|eligible if)\b/i.test(s);
    if(!numericEnum&&!sharedCats)return null;
  }else{
    const and=splitTop(s,'and');
    if(and.length>1){const parts=and.map(x=>compile(x,depth+1));return parts.some(x=>x===null)?null:parts.flat();}
  }
  if(/[()]/.test(s)&&/\b(?:and|or)\b/i.test(s))return null;
  const {rules,unknown}=atomicRules(s);
  const isObligation=/\b(?:must(?: have| hold| possess| submit| pass| be)?|only students with|is required|are required|mandatory|minimum|condition|required|requires|qualifies? with)\b/i.test(s);
  if((unknown||!rules.length)&&isObligation&&!/^(?:to apply|registration|complete this form|contact|for verification)/i.test(s))return null;
  return rules.map(r=>[r]);
}
function policyRules(d) {
  const structured=d.raw.criteria??d.raw.requirements??d.raw.rules, rules=[], ors=[];
  let opaque=0;
  if(Array.isArray(structured))for(const item of structured){
    if(!item||typeof item!=='object'){opaque++;continue;}
    const nonbinding=item.required===false||item.binding===false||item.advisory===true||item.optional===true||/^(?:advisory|optional|recommended|preference|nonbinding|non-binding)$/i.test(word(item.status??item.kind));
    if(nonbinding){if(item.required===true||item.binding===true)opaque++;continue;}
    const k=item.field ?? item.type ?? item.key, op0=item.op??item.operator??'eq';
    const op=({'>=':'min','>':'gt','<=':'max','<':'lt','=':'eq','==':'eq','one_of':'in','not_in':'out'})[op0]??op0;
    if(!Object.hasOwn(fields,k)||!Object.hasOwn(judge,op)){opaque++;continue;}
    const v=Array.isArray(item.value)?item.value.map(x=>numeric.has(k)?numValue(x):valueText(x)):numeric.has(k)?numValue(item.value):op==='in'||op==='out'?[valueText(item.value)]:valueText(item.value);
    const list=op==='in'||op==='out';
    if(list!==Array.isArray(v)||(!numeric.has(k)&&!list&&op!=='eq')||!(list?v.length&&v.every(x=>numeric.has(k)?validNumber(k,x):x):numeric.has(k)?validBound(k,v,op):v)){opaque++;continue;} rules.push({k,op,v});
  }
  const clauses=d.text.replace(/\b(?:on|using|for|against|out of)\s+(?:a\s+)?(?:10|4|100)(?:[- ]point)?\s+(?:grade\s+)?scale\s*[:,]?/gi,' ').split(POLICY_NL).flatMap(s=>s.split(/\s+(?:and|plus|as well as)\s+(?=(?:an? |the )?[^.;,]{3,100}\b(?:is required|are required|is mandatory|must be supplied|must be submitted|must hold|must have|must possess|mandatory prerequisite|requires|must submit|must pass)\b)/i));
  for(const s0 of clauses){
    let s=s0.trim();
    const revised=new RegExp(`(?:was\\s+|has been\\s+)?(?:raised|lowered|reduced|increased|changed|revised|updated|adjusted|dropped)\\s+from\\s+(${token})(?:\\s*%|\\s+percent)?\\s+to\\s+(${token})(?=\\b)`,'gi');
    s=s.replace(revised,(_all,_prior,current)=>` is ${current}`);
    const historical=/^(?:(?:the|an?)\s+)?(?:prior|previous|earlier|old|former|historical|obsolete|superseded|withdrawn|draft)\s+(?:[\w-]+\s+){0,4}(?:policy|notice|circular|version|criteria|record|rule|draft)(?:\s+|:)/i;
    if(historical.test(s)){const pivot=s.match(/\b(?:but|whereas|in contrast)\s+(?=(?:the\s+)?(?:current|final|controlling|present|official))(.+)$/i);if(pivot)s=pivot[1];else continue;}
    if(!s||(/\b(?:draft|previous|old)\b/i.test(s)&&/\b(?:used to|previously|prior version|older version|draft require)\b/i.test(s)))continue;
    if(/^(?:the\s+)?(?:previous|prior|older|historical|obsolete)\b.{0,120}\b(?:is|are|was|were)\s+excluded\s+from\s+(?:the\s+)?(?:calculation|analysis|decision|assessment|scoring)\b/i.test(s))continue;
    if(/\b(?:except when|provided that|if and only if|otherwise|depending on)\b/i.test(s)){opaque++;continue;}
    const expression=compile(s);
    if(expression===null){opaque++;continue;}
    for(const condition of expression)if(condition.length===1)rules.push(condition[0]);else if(condition.length>1)ors.push(condition);
  }
  return {rules,ors,opaque};
}

const provenanceParticiple='verified|confirmed|certified|corrected|updated|revised|amended|rectified|recalculated|validated|approved|attested';
const provenanceSource='registrar|records office|exam cell|academic office|placement office';
const provenanceHeader=`(?:(?:${provenanceSource})[- ]|(?:officially|formally|administratively|newly)\\s+)?(?:${provenanceParticiple})(?:\\s+(?:value|figure|entry|reading|measurement|result|count|data point))?|(?:official )?correction|amendment|(?:current|new)\\s+(?:value|figure|entry)|official(?:ly)?`;
const assertionPrefix=new RegExp(`^(?:(?:${provenanceHeader})(?:\\s*:\\s*|\\s+))+`,'i');
const provenanceRowLabel=new RegExp(`^(?:${provenanceHeader})$`,'i');
function withoutAssertionPrefix(clause){
  const text=clause.trim(), m=text.match(assertionPrefix);
  if(!m)return text;
  const rest=text.slice(m[0].length);
  // Only strip proven metadata: directly before a known field, or when labelled with a colon.
  const fieldStart=rest.replace(/^(?:(?:current|active)\s+)+/i,'');
  return Object.values(fields).some(r=>fieldStart.match(r)?.index===0)||m[0].includes(':')?rest:text;
}
function statementSubject(clause){
    const cleaned=withoutAssertionPrefix(clause).replace(/^(?:separate |another |the other |unrelated |different )?(?:student|candidate|applicant|record for)\s+/i,'');
    const m=cleaned.match(/^([\p{L}][\p{L}.'’-]*(?:\s+[\p{L}][\p{L}.'’-]*){0,3}?)(?:'s|’s)?\s+(?:has|had|holds|shows|recorded|is from|is in|CGPA|GPA|attendance|active backlogs|backlogs|program|branch|degree)\b/iu);
    const name=titleName(m?.[1]);
    if(!nameLike(name)||/^(?:this|that|their|the|a|no|zero|current|active|past|pending|standing|historical|cleared|old|earlier|previous|prior|original|void|retracted|incorrect|superseded|class|term|may|records?|correct|corrected|revised|updated|CGPA|GPA)(?:\s|$)/i.test(name)||Object.values(fields).some(r=>r.test(name)))return '';
    return name;
}
function assertionFragments(line){
  const clauses=line.split(NL),assertions=[];
  for(const clause of clauses){
    let from=0;
    for(const m of clause.matchAll(/,\s*|\s+and\s+/gi)){
      const tail=clause.slice(m.index+m[0].length).trim();
      if(!statementSubject(tail)||!fieldsIn(clause.slice(from,m.index)).length)continue;
      assertions.push(clause.slice(from,m.index).trim());from=m.index+m[0].length;
    }
    assertions.push(clause.slice(from).trim());
  }
  return assertions.filter(Boolean);
}
function scopedAssertions(d,target,tables){
  const base=d.student||target.student;
  const out=[];let section=base,sectionId=d.studentId||'',schema=null,pending=null;
  let driveSection=d.drive||target.drive,driveSectionId=d.driveId||target.driveId,driveUnknown=!!d.driveScopeUnknown;
  const scopeId=(id)=>!!id&&/^[\p{L}\p{N}][\p{L}\p{N}._/-]{0,60}$/u.test(id);
  for(const [index,raw] of d.text.split(/\r?\n/).entries()){
    let line=raw.trim().replace(/^#{1,6}\s+|^[-*]\s+(?=(?:student|candidate|applicant|roll)\b)/i,'').replace(/[*_]{2,3}/g,'').replace(/^\[(?=(?:student|candidate|applicant|roll)\b)([^\]]+)\]\s*(?:[:|]\s*)?/i,'$1 ' ).trim();
    if(!line)continue;
    if(/^(?:end|close)(?:\s+of)?\s+(?:student|candidate|applicant|record|transcript|section)(?:\s+[^:.;]{0,55})?\s*[.:;]?$/i.test(line)||/^(?:(?:end(?: of)?|closing|close(?: of)?)\s+(?:the\s+)?[^:.;]{0,72}\b(?:record|section|transcript|applicant)(?:\s+ends?)?|(?:student|candidate|applicant|record|transcript)\s+(?:ends?|closed|complete))\s*[.:;]?$/i.test(line)){section=null;sectionId='';schema=null;pending=null;continue;}
    const driveLine=recordDriveBoundary(line);
    if(driveLine){
      driveUnknown=!!driveLine.unknown;
      if(driveLine.id)driveSectionId=driveLine.id;
      if(driveLine.name)driveSection=driveLine.name;
      if(!driveLine.rest)continue;
      line=driveLine.rest;
    }
    const tableRow=tables.entries.get(index);
    if(tableRow){
      const owner=tableRow.owner;
      if(owner){
        section=owner.unknown?null:owner.name||base;
        sectionId=owner.unknown?'!unknown-identity':owner.id||'';
        schema=null;pending=null;
        const allowedDrive=!driveUnknown&&(!driveSectionId||(target.driveId?driveSectionId===target.driveId:driveSectionId===d.driveId))&&(!driveSection||!target.drive||exact(driveSection,target.drive));
        if(allowedDrive)for(const text of tableRow.facts)out.push({scope:section,scopeId:sectionId,text});
        if(tableRow.close){section=null;sectionId='!unknown-identity';}
      }
      continue;
    }
    const genreHeading=studentRecordHeading(line);
    const recordHeading=explicitRecordOwner(line);
    if(recordHeading&&!recordHeading.pending){
      section=recordHeading.unknown?null:recordHeading.name||base;
      sectionId=recordHeading.unknown?'!unknown-identity':recordHeading.id||(genreHeading?(base&&exact(section,base)?d.studentId||'':''):sectionId);
      schema=null;pending=null;
      if(recordHeading.unknown||!recordHeading.rest)continue;
      line=recordHeading.rest;
    }
    const begin=line.match(/^(?:begin|start|next|opening)\s+(?:student|candidate|applicant)(?:\s+(?:record|section))?(?:\s*[:=]\s*|\s+)([^:;|,]+)\s*(?:[:;|,]\s*(.*))?$/i);
    if(begin){
      const subject=begin[1].trim();
      if(scopeId(subject)&&/\d/.test(subject))line=`Student ID: ${subject}${begin[2]?` | ${begin[2]}`:''}`;
      else if(nameLike(subject)&&!fieldsIn(subject).length)line=`Student: ${subject}${begin[2]?` | ${begin[2]}`:''}`;
      else{section=null;sectionId='!unknown-identity';continue;}
    }
    if(/^(?:begin|start|next|opening)\s+(?:student|candidate|applicant)\b/i.test(line)){section=null;sectionId='!unknown-identity';continue;}
    if(driveUnknown||(driveSectionId&&(target.driveId?driveSectionId!==target.driveId:driveSectionId!==d.driveId))||driveSection&&target.drive&&!exact(driveSection,target.drive))continue;
    if(/^(?:section|appendix|transcript|record|notes?|remarks?)\b/i.test(line)&&/\b(?:student|candidate|applicant|roll)\b/i.test(line)) {
      const embedded=line.match(/[([{]\s*((?:student|candidate|applicant|roll)\b[^)\]}]+)[)\]}](?:\s*[:=-]\s*(.*))?$/i);
      const tail=embedded?.[1]??line.match(/^.{1,80}?\b(?:for|of)\s+((?:student|candidate|applicant|roll)\b.+)$/i)?.[1];
      if(!tail){section=null;sectionId='!unknown-identity';continue;}
      const asId=tail.match(/^(?:student|candidate|applicant)\s+([\p{L}\p{N}][\p{L}\p{N}_.-]*\d[\p{L}\p{N}_.-]*)$/iu);
      line=(asId?`Student ID: ${asId[1]}`:tail.replace(/^(student|candidate|applicant)\s+(?!id\b|name\b|number\b|identifier\b)(?=[\p{L}])/iu,'$1: '))+(embedded?.[2]?` | ${embedded[2]}`:'');
    }
    if(pending){
      const mode=pending;pending=null;
      if(mode==='name'&&nameLike(line)&&!fieldsIn(line).length){section=line;continue;}
      if(mode==='id'&&scopeId(line)){sectionId=line;section=base;continue;}
    }
    if(/^(?:student|candidate|applicant)(?:\s+name)?\s*[:=]?$/i.test(line)){section=null;pending='name';continue;}
    if(/^(?:(?:student|candidate|applicant)\s+(?:id|number|identifier)|roll(?: number| no\.?)?)\s*[:=]?$/i.test(line)){section=null;sectionId='!unknown-identity';pending='id';continue;}
    const idTag=/^(?:(?:student|candidate|applicant)\s+(?:id|number|identifier)|roll(?: number| no\.?)?)\b/i;
    const idHeading=line.match(/^(?:(?:student|candidate|applicant)\s+(?:id|number|identifier)|roll(?: number| no\.?)?)(?:\s*[:=]\s*|\s+)([\p{L}\p{N}][\p{L}\p{N}._/-]{0,60})(?:\s*[,;|\t]\s*(.+))?$/iu);
    if(idHeading){sectionId=idHeading[1];section=base;if(!idHeading[2])continue;}
    else if(idTag.test(line)&&!/[|,\t]/.test(line)){sectionId='!unknown-identity';section=null;continue;}
    const marked=line.match(/^(?:(?:current |separate |other |another )?(?:student(?: name)?|candidate(?: name)?|applicant(?: name)?|record for))\s*[:=]\s*([^,;|\t]+)(?:[,;|\t]\s*(.+))?$/i);
    if(marked&&nameLike(marked[1].trim())&&!fieldsIn(marked[1]).length){section=marked[1].trim();if(!marked[2])continue;}
    if(!idHeading&&!marked&&/^(?:student|candidate|applicant)(?: name)?\s*[:=]/i.test(line)){section=null;continue;}
    const row=idHeading?.[2]??marked?.[2]??line;
    const delimiter=row.includes('|')?'|':row.includes('\t')?'\t':row.includes(',')?',':/\s+-\s+/.test(row)?/\s+-\s+/:null;
    // Resolve named row ownership before reading any values in that row.
    if(delimiter){
      const cells=row.split(delimiter).map(x=>x.trim().replace(/^"(.*)"$/,'$1')).filter(Boolean);
      if(/^(?:student|name|student name|student id|candidate|candidate id|applicant|applicant id|roll number)$/i.test(cells[0]??'')&&cells.slice(1).some(x=>fieldsIn(x).length===1)){
        schema={delimiter,keys:cells.slice(1),keyType:/(?:\bid$|^roll number$)/i.test(cells[0])?'id':'name'};continue;
      }
      if(cells.length>1&&nameLike(cells[0])&&!fieldsIn(cells[0]).length&&!provenanceRowLabel.test(cells[0])){
        const owner=cells[0];
        if(schema?.delimiter===delimiter&&cells.length===schema.keys.length+1){
          for(let i=1;i<cells.length;i++)if(fieldsIn(schema.keys[i-1]).length===1)out.push({scope:schema.keyType==='id'?base:owner,scopeId:schema.keyType==='id'&&scopeId(owner)?owner:sectionId,text:`${schema.keys[i-1]}: ${cells[i]}`});
          continue;
        }
        if(cells.slice(1).some(x=>fieldsIn(x).length)){
          for(const cell of cells.slice(1))for(const part of assertionFragments(cell))out.push({scope:statementSubject(part)||owner,scopeId:sectionId,text:part});
          continue;
        }
      }
    }
    const rowScope=row.match(/^([\p{L}][\p{L}.'’ -]{1,58}):\s*(?=\S)/u)?.[1];
    const rowCounts=attendanceCounts(row);
    const explicitRow=rowScope&&rowCounts.present===undefined&&rowCounts.scheduled===undefined&&nameLike(rowScope)&&!fieldsIn(rowScope).length&&!provenanceRowLabel.test(rowScope)&&!/^(?:note|record|result|summary|supersession)$/i.test(rowScope)?rowScope:null;
    let active=explicitRow||section,activeId=sectionId;
    const linked=d.isCorrection&&d.refs.length>0;
    const assertLabel=key=>new RegExp(`^${fields[key].source}\\s*[:=]`,'i');
    const body=explicitRow?row.slice(row.indexOf(':')+1):row;
    const opaqueLead=linked&&explicitRow&&!exact(explicitRow,base)&&!marked&&!idHeading&&!statementSubject(body);
    for(const part of assertionFragments(body)){
      const subject=statementSubject(part);
      // An unmarked preamble in a bound correction is not a source of values. If it
      // could be masking a field declaration, mark that field unresolved under the
      // existing section. Strong student tags and explicit grammatical names stay separate.
      const genericInline=linked&&!explicitRow&&subject&&withoutAssertionPrefix(part)===part&&!/['’]s\b|\b(?:has|had|holds|shows|recorded|is from|is in)\b/i.test(part);
      if(opaqueLead||genericInline){
        const lead=withoutAssertionPrefix(part);
        for(const k of fieldsIn(lead)){
          const p=fieldParts(lead,k);
          if((opaqueLead&&assertLabel(k).test(lead))||(genericInline&&/^\s*[:=]/.test(p.after)&&!fieldsIn(p.before).length))out.push({scope:section,scopeId:sectionId,text:lead,opaqueField:k});
        }
      }
      if(subject)active=subject;
      else if(/^(?:separate|another|different|unrelated|other)\s+(?:student|candidate|applicant)\b/i.test(part.trim())){active=null;continue;}
      out.push({scope:active,scopeId:activeId,text:part});
    }
  }
  return out;
}
function combineRepresentations(roles,sources){
  const declared=[];
  for(const source of sources){
    if(!source||typeof source!=='object'||Array.isArray(source))continue;
    for(const [names,parse] of roles)for(const name of names)if(Object.hasOwn(source,name))declared.push(parse(source[name],source));
  }
  if(!declared.length)return {seen:false};
  if(declared.some(x=>!Number.isFinite(x)))return {seen:true,invalid:true};
  if(declared.some(x=>Math.abs(x-declared[0])>1e-8))return {seen:true,invalid:true};
  return {seen:true,value:declared[0]};
}
function normalizedAttendance(field){
  const buckets=[field];
  for(const nested of ['counts','raw_counts','measurements','ratio','values'])if(Object.hasOwn(field,nested)){
    const child=field[nested];if(!child||typeof child!=='object'||Array.isArray(child))return {invalid:true};buckets.push(child);
  }
  const count=x=>/^\d+(?:\.\d+)?$/.test(word(x))?Number(x):undefined;
  const numerators=['present','attended','numerator','days_present','sessions_attended','sessions_present','classes_attended','classes_present','hours_attended','hours_present'];
  const denominators=['scheduled','total','denominator','days_scheduled','sessions_scheduled','classes_scheduled','hours_scheduled','days_total','sessions_total','classes_total','hours_total'];
  const numerator=combineRepresentations([[numerators,count]],buckets);
  const denominator=combineRepresentations([[denominators,count]],buckets);
  const dims=[];
  for(const bucket of buckets){
    for(const key of [...numerators,...denominators])if(Object.hasOwn(bucket,key)&&key.includes('_'))dims.push(unitDimension(key.split('_')[0]));
    for(const key of ['count_unit','countUnit','numerator_unit','denominator_unit','present_unit','scheduled_unit'])if(Object.hasOwn(bucket,key))dims.push(unitDimension(bucket[key]));
    if((numerator.seen||denominator.seen)&&unitDimension(bucket.unit))dims.push(unitDimension(bucket.unit));
  }
  if(dims.some(x=>!x)||new Set(dims).size>1)return {invalid:true};
  const percentValue=x=>{const t=word(x).replace(/\s*(?:%|percent)$/i,'');return numValue(t);};
  const portion=x=>{const f=numValue(x);return Number.isFinite(f)&&f>=0&&f<=1?Number((100*f).toPrecision(12)):undefined;};
  const measure=combineRepresentations([
    [['value'],(x,src)=>{const unit=word(src.unit).toLowerCase();if(unit&&!/^(?:%|percent|percentage|percentage points?|fraction|proportion|ratio|fractional value|decimal fraction)$/.test(unit))return undefined;const t=word(x)+(unit?` ${unit}`:'');const v=numValue(word(x).replace(/\s*(?:%|percent)$/i,''))??numValue(t.match(/^[-+]?\d+(?:\.\d+)?/)?.[0]);return percentOf(t,v,'attendance');}],
    [['percent','percentage','percent_value','attendance_percent','pct'],percentValue],
    [['fraction','proportion','fractional_value'],portion]
  ],buckets);
  if(numerator.invalid||denominator.invalid||measure.invalid||numerator.seen!==denominator.seen)return {invalid:true};
  const a=numerator.value,b=denominator.value;
  if(numerator.seen&&!(b>0&&a>=0&&a<=b))return {invalid:true};
  const fromCounts=numerator.seen?Number((100*a/b).toPrecision(12)):undefined;
  if(measure.seen&&(measure.value<0||measure.value>100||(numerator.seen&&Math.abs(measure.value-fromCounts)>1e-8)))return {invalid:true};
  return {value:fromCounts??measure.value,seen:numerator.seen||measure.seen};
}
function gradeUnit(field,source,d,context){
  const keys=['scale','gpa_scale','cgpa_scale','grade_scale','grading_scale','scale_max','gradingScale'];
  const hints=combineRepresentations([[keys,numValue]], [field&&typeof field==='object'?field:null,source,d.raw]);
  if(hints.invalid||hints.seen&&hints.value<=0)return 'invalid';
  const local=scaleOf(context),global=local??scaleOf(d.text);
  if((typeof global==='string')||(hints.seen&&global!==null&&hints.value!==global))return 'invalid';
  return hints.value??global;
}
function gradeWithin(value,unit){const max=unit??10;return Number.isFinite(value)&&typeof max==='number'&&max>0&&value>=0&&value<=max;}
function facts(d,target){
  const out=[];const rejectedMeasures=new Set();
  const linkedCorrection=d.isCorrection&&d.refs.length>0;
  const unknownCorrection=k=>out.push({k,v:null,unit:null,status:'provisional'});
  const sources=[d.raw.facts,d.raw.fields,d.raw.values,d.raw].filter(x=>x&&typeof x==='object'&&!Array.isArray(x));
  const structuredOwner=d.student||target.student,structuredOwnerId=d.studentId||target.studentId;
  const tables=identityTables(d.text);
  const explicitOwners=bodyOwnerEvidence(d.text,tables);
  const unownedStructured=explicitOwners.some(x=>{
    if(x.unknown)return true;
    const nameMatch=x.name&&structuredOwner&&exact(x.name,structuredOwner);
    const idMatch=x.id&&structuredOwnerId&&x.id===structuredOwnerId;
    return !!((x.name&&structuredOwner&&!nameMatch)||(x.id&&structuredOwnerId&&!idMatch)||((x.name||x.id)&&!nameMatch&&!idMatch));
  });
  for(const source of unownedStructured?[]:sources)for(const k of Object.keys(fields)) {
    const field=source[k],object=field&&typeof field==='object'&&!Array.isArray(field);
    const attendance=object&&k==='attendance'?normalizedAttendance(field):null;
    if(attendance?.invalid){out.push({k,v:null,unit:null,status:'provisional'});rejectedMeasures.add(k);continue;}
    const v=attendance?.seen?attendance.value:object?field.value:field;
    if(v!==undefined&&(typeof v==='string'||typeof v==='number')){
      let z=numeric.has(k)?numValue(v):valueText(v);
      if(percentFields.has(k)&&!attendance?.seen){
        const display=word(v)+(field?.unit?` ${field.unit}`:'');
        if(z===undefined)z=numValue(display.match(/^[-+]?\d+(?:\.\d+)?/)?.[0]);
        z=percentOf(display,z,k);
      }
      const unit=k==='cgpa'?gradeUnit(field,source,d,word(v)):null;
      const status=structuredFactStatus(field,sources,k);
      const valid=numeric.has(k)?(k==='cgpa'?gradeWithin(z,unit):validNumber(k,z)):!!z;
      if(status==='provisional'||status==='invalidated')rejectedMeasures.add(k);
      if(status!=='current'||valid)out.push({k,v:status==='current'?z:null,unit,status});
      else if(linkedCorrection||k==='cgpa'||percentFields.has(k)){out.push({k,v:null,unit,status:'provisional'});rejectedMeasures.add(k);}
    }else if(linkedCorrection&&Object.hasOwn(source,k))unknownCorrection(k);
  }
  const inherited=d.student||target.student;
  const assertions=scopedAssertions(d,target,tables);
  for(const [at,{scope,scopeId,text:clause,opaqueField}] of assertions.entries()){
    let s=withoutAssertionPrefix(clause);
    const measure=attendanceCounts(s);
    if((fields.attendance.test(s)||/\battendance\s+(?:ledger|report|record|register)\b/i.test(d.title))&&(measure.present!==undefined||measure.scheduled!==undefined)&&!(measure.present!==undefined&&measure.scheduled!==undefined)){
      const adjacent=[assertions[at+1],assertions[at-1]].find(other=>{
        if(!other||!scope||!exact(other.scope,scope)||other.scopeId!==scopeId||fieldsIn(other.text).some(k=>k!=='attendance')||assertionStatus(other.text)!=='current')return false;
        const counts=attendanceCounts(other.text);
        return measure.present!==undefined?counts.scheduled!==undefined&&counts.su===measure.pu:counts.present!==undefined&&counts.pu===measure.su;
      });
      if(adjacent)s=`${fields.attendance.test(s)?'':'Attendance: '}${s}; ${adjacent.text}`;
    }
    if(scopeId&&scopeId!==(d.studentId||target.studentId))continue;
    if(scope===null||inherited&&!exact(scope,inherited)||!scope&&!scopeId)continue;
    if(opaqueField){unknownCorrection(opaqueField);continue;}
    for(const k of Object.keys(fields)){
      const p=fieldParts(s,k);if(!p||rejectedMeasures.has(k))continue;
      const correctionAssertion=linkedCorrection&&(!p.before.trim()||/^\s*(?:[:=]|is\b|was\b|has been\b|should (?:read|be)\b)/i.test(p.after)||s!==clause);
      const status=assertionStatus(fieldsIn(s).length===1?s:p.near);
      if(status!=='current'){out.push({k,v:null,unit:null,status});continue;}
      if(k==='cgpa' && /^gpa$/i.test(p.match) && /(?:semester|term|quarter|year|term[- ]only)\s*$/i.test(p.before))continue;
      if(k==='backlogs' && /\b(?:cleared|historical|past|resolved|previous|total)\s+backlogs?\b/i.test(p.near) && !/\b(?:active|pending|standing|current)\b/i.test(p.match))continue;
      let v;
      if(numeric.has(k)){
        if(count.has(k)&&(/\b(?:no|zero|without)\s+(?:(?:active|current|standing|pending|accepted|any)\s+)*\b(?:backlogs?|arrears?|offers?)\b/i.test(p.near)||/^\s*[:=]?\s*(?:none|nil|cleared|zero)\b/i.test(p.after)))v=0;
        else if(d.isCorrection){const mm=p.near.match(new RegExp(`\\b(?:to|now|should (?:read|be)|noted as|instead use|revised to|correct(?:ed)?(?: value)?(?: is|:))\\s*(${token})\\b`,'gi')); if(mm?.length)v=toNumber(mm.at(-1).match(numPattern)?.[1]);}
        if(v===undefined){const a=p.after.match(new RegExp(`^\\s*(?:[:=]|(?:percentage|score|marks|is|was|of|at|stands at|reported as|recorded as|is recorded as)\\b)?\\s*(?:[:=]\\s*)?(${token})\\b`,'i'));const left=p.before.split(/[,;]|\b(?:and|with)\b/i).at(-1);const before=!fieldsIn(left).length?left.match(new RegExp(`\\b(${token})\\s*(?:%|/10)?\\s*$`,'i')):null;v=toNumber(a?.[1]??before?.[1]);}
        if(percentFields.has(k))v=percentOf(p.near,v,k);
        if(!validNumber(k,v)){
          if(correctionAssertion)unknownCorrection(k);
          if((k==='cgpa'||percentFields.has(k))&&(/\d/.test(p.near)||/^\s*[:=]/.test(p.after))){out.push({k,v:null,unit:null,status:'provisional'});rejectedMeasures.add(k);}
          continue;
        }
      }else{const vv=catValues(s,k); if(vv.length!==1){if(correctionAssertion)unknownCorrection(k);continue;} v=vv[0];}
      const unit=k==='cgpa'?gradeUnit(null,null,d,s):null;
      if(k==='cgpa'&&!gradeWithin(v,unit)){out.push({k,v:null,unit,status:'provisional'});rejectedMeasures.add(k);continue;}
      out.push({k,v,unit,status:'current'});
    }
  }
  return [...new Map(out.filter(f=>!rejectedMeasures.has(f.k)||f.status!=='current').map(x=>[JSON.stringify(x),x])).values()];
}
const sig=x=>JSON.stringify(x);
const key=d=>String(d.id);
const cmp=(a,b)=>String(a).localeCompare(String(b),'en',{numeric:true});
const docCompare=(a,b)=>cmp(a.id,b.id)||(key(a)<key(b)?-1:key(a)>key(b)?1:0);
const ids=xs=>[...new Map(xs.map(d=>[String(d.id),d])).values()].sort((a,b)=>a.i-b.i).map(d=>d.id);
function proofOrder(a,b){if(a.length!==b.length)return a.length-b.length;for(let i=0;i<a.length;i++){const c=docCompare(a[i],b[i]);if(c)return c;}return 0;}
function smallest(policy,groups,required=[]) {
  const base=[...new Map([policy,...required].map(d=>[key(d),d])).values()];
  const budget=5-base.length;if(budget<0)return null;
  if(!groups.length)return ids(base);
  const coverage=new Map();
  groups.forEach((options,j)=>{for(const d of options){const old=coverage.get(key(d));coverage.set(key(d),{d,mask:(old?.mask??0n)|(1n<<BigInt(j))});}});
  const signatures=new Map();
  for(const {d,mask} of [...coverage.values()].sort((a,b)=>docCompare(a.d,b.d)))if(!signatures.has(mask))signatures.set(mask,d);
  const rows=[...signatures.entries()].map(([mask,d])=>({mask,d}));
  // Retain the shortest, then lexically first, witness for each exact union.
  const best=new Map([[0n,[]]]);
  for(const {mask,d} of rows){
    for(const [prev,pick] of [...best]){
      const union=mask|prev;
      if(pick.length>=budget||union===prev)continue;
      const next=[...pick,d].sort(docCompare),before=best.get(union);
      if(!before||proofOrder(next,before)<0)best.set(union,next);
    }
  }
  const pick=best.get((1n<<BigInt(groups.length))-1n);
  return pick?ids([...base,...pick]):null;
}
function normalizeRules(rules){
  const result=[];
  for(const k of Object.keys(fields)){
    const rr=rules.filter(r=>r.k===k).map(r=>{
      if(!count.has(k)&&k!=='grad_year')return r;
      if(r.op==='gt')return {...r,op:'min',v:Math.floor(r.v)+1};if(r.op==='lt')return {...r,op:'max',v:Math.ceil(r.v)-1};if(r.op==='min')return {...r,v:Math.ceil(r.v)};if(r.op==='max')return {...r,v:Math.floor(r.v)};return r;
    });if(!rr.length)continue;
    if(numeric.has(k)){
      let lo=null,hi=null;const allowed=[],denied=[];
      for(const r of rr){
        if(r.op==='in'){allowed.push(r.v);continue;}
        if(r.op==='out'){denied.push(...r.v);continue;}
        if((r.op==='min'||r.op==='gt'||r.op==='eq')&&(!lo||r.v>lo.v||r.v===lo.v&&r.op==='gt'))lo={k,op:r.op==='gt'?'gt':'min',v:r.v};
        if((r.op==='max'||r.op==='lt'||r.op==='eq')&&(!hi||r.v<hi.v||r.v===hi.v&&r.op==='lt'))hi={k,op:r.op==='lt'?'lt':'max',v:r.v};
      }
      if(allowed.length){const v=uniq(allowed[0]).filter(x=>allowed.every(a=>a.includes(x))&&!denied.includes(x)&&(!lo||judge[lo.op](x,lo.v))&&(!hi||judge[hi.op](x,hi.v))).sort((a,b)=>a-b);result.push({k,op:v.length===1?'eq':'in',v:v.length===1?v[0]:v});}
      else if(discrete(k)&&hi?.op==='max'&&(!lo||lo.op==='min')&&hi.v-(lo?.v??(count.has(k)?0:1900))<=63){
        const lower=Math.max(lo?.v??(count.has(k)?0:1900),count.has(k)?0:1900),upper=Math.min(hi.v,count.has(k)?hi.v:2200);
        const v=Array.from({length:Math.max(0,upper-lower+1)},(_,i)=>lower+i).filter(x=>!denied.includes(x));result.push({k,op:v.length===1?'eq':'in',v:v.length===1?v[0]:v});
      }
      else if(lo&&hi&&lo.v===hi.v&&lo.op==='min'&&hi.op==='max'&&!denied.includes(hi.v))result.push({k,op:'eq',v:hi.v});
      else {if(lo)result.push(lo);if(hi)result.push(hi);if(denied.length)result.push({k,op:'out',v:uniq(denied).sort((a,b)=>a-b)});}
    } else {
      const allowed=rr.filter(x=>x.op==='in'||x.op==='eq').map(x=>Array.isArray(x.v)?x.v:[x.v]);
      const denied=uniq(rr.filter(x=>x.op==='out').flatMap(x=>x.v)).sort(cmp);
      if(allowed.length)result.push({k,op:'in',v:uniq(allowed[0]).filter(x=>allowed.every(a=>a.includes(x))&&!denied.includes(x)).sort(cmp)});
      else if(denied.length)result.push({k,op:'out',v:denied});
    }
  }
  return result;
}
function matchScope(d,target,kind){
  const wantId=target[kind+'Id'],gotId=d[kind+'Id'],want=target[kind],got=d[kind];
  if(wantId&&gotId)return wantId===gotId&&(!want||!got||exact(want,got)||!target[kind+'NameExplicit'])?1:-1;
  if(wantId&&!gotId&&target[kind+'Ambiguous'])return 0;
  if(want&&got)return exact(want,got)?1:-1;
  if((wantId||want)&&(gotId||got))return 0;
  if(!wantId&&!want)return gotId||got?1:0;
  return 0;
}
function lineage(docs,canSeed,canVisit,referenceOnly=()=>false){
  const byKey=new Map(docs.map(d=>[key(d),d])), admitted=new Map();const broken=[];
  const children=new Map();
  for(const d of docs){if(!canVisit(d)||!d.isCorrection||!d.refs.length)continue;for(const id of d.refs){if(!children.has(id))children.set(id,[]);children.get(id).push(d);}}
  const queue=docs.filter(d=>canSeed(d)||referenceOnly(d));
  while(queue.length){
    const d=queue.shift();if(admitted.has(key(d)))continue;
    admitted.set(key(d),d);
    for(const c of children.get(key(d))??[])queue.push(c);
  }
  // Corrections rooted in the case inherit scope only from linked authoritative documents.
  const verdict=new Map();
  function validTree(d,path=new Set()){
    const id=key(d);if(path.has(id))return false;if(verdict.has(id))return verdict.get(id);
    if(d.isCorrection&&!d.refs.length&&d.signaledReference){verdict.set(id,false);return false;}
    if(!d.isCorrection||!d.refs.length){const valid=canSeed(d)||referenceOnly(d);verdict.set(id,valid);return valid;}
    const next=new Set([...path,id]);
    const valid=d.refs.every(ref=>{const p=byKey.get(ref);return p&&admitted.has(ref)&&validTree(p,next);});
    verdict.set(id,valid);return valid;
  }
  for(const d of admitted.values())if(!validTree(d)&&d.isCorrection)broken.push(d);
  return {members:[...admitted.values()].filter(d=>!referenceOnly(d)&&validTree(d)),broken};
}
function smallestConflict(p,group){
  let best=null;
  for(let i=0;i<group.length;i++)for(let j=i+1;j<group.length;j++)if(sig(group[i].v)!==sig(group[j].v)){
    const next=[...new Map([p,group[i].d,group[j].d].map(x=>[key(x),x])).values()].sort(docCompare);
    if(!best||proofOrder(next,best)<0)best=next;
  }
  return best;
}
function assess(b={}) {
  const docs=parseDocs(b.documents??b.docs??b.records??b.context), target=inferTargets(word(b.question??b.query??b.prompt),b);
  const byKey=new Set(docs.map(key));const insensitive=new Map();
  for(const d of docs){const id=key(d).toLowerCase();if(!insensitive.has(id))insensitive.set(id,[]);insensitive.get(id).push(key(d));}
  const resolveTextId=id=>byKey.has(id)?id:insensitive.get(id.toLowerCase())?.length===1?insensitive.get(id.toLowerCase())[0]:null;
  for(const d of docs)d.refs=uniq([...d.explicitRefs,...d.textRefs.map(id=>resolveTextId(id)??`?unresolved:${id}`)]);
  // A retired source's successor reference can corroborate a same-scope replacement. It never gives an unrelated source authority.
  for(const prior of docs.filter(d=>d.successors.length&&!d.isWeak)){
    for(const stated of prior.successors){
      const next=docs.find(d=>key(d)===resolveTextId(stated));
      if(!next||next===prior||next.isDraft||next.isWeak||next.rank<3||prior.isPolicy!==next.isPolicy)continue;
      const axis=prior.isPolicy?'drive':'student';
      const proved=prior[axis+'Id']&&next[axis+'Id']?prior[axis+'Id']===next[axis+'Id']:exact(prior[axis],next[axis]);
      const unscoped=!next[axis]&&!next[axis+'Id'];
      if(proved&&next.isCorrection)next.refs=uniq([...next.refs,key(prior)]);
      if(!prior.isPolicy&&next.officialSource&&(proved||unscoped)&&next.refs.length===0){next.refs=[key(prior)];next.isCorrection=true;next.rank=5;}
    }
  }
  const goodSource=d=>d.rank>=3&&!d.isWeak&&!d.isDraft;
  const resolveIds=(kind,choices)=>{
    const name=target[kind],idField=kind+'Id';
    const presentIds=uniq(choices.filter(d=>!name||exact(d[kind],name)).map(d=>d[idField]).filter(Boolean));
    target[kind+'Ambiguous']=presentIds.length>1;
    if(!target[idField]&&presentIds.length===1)target[idField]=presentIds[0];
    return target[kind+'Ambiguous']&&!target[idField];
  };
  const insufficient=(e,r)=>({decision:'insufficient_info',evidence:e,reason:r});
  if(!docs.length)return insufficient([],'No valid records were supplied.');
  const policyScope=d=>matchScope(d,target,'drive');
  const policyDoc=d=>d.isPolicy&&!d.isWeak&&!d.isDraft&&(d.isCorrection?goodSource(d):d.rank>=2);
  const policyChoices=docs.filter(policyDoc);
  const requestedDrive=!!(target.drive||target.driveId);
  const differentDrive=(a,b)=>a.driveId&&b.driveId?a.driveId!==b.driveId:!!(a.drive&&b.drive&&!exact(a.drive,b.drive));
  const drivePair=(candidates,scope=d=>[d])=>{
    for(let i=0;i<candidates.length;i++)for(let j=i+1;j<candidates.length;j++)if(scope(candidates[i]).some(a=>scope(candidates[j]).some(b=>differentDrive(a,b))))return [candidates[i],candidates[j]];
    return null;
  };
  if(requestedDrive&&resolveIds('drive',policyChoices)){
    const close=policyChoices.filter(d=>d.driveId&&exact(d.drive,target.drive)).sort((a,b)=>b.rank-a.rank||docCompare(a,b));
    const pair=drivePair(close);
    if(pair)return insufficient(ids(pair),'The drive name maps to multiple explicit IDs.');
  }
  const documentsByKey=new Map(docs.map(d=>[key(d),d]));
  const policyScopes=d=>{
    const seen=new Set(),pending=[d],scopes=[];
    while(pending.length){
      const current=pending.pop();if(seen.has(key(current)))continue;seen.add(key(current));
      if(current.driveId||current.drive)scopes.push(current);
      if(current.isCorrection)for(const ref of current.refs){const prior=documentsByKey.get(ref);if(prior?.isPolicy&&!prior.isWeak)pending.push(prior);}
    }
    return scopes;
  };

  const recordInDrive=d=>!d.driveScopeUnknown&&(!(d.drive||d.driveId)||matchScope(d,target,'drive')===1);
  const initialSubjects=docs.filter(d=>goodSource(d)&&!d.isPolicy&&!d.isCorrection&&recordInDrive(d)&&matchScope(d,target,'student')===1);
  const fallback=initialSubjects.sort(docCompare)[0]??docs.find(d=>goodSource(d)&&!d.isCorrection)??docs[0];
  const consistentDriveHistory=d=>requestedDrive||!d.isCorrection||!drivePair(policyScopes(d));
  const policySeed=d=>policyDoc(d)&&policyScope(d)===1&&consistentDriveHistory(d);
  const pol=lineage(docs,policySeed,d=>goodSource(d)&&d.isCorrection&&policyScope(d)!==-1&&!d.student&&!d.studentId&&consistentDriveHistory(d),d=>d.isPolicy&&d.isDraft&&!d.isWeak&&policyScope(d)===1);
  const replaced=new Set(pol.members.filter(d=>d.isCorrection).flatMap(d=>d.refs));
  const models=new Map(),policyByKey=new Map(pol.members.map(d=>[key(d),d]));
  const canonical=d=>{
    if(models.has(key(d)))return models.get(key(d));
    const raw=policyRules(d);
    const alternatives=raw.ors.map(x=>uniq(x.map(r=>sig(normalizeRules([r])[0])).sort()).map(x=>JSON.parse(x)));
    const rules=normalizeRules(raw.rules),clauses=uniq(alternatives.map(sig)).sort().map(x=>JSON.parse(x));
    const own=[...rules.map(r=>[r]),...clauses].map(options=>({options,path:[d]}));
    const touched=new Set(own.flatMap(q=>q.options.map(r=>r.k)));
    const bases=d.refs.map(id=>policyByKey.get(id)).filter(Boolean);
    let conditions=own,opaque=raw.opaque;
    if(d.isCorrection&&!d.whole&&bases.length){
      if(bases.length!==1)opaque++;
      else {
        const old=canonical(bases[0]);
        const partial=d.amendment||/\bpolicy amendment\b/i.test(d.title);
        const untouched=old.conditions.filter(condition=>condition.options.every(r=>!touched.has(r.k)));
        const overlap=old.conditions.some(condition=>condition.options.some(r=>touched.has(r.k))&&condition.options.some(r=>!touched.has(r.k)));
        if(partial){conditions=[...own,...untouched.map(c=>({...c,path:[...c.path,d]}))];opaque+=old.opaque+(overlap?1:0);}
        else if(untouched.length||overlap||old.opaque)opaque++;
      }
    }
    const model={...d,opaque,conditions,rules,clauses,logic:conditions.map(c=>sig(c.options)).sort()};models.set(key(d),model);return model;
  };
  const live=pol.members.filter(d=>!replaced.has(key(d))).map(canonical).sort((a,b)=>b.rank-a.rank||docCompare(a,b));
  if(!live.length)return insufficient([fallback.id],'No authoritative final policy for this drive was established.');
  const p=live[0];
  if(!requestedDrive){
    const scopes=new Map(live.map(d=>[key(d),policyScopes(d)]));
    const pair=drivePair(live,d=>scopes.get(key(d)));
    if(pair)return insufficient(ids(pair),'The question does not identify a unique drive.');
    const identified=scopes.get(key(p));
    target.drive=identified.find(d=>d.drive)?.drive??target.drive;
    target.driveId=identified.find(d=>d.driveId)?.driveId??target.driveId;
  }
  if(p.driveId)target.driveId=p.driveId;
  if(!target.drive&&p.drive)target.drive=p.drive;
  if(!target.driveId&&resolveIds('drive',docs.filter(d=>goodSource(d)&&!d.isPolicy)))return insufficient([p.id],'Records name several different drives with the same name.');
  const alt=live.find(d=>d.rank===p.rank&&(sig(d.logic)!==sig(p.logic)||d.opaque!==p.opaque));
  if(alt)return insufficient(ids([p,alt]),'Policies of equal authority disagree.');
  if(pol.broken.length)return insufficient(ids([p,pol.broken.sort(docCompare)[0]]),'The claimed policy correction has broken or conflicting lineage.');
  if(!p.conditions.length)return insufficient([p.id],'The authoritative policy did not yield a supported requirement.');
  if(resolveIds('student',docs.filter(d=>goodSource(d)&&!d.isPolicy&&recordInDrive(d))))return insufficient([p.id],'The student name maps to multiple explicit IDs.');
  const recordIsStudent=d=>matchScope(d,target,'student')===1;
  const subjects=docs.filter(d=>goodSource(d)&&!d.isPolicy&&!d.isCorrection&&recordInDrive(d)&&recordIsStudent(d));
  if(!(target.student||target.studentId)&&new Set(subjects.map(d=>word(d.studentId||d.student).toLowerCase())).size!==1)return insufficient([p.id],'The question does not identify a unique student.');
  const memberCheck=d=>goodSource(d)&&!d.isPolicy&&recordInDrive(d)&&matchScope(d,target,'student')!==-1&&(!target.studentAmbiguous||!target.studentId||!d.student||!!d.studentId);
  const roster=lineage(docs,d=>memberCheck(d)&&recordIsStudent(d),memberCheck,d=>d.isDraft&&!!d.successors.length&&!d.isPolicy&&!d.isWeak&&d.officialSource&&recordIsStudent(d)&&recordInDrive(d));
  const factMap=new Map(roster.members.map(d=>[key(d),facts(d,target)]));
  const shadow=new Map();
  const invalidatedByDoc=new Map();
  for(const c of roster.members.filter(d=>d.isCorrection&&d.refs.length)){
    const assertions=factMap.get(key(c))??[];
    const supplied=new Set(assertions.filter(f=>f.status==='current').map(f=>f.k));
    const stale=uniq(assertions.filter(f=>f.status!=='current').map(f=>f.k));
    invalidatedByDoc.set(key(c),stale.filter(f=>!supplied.has(f)));
    const fieldSet=new Set(c.whole?Object.keys(fields):[...supplied,...stale]);
    // A later correction to the same field also invalidates every ancestor for that field.
    const todo=[...c.refs],seen=new Set();
    while(todo.length){const a=todo.pop();if(seen.has(a))continue;seen.add(a);const before=roster.members.find(d=>key(d)===a);if(!before)continue;
      if(!shadow.has(a))shadow.set(a,new Set());for(const f of fieldSet)shadow.get(a).add(f);todo.push(...before.refs);}
  }
  const records=roster.members.flatMap(d=>(factMap.get(key(d))??[]).filter(f=>f.status==='current'&&!shadow.get(key(d))?.has(f.k)).map(f=>({...f,d,rank:d.rank})));
  const brokenByField=new Map();
  for(const c of roster.members)for(const f of invalidatedByDoc.get(key(c))??[])if(!shadow.get(key(c))?.has(f))brokenByField.set(f,c);
  for(const d of roster.broken)for(const f of facts(d,target))if(!brokenByField.has(f.k))brokenByField.set(f.k,d);
  const rate=(r,source)=>{
    if(brokenByField.has(r.k))return {mode:'conflict',docs:[p,brokenByField.get(r.k)].sort(docCompare)};
    const fs=records.filter(f=>f.k===r.k);
    if(!fs.length)return {mode:'missing'};
    const high=Math.max(...fs.map(f=>f.rank));const topAll=fs.filter(f=>f.rank===high);
    const policyScale=r.k==='cgpa'?(gradeUnit(null,source.raw,source,source.text)??10):null;
    const top=r.k==='cgpa'?topAll.filter(f=>typeof policyScale==='number'&&policyScale>0&&(f.unit??10)===policyScale&&gradeWithin(f.v,policyScale)&&(Array.isArray(r.v)?r.v.every(x=>gradeWithin(x,policyScale)):gradeWithin(r.v,policyScale))):topAll;
    if(!top.length)return {mode:'missing'};
    if(new Set(top.map(f=>sig(f.v))).size>1)return {mode:'conflict',docs:smallestConflict(p,top)};
    return {mode:judge[r.op](top[0].v,r.v)?'pass':'fail',docs:top.map(f=>f.d)};
  };
  const passed=[],passedSources=[],failed=[],conflicts=[];let missing=0;
  for(const {options,path} of p.conditions){
    const parts=options.map(r=>rate(r,path[0])),wins=parts.filter(x=>x.mode==='pass');
    if(wins.length){passed.push(wins.flatMap(x=>x.docs));passedSources.push(...path);continue;}
    if(parts.length&&parts.every(x=>x.mode==='fail')){const witness=smallest(p,parts.map(x=>x.docs),path);if(witness)failed.push(witness);else missing++;continue;}
    const clash=parts.filter(x=>x.mode==='conflict').map(x=>x.docs).sort(proofOrder)[0];
    if(clash){const c=[...new Map([...clash,...path].map(x=>[key(x),x])).values()].sort(docCompare);if(c.length<=5)conflicts.push(c);else missing++;}else missing++;
  }
  if(failed.length){const options=failed.map(list=>list.map(id=>docs.find(d=>d.id===id)).sort(docCompare));return {decision:'ineligible',evidence:ids(options.sort(proofOrder)[0]),reason:'A controlling requirement is disproved by authoritative evidence.'};}
  if(conflicts.length)return insufficient(ids(conflicts.sort(proofOrder)[0]),'The controlling record is conflicting or has broken lineage.');
  if(p.opaque)return insufficient([p.id],'The governing policy has a requirement that could not be modeled.');
  if(missing)return insufficient(smallest(p,passed,passedSources)??[p.id],'At least one requirement lacks supported proof.');
  const e=smallest(p,passed,passedSources);
  return e?{decision:'eligible',evidence:e,reason:'All controlling requirements are proved.'}:insufficient([p.id],'Proof would exceed the five-record limit.');
}
export { assess, inferTargets, parseDocs };
