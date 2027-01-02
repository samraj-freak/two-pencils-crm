"use client"
import {useEffect,useState} from "react"
import {apiFetch} from "@/lib/fetcher"
import {Button} from "@/components/ui/button"
import {toast} from "sonner"
import type {Discovery} from "@/lib/social-discovery"

type Panel={
  loginReady:boolean;organisationId:string;eligible:number;rows:(Discovery & {id:string;name:string})[]
  instagram:boolean;whatsapp:boolean;scheduled:boolean;auto:boolean;storage:boolean;instagramIssues:string[]
  events:{channel:string;sender:string;message:string;state:string;received_at:string}[]
}
export default function SocialPanel(){
  const [data,setData]=useState<Panel|null>(null)
  const [busy,setBusy]=useState(false)
  const [verification,showVerification]=useState("")
  async function verify(){
    setBusy(true)
    showVerification("Checking Instagram…")
    const res=await apiFetch<{message:string}>("/api/social?verify=instagram")
    showVerification(res.data?.message||res.error||"Instagram check unavailable")
    setBusy(false)
  }
  async function refresh(){
    const res=await apiFetch<Panel>("/api/social")
    if(res.error && !res.unauthorized) toast.error(res.error)
    setData(res.data)
  }
  useEffect(()=>{
    void refresh()
    const status=new URLSearchParams(window.location.search).get("instagram")
    const messages:Record<string,string>={
      connected:"Instagram connected. Account verified and message subscription enabled.",
      configuration:"Check Production META_APP_ID, META_LOGIN_CONFIG_ID, organisation and encryption settings.",
      expired:"Login expired. Start again from Connect Instagram.",
      cancelled:"Instagram login cancelled.",
      account:"Check the assigned Instagram account and instagram_basic permission.",
      exchange:"Code exchange failed. Check the Meta App ID, secret and exact redirect URL.",
      subscription:"Could not subscribe to messages. Check instagram_manage_messages.",
      failed:"Connection failed. Check the Meta app, server configuration and logs."
    }
    if(status && Object.hasOwn(messages,status))showVerification(messages[status])
  },[])
  async function run(id?:string,handle?:string){
    setBusy(true)
    const res=await apiFetch<{count:number}>(id?"/api/social":"/api/studio/jobs?job=discovery",
      {method:"POST",body:JSON.stringify({id,handle})})
    if(res.error) toast.error(res.error)
    else toast.success(id?"Saved to lead. No message sent.":res.data?.count+" websites checked")
    await refresh()
    setBusy(false)
  }
  if(!data) return null
  const found=data.rows.filter(x=>x.matches.length||x.contacts?.length)
  return <section className="rounded-xl border p-4 space-y-3 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="font-semibold">Instagram profile finder</h2>
        <p className="text-xs text-muted-foreground">{data.rows.length} of {data.eligible} eligible leads checked · {found.length} with suggestions · {data.rows.filter(r=>r.failed).length} unavailable · Schedule {data.scheduled?"on":"off"}</p></div>
      <Button size="sm" disabled={busy} onClick={()=>run()}>{busy?"Working…":"Check next 6 websites"}</Button>
    </div>
    <p>Review the business website’s links before saving. First contact on Instagram is manual.</p>
    <div className="max-h-72 overflow-auto">
      {found.map(r=><div key={r.id} className="border-t py-2 flex flex-wrap gap-3 items-center">
        <strong>{r.name}</strong><span className="text-xs break-all">{r.website}</span>
        {r.contacts?.map(c=><span key={c} className="text-xs">{c}</span>)}
        {r.matches.map(m=><div key={m.handle} className="flex items-center gap-2">
          <a className="underline" target="_blank" rel="noopener noreferrer" href={"https://www.instagram.com/"+m.handle+"/"}>@{m.handle}</a>
          <span className="text-xs">{["","Site link","Partial match","Name match"][m.score]}</span>
          <Button size="sm" variant="outline" disabled={busy} onClick={()=>run(r.id,m.handle)}>Save</Button>
        </div>)}
      </div>)}
    </div>
    <div className="border-t pt-3 flex flex-wrap justify-between gap-2">
      <h3 className="font-semibold">Incoming messages · Latest 30</h3>
      <button className="underline" onClick={refresh}>Refresh</button>
    </div>
    <p className="text-xs">Instagram {data.instagram?"configured":"setup required"} · WhatsApp {data.whatsapp?"configured":"setup required"} · Keyword replies {data.auto?"enabled for configured channels":"off"}</p>
    <details><summary>Meta setup</summary><p>Organisation ID · {data.organisationId}</p><p>Callback · https://two-pencils-crm.vercel.app/api/webhooks/meta</p></details>
    {data.instagramIssues.map(issue=><p key={issue} className="text-sm text-amber-700 dark:text-amber-400">Instagram replies · {issue}</p>)}
    <p className="break-all text-xs">Unified Login redirect URL · https://two-pencils-crm.vercel.app/api/integrations/instagram/callback</p>
    {!data.loginReady&&<p>Set META_APP_ID and META_LOGIN_CONFIG_ID in Vercel to enable Unified Login.</p>}
    <form method="post" action="/api/integrations/instagram"><Button size="sm" type="submit" disabled={!data.loginReady||busy}>Connect Instagram</Button></form>
    <Button size="sm" variant="outline" disabled={busy} onClick={verify}>Verify Instagram token</Button>
    <p role="status">{verification}</p>
    {!data.storage && <p>Inbox storage unavailable. Check migration 0012.</p>}
    <div className="max-h-72 overflow-auto">
      {data.events.map((e,i)=><div key={i} className="border-t py-2 break-words">
        <strong>{e.channel} · {e.sender} · {e.state}</strong> · {new Date(e.received_at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST
        <p>{e.message}</p>
      </div>)}
    </div>
  </section>
}
