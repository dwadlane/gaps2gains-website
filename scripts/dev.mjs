import {createServer} from "node:http";
import {readFile,stat,mkdir} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";
import {createDatabase} from "./local-db.mjs";
import worker from "../server/index.js";

const root=resolve(import.meta.dirname,"..");
const publicRoot=resolve(root,"dist/client");
const port=Number(process.env.G2G_PORT||4185);
await mkdir(resolve(root,".local"),{recursive:true});
const DB=createDatabase(resolve(root,".local/leads.sqlite"));
const types={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"application/javascript; charset=utf-8",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff2":"font/woff2",".txt":"text/plain",".xml":"application/xml"};
const env={DB,ASSETS:{async fetch(request){
  let pathname;try{pathname=decodeURIComponent(new URL(request.url).pathname)}catch{return new Response("Bad request",{status:400})}
  let file=resolve(publicRoot,"."+(pathname==="/"?"/index.html":pathname));
  if(!file.startsWith(publicRoot+sep))return new Response("Not found",{status:404});
  try{
    if(!extname(file))file+=".html";
    if(!(await stat(file)).isFile())throw Error();
    return new Response(request.method==="HEAD"?null:await readFile(file),{headers:{"content-type":types[extname(file)]||"application/octet-stream","cache-control":"no-store","x-content-type-options":"nosniff"}});
  }catch{return new Response("Page not found. Return to /index.html",{status:404,headers:{"content-type":"text/plain"}})}
}}};
// Deliberately no production credentials, calendar or email delivery in local mode.
const server=createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,"http://127.0.0.1:"+port);
    const headers=new Headers();for(const [key,value] of Object.entries(req.headers))if(value)headers.set(key,Array.isArray(value)?value.join(","):value);
    const request=new Request(url,{method:req.method,headers,...(!["GET","HEAD"].includes(req.method)?{body:req,duplex:"half"}:{})});
    const response=await worker.fetch(request,env,{waitUntil:promise=>promise.catch(()=>{})});
    res.writeHead(response.status,Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  }catch{res.writeHead(500);res.end("Local preview unavailable")}
});
server.listen(port,"127.0.0.1",()=>console.log("Gaps2Gains local preview: http://127.0.0.1:"+port+"\nLocal SQLite persistence enabled. No external email or booking."));
for(const signal of ["SIGINT","SIGTERM"])process.on(signal,()=>server.close(()=>{DB.close();process.exit(0)}));
