import test from "node:test"
import assert from "node:assert/strict"
import {profiles,incoming,intent,discoverySite,parseMeta,instagramStatus,replyIssues} from "../src/lib/social.ts"

test("Instagram replies require explicit activation and channel credentials",()=>{
 const env={META_AUTO_REPLY:"true",META_GRAPH_VERSION:"v27.0\n",INSTAGRAM_ACCOUNT_ID:"12345",INSTAGRAM_ACCESS_TOKEN:"private"}
 assert.deepEqual(replyIssues(env,true),[])
 assert.match(replyIssues({...env,INSTAGRAM_ACCESS_TOKEN:" "},true)[0],/INSTAGRAM_ACCESS_TOKEN/)
 assert.equal(replyIssues({...env,META_AUTO_REPLY:"false"},true).length,1)
 assert.equal(replyIssues(env,false).length,2)
})

test("retain exact numeric Instagram IDs and reject a different account",()=>{
 const body=parseMeta('{"object":"instagram","entry":[{"id":17841400000000001,"messaging":[{"recipient":{"id":"17841400000000001"},"sender":{"id":123456},"timestamp":123,"message":{"mid":"m","text":"Hi"}}]}]}')
 assert.equal(incoming(body,"17841400000000001").length,1)
 assert.equal(incoming(body,"17841400000000000").length,0)
 assert.equal(instagramStatus(body,"17841400000000000"),"entry_id_mismatch")
 assert.equal(instagramStatus(body),"instagram_id_missing")
})

test("prefer explicit websites and exclude personal mail hosts",()=>{
 assert.equal(discoverySite({business_email:"a@gmail.com"}),"")
 assert.equal(discoverySite({business_email:"a@agency.example"}),"https://agency.example")
 assert.equal(discoverySite({business_email:"a@agency.example",website:"studio.example"}),"studio.example")
})

test("rank official links ahead of unrelated profiles without guessing handles",()=>{
 const html=["other","acme.design","Acme","acme","p","reels","stories/123"].map(h=>'<a href="https://instagram.com/'+h+'/"></a>').join("")
 assert.deepEqual(profiles(html,"Acme","acme.in").map(m=>m.handle),["acme","acme.design","other"])
 assert.deepEqual(profiles('<a href="https://instagram.com.evil.invalid/user">',"Acme","acme.in"),[])
})
test("Instagram rejects other accounts and echoes",()=>{
 const msg={sender:{id:"99881"},recipient:{id:"12345"},timestamp:1000,message:{text:"price",mid:"abc"}}
 const payload={object:"instagram",entry:[{id:"12345",messaging:[msg,{...msg,message:{...msg.message,is_echo:true}}]}]}
 assert.equal(incoming(payload,"12345").length,1)
 assert.equal(incoming(payload,"54321").length,0)
})
test("WhatsApp distinguishes messages from status callbacks",()=>{
 const payload={object:"whatsapp_business_account",entry:[{id:"55",changes:[{value:{metadata:{phone_number_id:"88"},messages:[{type:"text",from:"123456",id:"wa",timestamp:"200",text:{body:"STOP"}}]}},{value:{metadata:{phone_number_id:"88"}}}]}]}
 assert.equal(incoming(payload,undefined,"88")[0].time,200000)
 assert.equal(incoming(payload,undefined,"87").length,0)
})
test("only exact enquiry keywords receive a reply",()=>{
 assert.equal(intent("Price?"),"enquiry")
 assert.equal(intent("stop sending pricing"),"stop")
 assert.equal(intent("not interested in pricing"),"review")
 assert.equal(intent("speak to a human"),"review")
})
