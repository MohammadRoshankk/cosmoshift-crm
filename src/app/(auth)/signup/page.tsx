import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Lock } from "lucide-react";
import { isPublicSignupEnabled } from "@/lib/auth/platform-admin";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { SignupClient } from "./signup-client";

export const dynamic = "force-dynamic";

export default async function SignupPage() {
  if (isPublicSignupEnabled()) {
    return <SignupClient />;
  }

  const t = await getTranslations("SignupPage");

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <Card className="w-full max-w-md border-border bg-card">
        <CardHeader className="items-center text-center">
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
            <Lock className="h-6 w-6 text-primary" />
          </div>
          <CardTitle className="text-xl text-foreground">
            {t("disabledTitle")}
          </CardTitle>
          <CardDescription className="text-muted-foreground">
            {t("disabledDesc")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/login">
            <Button className="h-10 w-full bg-primary text-primary-foreground hover:bg-primary/90">
              {t("backToLogin")}
            </Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
