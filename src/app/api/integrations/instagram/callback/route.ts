import {NextRequest,NextResponse} from "next/server"
import {requireAuth} from "@/lib/supabase/auth-context"
import {decryptSecret} from "@/lib/security"
import {connect,origin} from "@/lib/instagram"
import {matches} from "@/lib/studio-server"

export async function GET(req:NextRequest){
  function finish(status:string){
    const res=NextResponse.redirect(origin+"/cold-dms?instagram="+status,303)
    res.cookies.set("__Host-ig-state","",{secure:true,httpOnly:true,sameSite:"lax",path:"/",maxAge:0})
    res.headers.set("Referrer-Policy","no-referrer")
    res.headers.set("Cache-Control","no-store")
    return res
  }
  const q=req.nextUrl.searchParams
  const cookie=req.cookies.get("__Host-ig-state")?.value
  if(!cookie || !q.get("state"))return finish("expired")
  const auth=await requireAuth(["super_admin","founder","manager"])
  if(!auth.ok)return finish("expired")
  try{
    const session=JSON.parse(decryptSecret(cookie))
    if(session.userId!==auth.ctx.userId || session.org!==auth.ctx.organisationId ||
       !(session.expires>Date.now()) || !matches(session.state,q.get("state")||""))return finish("expired")
  }catch{return finish("expired")}
  const code=q.get("code")
  if(!code || q.has("error"))return finish("cancelled")
  try{
    await connect(auth.ctx.organisationId,code)
    return finish("connected")
  }catch(err){
    const msg=err instanceof Error?err.message:""
    if(msg.startsWith("Meta error ")) console.warn(msg)
    return finish(msg.includes("assigned")?"account":msg.includes("subscri")?"subscription":msg.includes("oauth/access_token")?"exchange":"failed")
  }
}
