import { redirect } from "next/navigation";
import { requirePlatformAdmin } from "@/lib/auth/platform-admin";
import { AdminConsole } from "@/components/admin/admin-console";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  try {
    await requirePlatformAdmin();
  } catch {
    redirect("/dashboard");
  }

  return <AdminConsole />;
}
