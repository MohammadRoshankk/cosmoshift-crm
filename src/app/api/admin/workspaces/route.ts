import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import {
  requirePlatformAdmin,
  supabaseAdmin,
  toAdminErrorResponse,
} from "@/lib/auth/platform-admin";
import { CURRENCIES, DEFAULT_CURRENCY } from "@/lib/currency";

function generateTempPassword(): string {
  return `CS-${randomBytes(9).toString("base64url")}!9`;
}

export async function GET() {
  try {
    await requirePlatformAdmin();
    const db = supabaseAdmin();

    const [{ data: accounts, error: accErr }, { data: profiles }, { data: configs }] =
      await Promise.all([
        db
          .from("accounts")
          .select("id, name, owner_user_id, default_currency, status, plan_type, trial_started_at, trial_ends_at, max_seats, notes, created_at")
          .order("created_at", { ascending: false }),
        db
          .from("profiles")
          .select("user_id, full_name, email, account_id, account_role"),
        db.from("whatsapp_config").select("account_id, status"),
      ]);

    if (accErr) {
      return NextResponse.json({ error: accErr.message }, { status: 500 });
    }

    const memberCountByAccount = new Map<string, number>();
    const ownerByUser = new Map<string, { full_name: string | null; email: string }>();
    for (const p of profiles ?? []) {
      if (p.account_id) {
        memberCountByAccount.set(
          p.account_id,
          (memberCountByAccount.get(p.account_id) ?? 0) + 1,
        );
      }
      ownerByUser.set(p.user_id, { full_name: p.full_name, email: p.email });
    }

    const waStatusByAccount = new Map<string, string>();
    for (const c of configs ?? []) {
      if (c.account_id) waStatusByAccount.set(c.account_id, c.status ?? "disconnected");
    }

    const workspaces = (accounts ?? []).map((a: Record<string, unknown>) => ({
      ...a,
      member_count: memberCountByAccount.get(a.id as string) ?? 0,
      owner: ownerByUser.get(a.owner_user_id as string) ?? null,
      whatsapp_status: waStatusByAccount.get(a.id as string) ?? "disconnected",
    }));

    return NextResponse.json({ workspaces });
  } catch (err) {
    return toAdminErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    await requirePlatformAdmin();
    const body = (await request.json().catch(() => ({}))) as {
      workspaceName?: string;
      ownerName?: string;
      ownerEmail?: string;
      password?: string;
      defaultCurrency?: string;
      maxSeats?: number | null;
      mustChangePassword?: boolean;
      planType?: "trial" | "paid";
      trialDays?: number;
      notes?: string;
    };

    const workspaceName = body.workspaceName?.trim();
    const ownerEmail = body.ownerEmail?.trim().toLowerCase();
    const ownerName = body.ownerName?.trim() || "";
    const password = body.password?.trim() || generateTempPassword();
    const defaultCurrency =
      body.defaultCurrency && CURRENCIES.some((c) => c.code === body.defaultCurrency)
        ? body.defaultCurrency
        : DEFAULT_CURRENCY;
    const mustChangePassword = body.mustChangePassword ?? true;
    const planType = body.planType === "paid" ? "paid" : "trial";
    const trialDays =
      typeof body.trialDays === "number" && body.trialDays > 0
        ? Math.floor(body.trialDays)
        : 14;
    const now = new Date();
    const trialEndsAt =
      planType === "trial"
        ? new Date(now.getTime() + trialDays * 86_400_000).toISOString()
        : null;

    if (!workspaceName) {
      return NextResponse.json(
        { error: "Workspace name is required" },
        { status: 400 },
      );
    }
    if (!ownerEmail || !ownerEmail.includes("@")) {
      return NextResponse.json(
        { error: "Valid owner email is required" },
        { status: 400 },
      );
    }
    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters" },
        { status: 400 },
      );
    }

    const db = supabaseAdmin();
    const { data: created, error: createErr } = await db.auth.admin.createUser({
      email: ownerEmail,
      password,
      email_confirm: true,
      user_metadata: { full_name: ownerName },
      app_metadata: { must_change_password: mustChangePassword },
    });

    if (createErr || !created?.user) {
      return NextResponse.json(
        { error: createErr?.message ?? "Failed to create owner user" },
        { status: 400 },
      );
    }

    const userId = created.user.id;
    const { data: profile } = await db
      .from("profiles")
      .select("account_id")
      .eq("user_id", userId)
      .maybeSingle();

    if (!profile?.account_id) {
      return NextResponse.json(
        { error: "User created but workspace bootstrap did not complete" },
        { status: 500 },
      );
    }

    const { data: workspace, error: updErr } = await db
      .from("accounts")
      .update({
        name: workspaceName,
        default_currency: defaultCurrency,
        plan_type: planType,
        trial_started_at: planType === "trial" ? now.toISOString() : null,
        trial_ends_at: trialEndsAt,
        max_seats:
          typeof body.maxSeats === "number" && body.maxSeats > 0
            ? Math.floor(body.maxSeats)
            : null,
        notes: body.notes?.trim() || null,
      })
      .eq("id", profile.account_id)
      .select()
      .single();

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 500 });
    }

    return NextResponse.json(
      {
        workspace,
        user: {
          id: userId,
          email: ownerEmail,
          full_name: ownerName,
          account_role: "owner",
          must_change_password: mustChangePassword,
        },
        temporaryPassword: password,
      },
      { status: 201 },
    );
  } catch (err) {
    return toAdminErrorResponse(err);
  }
}
