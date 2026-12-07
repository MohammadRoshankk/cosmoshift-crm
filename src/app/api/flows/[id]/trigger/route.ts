import { NextResponse } from "next/server";
import { requireRole, toErrorResponse } from "@/lib/auth/account";
import { triggerManualFlow } from "@/lib/flows/engine";
import { supabaseAdmin } from "@/lib/flows/admin-client";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireRole("agent");
    const { id: flowId } = await context.params;
    const body = (await request.json().catch(() => ({}))) as {
      contact_id?: string;
      conversation_id?: string;
    };

    const contactId = body.contact_id?.trim();
    const conversationId = body.conversation_id?.trim();
    if (!contactId || !conversationId) {
      return NextResponse.json(
        { error: "contact_id and conversation_id are required" },
        { status: 400 },
      );
    }

    // Verify both belong to this account before running on service role
    const db = supabaseAdmin();
    const [{ data: conv }, { data: contact }] = await Promise.all([
      db
        .from("conversations")
        .select("id")
        .eq("id", conversationId)
        .eq("account_id", ctx.accountId)
        .maybeSingle(),
      db
        .from("contacts")
        .select("id")
        .eq("id", contactId)
        .eq("account_id", ctx.accountId)
        .maybeSingle(),
    ]);

    if (!conv || !contact) {
      return NextResponse.json(
        { error: "Contact or conversation not found" },
        { status: 404 },
      );
    }

    const result = await triggerManualFlow({
      accountId: ctx.accountId,
      flowId,
      contactId,
      conversationId,
    });

    if (!result.consumed) {
      return NextResponse.json(
        { error: "Flow is not active or could not be started (another run may already be active for this contact)" },
        { status: 409 },
      );
    }

    return NextResponse.json(result);
  } catch (err) {
    return toErrorResponse(err);
  }
}
