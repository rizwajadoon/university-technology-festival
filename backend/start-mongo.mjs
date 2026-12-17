import {MongoMemoryServer} from 'mongodb-memory-server';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
const dir=path.dirname(fileURLToPath(import.meta.url));
const dbPath=path.join(dir,'.mongo-data');
fs.mkdirSync(dbPath,{recursive:true});
const mongo=await MongoMemoryServer.create({binary:{version:'7.0.14'},instance:{port:27017,dbName:'university-technology-festival',dbPath,storageEngine:'wiredTiger'}});
console.log('Local MongoDB running at',mongo.getUri());
console.log('Data folder:',dbPath);
process.on('SIGINT',async()=>{await mongo.stop();process.exit(0);});

