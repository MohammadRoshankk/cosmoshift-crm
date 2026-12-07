import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/auth/platform-admin";
import {
  deliverBroadcast,
  finalizeBroadcastStatus,
} from "@/lib/whatsapp/broadcast-core";
import {
  claimBroadcastDelivery,
  planBroadcastResume,
  releaseBroadcastDelivery,
} from "@/lib/whatsapp/broadcast-resume";

export const maxDuration = 300;

export async function GET(request: Request) {
  const expected = process.env.AUTOMATION_CRON_SECRET;
  if (!expected) {
    return NextResponse.json({ error: "cron not configured" }, { status: 503 });
  }
  const supplied = request.headers.get("x-cron-secret") ?? "";
  const suppliedBuf = Buffer.from(supplied);
  const expectedBuf = Buffer.from(expected);
  if (
    suppliedBuf.length !== expectedBuf.length ||
    !timingSafeEqual(suppliedBuf, expectedBuf)
  ) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = supabaseAdmin();
  const { data: due, error } = await db
    .from("broadcasts")
    .select("*")
    .eq("status", "scheduled")
    .lte("scheduled_at", new Date().toISOString())
    .order("scheduled_at", { ascending: true })
    .limit(10);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  let launched = 0;
  for (const broadcast of due ?? []) {
    const accountId = broadcast.account_id as string;
    const broadcastId = broadcast.id as string;
    const claimed = await claimBroadcastDelivery(db, accountId, broadcastId);
    if (!claimed) continue;
    try {
      await db
        .from("broadcasts")
        .update({ status: "sending" })
        .eq("id", broadcastId);

      const { plan } = await planBroadcastResume(
        db,
        accountId,
        broadcastId,
        "pending",
      );

      await deliverBroadcast(db, plan);
      await finalizeBroadcastStatus(db, broadcastId);
      launched++;
    } finally {
      await releaseBroadcastDelivery(db, broadcastId);
    }
  }

  return NextResponse.json({ launched });
}
