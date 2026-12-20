import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { AuthShell, authInputClass } from "@/components/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CheckCircle2, Loader2 } from "lucide-react";

/** Reads ?token=… from the hash route (#/reset-password?token=…) and then removes it from the address bar. */
function takeTokenFromUrl(): string {
  const hash = window.location.hash;
  const q = hash.indexOf("?");
  const token = q >= 0 ? new URLSearchParams(hash.slice(q + 1)).get("token") ?? "" : "";
  if (token) window.history.replaceState(null, "", `${window.location.pathname}#/reset-password`);
  return token;
}

export default function ResetPassword() {
  const [token] = useState(takeTokenFromUrl);
  const [newPassword, setNew] = useState("");
  const [confirm, setConfirm] = useState("");
  const [mismatch, setMismatch] = useState(false);

  const mutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/auth/reset-password", { token, newPassword });
      return (await res.json()) as { message: string };
    },
    onError: () => undefined,
  });

  if (!token) {
    return (
      <AuthShell title="Reset link missing">
        <p className="text-sm text-gray-300 mb-4">This page needs the link from your reset email. Ask for a new link if it has expired.</p>
        <a className="text-sm text-primary hover:underline" href="#/forgot-password">Ask for a new reset link</a>
      </AuthShell>
    );
  }

  if (mutation.isSuccess) {
    return (
      <AuthShell title="Password changed">
        <div className="text-center space-y-3" role="status">
          <CheckCircle2 className="w-8 h-8 text-primary mx-auto" />
          <p className="text-sm text-gray-200">{mutation.data.message}</p>
          <a className="text-sm text-primary hover:underline" href="#/">Go to sign in</a>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Choose a new password">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (newPassword !== confirm) {
            setMismatch(true);
            return;
          }
          setMismatch(false);
          mutation.mutate();
        }}
      >
        <div className="space-y-2">
          <Label htmlFor="reset-new" className="text-gray-300">New password (10+ characters)</Label>
          <Input id="reset-new" type="password" autoComplete="new-password" minLength={10} value={newPassword} onChange={(e) => setNew(e.target.value)} className={authInputClass} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="reset-confirm" className="text-gray-300">Confirm new password</Label>
          <Input id="reset-confirm" type="password" autoComplete="new-password" minLength={10} value={confirm} onChange={(e) => setConfirm(e.target.value)} className={authInputClass} required />
        </div>
        {(mismatch || mutation.isError) && (
          <p className="text-sm text-red-400 bg-red-500/10 px-3 py-2 rounded-md" role="alert">
            {mismatch ? "The two passwords don't match." : (mutation.error as Error).message}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={mutation.isPending}>
          {mutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Save new password
        </Button>
        {mutation.isError && (
          <p className="text-center text-xs">
            <a className="text-primary hover:underline" href="#/forgot-password">Ask for a new reset link</a>
          </p>
        )}
      </form>
    </AuthShell>
  );
}
