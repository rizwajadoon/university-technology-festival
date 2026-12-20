import mongoose from 'mongoose';
import {festivalRules} from '../config/festivalRules.js';
// Mongoose schemas mirror the official rules. They are used when MONGO_URI is
// configured; without it the API runs on the in-memory seed store and the
// same validation in festivalRules.js is enforced on every write.
const userSchema=new mongoose.Schema({_id:String,
 name:{type:String,required:true,trim:true},
 email:{type:String,required:true,unique:true,lowercase:true,trim:true},
 passwordHash:{type:String,required:true},
 role:{type:String,enum:['participant','organizer','admin','judge'],required:true},
 university:{type:String,default:''},
 academicDivision:{type:String,enum:['A','B','C',''],default:''},
},{timestamps:true});
const eventSchema=new mongoose.Schema({_id:String,
 code:{type:String,required:true,unique:true,match:festivalRules.codePattern,immutable:true},
 title:{type:String,required:true,trim:true},
 description:{type:String,required:true,trim:true},
 format:{type:String,enum:festivalRules.formats,required:true},
 capacity:{type:Number,required:true,min:1,max:festivalRules.maxCapacity,validate:{validator:Number.isInteger,message:'Capacity must be whole entries.'}},
 fee:{type:Number,required:true,min:0,max:festivalRules.maxFee,validate:{validator:Number.isInteger,message:'Fee must be whole PKR.'}},
 venue:{type:String,default:''},
 registrationOpensAt:{type:Date,required:true},
 registrationClosesAt:{type:Date,required:true},
 startsAt:Date,endsAt:Date,
 state:{type:String,enum:['draft','published','cancelled'],default:'draft'},
 organizerId:{type:String,required:true,index:true},
},{timestamps:true});
eventSchema.index({code:1},{unique:true});
const festivalSchema=new mongoose.Schema({_id:String,description:String,venue2:String,
 title:{type:String,required:true},
 profileId:{type:String,default:'P35'},
 venue:{type:String,default:'COMSATS University Islamabad, Dhamdhour Campus'},
 firstDate:{type:String,required:true}, // YYYY-MM-DD, Asia/Karachi; festival = 3 consecutive days
 storedClock:{type:Date,required:true}, // advances only when Admin sets a later time
 datesLocked:{type:Boolean,default:false},
});
export const User=mongoose.models.User||mongoose.model('User',userSchema);
export const Event=mongoose.models.Event||mongoose.model('Event',eventSchema);
export const Festival=mongoose.models.Festival||mongoose.model('Festival',festivalSchema);
