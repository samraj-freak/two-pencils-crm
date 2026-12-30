import { NextRequest } from "next/server";
import { handleWebhook } from "@/lib/webhook-handler";
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) { return handleWebhook(req, "automation-status"); }
