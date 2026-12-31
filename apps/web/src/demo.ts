import Dexie, {type Table} from 'dexie';
import {empty,apply,actor,visible,gate,type Api,type State,type Role,type Command} from '../../../packages/shared/src/index';
export class DemoApi implements Api {
 db:Dexie;table:Table<State & {id:number}>;userId='';lookups:number[]=[];
 constructor(name='falgus-demo'){this.db=new Dexie(name);this.db.version(1).stores({state:'id'});this.table=this.db.table('state')}
 async init(){if(!await this.table.get(1)){const s=empty();for(const [i,role] of (['Sales','Ops','Admin'] as Role[]).entries())s.users.push({id:role,name:`Demo ${role}`,mobile:`000000000${i+1}`,role,active:true});for(let i=0;i<5;i++){const f=apply(s,'Sales',{action:'farmer.create',data:{name:`Sample Farmer ${i+1}`,mobile:`000000001${i}`,village:['Sample Meadow','Demo Valley','Test Grove'][i%3],district:'Demo district'}});const o=apply(s,'Sales',{action:'order.create',key:`seed-${i}`,data:{farmerId:f,kg:250*(i+1),date:new Date().toISOString().slice(0,10)}});if(i===1||i===2)apply(s,'Ops',{action:'order.approve',id:o,data:{}});if(i===2){apply(s,'Ops',{action:'payment.create',id:o,key:'seed-payment',data:{amount:300000,mode:'Cash'}});apply(s,'Ops',{action:'order.pickup',id:o,data:{loadedKg:750,reason:'Demo credit'}})}if(i===3)apply(s,'Ops',{action:'order.reject',id:o,data:{reason:'Sample rejection'}});if(i===4)apply(s,'Sales',{action:'order.cancel',id:o,data:{reason:'Sample cancellation'}})}s.emails.forEach(e=>e.status='simulated');await this.table.put({...s,id:1})}}
 async state(){await this.init();return (await this.table.get(1))!}
 async login(role:Role){const s=await this.state(),u=s.users.find(x=>x.role===role&&x.active)!;this.userId=u.id;sessionStorage.setItem('demo-user',u.id);return u}
 async me(){this.userId=this.userId||sessionStorage.getItem('demo-user')||'';const s=await this.state();return s.users.find(x=>x.id===this.userId&&x.active)||null}
 async logout(){this.userId='';sessionStorage.removeItem('demo-user')}
 async read(){const s=await this.state();return visible(s,actor(s,this.userId))}
 async execute(c:Command){await this.init();return this.db.transaction('rw',this.table,async()=>{const s=(await this.table.get(1))!;const id=apply(s,this.userId,c);s.emails.forEach(e=>e.status='simulated');await this.table.put(s);return id})}
 async gate(token:string){const now=Date.now();this.lookups=this.lookups.filter(t=>t>now-60000);if(this.lookups.length>=10)throw Error('Too many token checks. Try again in a minute.');this.lookups.push(now);return gate(await this.state(),token,(await this.me())||undefined)}
 async lookup(mobile:string){const s=await this.state();actor(s,this.userId);const f=s.farmers.find(x=>x.mobile===mobile);return f?{id:f.id,name:f.name,village:f.village}:null}
 async reset(){await this.table.clear();await this.logout();await this.init()}
}
export const api=new DemoApi();
