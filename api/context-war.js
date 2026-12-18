import {assess} from '../lib/engine.mjs';
const maxBytes=262144;
const respond=(res,code,data)=>{res.statusCode=code;res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.end(JSON.stringify(data));};
export default async function handler(req,res) {
  if(req.method==='GET')return respond(res,200,{ok:true,route:'POST /api/context-war'});
  if(req.method!=='POST'){res.setHeader('Allow','GET, POST');return respond(res,405,{error:'Use POST.'});}
  try{
    let data=req.body;
    if(Number(req.headers['content-length'])>maxBytes)return respond(res,413,{error:'Request too large.'});
    if(data===undefined){let total=0;const chunks=[];for await(const c0 of req){const c=Buffer.from(c0);total+=c.length;if(total>maxBytes)return respond(res,413,{error:'Request too large.'});chunks.push(c);}data=Buffer.concat(chunks).toString('utf8');}
    if(Buffer.isBuffer(data))data=data.toString('utf8');
    if(typeof data==='string')data=JSON.parse(data);
    if(!data||typeof data!=='object'||Array.isArray(data))return respond(res,400,{error:'Expected a JSON object.'});
    if(Buffer.byteLength(JSON.stringify(data))>maxBytes)return respond(res,413,{error:'Request too large.'});
    const packet=data.documents??data.docs??data.records??data.context;
    if(!packet||typeof packet!=='object'||!Object.keys(packet).length)return respond(res,400,{error:'Provide a non-empty documents packet.'});
    const {decision,evidence}=assess(data);
    if(!evidence.length)return respond(res,400,{error:'Provide at least one document with a distinct ID.'});
    return respond(res,200,{decision,evidence});
  }catch(e){return respond(res,e instanceof SyntaxError?400:500,{error:e instanceof SyntaxError?'Malformed JSON.':'Could not assess this packet.'});}
}
