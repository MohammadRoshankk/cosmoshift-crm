import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import {
  requirePlatformAdmin,
  supabaseAdmin,
  toAdminErrorResponse,
} from "@/lib/auth/platform-admin";
import { isAccountRole } from "@/lib/auth/roles";

function generateTempPassword(): string {
  return `CS-${randomBytes(9).toString("base64url")}!9`;
}

export async function GET() {
  try {
    await requirePlatformAdmin();
    const db = supabaseAdmin();

    const [{ data: profiles, error }, { data: admins }] = await Promise.all([
      db
        .from("profiles")
        .select(
          "id, user_id, full_name, email, account_id, account_role, must_change_password, created_at, accounts(id, name, status)",
        )
        .order("created_at", { ascending: false }),
      db.from("platform_admins").select("user_id"),
    ]);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const adminSet = new Set(
      (admins ?? []).map((a: { user_id: string }) => a.user_id),
    );

    const users = (profiles ?? []).map((p: Record<string, unknown>) => ({
      ...p,
      is_platform_admin: adminSet.has(p.user_id as string),
    }));

    return NextResponse.json({ users });
  } catch (err) {
    return toAdminErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    await requirePlatformAdmin();
    const body = (await request.json().catch(() => ({}))) as {
      accountId?: string;
      email?: string;
      fullName?: string;
      role?: string;
      password?: string;
      mustChangePassword?: boolean;
    };

    const accountId = body.accountId?.trim();
    const email = body.email?.trim().toLowerCase();
    const fullName = body.fullName?.trim() || "";
    const role = isAccountRole(body.role) && body.role !== "owner" ? body.role : "agent";
    const password = body.password?.trim() || generateTempPassword();
    const mustChangePassword = body.mustChangePassword ?? true;

    if (!accountId) {
      return NextResponse.json({ error: "Workspace is required" }, { status: 400 });
    }
    if (!email || !email.includes("@")) {
      return NextResponse.json({ error: "Valid email is required" }, { status: 400 });
    }
    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters" },
        { status: 400 },
      );
    }

    const db = supabaseAdmin();
    const { data: account } = await db
      .from("accounts")
      .select("id, max_seats")
      .eq("id", accountId)
      .maybeSingle();

    if (!account) {
      return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
    }

    if (account.max_seats) {
      const { count } = await db
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("account_id", accountId);
      if ((count ?? 0) >= account.max_seats) {
        return NextResponse.json(
          { error: `Workspace seat limit (${account.max_seats}) reached` },
          { status: 409 },
        );
      }
    }

    const { data: created, error: createErr } = await db.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
      app_metadata: {
        provisioned_account_id: accountId,
        provisioned_account_role: role,
        must_change_password: mustChangePassword,
      },
    });

    if (createErr || !created?.user) {
      return NextResponse.json(
        { error: createErr?.message ?? "Failed to provision user" },
        { status: 400 },
      );
    }

    return NextResponse.json(
      {
        user: {
          user_id: created.user.id,
          email,
          full_name: fullName,
          account_id: accountId,
          account_role: role,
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
