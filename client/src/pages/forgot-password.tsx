import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { AuthShell, authInputClass } from "@/components/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, MailCheck } from "lucide-react";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const mutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/auth/forgot-password", { email });
      return (await res.json()) as { message: string };
    },
    onError: () => undefined,
  });

  return (
    <AuthShell title="Reset your password">
      {mutation.isSuccess ? (
        <div className="text-center space-y-3" role="status">
          <MailCheck className="w-8 h-8 text-primary mx-auto" />
          <p className="text-sm text-gray-200">{mutation.data.message}</p>
          <p className="text-xs text-gray-400">The link works for 30 minutes. Check your spam folder if you can't see it.</p>
          <a className="text-sm text-primary hover:underline" href="#/">Back to sign in</a>
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
        >
          <p className="text-sm text-gray-300">Enter the email address you sign in with. We'll email you a link to choose a new password.</p>
          <div className="space-y-2">
            <Label htmlFor="forgot-email" className="text-gray-300">Email address</Label>
            <Input
              id="forgot-email"
              type="email"
              autoComplete="username"
              placeholder="you@school.edu.ng"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={authInputClass}
              required
            />
          </div>
          {mutation.isError && (
            <p className="text-sm text-red-400 bg-red-500/10 px-3 py-2 rounded-md" role="alert">
              {(mutation.error as Error).message}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={mutation.isPending}>
            {mutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Email me a reset link
          </Button>
          <p className="text-center text-xs">
            <a className="text-primary hover:underline" href="#/">Back to sign in</a>
          </p>
        </form>
      )}
    </AuthShell>
  );
}
