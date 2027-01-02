export function contactLinks(html:string) {
  const contacts=new Set<string>()
  for(const m of html.matchAll(/<a\b[^>]*?\shref\s*=\s*["'](mailto:|tel:|https:\/\/wa\.me\/)([^"'?#]+)/gi)){
    const address=m[2].trim()
    if(m[1].toLowerCase()==="mailto:"){
      if(/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(address))contacts.add(address.toLowerCase())
    }else if(/^\+?[\d ()-]+$/.test(address)){
      const number=address.replace(/\D/g,"")
      if(number.length>=7 && number.length<=15)contacts.add((m[1].includes("wa.me")?"WhatsApp ":"Tel ")+number)
    }
    if(contacts.size>=5)break
  }
  return [...contacts]
}

export function discoverySite(lead:{website?:string|null;business_email?:string|null}){
  if(lead.website?.trim()) return lead.website.trim()
  const domain=lead.business_email?.trim().toLowerCase().split("@")[1]
  if(!domain || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain) ||
     /(^|\.)(gmail|googlemail|outlook|hotmail|yahoo|ymail|live|icloud|me|aol|protonmail|proton|mail|rediffmail|zoho|msn|gmx|fastmail|qq|mac)\./.test(domain)) return ""
  return "https://"+domain
}

export function profiles(html: string, brand: string, domain: string) {
  const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "")
  const company = clean(brand)
  const site = clean(domain.replace(/^www\./i,"").split(".")[0])
  const found = new Set<string>()
  for (const m of html.matchAll(/<a\b[^>]*?\shref\s*=\s*["'](?:https?:)?\/\/(?:www\.|m\.)?instagram\.com\/([a-z0-9_.]{1,30})\/?(?:[?#][^"']*)?["']/gi)) {
    const handle = m[1].toLowerCase()
    if (!/^(p|reels?|explore|stories|accounts|direct|share|tv|about|legal|developer|business)$/.test(handle)
        && !handle.includes("..") && !handle.endsWith(".")) found.add(handle)
  }
  return [...found].map(handle => {
    const key = clean(handle)
    const exact = key.length >= 3 && (key === company || key === site)
    const partial = [company, site].some(x => x.length >= 4 && key.includes(x))
    return {handle, score: exact ? 3 : partial ? 2 : 1}
  }).sort((a,b) => b.score-a.score).slice(0,3)
}

export type Incoming = {channel: "instagram"|"whatsapp"; sender:string; id:string; text:string; time:number}
type Entry = {
  id:string
  messaging?: {sender:{id:string};recipient:{id:string};timestamp:number;message?:{mid:string;text?:string;is_echo?:boolean;is_deleted?:boolean}}[]
  changes?: {value?:{metadata?:{phone_number_id:string};messages?:{from:string;id:string;timestamp:string;type:string;text?:{body:string}}[]}}[]
}
export function parseMeta(raw:string) {
  // Preserve long unquoted IDs before JavaScript rounds them to a Number.
  return JSON.parse(raw,(key:string,value:unknown,context?:{source?:string})=>{
    if((key==="id" || key==="mid" || key==="user_id") && typeof value==="number")
      return context?.source ?? (Number.isSafeInteger(value)?String(value):undefined)
    return value
  })
}

export function instagramStatus(body:{object:string;entry?:Entry[]},account?:string){
  if(body.object!=="instagram")return "other_object"
  if(!account)return "instagram_id_missing"
  const entries=(body.entry||[]).filter(e=>e.id===account)
  if(!entries.length)return "entry_id_mismatch"
  const messages=entries.flatMap(e=>e.messaging||[])
  if(!messages.length)return "no_messaging_events"
  const addressed=messages.filter(m=>m.recipient?.id===account)
  if(!addressed.length)return "recipient_id_mismatch"
  if(addressed.every(m=>m.message?.is_echo || m.sender?.id===account))return "echo"
  if(!addressed.some(m=>m.message?.text))return "no_text"
  return "filtered_message"
}

export function incoming(body:{object:string;entry?:Entry[]}, ig?:string, wa?:string) {
  const result:Incoming[]=[]
  for (const entry of body.entry || []) {
    if (ig && body.object==="instagram" && entry.id===ig) {
      for (const x of entry.messaging || []) {
        const m=x.message
        if (x.recipient?.id===ig && x.sender?.id!==ig && m?.text && !m.is_echo && !m.is_deleted)
          result.push({channel:"instagram",sender:x.sender.id,id:m.mid,text:m.text,time:Number(x.timestamp)})
      }
    }
    if (wa && body.object==="whatsapp_business_account") {
      for (const {value} of entry.changes || []) {
        if (value?.metadata?.phone_number_id!==wa) continue
        for (const x of value.messages || []) if (x.type==="text" && x.text?.body)
          result.push({channel:"whatsapp",sender:x.from,id:x.id,text:x.text.body,time:Number(x.timestamp)*1000})
      }
    }
  }
  return result.filter(x=>x.id && /^\d{5,30}$/.test(x.sender) && Number.isFinite(x.time))
}

export function replyIssues(env:Record<string,string|undefined>,instagram:boolean){
  const issues:string[]=[]
  if(env.META_AUTO_REPLY!=="true")issues.push("META_AUTO_REPLY must be exactly true to enable replies")
  if(!/^v\d+\.0$/.test(env.META_GRAPH_VERSION?.trim()||""))issues.push("META_GRAPH_VERSION must use the format v27.0")
  const token=instagram?"INSTAGRAM_ACCESS_TOKEN":"WHATSAPP_API_TOKEN"
  const account=instagram?"INSTAGRAM_ACCOUNT_ID":"WHATSAPP_PHONE_NUMBER_ID"
  if(!env[token]?.trim())issues.push(token+" is missing")
  if(!/^\d+$/.test(env[account]?.trim()||""))issues.push(account+" must be a numeric ID")
  return issues
}

export function intent(text:string) {
  if (/\b(stop|unsubscribe|opt.out|remove me|do not contact|don't message|cancel|no more)\b/i.test(text)) return "stop"
  if (/^(price|pricing|quote|portfolio|services|rates|design)[.!?]*$/i.test(text.trim())) return "enquiry"
  return "review"
}
