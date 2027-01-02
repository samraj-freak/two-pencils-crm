import {lookup} from "node:dns/promises"
import {get} from "node:https"
import {isPrivateIp,validateAuditUrl} from "./security"
import {config,database,save} from "./studio-server"
import {profiles,discoverySite,contactLinks} from "./social"
import {pages,restriction} from "./reporting"

async function homepage(domain:string, signal:AbortSignal, redirects=2):Promise<string> {
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain)) throw Error("Invalid domain")
  const ips=(await lookup(domain,{family:4,all:true})).map(x=>x.address)
  if(!ips.length || ips.some(ip=>isPrivateIp(ip) || Number(ip.split(".")[0])>=224)) throw Error("Blocked address")
  return new Promise((resolve,reject)=>{
    // Pin the validated address, while keeping the original TLS identity.
    get({hostname:ips[0],servername:domain,agent:false,signal,headers:{Host:domain,Accept:"text/html","User-Agent":"TwoPencilsCRM/1.0"}}, res=>{
      res.on("error",reject)
      if(res.statusCode!==200 || !res.headers["content-type"]?.includes("text/html")){
        res.destroy()
        const other=domain.startsWith("www.")?domain.slice(4):"www."+domain
        if(redirects && res.headers.location?.toLowerCase()==="https://"+other+"/")
          return resolve(homepage(other,signal,redirects-1))
        return reject(Error("Website unavailable"))
      }
      let html=""
      res.setEncoding("utf8")
      res.on("data",chunk=>{
        html+=chunk
        if(html.length>1500000){resolve(html.slice(0,1500000));res.destroy()}
      })
      res.on("end",()=>resolve(html))
    }).on("error",reject)
  })
}

export type Discovery={website:string;checked:number;matches:ReturnType<typeof profiles>;failed:boolean;contacts?:string[]}
export async function candidates(org:string){
  const db=database()
  const {data}=await pages((a,b)=>db.from("leads").select("id,business_name,website,business_email,normalised_email,status,custom_fields,tags,do_not_contact")
    .eq("organisation_id",org).is("deleted_at",null).eq("do_not_contact",false)
    .or("instagram.is.null,instagram.eq.\"\"").order("id").range(a,b))
  const blocks=await pages((a,b)=>db.from("suppression_list").select("normalised_email").eq("organisation_id",org).order("id").range(a,b))
  const blocked=new Set(blocks.data.map(x=>x.normalised_email))
  return data.filter(l=>restriction(l)==="Eligible" && !blocked.has(l.normalised_email))
}
export async function discover(org:string) {
  const snapshot=await config(org,"socialDiscovery")
  const cache:Record<string,Discovery>=snapshot?.value || {}
  const data=await candidates(org)
  const due=data.map(l=>({...l,website:discoverySite(l)})).filter(l=>l.website && (!cache[l.id]?.contacts || cache[l.id]?.website!==l.website ||
    Date.now()-cache[l.id].checked>(cache[l.id].failed?1:30)*86400000))
  const batch=due.slice(0,6)
  await Promise.all(batch.map(async l=>{
    const item:Discovery={website:l.website,checked:Date.now(),matches:[],failed:false,contacts:[]}
    try{
      const host=validateAuditUrl(l.website).url?.hostname
      if(!host) throw Error("Invalid website")
      const html=await homepage(host,AbortSignal.timeout(6000))
      item.matches=profiles(html,l.business_name,host)
      item.contacts=contactLinks(html)
    }catch{item.failed=true}
    cache[l.id]=item
  }))
  if(batch.length) await save(org,"socialDiscovery",cache,snapshot?.updated_at)
  return {count:batch.length,pending:due.length-batch.length}
}
