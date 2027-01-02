import {mkdir,writeFile,readFile,unlink} from 'node:fs/promises';
import {join} from 'node:path';
import {S3Client,PutObjectCommand,GetObjectCommand,DeleteObjectCommand} from '@aws-sdk/client-s3';
import nodemailer from 'nodemailer';
export interface FileStorage {put(key:string,bytes:Buffer,type:string):Promise<void>;get(key:string):Promise<Buffer>;remove(key:string):Promise<void>}
export class DiskStorage implements FileStorage {async put(key:string,bytes:Buffer){await mkdir('storage',{recursive:true});await writeFile(join('storage',key),bytes)}async get(key:string){return readFile(join('storage',key))}async remove(key:string){await unlink(join('storage',key)).catch(()=>{})}}
export class S3Storage implements FileStorage {client=new S3Client({endpoint:process.env.S3_ENDPOINT,region:process.env.S3_REGION||'auto'});async put(key:string,bytes:Buffer,type:string){await this.client.send(new PutObjectCommand({Bucket:process.env.S3_BUCKET,Key:key,Body:bytes,ContentType:type}))}async get(key:string){const r=await this.client.send(new GetObjectCommand({Bucket:process.env.S3_BUCKET,Key:key}));return Buffer.from(await r.Body!.transformToByteArray())}async remove(key:string){await this.client.send(new DeleteObjectCommand({Bucket:process.env.S3_BUCKET,Key:key})).catch(()=>{})}}
export const storage:FileStorage=process.env.S3_BUCKET?new S3Storage():new DiskStorage();
export interface Mailer {send(to:string,subject:string,text:string):Promise<void>}
const smtp = process.env.SMTP_URL
  ? nodemailer.createTransport({ url: process.env.SMTP_URL, pool: true, connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 5000 })
  : null;
export const mailer:Mailer=smtp?{async send(to,subject,text){await smtp.sendMail({from:process.env.MAIL_FROM,to,subject,text})}}:{async send(to,subject,text){console.info(JSON.stringify({email:'development console',to,subject,text}))}};
