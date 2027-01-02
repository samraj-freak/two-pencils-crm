const fs=require("node:fs"),path=require("node:path"),Module=require("node:module")
const ts=require("typescript"),assert=require("node:assert/strict")
const original=Module._resolveFilename
Module._resolveFilename=function(name,...args){
  return original.call(this,name.startsWith("@/")?path.resolve("src",name.slice(2)):name,...args)
}
require.extensions[".ts"]=(m,p)=>m._compile(ts.transpileModule(fs.readFileSync(p,"utf8"),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}
}).outputText,p)
const {NextRequest}=require("next/server")
const server=require("@/lib/studio-server.ts"),auth=require("@/lib/supabase/auth-context.ts")
const {origin,callback,assigned,instagramToken}=require("@/lib/instagram.ts")
const start=require("@/app/api/integrations/instagram/route.ts")
const finish=require("@/app/api/integrations/instagram/callback/route.ts")
const hook=require("@/app/api/webhooks/meta/route.ts")
Object.assign(process.env,{META_GRAPH_VERSION:"v27.0",META_APP_SECRET:"fake",META_APP_ID:"12345",
 META_LOGIN_CONFIG_ID:"77777",INSTAGRAM_ACCOUNT_ID:"12345678",META_ORGANISATION_ID:"org",
 ENCRYPTION_KEY:"test",META_AUTO_REPLY:"true"})
let stored,reply,postCount=0
auth.requireAuth=async()=>({ok:true,ctx:{userId:"me",organisationId:"org"}})
server.save=async(org,key,value)=>{stored={value}}
server.config=async()=>stored
server.database=()=>({from(){return {
 insert(){return this},select(){return this},single(){return {data:{id:"event"}}},
 match(){return this},or(){return this},limit(){return this},throwOnError(){return {data:[]}},
 update(row){return {eq(){reply=row;return {throwOnError(){}}}}}
}}})
global.fetch=async(url,options)=>{
  const u=new URL(url)
  assert.equal(u.hostname,"graph.facebook.com")
  if(u.pathname.endsWith("/oauth/access_token")){
    assert.equal(options.body.get("redirect_uri"),callback)
    return Response.json({access_token:"test-secret"})
  }
  assert.equal(options.headers.Authorization,"Bearer test-secret")
  if(u.pathname.endsWith("/assigned_instagram_accounts"))return Response.json({data:[{id:"12345678",username:"studio"}]})
  if(u.pathname.endsWith("/subscribed_apps")){
    assert.equal(options.body.get("subscribed_fields"),"messages")
    return Response.json({success:true})
  }
  assert.equal(u.pathname,"/v27.0/12345678/messages")
  assert.equal(JSON.parse(options.body).recipient.id,"987654")
  postCount++
  return Response.json({message_id:"ack"})
}
async function run(){
  const res=await start.POST(new NextRequest(origin+"/api/integrations/instagram",{method:"POST",headers:{origin}}))
  const url=new URL(res.headers.get("location"))
  assert.equal(url.searchParams.get("redirect_uri"),callback)
  assert.equal(url.searchParams.get("config_id"),"77777")
  const headers={cookie:res.headers.get("set-cookie").split(";")[0]}
  const complete=async state=>(await finish.GET(new NextRequest(callback+"?code=fake&state="+state,{headers}))).headers.get("location")
  assert.match(await complete("wrong"),/expired/)
  assert.equal(stored,undefined)
  await assert.rejects(assigned("test-secret","99999"),/not assigned/)
  assert.match(await complete(url.searchParams.get("state")),/connected/)
  assert.ok(!JSON.stringify(stored).includes("test-secret"))
  assert.equal(await instagramToken("org"),"test-secret")
  assert.equal(await instagramToken("other"),undefined)
  const body=JSON.stringify({object:"instagram",entry:[{id:"12345678",messaging:[
    {sender:{id:"987654"},recipient:{id:"12345678"},message:{mid:"a",text:"Price"},timestamp:Date.now()}
  ]}]})
  const signature=require("node:crypto").createHmac("sha256","fake").update(body).digest("hex")
  const response=await hook.POST(new Request(origin+"/api/webhooks/meta",{method:"POST",body,headers:{"x-hub-signature-256":"sha256="+signature}}))
  assert.equal(response.status,200)
  assert.equal(postCount,1)
  assert.equal(reply.state,"accepted")
  console.log("Unified Login and signed Instagram reply simulation passed")
}
run().catch(err=>{console.error(err);process.exitCode=1})
