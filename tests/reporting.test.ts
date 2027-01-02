import test from "node:test"
import assert from "node:assert/strict"
import {pages,outreach,restriction,nextStep} from "../src/lib/reporting.ts"
import {contactLinks} from "../src/lib/social.ts"

test("all reporting pages are read and partial failures do not become zeros",async()=>{
 const list=Array.from({length:1201},(_,i)=>i)
 const result=await pages(async (a,b)=>({data:list.slice(a,b+1),error:null}))
 assert.deepEqual(result.data,list)
 await assert.rejects(pages(async()=>({data:null,error:"no access"})))
})
test("only sent outbound campaigns enter reporting",()=>{
 const m={campaign_type:"direct_cold",direction:"outbound",sent_at:"2026-01-01"}
 assert.equal(outreach(m),true)
 for(const campaign_type of ["warm_up","unclassified","internal_communication","unknown","transactional"])assert.equal(outreach({...m,campaign_type}),false)
 assert.equal(outreach({...m,is_excluded_from_metrics:true}),false)
 assert.equal(outreach({...m,status:"draft"}),false)
 assert.equal(outreach({...m,sent_at:null}),false)
})
test("restrictions win over proposed follow-ups",()=>{
 const lead={status:"contacted",do_not_contact:true,tags:["Outreach hold"]}
 assert.equal(restriction(lead),"Sheet hold")
 assert.equal(restriction(lead,"unsubscribed"),"Suppressed")
 assert.equal(restriction(lead,"bounced"),"Bounce")
 assert.equal(restriction({...lead,do_not_contact:false,custom_fields:{sheet_restriction:"hold"}}),"Sheet hold")
 assert.equal(restriction({...lead,do_not_contact:false,custom_fields:{pause_until:"2099-01-01"}}),"Timed pause")
 assert.equal(nextStep(1,"2026-01-01",false,true),null)
 assert.equal(nextStep(1,"2026-01-01",true,false),null)
 assert.equal(nextStep(1,"2026-01-01",false,false),"2026-01-04T00:00:00.000Z")
 assert.equal(nextStep(2,"2026-01-01",false,false),"2026-01-08T00:00:00.000Z")
 assert.equal(nextStep(3,"2026-01-01",false,false),null)
})
test("contact suggestions are deduplicated and only use explicit business links",()=>{
 assert.deepEqual(contactLinks('<a href="mailto:INFO@example.com"></a><a href="mailto:info@example.com"></a><a href="https://wa.me/919999999999"></a> 1234567890'),["info@example.com","WhatsApp 919999999999"])
})
