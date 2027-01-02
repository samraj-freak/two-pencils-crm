export async function pages<T>(read:(from:number,to:number)=>PromiseLike<{data:T[]|null;error:unknown}>) {
  const data:T[]=[]
  for (;;) {
    const part=await read(data.length,data.length+499)
    if(part.error || !part.data) throw Error("Could not load the complete report. Refresh and check data access.")
    data.push(...part.data)
    if(part.data.length<500) return {data,error:null}
  }
}

export function outreach(e:{campaign_type?:string|null;is_excluded_from_metrics?:boolean|null;status?:string;direction?:string;sent_at?:string|null}){
  return !e.is_excluded_from_metrics && ["direct_cold","white_label","follow_up","re_engagement"].includes(e.campaign_type||"")
    && !["draft","queued","scheduled","failed","cancelled"].includes(e.status||"")
    && (e.direction!=="outbound" || !!e.sent_at)
}

export function restriction(l:{do_not_contact:boolean;tags?:string[];custom_fields?:Record<string,unknown>;status:string},reason?:string){
  const f=l.custom_fields||{}
  if(reason==="bounced" || /bounce/i.test(String(f.source_stage)) || l.status==="bounced") return "Bounce"
  if(reason || f.sheet_restriction==="blocked" || ["unsubscribed","do_not_contact"].includes(l.status)) return "Suppressed"
  if(f.sheet_restriction==="hold" || (l.do_not_contact && l.tags?.includes("Outreach hold"))) return "Sheet hold"
  if(l.do_not_contact) return "Manual / legacy block"
  if(f.pause_until && String(f.pause_until)>=new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"})) return "Timed pause"
  if(["won","lost","not_interested"].includes(l.status)) return "Closed"
  return "Eligible"
}

export function nextStep(sent:number,last:string,responded:boolean,blocked:boolean){
  if(blocked || responded || sent<1 || sent>2 || !Number.isFinite(Date.parse(last))) return null
  return new Date(Date.parse(last)+(sent===1?3:7)*86400000).toISOString()
}
