import mongoose from 'mongoose';
const {Schema}=mongoose;
const opts={strict:false,timestamps:false};
export const Venue=mongoose.models.Venue||mongoose.model('Venue',new Schema({
  id:{type:String,required:true,unique:true},
  code:{type:String,required:true,unique:true,uppercase:true,trim:true},
  name:{type:String,required:true,trim:true},
  seats:{type:Number,required:true,min:1,validate:{validator:Number.isInteger,message:'Venue seats must be a whole number'}},
  version:{type:Number,default:1},createdAt:String,updatedAt:String},opts));
export const Session=mongoose.models.Session||mongoose.model('Session',new Schema({
  id:{type:String,required:true,unique:true},
  eventId:{type:String,required:true,unique:true},
  venueId:{type:String,required:true,index:true},venueCode:String,venueName:String,
  day:{type:Number,required:true,min:1,max:3},date:String,
  startTime:{type:String,required:true},endTime:{type:String,required:true},
  startMinutes:{type:Number,required:true,min:540,max:1080},
  endMinutes:{type:Number,required:true,min:540,max:1080},
  version:{type:Number,default:1},createdAt:String,updatedAt:String,createdBy:String,updatedBy:String},opts));
export const Invoice=mongoose.models.Invoice||mongoose.model('Invoice',new Schema({
  id:{type:String,required:true,unique:true},number:String,
  entryId:{type:String,required:true,unique:true},
  eventId:{type:String,required:true,index:true},eventCode:String,eventTitle:String,
  payerId:{type:String,required:true,index:true},rosterIds:[String],
  fee:{type:Number,required:true,min:0},discountPercent:{type:Number,default:0},
  amountDue:{type:Number,required:true,min:0},outstanding:{type:Number,required:true,min:0},
  status:{type:String,enum:['outstanding','settled'],required:true},
  originalConfirmedAt:String,confirmedAt:String,midpoint:String,
  registrationOpensAt:String,registrationClosesAt:String,
  createdAt:String,settledAt:String,payment:{type:Schema.Types.Mixed,default:null}},opts));
export const JudgeAssignment=mongoose.models.JudgeAssignment||mongoose.model('JudgeAssignment',new Schema({
  id:{type:String,required:true,unique:true},
  eventId:{type:String,required:true,index:true},
  judgeId:{type:String,required:true,index:true},
  assignedBy:String,createdAt:String},opts));
JudgeAssignment.schema.index({eventId:1,judgeId:1},{unique:true});
Session.schema.index({venueId:1,day:1,startMinutes:1});
