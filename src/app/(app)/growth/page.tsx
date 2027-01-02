"use client"
import {useState,useEffect} from "react"
import {Button} from "@/components/ui/button"
import {apiFetch} from "@/lib/fetcher"
import {formatINR,formatDateTimeIN} from "@/lib/utils"
import {toast} from "sonner"

type Report={
  summary:{day:string;newLeads:number;replies:number;due:number;collected:number;eligible:number}
  active:{id:string;name:string;restriction:string;reason:string;website:string;due:string|null;score:number}[]
  revenue:Record<string,number>
  inbox:{state:string;channel:string;sender:string;message:string;received_at:string}[]
  content:{key:string;updated_at:string;value:{state:string;text:string;date:string}}[]
  storage:boolean
}
const tabs=["Contacts","Inbox","Revenue","Content"]
export default function Growth(){
  const [data,set]=useState<Report>(),[error,fail]=useState(""),[tab,select]=useState("Contacts")
  const [filter,show]=useState("Eligible"),[query,search]=useState(""),[draft,write]=useState(""),[busy,wait]=useState(false)
  const [topic,change]=useState(""),[kind,choose]=useState("Instagram")
  async function load(){
    const res=await apiFetch<Report>("/api/growth")
    if(res.data)set(res.data)
    fail(res.error||"")
  }
  useEffect(()=>{void load()},[])
  async function act(body:Record<string,string>){
    wait(true)
    const r=await apiFetch<{mode?:string;text?:string}>("/api/growth",{method:"POST",body:JSON.stringify(body)})
    if(r.error)toast.error(r.error)
    else{
      toast.success(r.data?.mode||"Updated")
      write(r.data?.text||"")
      await load()
    }
    wait(false)
  }
  if(!data||error)return <p>{error||"Loading founder report…"}</p>
  const s=data.summary
  const field="rounded-md border bg-background p-2 text-sm"
  return <main className="space-y-5 text-sm">
    <div className="flex items-center justify-between"><div><h1 className="text-xl font-semibold">Growth desk</h1>
      <p className="text-muted-foreground">Founder report · {s.day} IST</p></div>
      <Button variant="outline" onClick={load}>Refresh</Button></div>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      {Object.entries({"New leads":s.newLeads,"Email replies":s.replies,"Collected":formatINR(s.collected),"Follow-ups due":s.due,"Eligible leads":s.eligible}).map(([key,v])=>
        <div key={key} className="rounded-xl border p-4"><p className="text-muted-foreground">{key}</p><b className="text-xl">{v}</b></div>)}
    </div>
    <div className="flex flex-wrap gap-2">{tabs.map(t=><Button key={t} variant={tab===t?"default":"outline"} onClick={()=>select(t)}>{t}</Button>)}</div>
    {tab==="Contacts"&&<>
      <p>Review reminders are scheduled 3 days after first contact and 7 days after the next send. Replies and restrictions stop the sequence. Drafts require manual review.</p>
      <div className="flex flex-wrap gap-2">
        <select className={field} value={filter} onChange={e=>show(e.target.value)}>
          {[...new Set(["Eligible","All",...data.active.map(l=>l.restriction)])].map(f=>
            <option key={f} value={f}>{f} ({data.active.filter(l=>f==="All"||l.restriction===f).length})</option>)}
        </select>
        <input className={field} placeholder="Find business" value={query} onChange={e=>search(e.target.value)}/>
        <a className="underline self-center" href="/cold-dms">Instagram profile finder</a>
      </div>
      {draft&&<textarea aria-label="Outreach draft" className={field+" w-full h-32"} value={draft} onChange={e=>write(e.target.value)}/>}
      {data.active.filter(l=>(filter==="All"||l.restriction===filter)&&l.name.toLowerCase().includes(query.toLowerCase())).map(l=>
        <div key={l.id} className="border-t py-3 flex flex-wrap justify-between gap-2">
          <div><b>{l.name}</b> · {l.restriction} · Score {l.score}<p className="text-muted-foreground">{l.website} {l.reason}</p>
            {l.due&&<p>Sequence review · {formatDateTimeIN(l.due)}</p>}</div>
          {l.restriction==="Eligible"&&<div className="flex gap-2 flex-wrap">
            {["draft","pause","block"].map((action,i)=><Button key={action} disabled={busy} variant="outline" size="sm" onClick={()=>{
              if(action==="draft"||confirm((i===1?"Pause for seven days":"Mark do not contact")+" · "+l.name+"?"))void act({action,id:l.id})
            }}>{["Draft outreach","Pause 7 days","Block"][i]}</Button>)}
          </div>}
        </div>)}
    </>}
    {tab==="Inbox"&&<>
      <p>Latest 100 inbound messages. Gmail shows subject lines. {data.storage?"":"Meta inbox requires database setup."}</p>
      {data.inbox.map((m,i)=><div key={i} className="border-t py-3 break-words"><b>{m.channel} · {m.sender}</b> · {m.state} · {formatDateTimeIN(m.received_at)}<p>{m.message}</p></div>)}
    </>}
    {tab==="Revenue"&&<>
      <p>All recorded payments by first outbound campaign or logged DM before payment, linked through invoice → client → lead.</p>
      {Object.entries(data.revenue).map(([k,v])=><div key={k} className="flex justify-between border-b p-3">{k}<b>{formatINR(v)}</b></div>)}
      {!Object.keys(data.revenue).length&&<p>No payments recorded.</p>}
    </>}
    {tab==="Content"&&<>
      <p>Prepare a draft with Jarvis or an editable template. Approval saves the copy for manual publishing.</p>
      <div className="flex flex-wrap gap-2"><select className={field} onChange={e=>choose(e.target.value)}><option>Instagram</option><option>Blog</option></select>
        <input className={field+" flex-1"} placeholder="Topic or audience" maxLength={160} value={topic} onChange={e=>change(e.target.value)}/>
        <Button disabled={busy||topic.trim().length<3} onClick={()=>act({action:"create",topic,kind})}>Prepare draft</Button></div>
      {data.content.map(c=><form key={c.key+c.updated_at} className="border-t py-3 space-y-2" onSubmit={e=>{
        e.preventDefault()
        void act({action:"approve",key:c.key,version:c.updated_at,text:String(new FormData(e.currentTarget).get("text"))})
      }}><b>{c.value.state} · {c.value.date}</b>
        <textarea aria-label="Post copy" name="text" className={field+" w-full h-48"} defaultValue={c.value.text} readOnly={c.value.state!=="Draft"}/>
        {c.value.state==="Draft"&&<Button disabled={busy}>Approve copy</Button>}</form>)}
    </>}
  </main>
}
