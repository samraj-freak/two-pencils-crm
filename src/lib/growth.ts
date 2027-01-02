import {createHash} from "node:crypto"
import {database,today} from "./studio-server"
import {pages,outreach,restriction,nextStep} from "./reporting"
import {normaliseDomain} from "./domain"
import {discoverySite} from "./social"

const uuid=(key:string)=>createHash("sha256").update(key).digest("hex").slice(0,32)
export async function notifyManagers(org:string,title:string,body:string,link="/growth"){
  const db=database()
  const {data}=await db.from("profiles").select("id,roles!inner(key)").eq("organisation_id",org)
    .eq("is_active",true).in("roles.key",["super_admin","founder","manager"]).throwOnError()
  if(data.length) await db.from("notifications").upsert(data.map(p=>({
    id:uuid([org,p.id,title,today()].join("|")),organisation_id:org,user_id:p.id,
    title,body,type:"automation",link_url:link
  })),{onConflict:"id",ignoreDuplicates:true}).throwOnError()
}

export async function growthData(org:string){
  const db=database()
  const read=(table:string,fields:string,active=false)=>pages((from,to)=>{
    const q=db.from(table).select(fields).eq("organisation_id",org)
    if(active)q.is("deleted_at",null)
    return q.order("id").range(from,to) as unknown as PromiseLike<{data:Record<string,any>[]|null;error:unknown}>
  })
  const [leads,mail,blocks,dms,clients,invoices,payments,tasks,social,content]=await Promise.all([
    read("leads","id,business_name,industry,website,business_email,normalised_email,status,created_at,tags,custom_fields,do_not_contact,lead_score,updated_at",true),
    read("email_messages","lead_id,direction,campaign_type,status,is_excluded_from_metrics,sent_at,created_at,subject,reply_sentiment,from_email"),
    read("suppression_list","normalised_email,reason"),
    read("cold_dms","lead_id,channel,status,sent_at"),
    read("clients","id,lead_id",true),read("invoices","id,client_id,quotation_id",true),
    read("payments","invoice_id,amount,payment_date"),
    read("follow_ups","id,lead_id,status,title,due_at,sequence_step"),
    db.from("social_events").select("sender,channel,message,state,received_at").eq("organisation_id",org).order("received_at",{ascending:false}).limit(100),
    db.from("settings").select("key,value,updated_at").eq("organisation_id",org).like("key","growth.content.%").order("updated_at",{ascending:false}).limit(30).throwOnError()
  ])
  const reasons=new Map(blocks.data.map(b=>[b.normalised_email,b.reason]))
  const messages=mail.data.filter(outreach).sort((a,b)=>Date.parse(b.sent_at||b.created_at)-Date.parse(a.sent_at||a.created_at))
  const active=leads.data.map(l=>{
    const history=messages.filter(m=>m.lead_id===l.id)
    const sent=history.filter(m=>m.direction==="outbound")
    const response=history.some(m=>m.direction==="inbound" && m.reply_sentiment!=="auto_reply")
    const state=restriction({do_not_contact:l.do_not_contact,status:l.status,tags:l.tags,custom_fields:l.custom_fields},reasons.get(l.normalised_email))
    const due=nextStep(sent.length,sent[0]?.sent_at,response,state!=="Eligible" || !["contacted","follow_up"].includes(l.status))
    const website=normaliseDomain(l.website || discoverySite(l))
    return {id:l.id,name:l.business_name,industry:l.industry,status:l.status,score:l.lead_score,website,
      restriction:state,reason:reasons.get(l.normalised_email)||l.custom_fields?.action||l.custom_fields?.pause_until||"",
      due,step:sent.length,last:sent[0]?.sent_at,created:l.created_at}
  }).sort((a,b)=>b.score-a.score)
  const touches=[...messages.filter(m=>m.direction==="outbound").map(m=>({lead:m.lead_id,channel:m.campaign_type,date:m.sent_at})),
    ...dms.data.filter(m=>m.status!=="draft" && m.sent_at).map(m=>({lead:m.lead_id,channel:m.channel,date:m.sent_at}))]
    .sort((a,b)=>Date.parse(a.date)-Date.parse(b.date))
  const links=new Map(clients.data.map(c=>[c.id,c.lead_id]))
  const bills=new Map(invoices.data.map(i=>[i.id,links.get(i.client_id)]))
  const revenue:Record<string,number>={}
  for(const p of payments.data){
    const lead=bills.get(p.invoice_id)
    const channel=(lead && touches.find(t=>t.lead===lead && t.date.slice(0,10)<=p.payment_date)?.channel)||"Unattributed"
    revenue[channel]=(revenue[channel]||0)+Number(p.amount)
  }
  const inbox=[...mail.data.filter(m=>m.direction==="inbound" && !["warm_up","internal_communication","transactional"].includes(m.campaign_type))
    .map(m=>({channel:"gmail",sender:m.from_email,message:m.subject,state:m.status,received_at:m.sent_at||m.created_at})),
    ...(social.data||[])].sort((a,b)=>Date.parse(b.received_at)-Date.parse(a.received_at)).slice(0,100)
  const day=today()
  const isToday=(date:string)=>new Date(date).toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"})===day
  const due=tasks.data.filter(t=>t.status==="pending" && Date.parse(t.due_at)<=Date.now())
  const summary={day,newLeads:active.filter(l=>isToday(l.created)).length,
    replies:messages.filter(m=>m.direction==="inbound" && m.reply_sentiment!=="auto_reply" && ["positive_reply","negative_reply","replied"].includes(m.status) && isToday(m.sent_at||m.created_at)).length,
    collected:payments.data.filter(p=>p.payment_date===day).reduce((n,p)=>n+Number(p.amount),0),
    due:due.length,eligible:active.filter(l=>l.restriction==="Eligible").length}
  return {active,inbox,revenue,summary,storage:!social.error,tasks:tasks.data,content:content.data}
}

export async function growth(org:string){
  const db=database()
  const {active,tasks,summary}=await growthData(org)
  const planned=active.filter(l=>l.due && !tasks.some(t=>t.lead_id===l.id && ["pending","snoozed"].includes(t.status)))
  const stop=tasks.filter(t=>t.title.startsWith("[Auto review] ") && ["pending","snoozed"].includes(t.status) &&
    !active.some(l=>l.id===t.lead_id && l.due && l.step===t.sequence_step))
  if(stop.length)await db.from("follow_ups").update({status:"stopped",stopped_reason:"Contact state or conversation changed"})
    .eq("organisation_id",org).in("id",stop.map(t=>t.id)).in("status",["pending","snoozed"]).throwOnError()
  const rows=planned.map(l=>({id:uuid([org,l.id,l.last,l.step].join("|")),organisation_id:org,lead_id:l.id,
    title:"[Auto review] "+l.name,sequence_step:l.step,due_at:l.due,channel:"email",status:"pending"}))
    .filter(r=>!tasks.some(t=>t.id.replaceAll("-","")===r.id))
  if(rows.length)await db.from("follow_ups").upsert(rows,{onConflict:"id",ignoreDuplicates:true}).throwOnError()
  const hour=Number(new Date().toLocaleString("en-GB",{timeZone:"Asia/Kolkata",hour:"2-digit",hour12:false}))
  if(hour>=9)await notifyManagers(org,"Founder report · "+summary.day,
    summary.newLeads+" new leads · "+summary.replies+" replies · ₹"+summary.collected+" collected · "+summary.due+" follow-ups due · "+summary.eligible+" eligible")
  return {count:rows.length+stop.length,pending:0}
}
