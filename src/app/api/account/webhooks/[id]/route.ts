import { NextResponse } from "next/server";
import { requireRole, toErrorResponse } from "@/lib/auth/account";
import { supabaseAdmin } from "@/lib/auth/platform-admin";
import {
  checkWebhookUrl,
  serializeWebhookEndpoint,
  WEBHOOK_PUBLIC_COLUMNS,
} from "@/lib/webhooks/endpoints";
import { normalizeEvents } from "@/lib/webhooks/events";
import { isDeliverableUrl } from "@/lib/webhooks/ssrf";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireRole("admin");
    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as {
      url?: unknown;
      events?: unknown;
      is_active?: unknown;
    };

    const patch: Record<string, unknown> = {};
    if (body.url !== undefined) {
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
      patch.url = urlCheck.url;
    }
    if (body.events !== undefined) {
      const events = normalizeEvents(body.events);
      if (!events) {
        return NextResponse.json({ error: "Invalid webhook events" }, { status: 400 });
      }
      patch.events = events;
    }
    if (typeof body.is_active === "boolean") {
      patch.is_active = body.is_active;
      if (body.is_active) patch.failure_count = 0;
    }

    if (Object.keys(patch).length === 0) {
      return NextResponse.json({ error: "No valid fields provided" }, { status: 400 });
    }

    const { data, error } = await supabaseAdmin()
      .from("webhook_endpoints")
      .update(patch)
      .eq("id", id)
      .eq("account_id", ctx.accountId)
      .select(WEBHOOK_PUBLIC_COLUMNS)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json({ error: "Webhook not found" }, { status: 404 });
    }

    return NextResponse.json({ endpoint: serializeWebhookEndpoint(data) });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireRole("admin");
    const { id } = await context.params;

    const { error } = await supabaseAdmin()
      .from("webhook_endpoints")
      .delete()
      .eq("id", id)
      .eq("account_id", ctx.accountId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
