import {manager,config,database,failure} from "@/lib/studio-server"
import {candidates,type Discovery} from "@/lib/social-discovery"
import {discoverySite,replyIssues,parseMeta} from "@/lib/social"

export async function GET(req:Request){
  try{
    const org=await manager()
    if(new URL(req.url).searchParams.get("verify")==="instagram"){
      const token=process.env.INSTAGRAM_ACCESS_TOKEN?.trim()
      const account=process.env.INSTAGRAM_ACCOUNT_ID?.trim()
      const version=process.env.META_GRAPH_VERSION?.trim()
      if(process.env.META_ORGANISATION_ID!==org || !account || !token || !version || !/^v\d+\.0$/.test(version))
        throw Error("Check the Instagram account, token, organisation and Graph version in Production.")
      const res=await fetch("https://graph.instagram.com/"+version+"/me?fields=user_id,username",{
        headers:{Authorization:"Bearer "+token},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)
      })
      const body=parseMeta(await res.text())
      if(!res.ok){
        if(Number(body.error?.code)===190)throw Error("Meta rejected this token (190). Replace INSTAGRAM_ACCESS_TOKEN with a fresh Instagram Login token and redeploy.")
        throw Error("Instagram profile check failed (HTTP "+res.status+"). Check the account and basic profile permission.")
      }
      if(String(body.user_id)!==account)throw Error("Could not match the token to INSTAGRAM_ACCOUNT_ID. Verify both belong to the same professional account.")
      return Response.json({message:"Profile verified for @"+body.username+". Sending permission still requires a DM test."},{headers:{"Cache-Control":"no-store"}})
    }
    const db=database()
    const cache:Record<string,Discovery>=(await config(org,"socialDiscovery"))?.value || {}
    const data=await candidates(org)
    const rows=data.filter(l=>cache[l.id]?.website===discoverySite(l))
      .map(l=>({id:l.id,name:l.business_name,...cache[l.id]}))
    const e=process.env
    const bound=e.META_ORGANISATION_ID===org && !!e.META_APP_SECRET && !!e.META_VERIFY_TOKEN
    const inbox=await db.from("social_events").select("channel,sender,message,state,received_at")
      .eq("organisation_id",org).order("received_at",{ascending:false}).limit(30)
    return Response.json({
      organisationId:org,rows,eligible:data.filter(l=>discoverySite(l)).length,events:inbox.data||[],storage:!inbox.error,
      scheduled:e.SOCIAL_DISCOVERY!=="false",
      instagramIssues:bound?replyIssues(e,true):["Check META_ORGANISATION_ID, META_APP_SECRET and META_VERIFY_TOKEN"],
      auto:bound && !inbox.error && (!replyIssues(e,true).length || !replyIssues(e,false).length),
      instagram:bound && !!e.INSTAGRAM_ACCESS_TOKEN && !!e.INSTAGRAM_ACCOUNT_ID,
      whatsapp:bound && !!e.WHATSAPP_API_TOKEN && !!e.WHATSAPP_PHONE_NUMBER_ID
    })
  }catch(err){return failure(err)}
}

export async function POST(req:Request){
  try{
    const org=await manager()
    const {id,handle}=await req.json()
    if(!(await candidates(org)).some(l=>l.id===id)) throw Error("Lead is no longer eligible.")
    const row:Discovery=(await config(org,"socialDiscovery"))?.value?.[id]
    if(!row?.matches?.some(m=>m.handle===handle)) throw Error("Refresh the candidate list.")
    const {data:lead}=await database().from("leads").select("website,business_email,updated_at")
      .eq("organisation_id",org).eq("id",id).single().throwOnError()
    if(discoverySite(lead)!==row.website) throw Error("Lead changed. Check the website again.")
    await database().from("leads").update({instagram:"@"+handle}).eq("organisation_id",org)
      .eq("id",id).eq("updated_at",lead.updated_at).is("deleted_at",null).eq("do_not_contact",false)
      .or('instagram.is.null,instagram.eq.""').select("id").single().throwOnError()
    return Response.json({ok:true})
  }catch(err){return failure(err)}
}
