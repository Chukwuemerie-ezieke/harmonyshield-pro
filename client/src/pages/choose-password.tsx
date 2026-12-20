import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { AuthShell, authInputClass } from "@/components/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";

/** Shown after sign-in when an administrator chose this user's password. */
export default function ChoosePassword() {
  const { user, passwordChosen, logout } = useAuth();
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNew] = useState("");
  const [confirm, setConfirm] = useState("");
  const [mismatch, setMismatch] = useState(false);

  const mutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/auth/change-password", { currentPassword, newPassword });
      return (await res.json()) as { token: string };
    },
    onSuccess: ({ token }) => passwordChosen(token),
    onError: () => undefined,
  });

  return (
    <AuthShell title="Choose your own password">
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
        <p className="text-sm text-gray-300">
          Welcome{user ? `, ${user.name}` : ""}. You signed in with a temporary password that someone else set. Please choose a password only you know before you continue.
        </p>
        <div className="space-y-2">
          <Label htmlFor="choose-current" className="text-gray-300">Temporary password</Label>
          <Input id="choose-current" type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrent(e.target.value)} className={authInputClass} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="choose-new" className="text-gray-300">New password (10+ characters)</Label>
          <Input id="choose-new" type="password" autoComplete="new-password" minLength={10} value={newPassword} onChange={(e) => setNew(e.target.value)} className={authInputClass} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="choose-confirm" className="text-gray-300">Confirm new password</Label>
          <Input id="choose-confirm" type="password" autoComplete="new-password" minLength={10} value={confirm} onChange={(e) => setConfirm(e.target.value)} className={authInputClass} required />
        </div>
        {(mismatch || mutation.isError) && (
          <p className="text-sm text-red-400 bg-red-500/10 px-3 py-2 rounded-md" role="alert">
            {mismatch ? "The two passwords don't match." : (mutation.error as Error).message}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={mutation.isPending}>
          {mutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Save and continue
        </Button>
        <p className="text-center text-xs">
          <button type="button" className="text-gray-400 hover:underline" onClick={logout}>Sign out</button>
        </p>
      </form>
    </AuthShell>
  );
}
