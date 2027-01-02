import {instagramToken} from "@/lib/instagram"
import {createHmac} from "node:crypto"
import {database,matches} from "@/lib/studio-server"
import {incoming,intent,parseMeta,instagramStatus,replyIssues,type Incoming} from "@/lib/social"
import {normalisePhone} from "@/lib/domain"

export function GET(req:Request) {
  const params=new URL(req.url).searchParams
  const token=process.env.META_VERIFY_TOKEN
  if(!token || params.get("hub.mode")!=="subscribe" || !matches(params.get("hub.verify_token")||"",token))
    return new Response(null,{status:403})
  return new Response(params.get("hub.challenge"),{headers:{"Content-Type":"text/plain"}})
}

async function processMessage(org:string,m:Incoming) {
  const db=database()
  const ig=m.channel==="instagram"
  const account=(ig?process.env.INSTAGRAM_ACCOUNT_ID:process.env.WHATSAPP_PHONE_NUMBER_ID)?.trim()
  const version=process.env.META_GRAPH_VERSION?.trim()
  const kind=intent(m.text)
  const age=Date.now()-m.time
  const base={organisation_id:org,channel:m.channel,sender:m.sender}
  const {data,error}=await db.from("social_events").insert({
    ...base,provider_id:m.id,received_at:new Date(m.time).toISOString(),message:m.text.slice(0,4096),
    state:kind==="stop"?"stop":"review"
  }).select("id").single()
  if(error?.code==="23505"){console.info("Meta webhook: duplicate");return}
  if(error) throw error
  console.info("Meta webhook: stored",m.channel)
  if(kind!=="enquiry") return
  const token=ig?await instagramToken(org):process.env.WHATSAPP_API_TOKEN?.trim()
  const issues=replyIssues({...process.env,INSTAGRAM_ACCESS_TOKEN:ig?token:undefined},ig)
  if(issues.length){console.info("Meta reply skipped",m.channel,issues);return}
  if(age < -30000 || age>900000){console.info("Meta reply skipped: timestamp outside window");return}
  const {data:prior}=await db.from("social_events").select("state").match(base)
    .or("state.eq.stop,and(state.in.(claimed,accepted,failed),received_at.gte."+new Date(Date.now()-86400000).toISOString()+")")
    .limit(1).throwOnError()
  const update=(state:string,reply_id?:string)=>db.from("social_events").update({state,reply_id}).eq("id",data.id)
  if(prior.length){await update("blocked").throwOnError();return}
  if(!ig){
    const phone=normalisePhone(m.sender)
    const {data:restricted}=await db.from("leads").select("phone,whatsapp,normalised_phone")
      .eq("organisation_id",org).eq("do_not_contact",true).throwOnError()
    if(!phone || restricted.length>=1000 || restricted.some(l=>
      [l.phone,l.whatsapp,l.normalised_phone].some(n=>normalisePhone(n)===phone))){
      await update("blocked").throwOnError()
      return
    }
  }
  const {error:claim}=await update("claimed")
  if(claim?.code==="23505"){await update("blocked").throwOnError();return}
  if(claim) throw claim
  const text="Thanks for contacting Two Pencils Design Studio! What are you looking to create, and when do you need it? See our work at https://www.twopencils.design/ or email contact@twopencils.design to reach our team. Reply STOP to opt out."
  const payload=ig?{recipient:{id:m.sender},message:{text}}:
    {messaging_product:"whatsapp",to:m.sender,type:"text",text:{body:text}}
  const host="graph.facebook.com"
  let id:string|undefined
  try{
    const res=await fetch("https://"+host+"/"+version+"/"+account+"/messages",{
      method:"POST",redirect:"error",signal:AbortSignal.timeout(6000),
      headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(payload)
    })
    const result=await res.json()
    if(res.ok){
      id=ig?result.message_id:result.messages?.[0]?.id
    }else if(ig && res.status===401 && Number(result?.error?.code)===190){
      // Definitive rejection. Allow a new inbound request after credentials are fixed.
      console.warn("Instagram reply blocked: HTTP 401, token rejected (190)")
      await update("blocked").throwOnError()
      return
    }else console.warn("Meta reply failed",m.channel,res.status,Number(result?.error?.code),Number(result?.error?.error_subcode??0))
  }catch{console.warn("Meta reply delivery uncertain",m.channel)}
  await update(id?"accepted":"failed",id).throwOnError()
}

export async function POST(req:Request) {
  const org=process.env.META_ORGANISATION_ID
  const secret=process.env.META_APP_SECRET
  if(!org || !secret) return new Response(null,{status:503})
  const raw=Buffer.from(await req.arrayBuffer())
  if(raw.length>1000000) return new Response(null,{status:413})
  const signature="sha256="+createHmac("sha256",secret).update(raw).digest("hex")
  if(!matches(signature,req.headers.get("x-hub-signature-256")||"")) return new Response(null,{status:403})
  try{
    const body=parseMeta(raw.toString())
    const account=process.env.INSTAGRAM_ACCOUNT_ID?.trim()
    const events=incoming(body,account,process.env.WHATSAPP_PHONE_NUMBER_ID?.trim())
    if(!events.length)console.info("Meta webhook: skipped",instagramStatus(body,account))
    for(const event of events.sort((a,b)=>Number(intent(b.text)==="stop")-Number(intent(a.text)==="stop")))
      await processMessage(org,event)
    return Response.json({ok:true})
  }catch{return new Response(null,{status:500})}
}
