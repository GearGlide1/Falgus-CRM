import mongoose from 'mongoose';
import {empty,apply,actor,visible,gate,type State,type Command} from '../../../packages/shared/src/index.js';
const schema=new mongoose.Schema({_id:String,value:mongoose.Schema.Types.Mixed},{versionKey:false});
export const Store=mongoose.model('Workspace',schema);
export async function initialize(){await Store.updateOne({_id:'main'},{$setOnInsert:{value:empty()}},{upsert:true})}
export async function state():Promise<State>{const doc=await Store.findById('main').lean();if(!doc)throw Error('Workspace missing');return doc.value as State}
export async function transact<T>(fn:(s:State)=>Promise<T>|T):Promise<T>{let result:T;await mongoose.connection.transaction(async session=>{const doc=await Store.findById('main').session(session);if(!doc)throw Error('Workspace missing');const s=structuredClone(doc.value) as State;result=await fn(s);doc.value=s;doc.markModified('value');await doc.save({session})});return result!}
export class LiveRepository {async read(id:string){const s=await state();return visible(s,actor(s,id))}async execute(id:string,c:Command){return transact(s=>apply(s,id,c))}async gate(token:string,id?:string){const s=await state();return gate(s,token,id?actor(s,id):undefined)}}
