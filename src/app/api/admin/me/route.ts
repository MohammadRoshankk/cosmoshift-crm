import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isPlatformAdmin } from "@/lib/auth/platform-admin";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ isPlatformAdmin: false });
  }

  const ok = await isPlatformAdmin(user.id);
  return NextResponse.json({ isPlatformAdmin: ok });
}
