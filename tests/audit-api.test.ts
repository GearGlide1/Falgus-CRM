import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { apply, autoPassword, type Command } from '../packages/shared/src/index';
import { initialize, transact, LiveRepository } from '../apps/api/src/store';

let mongo:MongoMemoryReplSet;
let child:ChildProcess;
let base='';
let cookie='';
let orderId='';
let token='';
const salesMobile='9999900001';
const salesPassword=autoPassword(salesMobile);

beforeAll(async()=>{
  mongo=await MongoMemoryReplSet.create({binary:{version:'8.0.17'},replSet:{count:1}});
  const uri=mongo.getUri('audit');
  await mongoose.connect(uri);await initialize();
  const salesHash=await bcrypt.hash(salesPassword,4);
  const opsHash=await bcrypt.hash(autoPassword('9999900002'),4);
  const adminHash=await bcrypt.hash(autoPassword('9999900003'),4);
  await transact(s=>{
    s.users.push(
      {id:'Sales',name:'Sales',role:'Sales',mobile:salesMobile,active:true,passwordHash:salesHash,tokenVersion:0},
      {id:'Ops',name:'Ops',role:'Ops',mobile:'9999900002',active:true,passwordHash:opsHash,tokenVersion:0},
      {id:'Admin',name:'Admin',role:'Admin',mobile:'9999900003',active:true,passwordHash:adminHash,tokenVersion:0},
    );
    const farmerId=apply(s,'Sales',{action:'farmer.create',data:{name:'Test farmer',mobile:'9999900004',village:'Village'}});
    orderId=apply(s,'Sales',{action:'order.create',key:'api-fixture',data:{farmerId,kg:400,date:new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata'}).format(new Date())}});
    apply(s,'Ops',{action:'order.approve',id:orderId,data:{}});token=s.orders[0].token;
  });
  const port=await new Promise<number>((resolve,reject)=>{const server=createServer();server.on('error',reject);server.listen(0,'127.0.0.1',()=>{const port=(server.address() as {port:number}).port;server.close(()=>resolve(port))})});
  base=`http://127.0.0.1:${port}`;
  const secret=crypto.randomUUID()+crypto.randomUUID();
  child=spawn(process.execPath,['--import','tsx','apps/api/src/server.ts'],{windowsHide:true,stdio:'pipe',env:{...process.env,MONGODB_URI:uri,PORT:String(port),JWT_SECRET:secret,JWT_EXPIRES_IN:'12h',SESSION_SECRET:secret,APP_ORIGIN:`${base},https://falguscrm.vercel.app`,NODE_ENV:'test'}});
  let output='';child.stdout?.on('data',d=>output+=d);child.stderr?.on('data',d=>output+=d);
  for(let n=0;n<100;n++){
    try{const response=await fetch(base+'/api/auth/me');if(response.ok)break}catch{}
    if(child.exitCode!==null)throw Error(output);
    if(n===99)throw Error('API startup timed out: '+output);
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  const login=await fetch(base+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({role:'Sales',mobile:salesMobile,password:salesPassword})});
  expect(login.status).toBe(200);cookie=login.headers.get('set-cookie')!.split(';')[0];
},60000);
afterAll(async()=>{child?.kill();await mongoose.disconnect();await mongo?.stop();},30000);

describe('live HTTP audit contracts',()=>{
 it('refreshes cached visible state when a transaction changes the workspace',async()=>{
   const repository=new LiveRepository();
   const before=await repository.read('Sales');
   await transact(s=>{apply(s,'Sales',{action:'farmer.create',data:{name:'Cache test',mobile:'9999900099',village:'Village'}})});
   const after=await repository.read('Sales');
   expect(after.farmers.length).toBe(before.farmers.length+1);
   expect(after.farmers.some(f=>f.mobile==='9999900099')).toBe(true);
 });
 it.each(['/health','/api/health'])('serves %s without authentication or session cookies',async path=>{
   const res=await fetch(base+path);
   expect(res.status).toBe(200);
   expect(await res.json()).toEqual({ok:true});
   expect(res.headers.get('cache-control')).toBe('no-store');
   expect(res.headers.get('set-cookie')).toBeNull();
 });
 it('ignores malformed unrelated cookies while authenticating a valid session',async()=>{
   const res=await fetch(base+'/api/state',{headers:{cookie:`bad=%E0%A4%A; ${cookie}`}});
   expect(res.status).toBe(200);
 });
 it('enriches only visible invoices with a share URL on the API origin',async()=>{
   let invoiceId='';
   await transact(s=>{
     invoiceId=apply(s,'Sales',{action:'order.create',key:'share-fixture',data:{farmerId:s.farmers[0].id,kg:100,date:s.orders[0].date}});
     apply(s,'Ops',{action:'order.approve',id:invoiceId,data:{}});
     apply(s,'Ops',{action:'order.pickup',id:invoiceId,data:{loadedKg:100,reason:'Credit'}});
   });
   const res=await fetch(base+'/api/state',{headers:{cookie}});
   const s=await res.json();
   const link=new URL(s.orders.find((o:{id:string})=>o.id===invoiceId).invoice.publicUrl);
   expect(link.origin).toBe(base);
   expect(link.pathname).toBe(`/api/invoices/${invoiceId}`);
   expect(link.searchParams.has('signature')).toBe(true);
   expect(Number(link.searchParams.get('expires'))).toBeGreaterThan(Date.now());
   const publicPdf=await fetch(link);
   expect(publicPdf.status).toBe(200);
   expect(publicPdf.headers.get('content-type')).toContain('application/pdf');
   expect(publicPdf.headers.get('cache-control')).toBe('no-store');
   expect(Buffer.from(await publicPdf.arrayBuffer()).subarray(0,5).toString()).toBe('%PDF-');
   const privatePdf=await fetch(base+link.pathname,{headers:{cookie}});
   expect(privatePdf.status).toBe(200);
   expect(privatePdf.headers.get('content-type')).toContain('application/pdf');
   const denied=await fetch(base+link.pathname);
   expect(denied.status).toBe(403);
 });
 it('returns a credentialed CORS preflight for the approved frontend origin',async()=>{
   const res=await fetch(base+'/api/auth/login',{
     method:'OPTIONS',
     headers:{
       origin:base,
       'access-control-request-method':'POST',
       'access-control-request-headers':'content-type,authorization',
     },
   });
   expect(res.status).toBe(204);
   expect(res.headers.get('access-control-allow-origin')).toBe(base);
   expect(res.headers.get('access-control-allow-credentials')).toBe('true');
   expect(res.headers.get('access-control-allow-methods')).toContain('POST');
   expect(res.headers.get('access-control-allow-headers')).toContain('Authorization');
 });
 it('rejects CORS preflight from an unapproved origin',async()=>{
   const res=await fetch(base+'/api/auth/login',{
     method:'OPTIONS',
     headers:{
       origin:'https://unapproved.example',
       'access-control-request-method':'POST',
       'access-control-request-headers':'content-type',
     },
   });
   expect(res.status).toBe(403);
   expect(res.headers.get('access-control-allow-origin')).toBeNull();
 });
 it('includes CORS headers on approved authenticated error responses',async()=>{
   const res=await fetch(base+'/api/command',{
     method:'POST',
     headers:{origin:base,'content-type':'application/json'},
     body:JSON.stringify({action:'order.approve',id:orderId,data:{}}),
   });
   expect(res.status).toBe(401);
   expect(res.headers.get('access-control-allow-origin')).toBe(base);
   expect(res.headers.get('access-control-allow-credentials')).toBe('true');
 });
 const actions:Command['action'][]=['order.edit','order.approve','order.reject','order.pickup','order.token.rotate','order.token.revoke','payment.create','payment.edit','payment.reverse','price.set','settings.save','user.create','user.toggle','user.reset'];
 it.each(actions)('Sales receives HTTP 403 for %s',async action=>{
   const res=await fetch(base+'/api/command',{method:'POST',headers:{'content-type':'application/json',cookie},body:JSON.stringify({action,id:orderId,data:{}})});
   expect(res.status).toBe(403);expect(await res.json()).toEqual({error:'Access restricted'});
 });
 it('unauthenticated writes fail with 401',async()=>{
  const res=await fetch(base+'/api/command',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'order.approve',id:orderId,data:{}})});expect(res.status).toBe(401);
 });
 it('public gate returns only loading fields without a session',async()=>{
  const res=await fetch(base+'/api/gate/'+token);expect(res.status).toBe(200);
  const body=await res.json();expect(body.verdict).toBe('Clear to load');expect(Object.keys(body).sort()).toEqual(['date','kg','name','vehicle','verdict']);
 });
 it('seeds default Admin Anurag (8527290989) with auto bcrypt password and supports Bearer token auth without cookies',async()=>{
  const res=await fetch(base+'/api/auth/login',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({role:'Admin',mobile:'8527290989',password:'8527290989@falgus'})});
  expect(res.status).toBe(200);
  expect(res.headers.get('access-control-expose-headers')).toContain('X-Auth-Token');
  const bearer=res.headers.get('x-auth-token');
  expect(bearer).toBeTruthy();
  const user=await res.json();
  expect(user.token).toBe(bearer);
  expect(user).toMatchObject({name:'Anurag',mobile:'8527290989',role:'Admin',active:true});
  expect(user.passwordHash).toBeUndefined();

  const stateRes=await fetch(base+'/api/state',{headers:{origin:base,authorization:`Bearer ${bearer}`}});
  expect(stateRes.status).toBe(200);
  const stateBody=await stateRes.json();
  expect(Array.isArray(stateBody.users)).toBe(true);
 });
 it('rate limits repeated public token checks with a readable JSON error',async()=>{
  let last:Response|undefined;for(let i=0;i<11;i++)last=await fetch(base+'/api/gate/UNKNOWN');
  expect(last!.status).toBe(429);expect((await last!.json()).error).toContain('Too many token checks');
 });
 it('returns a readable message when login role is omitted',async()=>{
  const res=await fetch(base+'/api/auth/login',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({mobile:'8527290989',password:'8527290989@falgus'})});
  expect(res.status).toBe(400);
  expect((await res.json()).error).toBe('Choose who you are signing in as');
 });
 it('sets SameSite=None; Secure cookies on cross-site login requests regardless of NODE_ENV',async()=>{
  const res=await fetch(base+'/api/auth/login',{method:'POST',headers:{origin:'https://falguscrm.vercel.app','content-type':'application/json','cf-connecting-ip':'203.0.113.10'},body:JSON.stringify({role:'Admin',mobile:'8527290989',password:'8527290989@falgus'})});
  expect(res.status).toBe(200);
  const sc=res.headers.get('set-cookie')||'';
  expect(sc).toContain('SameSite=None');
  expect(sc).toContain('Secure');
 });
 it('invalidates the JWT on logout so replay returns 401',async()=>{
  const loginRes=await fetch(base+'/api/auth/login',{method:'POST',headers:{origin:base,'content-type':'application/json','cf-connecting-ip':'203.0.113.11'},body:JSON.stringify({role:'Admin',mobile:'8527290989',password:'8527290989@falgus'})});
  expect(loginRes.status).toBe(200);
  const bearer=loginRes.headers.get('x-auth-token')!;
  const before=await fetch(base+'/api/state',{headers:{authorization:`Bearer ${bearer}`}});
  expect(before.status).toBe(200);

  const logoutRes=await fetch(base+'/api/auth/logout',{method:'POST',headers:{origin:base,authorization:`Bearer ${bearer}`}});
  expect(logoutRes.status).toBe(200);

  const after=await fetch(base+'/api/state',{headers:{authorization:`Bearer ${bearer}`}});
  expect(after.status).toBe(401);
  const meAfter=await fetch(base+'/api/auth/me',{headers:{authorization:`Bearer ${bearer}`}});
  expect(await meAfter.json()).toBeNull();
 });
 it('locks out a mobile after 10 wrong logins and allows login after window expires',async()=>{
  const lockMobile='9999900002';
  for(let i=0;i<10;i++){
   const res=await fetch(base+'/api/auth/login',{method:'POST',headers:{origin:base,'content-type':'application/json','cf-connecting-ip':`198.51.100.${i+1}`},body:JSON.stringify({role:'Ops',mobile:lockMobile,password:'wrong'})});
   expect(res.status).toBe(400);
  }
  const locked=await fetch(base+'/api/auth/login',{method:'POST',headers:{origin:base,'content-type':'application/json','cf-connecting-ip':'198.51.100.99'},body:JSON.stringify({role:'Ops',mobile:lockMobile,password:'wrong'})});
  expect(locked.status).toBe(429);
  expect((await locked.json()).error).toContain('Try again in 15 minutes');

  // Simulate lock expiry and confirm correct login succeeds and clears lock
  await transact(s=>{
   const u=s.users.find(x=>x.mobile===lockMobile)!;
   u.lockedUntil=new Date(Date.now()-1000).toISOString();
  });
  const ok=await fetch(base+'/api/auth/login',{method:'POST',headers:{origin:base,'content-type':'application/json','cf-connecting-ip':'198.51.100.100'},body:JSON.stringify({role:'Ops',mobile:lockMobile,password:autoPassword(lockMobile)})});
  expect(ok.status).toBe(200);
 });
});
