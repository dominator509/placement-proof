// Resolve packet rows once, with the same ID rules in the assessor and in the browser.
export function packetDocuments(raw) {
  const docs=Array.isArray(raw)?raw:raw&&typeof raw==='object'?Object.entries(raw).map(([id,d])=>typeof d==='string'?{id,text:d}:{...d,id}):[];
  const seen=new Set();
  return docs.slice(0,100).flatMap((doc,index)=>{
    if(typeof doc==='string'){
      const m=doc.match(/^\s*([\w-]+)\s*[:.)-]\s+([\s\S]+)$/);
      if(!m)return [];
      doc={id:m[1],text:m[2]};
    }
    if(!doc||typeof doc!=='object')return [];
    const id=doc.id??doc.document_id??doc.documentId??doc.doc_id??doc.docId??doc.record_id??doc.recordId;
    if(!['string','number'].includes(typeof id)||String(id).normalize('NFKC').trim()===''||seen.has(String(id)))return [];
    seen.add(String(id));
    return [{doc,id,index}];
  });
}
