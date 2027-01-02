import {config,save} from "./studio-server"
import {encryptSecret,decryptSecret} from "./security"
import {parseMeta} from "./social"

export const origin="https://two-pencils-crm.vercel.app"
export const callback=origin+"/api/integrations/instagram/callback"
const key="private.instagram"
export function graph(){
  const v=process.env.META_GRAPH_VERSION?.trim()
  if(!v || !/^v\d+\.0$/.test(v)) throw Error("Check META_GRAPH_VERSION")
  return "https://graph.facebook.com/"+v
}
export async function instagramToken(org:string){
  if(!org || org!==process.env.META_ORGANISATION_ID)return
  const row=await config(org,key)
  if(!row)return process.env.INSTAGRAM_ACCESS_TOKEN?.trim()
  const data=JSON.parse(decryptSecret(row.value.sealed))
  if(data.kind!=="instagram-unified" || data.org!==org || data.account!==process.env.INSTAGRAM_ACCOUNT_ID?.trim())
    throw Error("Reconnect Instagram for the configured account")
  return data.token as string
}

export async function meta(path:string,token?:string,form?:URLSearchParams){
  const res=await fetch(graph()+"/"+path,{
    method:form?"POST":"GET",body:form,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000),
    headers:token?{Authorization:"Bearer "+token}:{}
  })
  const body=parseMeta(await res.text())
  if(!res.ok || body.error) {
    const code=Number(body.error?.code)||res.status
    throw Error("Meta error "+code+" on "+path.split("?")[0].replace(/^\d+/,"account")+". Check Unified Login credentials and messaging permissions.")
  }
  return body
}

export async function assigned(token:string,account:string){
  if(!/^\d+$/.test(account))throw Error("Check INSTAGRAM_ACCOUNT_ID")
  let cursor=""
  for(let i=0;i<10;i++){
    const result=await meta("me/assigned_instagram_accounts?fields=id,username&limit=50"+cursor,token)
    const found=result.data?.find((x:{id:string})=>x.id===account)
    if(found)return found.username||account
    if(!result.paging?.next || !result.paging?.cursors?.after)break
    cursor="&after="+encodeURIComponent(result.paging.cursors.after)
  }
  throw Error("Instagram account not assigned. Reconnect and select the professional account matching INSTAGRAM_ACCOUNT_ID.")
}

export async function connect(org:string,code:string){
  const account=process.env.INSTAGRAM_ACCOUNT_ID?.trim()
  if(!account || org!==process.env.META_ORGANISATION_ID || !process.env.META_APP_SECRET || !process.env.META_APP_ID)
    throw Error("configuration")
  const {access_token:token}=await meta("oauth/access_token",undefined,new URLSearchParams({
    client_id:process.env.META_APP_ID.trim(),client_secret:process.env.META_APP_SECRET.trim(),redirect_uri:callback,code
  }))
  if(!token) throw Error("exchange")
  await assigned(token,account)
  const subscription=await meta(account+"/subscribed_apps",token,new URLSearchParams({subscribed_fields:"messages"}))
  if(subscription.success!==true)throw Error("subscription")
  const sealed=encryptSecret(JSON.stringify({kind:"instagram-unified",org,account,token}))
  await save(org,key,{sealed})
}
