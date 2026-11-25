import React from "react";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth/session";
import { LoginForm } from "@/components/auth/login-form";
import { AppFooter } from "@/components/ui/footer";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const session = await getCurrentSession();
  if (session) {
    redirect(session.role === "director" ? "/resumo" : "/orcamento");
  }

  return (
    <div className="min-h-screen flex flex-col justify-between">
      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <LoginForm />
      </main>
      <AppFooter />
    </div>
  );
}
