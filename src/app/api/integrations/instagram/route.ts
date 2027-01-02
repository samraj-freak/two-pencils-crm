import {NextRequest,NextResponse} from "next/server"
import {randomBytes} from "node:crypto"
import {requireAuth} from "@/lib/supabase/auth-context"
import {encryptSecret} from "@/lib/security"
import {callback,origin} from "@/lib/instagram"

export async function POST(req:NextRequest){
  if(req.headers.get("origin")!==origin)return new Response(null,{status:403})
  const auth=await requireAuth(["super_admin","founder","manager"])
  if(!auth.ok)return auth.response
  const {organisationId:org,userId}=auth.ctx
  const client_id=process.env.META_APP_ID?.trim()
  const config_id=process.env.META_LOGIN_CONFIG_ID?.trim()
  if(!client_id || !config_id || !/^\d+$/.test(client_id) || !/^\d+$/.test(config_id) ||
    org!==process.env.META_ORGANISATION_ID || !process.env.ENCRYPTION_KEY || !process.env.META_APP_SECRET)
    return NextResponse.redirect(origin+"/cold-dms?instagram=configuration",303)
  const state=randomBytes(32).toString("hex")
  const url=new URL("https://www.facebook.com/dialog/oauth")
  url.search=new URLSearchParams({client_id,config_id,state,redirect_uri:callback,response_type:"code",prompt:"login"}).toString()
  const res=NextResponse.redirect(url,303)
  res.cookies.set("__Host-ig-state",encryptSecret(JSON.stringify({state,org,userId,expires:Date.now()+600000})),{
    secure:true,httpOnly:true,sameSite:"lax",path:"/",maxAge:600
  })
  return res
}
