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

export async function PATCH(
  request: Request,
  context: { params: Promise<{ userId: string }> },
) {
  try {
    await requirePlatformAdmin();
    const { userId } = await context.params;
    const body = (await request.json().catch(() => ({}))) as {
      resetPassword?: boolean;
      newPassword?: string;
      mustChangePassword?: boolean;
      role?: string;
      fullName?: string;
    };

    const db = supabaseAdmin();
    let temporaryPassword: string | undefined;

    if (body.resetPassword || body.newPassword) {
      const nextPassword = body.newPassword?.trim() || generateTempPassword();
      if (nextPassword.length < 8) {
        return NextResponse.json(
          { error: "Password must be at least 8 characters" },
          { status: 400 },
        );
      }
      const { error: pwErr } = await db.auth.admin.updateUserById(userId, {
        password: nextPassword,
      });
      if (pwErr) {
        return NextResponse.json({ error: pwErr.message }, { status: 400 });
      }
      temporaryPassword = nextPassword;
    }

    const profilePatch: Record<string, unknown> = {};
    if (typeof body.mustChangePassword === "boolean") {
      profilePatch.must_change_password = body.mustChangePassword;
    } else if (temporaryPassword) {
      profilePatch.must_change_password = true;
    }
    if (isAccountRole(body.role) && body.role !== "owner") {
      profilePatch.account_role = body.role;
    }
    if (typeof body.fullName === "string") {
      profilePatch.full_name = body.fullName.trim();
    }

    if (Object.keys(profilePatch).length > 0) {
      const { error: profErr } = await db
        .from("profiles")
        .update(profilePatch)
        .eq("user_id", userId);
      if (profErr) {
        return NextResponse.json({ error: profErr.message }, { status: 500 });
      }
    }

    return NextResponse.json({
      ok: true,
      ...(temporaryPassword ? { temporaryPassword } : {}),
    });
  } catch (err) {
    return toAdminErrorResponse(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ userId: string }> },
) {
  try {
    const admin = await requirePlatformAdmin();
    const { userId } = await context.params;

    if (userId === admin.userId) {
      return NextResponse.json(
        { error: "You cannot delete your own platform admin user" },
        { status: 400 },
      );
    }

    const db = supabaseAdmin();
    const { data: profile } = await db
      .from("profiles")
      .select("account_role")
      .eq("user_id", userId)
      .maybeSingle();

    if (profile?.account_role === "owner") {
      return NextResponse.json(
        { error: "Cannot delete a workspace owner directly; delete the workspace instead" },
        { status: 409 },
      );
    }

    const { error } = await db.auth.admin.deleteUser(userId);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return toAdminErrorResponse(err);
  }
}
