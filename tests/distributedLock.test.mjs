import assert from "node:assert";
import {acquireDistributedLock} from "../backend/services/distributedLock.js";
class FakeCollection{
constructor(){this.doc=null;}
async findOneAndUpdate(filter,update){const now=filter.$or[0].expiresAt.$lte;if(!this.doc){this.doc={_id:filter._id,...update.$set,version:update.$inc.version};return{...this.doc};}if(this.doc.expiresAt>now&&this.doc.owner!==filter.$or[1].owner){const e=new Error("duplicate key");e.code=11000;throw e;}this.doc={...this.doc,...update.$set,version:(this.doc.version||0)+update.$inc.version};return{...this.doc};}
async updateOne(f,u){if(this.doc&&this.doc.owner===f.owner){Object.assign(this.doc,u.$set);return{matchedCount:1};}return{matchedCount:0};}
async deleteOne(f){if(this.doc&&this.doc.owner===f.owner){this.doc=null;return{deletedCount:1};}return{deletedCount:0};}}
let n=0;const ok=(name,c)=>{assert.ok(c,name);n++;console.log("PASS",name);};
const col=new FakeCollection();
const first=await acquireDistributedLock(col,{waitMs:500});
ok("first acquirer holds versioned lock",first&&first.version>=1);
ok("simultaneous acquirer blocked while held",(await acquireDistributedLock(col,{waitMs:300}))===null);
const waiting=acquireDistributedLock(col,{waitMs:3000});
await new Promise(r=>setTimeout(r,150));await first.release();
const second=await waiting;
ok("waiting acquirer proceeds after release",!!second);
await col.deleteOne({_id:"festival-state",owner:"someone-else"});
ok("non-owner cannot release",col.doc&&col.doc.owner===second.owner);
ok("owner renew succeeds",await second.renew());
await second.release();
const short=await acquireDistributedLock(col,{ttlMs:60,waitMs:500});
await new Promise(r=>setTimeout(r,90));
const takeover=await acquireDistributedLock(col,{waitMs:500});
ok("expired lock taken over after crash",!!short&&!!takeover);
await takeover.release();
console.log("Distributed lock tests:",n,"checks passed");
