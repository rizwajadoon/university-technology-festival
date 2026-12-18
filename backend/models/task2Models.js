import mongoose from 'mongoose';
const {Schema}=mongoose;
const teamSchema=new Schema({
 id:{type:String,required:true,unique:true,index:true},
 eventId:{type:String,required:true,index:true},eventCode:{type:String,required:true,index:true},
 name:{type:String,required:true,trim:true,minlength:2,maxlength:60},
 captainId:{type:String,required:true,index:true},
 memberIds:{type:[String],required:true,validate:v=>v.length>=1&&v.length<=4},
 locked:{type:Boolean,default:false},activeEntryId:{type:String,default:null},
 registrationStatus:{type:String,enum:['Not entered','Confirmed','Waiting'],default:'Not entered'},
 createdAt:{type:String,required:true},updatedAt:{type:String,required:true}
},{timestamps:false});
teamSchema.index({eventId:1,memberIds:1},{unique:true});
const invitationSchema=new Schema({
 id:{type:String,required:true,unique:true,index:true},
 teamId:{type:String,required:true,index:true},eventId:{type:String,required:true,index:true},eventCode:{type:String,required:true},
 senderId:{type:String,required:true,index:true},recipientId:{type:String,required:true,index:true},
 status:{type:String,enum:['pending','accepted','declined','revoked','expired'],default:'pending',index:true},
 createdAt:{type:String,required:true},outcomeAt:{type:String,default:null}
},{timestamps:false});
invitationSchema.index({teamId:1,recipientId:1},{unique:true,partialFilterExpression:{status:'pending'}});
const entrySchema=new Schema({
 id:{type:String,required:true,unique:true,index:true},
 eventId:{type:String,required:true,index:true},eventCode:{type:String,required:true,index:true},
 format:{type:String,enum:['workshop','competition'],required:true},
 teamId:{type:String,default:null,index:true},teamName:{type:String,default:null},
 captainId:{type:String,required:true},originalCaptainId:{type:String,required:true},
 rosterIds:{type:[String],required:true},originalRosterIds:{type:[String],required:true},
 division:{type:String,enum:['A','B','C'],required:true},
 status:{type:String,enum:['Confirmed','Waiting','Withdrawn','Expired'],required:true,index:true},
 submittedAt:{type:String,required:true},confirmedAt:{type:String,default:null},
 withdrawnAt:{type:String,default:null},withdrawalReason:{type:String,default:null},
 withdrawnBy:{type:String,default:null},expiredAt:{type:String,default:null},
 seq:{type:Number,required:true,index:true},createdAt:{type:String,required:true},updatedAt:{type:String,required:true}
},{timestamps:false});
entrySchema.index({eventId:1,rosterIds:1},{unique:true,partialFilterExpression:{status:{$in:['Confirmed','Waiting']}}});
entrySchema.index({eventId:1,status:1,division:1,submittedAt:1,seq:1});
const notificationSchema=new Schema({
 id:{type:String,required:true,unique:true,index:true},
 recipientId:{type:String,required:true,index:true},type:{type:String,required:true,index:true},
 eventId:{type:String,default:null,index:true},eventCode:{type:String,default:null},
 teamId:{type:String,default:null},entryId:{type:String,default:null},invitationId:{type:String,default:null},
 message:{type:String,required:true},reason:{type:String,default:null},
 read:{type:Boolean,default:false,index:true},readAt:{type:String,default:null},
 dedupeKey:{type:String,required:true,unique:true,index:true},
 createdAt:{type:String,required:true}
},{timestamps:false});
export const Team=mongoose.models.Team||mongoose.model('Team',teamSchema);
export const Invitation=mongoose.models.Invitation||mongoose.model('Invitation',invitationSchema);
export const Entry=mongoose.models.Entry||mongoose.model('Entry',entrySchema);
export const Notification=mongoose.models.Notification||mongoose.model('Notification',notificationSchema);
