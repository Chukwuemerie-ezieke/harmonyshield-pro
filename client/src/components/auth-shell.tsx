import type { ReactNode } from "react";
import { Shield } from "lucide-react";
import { BRAND } from "@/lib/brand";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

/** The dark full-screen layout shared by the sign-in, forgot-password and reset-password screens. */
export function AuthShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[hsl(217,45%,12%)] via-[hsl(217,45%,18%)] to-[hsl(217,50%,8%)] p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <a href={BRAND.siteUrl} className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-primary/20 mb-4">
            <Shield className="w-8 h-8 text-primary" />
          </a>
          <h1 className="text-2xl font-semibold text-white tracking-tight">{BRAND.name}</h1>
        </div>
        <Card className="border-white/10 bg-white/5 backdrop-blur-sm">
          <CardHeader className="pb-4">
            <h2 className="text-lg font-medium text-white text-center">{title}</h2>
          </CardHeader>
          <CardContent>{children}</CardContent>
        </Card>
        <p className="text-center text-xs text-gray-500 mt-6">
          {BRAND.name} by {BRAND.company}
        </p>
      </div>
    </div>
  );
}

export const authInputClass = "bg-white/10 border-white/20 text-white placeholder:text-gray-500";
