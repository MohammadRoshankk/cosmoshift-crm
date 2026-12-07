import { NextResponse } from "next/server";
import {
  requirePlatformAdmin,
  supabaseAdmin,
  toAdminErrorResponse,
} from "@/lib/auth/platform-admin";
import { CURRENCIES } from "@/lib/currency";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await requirePlatformAdmin();
    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as {
      name?: string;
      status?: "active" | "suspended";
      plan_type?: "trial" | "paid";
      extend_trial_days?: number;
      max_seats?: number | null;
      default_currency?: string;
      notes?: string | null;
    };

    const db = supabaseAdmin();
    const patch: Record<string, unknown> = {};
    if (typeof body.name === "string" && body.name.trim()) {
      patch.name = body.name.trim();
    }
    if (body.status === "active" || body.status === "suspended") {
      patch.status = body.status;
    }
    if (body.plan_type === "paid") {
      patch.plan_type = "paid";
      patch.trial_ends_at = null;
      patch.status = "active";
    } else if (body.plan_type === "trial") {
      patch.plan_type = "trial";
    }
    if (typeof body.extend_trial_days === "number" && body.extend_trial_days > 0) {
      const { data: current } = await db
        .from("accounts")
        .select("trial_started_at, trial_ends_at")
        .eq("id", id)
        .maybeSingle();
      const nowMs = Date.now();
      const baseMs = current?.trial_ends_at
        ? Math.max(nowMs, new Date(current.trial_ends_at).getTime())
        : nowMs;
      patch.plan_type = "trial";
      patch.status = "active";
      if (!current?.trial_started_at) {
        patch.trial_started_at = new Date(nowMs).toISOString();
      }
      patch.trial_ends_at = new Date(
        baseMs + Math.floor(body.extend_trial_days) * 86_400_000,
      ).toISOString();
    }
    if (body.max_seats === null) {
      patch.max_seats = null;
    } else if (typeof body.max_seats === "number" && body.max_seats > 0) {
      patch.max_seats = Math.floor(body.max_seats);
    }
    if (body.default_currency && CURRENCIES.some((c) => c.code === body.default_currency)) {
      patch.default_currency = body.default_currency;
    }
    if (body.notes !== undefined) {
      patch.notes = body.notes ? body.notes.trim() : null;
    }

    if (Object.keys(patch).length === 0) {
      return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
    }

    const { data, error } = await db
      .from("accounts")
      .update(patch)
      .eq("id", id)
      .select()
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
    }

    return NextResponse.json({ workspace: data });
  } catch (err) {
    return toAdminErrorResponse(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requirePlatformAdmin();
    const { id } = await context.params;
    const db = supabaseAdmin();

    const { data: members } = await db
      .from("profiles")
      .select("user_id")
      .eq("account_id", id);

    if ((members ?? []).some((m: { user_id: string }) => m.user_id === admin.userId)) {
      return NextResponse.json(
        { error: "Cannot delete the workspace you are currently signed into" },
        { status: 400 },
      );
    }

    // Delete member auth users first so accounts.owner_user_id RESTRICT doesn't block
    for (const m of members ?? []) {
      await db.auth.admin.deleteUser((m as { user_id: string }).user_id);
    }

    const { error } = await db.from("accounts").delete().eq("id", id);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return toAdminErrorResponse(err);
  }
}
