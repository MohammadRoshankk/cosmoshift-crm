import { NextResponse } from "next/server";
import { requireRole, toErrorResponse } from "@/lib/auth/account";
import { supabaseAdmin } from "@/lib/auth/platform-admin";
import { encrypt } from "@/lib/whatsapp/encryption";
import {
  checkWebhookUrl,
  generateWebhookSecret,
  serializeWebhookEndpoint,
  WEBHOOK_PUBLIC_COLUMNS,
} from "@/lib/webhooks/endpoints";
import { normalizeEvents } from "@/lib/webhooks/events";
import { isDeliverableUrl } from "@/lib/webhooks/ssrf";

export async function GET() {
  try {
    const ctx = await requireRole("admin");
    const { data, error } = await supabaseAdmin()
      .from("webhook_endpoints")
      .select(WEBHOOK_PUBLIC_COLUMNS)
      .eq("account_id", ctx.accountId)
      .order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      endpoints: (data ?? []).map((r: Record<string, unknown>) =>
        serializeWebhookEndpoint(r),
      ),
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireRole("admin");
    const body = (await request.json().catch(() => ({}))) as {
      url?: unknown;
      events?: unknown;
    };

    const urlCheck = checkWebhookUrl(body.url);
    if (!urlCheck.ok) {
      return NextResponse.json({ error: urlCheck.message }, { status: 400 });
    }
    if (!(await isDeliverableUrl(urlCheck.url))) {
      return NextResponse.json(
        { error: "Webhook URL must resolve to a public internet address" },
        { status: 400 },
      );
    }

    const events = normalizeEvents(body.events);
    if (!events) {
      return NextResponse.json({ error: "Invalid webhook events" }, { status: 400 });
    }

    const secret = generateWebhookSecret();
    const { data, error } = await supabaseAdmin()
      .from("webhook_endpoints")
      .insert({
        account_id: ctx.accountId,
        url: urlCheck.url,
        events,
        secret: encrypt(secret),
        created_by: ctx.userId,
      })
      .select(WEBHOOK_PUBLIC_COLUMNS)
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(
      {
        endpoint: {
          ...serializeWebhookEndpoint(data),
          secret,
        },
      },
      { status: 201 },
    );
  } catch (err) {
    return toErrorResponse(err);
  }
}
