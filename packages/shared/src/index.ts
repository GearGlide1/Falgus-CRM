import { z } from 'zod';
export type Role='Sales'|'Ops'|'Admin';
export type Status='Requested'|'Approved'|'Picked up'|'Rejected'|'Cancelled';
export interface User {id:string;name:string;mobile:string;role:Role;active:boolean;passwordHash?:string}
export interface Farmer {id:string;name:string;mobile:string;village:string;address:string;district:string;by:string}
export interface Order {id:string;number:string;farmerId:string;farmerName:string;by:string;kg:number;date:string;requestedKg:number;requestedDate:string;rate:number;gst:number;total:number;received:number;status:Status;key:string;token:string;remarks:string;vehicle:string;vehicleType:string;driver:string;driverMobile:string;loadedKg?:number;photo?:string;reason?:string;cancelledBy?:string;pickedAt?:string;invoice?:{number:string;business:Settings;revisedAt?:string}}
export interface Payment {id:string;orderId:string;amount:number;mode:string;reference:string;note:string;photo:string;by:string;at:string;key:string;reverses?:string}
export interface Settings {name:string;legalName:string;address:string;phone:string;email:string;gstin:string;pan:string;logo:string;bank:string;upi:string;paymentNote:string;price:number;gst:number;minKg:number;maxKg:number;orderPrefix:string;invoicePrefix:string;recipients:string}
export interface State {users:User[];farmers:Farmer[];orders:Order[];payments:Payment[];settings:Settings;activity:{by:string;at:string;action:string;record:string;before:unknown;after:unknown}[];prices:{price:number;by:string;at:string}[];emails:{orderId:string;at:string;status:string}[]}
export const defaults:Settings={name:'Falgu’s',legalName:'Swadesh Agro Solution Private Limited',address:'',phone:'',email:'',gstin:'',pan:'',logo:'/logo.png',bank:'',upi:'',paymentNote:'Thank you for growing with us.',price:1200,gst:0,minKg:1,maxKg:100000,orderPrefix:'FG',invoicePrefix:'INV',recipients:''};
export const empty=():State=>({users:[],farmers:[],orders:[],payments:[],settings:{...defaults},activity:[],prices:[],emails:[]});
export const money=(p:number)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(p/100);
export const due=(o:Order)=>Math.max(0,o.total-o.received);
export const bill=(kg:number,rate:number,gst:number)=>Math.round(kg*rate)+Math.round(Math.round(kg*rate)*gst/100);
export const statuses:Status[]=['Requested','Approved','Picked up','Rejected','Cancelled'];
export type Action='farmer.create'|'farmer.edit'|'order.create'|'order.edit'|'order.vehicle'|'order.approve'|'order.reject'|'order.cancel'|'order.pickup'|'payment.create'|'payment.edit'|'payment.reverse'|'price.set'|'settings.save'|'user.create'|'user.toggle'|'user.reset'|'invoice.resend';
export interface Command {action:Action;id?:string;data:Record<string,unknown>;key?:string}
export interface Gate {name:string;kg:number;date:string;vehicle:string;verdict:string;farmerPhone?:string;driverPhone?:string;id?:string}
export interface Api {login(role:Role,mobile?:string,password?:string):Promise<User>;logout():Promise<void>;me():Promise<User|null>;read():Promise<State>;execute(c:Command):Promise<string>;gate(token:string):Promise<Gate>;lookup(mobile:string):Promise<Pick<Farmer,'id'|'name'|'village'>|null>;reset?():Promise<void>}
export function check(v:unknown,m:string):asserts v {if(!v)throw Error(m)}
export const phone=z.string().regex(/^\d{10}$/,'Enter a 10-digit mobile number');
const text=z.string().trim(),required=text.min(1,'Required'),qty=z.coerce.number().positive().max(1000000),date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const farmer=z.object({name:required,mobile:phone,village:required,address:text.default(''),district:text.default('')});
export function actor(s:State,id:string){const u=s.users.find(x=>x.id===id&&x.active);check(u,'Session expired');return u}
export function visible(s:State,u:User):State {const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata'}).format(new Date());const orders=s.orders.filter(o=>(u.role!=='Sales'||o.by===u.id)&&(u.role!=='Ops'||['Requested','Approved'].includes(o.status)||(o.status==='Picked up'&&(due(o)>0||(o.pickedAt&&new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata'}).format(new Date(o.pickedAt))===today)))));return {...s,users:s.users.filter(x=>u.role==='Admin'||x.id===u.id).map(({passwordHash:_,...x})=>x),farmers:s.farmers.filter(f=>u.role!=='Sales'||f.by===u.id),orders,payments:s.payments.filter(p=>orders.some(o=>o.id===p.orderId)),settings:u.role==='Admin'?s.settings:{...s.settings,recipients:''},activity:u.role==='Admin'?s.activity:[],emails:u.role==='Sales'?[]:s.emails}}
export function gate(s:State,token:string,u?:User):Gate {const o=s.orders.find(x=>x.token&&x.token===token.toUpperCase());check(o,'Token not found');const f=s.farmers.find(x=>x.id===o.farmerId)!;return {name:f.name,kg:o.kg,date:o.date,vehicle:o.vehicle,verdict:o.status==='Approved'?'Clear to load':o.status==='Picked up'?`Already picked up · ${o.pickedAt}`:o.status,...(u&&u.role!=='Sales'?{farmerPhone:f.mobile,driverPhone:o.driverMobile,id:o.id}:{})}}
export function apply(s:State,userId:string,c:Command):string {
 const u=actor(s,userId),d=c.data,now=new Date().toISOString();let id=c.id||crypto.randomUUID();const ops=()=>check(u.role!=='Sales','Access restricted'),admin=()=>check(u.role==='Admin','Access restricted');
 const order=()=>{const o=s.orders.find(x=>x.id===c.id);check(o&&(u.role!=='Sales'||o.by===u.id),'Order not found');return o};
 const mail=(o:Order)=>s.emails.push({orderId:o.id,at:now,status:'pending'});const revise=(o:Order)=>{if(o.invoice){o.invoice.revisedAt=now;mail(o)}};
 const before=structuredClone(s.orders.find(x=>x.id===c.id)||s.payments.find(x=>x.id===c.id)||s.farmers.find(x=>x.id===c.id)||null);
 switch(c.action){
 case 'farmer.create':{check(u.role!=='Ops','Access restricted');const v=farmer.parse(d),old=s.farmers.find(f=>f.mobile===v.mobile);if(old)return old.id;s.farmers.push({...v,id,by:u.id});break}
 case 'farmer.edit':{const f=s.farmers.find(x=>x.id===c.id);check(f&&(u.role!=='Sales'||f.by===u.id),'Access restricted');const v=farmer.parse(d);check(!s.farmers.some(x=>x.mobile===v.mobile&&x.id!==f.id),'Mobile already registered');Object.assign(f,v);break}
 case 'order.create':{check(u.role!=='Ops','Access restricted');check(c.key,'Request key required');const old=s.orders.find(o=>o.key===c.key);if(old){check(old.by===u.id,'Request key already used');return old.id}const v=z.object({farmerId:required,kg:qty,date,remarks:text.default('')}).parse(d);const f=s.farmers.find(x=>x.id===v.farmerId);check(f,'Farmer not found');check(s.settings.price>0,'Set a price first');check(v.kg>=s.settings.minKg&&v.kg<=s.settings.maxKg,'Quantity outside limits');s.orders.push({...v,id,number:`${s.settings.orderPrefix}-${String(s.orders.length+1).padStart(5,'0')}`,farmerName:f.name,by:u.id,requestedKg:v.kg,requestedDate:v.date,rate:s.settings.price,gst:s.settings.gst,total:bill(v.kg,s.settings.price,s.settings.gst),received:0,status:'Requested',key:c.key,token:'',vehicle:'',vehicleType:'',driver:'',driverMobile:''});break}
 case 'order.edit':{ops();const o=order();check(['Requested','Approved'].includes(o.status)||(o.status==='Picked up'&&u.role==='Admin'),'Cannot edit closed order');const v=z.object({kg:qty,date,remarks:text.default('')}).parse(d);check(v.kg>=s.settings.minKg&&v.kg<=s.settings.maxKg,'Quantity outside limits');Object.assign(o,v,{total:bill(v.kg,o.rate,o.gst)});revise(o);break}
 case 'order.vehicle':{const o=order();check(['Requested','Approved'].includes(o.status),'Order closed');Object.assign(o,z.object({vehicle:text,vehicleType:text,driver:text,driverMobile:z.union([phone,z.literal('')])}).parse(d));break}
 case 'order.approve':{ops();const o=order();check(o.status==='Requested','Order already reviewed');o.status='Approved';do{o.token=crypto.randomUUID().replaceAll('-','').slice(0,10).toUpperCase()}while(s.orders.some(x=>x!==o&&x.token===o.token));break}
 case 'order.reject':{ops();const o=order();check(o.status==='Requested','Order already reviewed');o.reason=required.parse(d.reason);o.status='Rejected';break}
 case 'order.cancel':{const o=order();check(o.status==='Requested'||(o.status==='Approved'&&u.role!=='Sales'),'Cannot cancel');o.reason=required.parse(d.reason);o.cancelledBy=u.id;o.status='Cancelled';break}
 case 'order.pickup':{ops();const o=order();check(o.status==='Approved','Only approved orders can be released');o.loadedKg=qty.parse(d.loadedKg);o.photo=text.parse(d.photo||'');if(due(o)>0)o.reason=required.parse(d.reason);o.status='Picked up';o.pickedAt=now;o.invoice={number:`${s.settings.invoicePrefix}-${String(s.orders.filter(x=>x.invoice).length+1).padStart(5,'0')}`,business:structuredClone(s.settings)};mail(o);break}
 case 'payment.create':{ops();check(c.key,'Request key required');const old=s.payments.find(p=>p.key===c.key);if(old)return old.id;const o=order();check(['Requested','Approved','Picked up'].includes(o.status),'Order closed');const v=z.object({amount:z.number().int().positive().max(Number.MAX_SAFE_INTEGER),mode:z.enum(['Cash','UPI','Bank']),reference:text.default(''),note:text.default(''),photo:text.default('')}).parse(d);check(v.amount<=due(o),'Payment exceeds balance');check(v.mode!=='UPI'||v.photo,'UPI photo required');id=crypto.randomUUID();s.payments.push({...v,id,orderId:o.id,by:u.id,at:now,key:c.key});o.received+=v.amount;revise(o);break}
 case 'payment.edit':{ops();const p=s.payments.find(x=>x.id===c.id);check(p&&!p.reverses,'Payment not found');const v=z.object({mode:z.enum(['Cash','UPI','Bank']),reference:text,note:text}).parse(d);check(v.mode!=='UPI'||p.photo,'UPI photo required');Object.assign(p,v);revise(s.orders.find(o=>o.id===p.orderId)!);break}
 case 'payment.reverse':{ops();const p=s.payments.find(x=>x.id===c.id);check(p&&p.amount>0&&!s.payments.some(x=>x.reverses===p.id),'Already reversed');const o=s.orders.find(x=>x.id===p.orderId)!;id=crypto.randomUUID();s.payments.push({...p,id,amount:-p.amount,reverses:p.id,note:required.parse(d.reason),by:u.id,at:now,key:c.key||id});o.received-=p.amount;revise(o);break}
 case 'price.set':{ops();s.settings.price=z.number().int().nonnegative().parse(d.price);s.prices.push({price:s.settings.price,by:u.id,at:now});break}
 case 'settings.save':{admin();const v=z.object({name:required,legalName:required,address:text,phone:text,email:text,gstin:text,pan:text,logo:text,bank:text,upi:text,paymentNote:text,price:z.number().int().nonnegative(),gst:z.number().min(0).max(100),minKg:qty,maxKg:qty,orderPrefix:required,invoicePrefix:required,recipients:text}).parse(d);check(v.minKg<=v.maxKg,'Invalid quantity limits');if(v.price!==s.settings.price)s.prices.push({price:v.price,by:u.id,at:now});s.settings=v;break}
 case 'user.create':{admin();z.string().min(10,'Password must have at least 10 characters').parse(d.password);const v=z.object({name:required,mobile:phone,role:z.enum(['Sales','Ops','Admin'])}).parse(d);check(!s.users.some(x=>x.mobile===v.mobile),'Login exists');s.users.push({...v,id,active:true});break}
 case 'user.toggle':{admin();const target=s.users.find(x=>x.id===c.id);check(target,'User not found');check(!(target.active&&target.role==='Admin'&&s.users.filter(x=>x.active&&x.role==='Admin').length===1),'Cannot disable last Admin');target.active=!target.active;break}
 case 'user.reset':admin();z.string().min(10,'Password must have at least 10 characters').parse(d.password);check(s.users.some(x=>x.id===c.id),'User not found');break;
 case 'invoice.resend':{ops();const o=order();check(o.invoice,'Invoice not issued');mail(o);break}
 default:throw Error('Unknown action');
 }
function redactAudit(value:unknown):unknown {
 if(!value||typeof value!=='object')return value;
 if(Array.isArray(value))return value.map(redactAudit);
 const out:Record<string,unknown>={};
 for(const [k,v] of Object.entries(value as Record<string,unknown>)){
  if(k==='password'||k==='passwordHash'){continue}
  if(k==='photo'&&typeof v==='string'&&v){out[k]='[photo]';continue}
  if(k==='logo'&&typeof v==='string'&&v.startsWith('data:')){out[k]='[logo]';continue}
  out[k]=redactAudit(v);
 }
 return out;
}
 s.activity.push({by:u.id,at:now,action:c.action,record:id,before:redactAudit(before),after:c.action.startsWith('user.')?{id}:redactAudit(d)});return id;
}
