import { describe, expect, it } from 'vitest';
import { apply, bill, due, empty, gate, humanizeError, orderStatusLabel, selectKpis, visible, type Command, type State } from '../packages/shared/src/index';

function fixture() {
  const s=empty();
  s.settings.maxKg=5000;
  for(const role of ['Sales','Ops','Admin'] as const)s.users.push({id:role,name:role,mobile:'9999999999',role,active:true});
  s.users.push({id:'Sales2',name:'Other rep',mobile:'8888888888',role:'Sales',active:true});
  const farmerId=apply(s,'Sales',{action:'farmer.create',data:{name:'Farmer',mobile:'+91 99999-00001',village:'Village'}});
  const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata'}).format(new Date());
  const id=apply(s,'Sales',{action:'order.create',key:'order',data:{farmerId,kg:400,date,remarks:''}});
  return {s,id,o:s.orders[0]};
}
const approve=(s:State,id:string)=>apply(s,'Ops',{action:'order.approve',id,data:{}});

describe('audit: order lifecycle and money',()=>{
 it('approval atomically commits displayed fields at the locked rate',()=>{
  const {s,id,o}=fixture();s.settings.price=1500;
  apply(s,'Ops',{action:'order.approve',id,data:{kg:500,date:o.date,remarks:'Edited in review'}});
  expect(o).toMatchObject({kg:500,total:bill(500,1200,0),rate:1200,remarks:'Edited in review',status:'Approved'});
 });
 it.each([0,-1,0.5,5001,NaN])('invalid approval quantity %s leaves order untouched',kg=>{
  const {s,id,o}=fixture();const before=structuredClone(s);
  expect(()=>apply(s,'Ops',{action:'order.approve',id,data:{kg,date:o.date}})).toThrow();expect(s).toEqual(before);
 });
 it.each([400,404,396])('allows loaded weight %s within tolerance',loadedKg=>{
  const {s,id,o}=fixture();approve(s,id);apply(s,'Ops',{action:'order.pickup',id,data:{loadedKg,reason:'Credit approved'}});
  expect(o.status).toBe('Picked up');expect(o.total).toBe(480000);expect(o.loadedKg).toBe(loadedKg);
 });
 it.each([500,300,-1,0])('blocks invalid or unapproved variance %s without mutating state',loadedKg=>{
  const {s,id}=fixture();approve(s,id);const before=structuredClone(s);
  expect(()=>apply(s,'Ops',{action:'order.pickup',id,data:{loadedKg,reason:'Credit',varianceReason:'Scale',varianceOverride:true}})).toThrow();expect(s).toEqual(before);
 });
 it('requires an explicit Admin override and records its reason',()=>{
  const {s,id,o}=fixture();approve(s,id);
  expect(()=>apply(s,'Admin',{action:'order.pickup',id,data:{loadedKg:500,reason:'Credit',varianceOverride:true}})).toThrow();
  apply(s,'Admin',{action:'order.pickup',id,data:{loadedKg:500,reason:'Credit',varianceOverride:true,varianceReason:'Verified scale variance'}});
  expect(o).toMatchObject({status:'Picked up',varianceApprovedBy:'Admin',varianceReason:'Verified scale variance',kg:400,loadedKg:500});
 });
 it('reconciles KPI dues after payment, reversal, pickup, and cancellation',()=>{
  const {s,id,o}=fixture();approve(s,id);
  const payment=apply(s,'Ops',{action:'payment.create',id,key:'payment',data:{amount:100000,mode:'Cash'}});
  expect(selectKpis(s.orders).dueAmount).toBe(380000);
  apply(s,'Ops',{action:'payment.reverse',id:payment,data:{reason:'Correction'}});
  expect(selectKpis(s.orders).dueAmount).toBe(480000);
  apply(s,'Ops',{action:'order.pickup',id,data:{loadedKg:404,reason:'Credit'}});
  expect(selectKpis(s.orders)).toMatchObject({pickedUpKg:404,dueAmount:480000});
  const cancelled={...o,id:'cancelled',status:'Cancelled' as const,received:100000};
  const rejected={...o,id:'rejected',status:'Rejected' as const};
  const kpis=selectKpis([o,cancelled,rejected]);
  expect(kpis.orderedKg).toBe(400);expect(kpis.pickedUpKg).toBe(404);expect(kpis.dueAmount).toBe([o,cancelled,rejected].reduce((n,x)=>n+due(x),0));
 });
 it('cancelled paid order has no outstanding balance and keeps payment history',()=>{
  const {s,id,o}=fixture();approve(s,id);apply(s,'Ops',{action:'payment.create',id,key:'payment',data:{amount:100000,mode:'Cash'}});
  apply(s,'Admin',{action:'order.cancel',id,data:{reason:'Postponed'}});
  expect(due(o)).toBe(0);expect(o.received).toBe(100000);expect(s.payments).toHaveLength(1);
 });
 it.each(['Requested','Approved','Picked up','Rejected','Cancelled'] as const)('status retains lifecycle %s across payment states',status=>{
  const {o}=fixture();for(const received of [0,100000,o.total])expect(orderStatusLabel({...o,status,received})).toContain(status);
 });
 it('duplicate mobile fails explicitly after normalizing country code',()=>{
  const {s}=fixture();expect(()=>apply(s,'Sales',{action:'farmer.create',data:{name:'Second',mobile:'9999900001',village:'Village'}})).toThrow('already registered');expect(s.farmers).toHaveLength(1);
 });
 it('validation errors are readable strings without raw Zod JSON',()=>{
  const {s}=fixture();try{apply(s,'Sales',{action:'farmer.create',data:{name:'Name',mobile:'abc123',village:'Village'}})}catch(e){const message=humanizeError(e);expect(message).toContain('Enter a 10-digit mobile number');expect(message).not.toContain('invalid_format');expect(message).not.toContain('regex');}
 });
 it('pickup with unpaid balance and no reason returns a clear message',()=>{
  const {s,id}=fixture();approve(s,id);
  try{apply(s,'Ops',{action:'order.pickup',id,data:{loadedKg:400}});throw Error('expected failure')}catch(e){const message=humanizeError(e);expect(message).toContain('Enter a reason why the balance is still unpaid');expect(message).not.toContain('expected string');}
 });
 it('blocks editing an approved order below money already received',()=>{
  const {s,id}=fixture();approve(s,id);
  apply(s,'Ops',{action:'payment.create',id,key:'paid-part',data:{amount:240000,mode:'Cash'}});
  expect(()=>apply(s,'Ops',{action:'order.edit',id,data:{kg:100,date:s.orders[0].date,remarks:''}})).toThrow('Cannot reduce order below money already received');
 });
 it('generates monotonic order and invoice numbers even after array shrinkage',()=>{
  const {s,id,o}=fixture();approve(s,id);
  apply(s,'Ops',{action:'order.pickup',id,data:{loadedKg:400,reason:'Credit'}});
  const firstOrderNum=o.number;const firstInvNum=o.invoice!.number;
  s.orders.pop();
  const secondId=apply(s,'Sales',{action:'order.create',key:'order-2',data:{farmerId:s.farmers[0].id,kg:100,date:o.date,remarks:''}});
  const second=s.orders.find(x=>x.id===secondId)!;
  expect(second.number).not.toBe(firstOrderNum);
  approve(s,secondId);
  apply(s,'Ops',{action:'order.pickup',id:secondId,data:{loadedKg:100,reason:'Credit'}});
  expect(second.invoice!.number).not.toBe(firstInvNum);
 });
});

