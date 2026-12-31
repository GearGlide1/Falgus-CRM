import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {S3Client,PutObjectCommand,GetObjectCommand} from '@aws-sdk/client-s3';
import nodemailer from 'nodemailer';
export interface FileStorage {put(key:string,bytes:Buffer,type:string):Promise<void>;get(key:string):Promise<Buffer>}
export class DiskStorage implements FileStorage {async put(key:string,bytes:Buffer){await mkdir('storage',{recursive:true});await writeFile(join('storage',key),bytes)}async get(key:string){return readFile(join('storage',key))}}
export class S3Storage implements FileStorage {client=new S3Client({endpoint:process.env.S3_ENDPOINT,region:process.env.S3_REGION||'auto'});async put(key:string,bytes:Buffer,type:string){await this.client.send(new PutObjectCommand({Bucket:process.env.S3_BUCKET,Key:key,Body:bytes,ContentType:type}))}async get(key:string){const r=await this.client.send(new GetObjectCommand({Bucket:process.env.S3_BUCKET,Key:key}));return Buffer.from(await r.Body!.transformToByteArray())}}
export const storage:FileStorage=process.env.S3_BUCKET?new S3Storage():new DiskStorage();
export interface Mailer {send(to:string,subject:string,text:string):Promise<void>}
export const mailer:Mailer=process.env.SMTP_URL?{async send(to,subject,text){await nodemailer.createTransport(process.env.SMTP_URL!).sendMail({from:process.env.MAIL_FROM,to,subject,text})}}:{async send(to,subject,text){console.info(JSON.stringify({email:'development console',to,subject,text}))}};
