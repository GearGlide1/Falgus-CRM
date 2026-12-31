import 'fake-indexeddb/auto';
import {beforeEach,describe,it,expect} from 'vitest';
import {DemoApi} from '../apps/web/src/demo';
const memory=new Map<string,string>();Object.defineProperty(globalThis,'sessionStorage',{value:{getItem:(k:string)=>memory.get(k)||null,setItem:(k:string,v:string)=>memory.set(k,v),removeItem:(k:string)=>memory.delete(k)},configurable:true});
describe('IndexedDB adapter',()=>{let api:DemoApi;beforeEach(async()=>{api=new DemoApi('test-'+crypto.randomUUID());await api.init();await api.login('Sales')});
 it('hides other sales farmer contact information',async()=>{const s=await api.state();s.users.push({id:'other',name:'Other',mobile:'0000000999',role:'Sales',active:true});s.farmers.push({id:'private',name:'Private farmer',village:'Village',mobile:'0000000888',address:'secret',district:'secret',by:'other'});await api.table.put(s);expect((await api.read()).farmers.some(f=>f.id==='private')).toBe(false);expect(await api.lookup('0000000888')).toEqual({id:'private',name:'Private farmer',village:'Village'})});
 it('serializes simultaneous payment requests',async()=>{await api.login('Ops');const o=(await api.read()).orders.find(o=>o.status==='Approved')!;const c={action:'payment.create' as const,id:o.id,key:'same',data:{amount:100,mode:'Cash'}};const ids=await Promise.all([api.execute(c),api.execute(c)]);expect(ids[0]).toBe(ids[1]);expect((await api.read()).payments.filter(p=>p.key==='same')).toHaveLength(1)});
 it('never exposes money or public phone numbers through gate',async()=>{const o=(await api.read()).orders.find(o=>o.token)!;await api.logout();const result=await api.gate(o.token);expect(result).not.toHaveProperty('farmerPhone');expect(result).not.toHaveProperty('total')});
});
