import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import handler from './api/context-war.js';
const assets={'/':['index.html','text/html; charset=utf-8'],'/styles.css':['styles.css','text/css; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/packet-documents.js':['packet-documents.js','text/javascript; charset=utf-8'],'/examples.json':['examples.json','application/json; charset=utf-8'],'/mark.svg':['mark.svg','image/svg+xml']};
export const makeServer=()=>createServer(async (req,res)=>{
  const route=req.url.split('?')[0];
  if(route==='/api/context-war')return handler(req,res);
  if(!assets[route]){res.writeHead(404);res.end('Not found');return;}
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end('Method not allowed');return;}
  try{const [file,type]=assets[route];const b=await readFile(new URL(`./public/${file}`,import.meta.url));res.writeHead(200,{'Content-Type':type,'X-Content-Type-Options':'nosniff'});res.end(req.method==='HEAD'?undefined:b);}catch{res.writeHead(500);res.end('Could not read page');}
});
if(process.argv[1] && new URL(process.argv[1],'file://').href===import.meta.url) makeServer().listen(Number(process.env.PORT??3000),process.env.HOST??'127.0.0.1',()=>console.log(`Placement Proof running on http://${process.env.HOST??'127.0.0.1'}:${process.env.PORT??3000}`));
