import {randomUUID} from 'node:crypto';
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
// Cross-instance mutex backed by one MongoDB document. Acquisition is a single
// atomic findOneAndUpdate compare-and-swap: it succeeds only when the lock is
// absent (upsert), expired, or already owned by this owner token. The unique
// _id makes concurrent upserts race safely; losers get duplicate-key and retry.
export async function acquireDistributedLock(collection,{key='festival-state',ttlMs=20000,waitMs=8000,owner=randomUUID()}={}){
  const deadline=Date.now()+waitMs;
  for(;;){
    const now=new Date();
    try{
      const doc=await collection.findOneAndUpdate(
        {_id:key,$or:[{expiresAt:{$lte:now}},{owner}]},
        {$set:{owner,expiresAt:new Date(now.getTime()+ttlMs),acquiredAt:now},$inc:{version:1}},
        {upsert:true,returnDocument:'after'}
      );
      const held=doc&&doc.value!==undefined?doc.value:doc;
      if(held&&held.owner===owner){
        return {
          owner,
          version:held.version,
          async renew(){const r=await collection.updateOne({_id:key,owner},{$set:{expiresAt:new Date(Date.now()+ttlMs)}});return (r.matchedCount??r.n??0)>0;},
          async release(){const r=await collection.deleteOne({_id:key,owner});return (r.deletedCount??r.n??0)>0;}
        };
      }
    }catch(e){
      if(e&&e.code!==11000)throw e;
    }
    if(Date.now()>=deadline)return null;
    await sleep(80+Math.floor(Math.random()*120));
  }
}
