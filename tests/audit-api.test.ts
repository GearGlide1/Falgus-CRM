import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { apply, autoPassword, type Command } from '../packages/shared/src/index';
import { initialize, transact } from '../apps/api/src/store';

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
  child=spawn(process.execPath,['--import','tsx','apps/api/src/server.ts'],{windowsHide:true,stdio:'pipe',env:{...process.env,MONGODB_URI:uri,PORT:String(port),JWT_SECRET:secret,JWT_EXPIRES_IN:'1d',SESSION_SECRET:secret,APP_ORIGIN:base,NODE_ENV:'test'}});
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
});