describe('audit: authorization and gate',()=>{
 it('resetting a password also clears the account lockout',()=>{
   const {s}=fixture();
   s.users[0].failedLogins=10;s.users[0].lockedUntil=new Date(Date.now()+600000).toISOString();
   apply(s,'Admin',{action:'user.reset',id:'Sales',data:{}});
   expect(s.users[0].failedLogins).toBe(0);
   expect(s.users[0].lockedUntil).toBeUndefined();
   expect(s.users[0].tokenVersion).toBe(1);
 });
 it('malformed percent-encoded scanned links return a normal not-found error',()=>{
   const {s}=fixture();
   expect(()=>gate(s,'https://example.test/gate/%E0%A4%A')).toThrow('Token not found');
 });
 const privileged: Command['action'][]=['order.edit','order.approve','order.reject','order.pickup','order.token.rotate','order.token.revoke','payment.create','payment.edit','payment.reverse','price.set','settings.save','user.create','user.toggle','user.reset'];
 it.each(privileged)('denies Sales command %s',action=>{
  const {s,id}=fixture();expect(()=>apply(s,'Sales',{action,id,data:{}})).toThrow('Access restricted');
 });
 it('isolates Sales books and gives Ops the full ledger',()=>{
  const {s,o}=fixture();s.orders.push({...o,id:'other',by:'Sales2',status:'Cancelled'});
  expect(visible(s,s.users[0]).orders.map(o=>o.by)).toEqual(['Sales']);
  expect(visible(s,s.users[1]).orders).toHaveLength(2);
  expect(()=>apply(s,'Sales2',{action:'order.create',key:'cross-book',data:{farmerId:o.farmerId,kg:100,date:o.date}})).toThrow('Farmer not found');
 });
 it('accepts grouped lowercase tokens and exposes no public contact fields',()=>{
  const {s,id,o}=fixture();approve(s,id);expect(o.token).toMatch(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/);
  const result=gate(s,o.token.toLowerCase().replace(/(.{4})/,'$1-'));
  expect(result.verdict).toBe('Clear to load');expect(Object.keys(result).sort()).toEqual(['date','kg','name','vehicle','verdict']);
 });
 it('blocks expired, cancelled, collected, revoked and replaced passes',()=>{
  const {s,id,o}=fixture();approve(s,id);const old=o.token;
  apply(s,'Ops',{action:'order.token.rotate',id,data:{}});expect(()=>gate(s,old)).toThrow('Token not found');
  o.date='2020-01-01';expect(gate(s,o.token).verdict).toContain('outside pickup window');
  o.status='Cancelled';expect(gate(s,o.token).verdict).toContain('cancelled');
  o.status='Picked up';expect(gate(s,o.token).verdict).toBe('Already collected');
  o.status='Approved';const current=o.token;apply(s,'Ops',{action:'order.token.revoke',id,data:{}});expect(()=>gate(s,current)).toThrow();
 });
});
