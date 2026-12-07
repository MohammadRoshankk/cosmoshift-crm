import { NextResponse } from "next/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { UnauthorizedError } from "@/lib/auth/account";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let _adminClient: any = null;

export function supabaseAdmin() {
  if (!_adminClient) {
    _adminClient = createAdminClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
    );
  }
  return _adminClient;
}

export class PlatformAdminForbiddenError extends Error {
  readonly status = 403 as const;
  constructor(message = "CosmoShift platform admin access is required") {
    super(message);
    this.name = "PlatformAdminForbiddenError";
  }
}

export function isPublicSignupEnabled(): boolean {
  return process.env.ENABLE_PUBLIC_SIGNUP === "true";
}

export async function isPlatformAdmin(userId: string): Promise<boolean> {
  if (!userId) return false;
  const { data, error } = await supabaseAdmin()
    .from("platform_admins")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    console.error("[platform-admin] lookup failed:", error.message);
    return false;
  }
  return Boolean(data?.user_id);
}

export async function requirePlatformAdmin(): Promise<{
  userId: string;
  email: string | null;
}> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) {
    throw new UnauthorizedError();
  }
  const ok = await isPlatformAdmin(user.id);
  if (!ok) {
    throw new PlatformAdminForbiddenError();
  }
  return { userId: user.id, email: user.email ?? null };
}

export function toAdminErrorResponse(err: unknown): NextResponse {
  if (err instanceof UnauthorizedError) {
    return NextResponse.json({ error: err.message }, { status: 401 });
  }
  if (err instanceof PlatformAdminForbiddenError) {
    return NextResponse.json({ error: err.message }, { status: 403 });
  }
  console.error("[admin] unhandled error:", err);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}
