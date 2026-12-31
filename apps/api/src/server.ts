import 'dotenv/config';
import express from 'express';
import mongoose from 'mongoose';
import session from 'express-session';
import MongoStore from 'connect-mongo';
import helmet from 'helmet';
import {rateLimit} from 'express-rate-limit';
import argon2 from 'argon2';
import {z} from 'zod';
import {actor,check,apply,phone,type Command} from '../../../packages/shared/src/index.js';
import {initialize,state,transact,LiveRepository} from './store.js';
import {mailer,storage} from './services.js';
import {invoiceLink,verifyLink,pdf} from './invoices.js';
declare module 'express-session' {interface SessionData {userId:string}}
const uri=process.env.MONGODB_URI||'mongodb://127.0.0.1:27017/falgus?replicaSet=rs0';
check(process.env.SESSION_SECRET&&process.env.SESSION_SECRET.length>=32,'Set SESSION_SECRET to at least 32 random characters');
await mongoose.connect(uri);await initialize();const repo=new LiveRepository(),app=express();
app.disable('x-powered-by');app.use(helmet());app.use(express.json({limit:'5mb'}));
app.use(session({secret:process.env.SESSION_SECRET,resave:false,saveUninitialized:false,store:MongoStore.create({mongoUrl:uri}),cookie:{httpOnly:true,sameSite:'strict',secure:process.env.NODE_ENV==='production',maxAge:12*60*60*1000},rolling:true}));
app.use('/api',(req,res,next)=>{res.set('Cache-Control','no-store');if(req.method!=='GET'&&req.get('origin')&&req.get('origin')!==process.env.APP_ORIGIN&&req.get('origin')!==`${req.protocol}://${req.get('host')}`){res.status(403).json({error:'Origin not allowed'});return}next()});
app.post('/api/auth/login',rateLimit({windowMs:15*60*1000,limit:5,skipSuccessfulRequests:true,standardHeaders:true,legacyHeaders:false,message:{error:'Too many sign-in attempts. Try again in 15 minutes.'}}),async(req,res)=>{const v=z.object({mobile:phone,password:z.string(),role:z.enum(['Sales','Ops','Admin'])}).parse(req.body);const s=await state(),u=s.users.find(x=>x.mobile===v.mobile&&x.active);check(u?.passwordHash&&await argon2.verify(u.passwordHash,v.password)&&(u.role==='Admin'||u.role===v.role),'Invalid credentials');await new Promise<void>((resolve,reject)=>req.session.regenerate(e=>e?reject(e):resolve()));req.session.userId=u.id;const {passwordHash:_,...safe}=u;res.json(safe)});
app.post('/api/auth/logout',(req,res)=>req.session.destroy(()=>res.json(null)));
app.get('/api/auth/me',async(req,res)=>{const s=await state(),u=s.users.find(x=>x.id===req.session.userId&&x.active);if(!u){res.json(null);return}const {passwordHash:_,...safe}=u;res.json(safe)});
app.get('/api/gate/:token',rateLimit({windowMs:60000,limit:10}),async(req,res)=>res.json(await repo.gate(String(req.params.token),req.session.userId)));
app.get('/api/invoices/:id',async(req,res)=>{const s=await state(),o=s.orders.find(x=>x.id===req.params.id);check(o,'Invoice not found');const u=s.users.find(x=>x.id===req.session.userId&&x.active);check((u&&(u.role!=='Sales'||o.by===u.id))||verifyLink(o.id,Number(req.query.expires),String(req.query.signature||'')),'Access restricted');res.type('application/pdf').send(await pdf(s,o))});
app.use('/api',async(req,_res,next)=>{actor(await state(),req.session.userId||'');next()});
app.get('/api/files/:key',async(req,res)=>{const key=z.string().regex(/^[a-f0-9-]+\.(jpeg|png|webp)$/).parse(req.params.key);const s=await repo.read(req.session.userId!);const path='/api/files/'+key;check(s.orders.some(o=>o.photo===path)||s.payments.some(p=>p.photo===path),'Access restricted');res.type(key.split('.').at(-1)!).send(await storage.get(key))});
app.get('/api/state',async(req,res)=>res.json(await repo.read(req.session.userId!)));
app.get('/api/farmers/lookup/:mobile',async(req,res)=>{const f=(await state()).farmers.find(x=>x.mobile===req.params.mobile);res.json(f?{id:f.id,name:f.name,village:f.village}:null)});
app.post('/api/command',async(req,res)=>{const c=z.object({action:z.string(),id:z.string().optional(),key:z.string().optional(),data:z.record(z.string(),z.unknown())}).parse(req.body) as Command;let uploadedKey:string|undefined;if(typeof c.data.photo==='string'&&c.data.photo.startsWith('data:')){check(['payment.create','order.pickup'].includes(c.action),'Photo not allowed for this action');const current=await state(),currentUser=actor(current,req.session.userId!);check(currentUser.role!=='Sales','Access restricted');const match=/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(c.data.photo);check(match,'Invalid photo type');const bytes=Buffer.from(match[2],'base64');check(bytes.length<=5000000,'Photo exceeds 5 MB');uploadedKey=crypto.randomUUID()+'.'+match[1].split('/')[1];await storage.put(uploadedKey,bytes,match[1]);c.data.photo='/api/files/'+uploadedKey}let hash:string|undefined;if(c.action==='user.create'||c.action==='user.reset')hash=await argon2.hash(z.string().min(10).parse(c.data.password));let id:string;try{id=await transact(s=>{const result=apply(s,req.session.userId!,c);if(hash)s.users.find(x=>x.id===result)!.passwordHash=hash;return result})}catch(err){if(uploadedKey)await storage.remove(uploadedKey);throw err}if(c.action==='user.reset'||c.action==='user.toggle')await mongoose.connection.collection('sessions').deleteMany({'session':{$regex:`"userId":"${id.replace(/[^a-zA-Z0-9-]/g,'')}"`}});res.json(id)});
app.use((error:Error,_req:express.Request,res:express.Response,_next:express.NextFunction)=>{res.status(error.message==='Session expired'?401:400).json({error:error instanceof z.ZodError?error.issues.map(x=>x.message).join('; '):error.message})});
let sending=false;setInterval(async()=>{if(sending)return;sending=true;try{const s=await state();for(const job of s.emails.filter(e=>e.status==='pending')){if(!s.settings.recipients)continue;const o=s.orders.find(x=>x.id===job.orderId)!;await mailer.send(s.settings.recipients,`Invoice ${o.invoice?.number}`,`Invoice available for 30 days: ${invoiceLink(o.id)}`);await transact(current=>{const found=current.emails.find(e=>e.orderId===job.orderId&&e.at===job.at);if(found)found.status='sent'})}}catch(e){console.error('Email retry pending',e)}finally{sending=false}},15000).unref();
app.listen(Number(process.env.PORT||4000),'127.0.0.1',()=>console.info('Falgus API listening on 4000'));


