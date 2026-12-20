import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Copy, Loader2, ShieldCheck, Smartphone } from "lucide-react";

/** Groups a base32 key in fours so it is easier to type into an authenticator app. */
function groupKey(secret: string): string {
  return secret.replace(/(.{4})/g, "$1 ").trim();
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Recovery codes, shown once. */
export function RecoveryCodes({ codes, onDone, dark = false }: { codes: string[]; onDone: () => void; dark?: boolean }) {
  const { toast } = useToast();
  return (
    <div className="space-y-3 text-sm" data-testid="two-step-recovery-codes">
      <p className={dark ? "text-gray-300" : ""}>
        Save these recovery codes somewhere safe, away from your phone (for example, printed and locked in your office). Each
        code works once, if you lose your phone. You will not see them again.
      </p>
      <div className={`grid grid-cols-2 gap-2 rounded-md border p-3 font-mono text-sm ${dark ? "border-white/20 text-white" : ""}`}>
        {codes.map((c) => (
          <span key={c}>{c}</span>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={async () => {
            const ok = await copyText(codes.join("\n"));
            toast({ title: ok ? "Recovery codes copied" : "Could not copy. Please write them down." });
          }}
        >
          <Copy className="w-4 h-4 mr-2" /> Copy codes
        </Button>
        <Button type="button" size="sm" onClick={onDone} data-testid="button-recovery-codes-saved">
          I have saved them
        </Button>
      </div>
    </div>
  );
}

/**
 * Set-up steps: get a key, add it to an authenticator app, confirm with a code.
 * Used in Settings and on the screen shown when the school requires two-step sign-in.
 */
export function TwoStepSetup({ onFinished, dark = false }: { onFinished: () => void; dark?: boolean }) {
  const { toast } = useToast();
  const [setup, setSetup] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [code, setCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const muted = dark ? "text-gray-300" : "text-muted-foreground";
  const inputClass = dark ? "bg-white/10 border-white/20 text-white placeholder:text-gray-500" : "";

  const start = useMutation({
    mutationFn: async () => (await (await apiRequest("POST", "/api/auth/two-step/setup")).json()) as { secret: string; otpauthUrl: string },
    onSuccess: setSetup,
    onError: (err: Error) => toast({ title: "Could not start set-up", description: err.message, variant: "destructive" }),
  });

  const enable = useMutation({
    mutationFn: async () => (await (await apiRequest("POST", "/api/auth/two-step/enable", { code })).json()) as { recoveryCodes: string[] },
    onSuccess: (data) => setRecoveryCodes(data.recoveryCodes),
    onError: (err: Error) => toast({ title: "Code not accepted", description: err.message, variant: "destructive" }),
  });

  if (recoveryCodes) return <RecoveryCodes codes={recoveryCodes} onDone={onFinished} dark={dark} />;

  if (!setup) {
    return (
      <div className="space-y-3 text-sm">
        <p className={muted}>
          You will need a free authenticator app on your phone, such as Google Authenticator, Microsoft Authenticator or Authy. After
          your password, HavonaShield will ask for the 6-digit code the app shows. Someone who steals your password still cannot get in.
        </p>
        <Button type="button" size="sm" onClick={() => start.mutate()} disabled={start.isPending} data-testid="button-two-step-start">
          {start.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Smartphone className="w-4 h-4 mr-2" />}
          Set up two-step sign-in
        </Button>
      </div>
    );
  }

  return (
    <form
      className="space-y-4 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        enable.mutate();
      }}
    >
      <ol className={`list-decimal pl-5 space-y-2 ${muted}`}>
        <li>In your authenticator app, add an account and choose <strong>Enter a setup key</strong> (sometimes "Enter key manually").</li>
        <li>
          Account name: <strong>HavonaShield</strong>. Key:
          <span className={`mt-1 block rounded-md border p-2 font-mono text-sm break-all ${dark ? "border-white/20 text-white" : "text-foreground"}`} data-testid="text-two-step-key">
            {groupKey(setup.secret)}
          </span>
          Choose <strong>Time based</strong> if the app asks.
        </li>
        <li>Type the 6-digit code the app now shows.</li>
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={async () => {
            const ok = await copyText(setup.secret);
            toast({ title: ok ? "Key copied" : "Could not copy. Please type the key." });
          }}
        >
          <Copy className="w-4 h-4 mr-2" /> Copy key
        </Button>
        {/* On a phone with the app installed, this link opens it with the key filled in. */}
        <Button asChild type="button" size="sm" variant="outline">
          <a href={setup.otpauthUrl}>Open in authenticator app</a>
        </Button>
      </div>
      <div className="max-w-xs">
        <Label htmlFor="two-step-setup-code" className={dark ? "text-gray-300" : "text-xs"}>
          6-digit code
        </Label>
        <Input
          id="two-step-setup-code"
          data-testid="input-two-step-setup-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="123456"
          className={`tracking-widest ${inputClass}`}
          required
          minLength={6}
          maxLength={7}
        />
      </div>
      <Button type="submit" size="sm" disabled={enable.isPending} data-testid="button-two-step-enable">
        {enable.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Turn on two-step sign-in
      </Button>
    </form>
  );
}

interface SchoolSettings {
  requireTwoStep?: boolean;
}

/** The two-step card in Settings, with the school-wide rule for admins. */
export function TwoStepSettings() {
  const { user, hasRole, refreshUser } = useAuth();
  const { toast } = useToast();
  const [settingUp, setSettingUp] = useState(false);
  const [turningOff, setTurningOff] = useState(false);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [newCodes, setNewCodes] = useState<string[] | null>(null);
  const isAdmin = hasRole("admin");
  const { data: school } = useQuery<SchoolSettings>({ queryKey: ["/api/settings"] });

  const disable = useMutation({
    mutationFn: async () => apiRequest("POST", "/api/auth/two-step/disable", { password, code }),
    onSuccess: async () => {
      setTurningOff(false);
      setPassword("");
      setCode("");
      await refreshUser();
      toast({ title: "Two-step sign-in turned off" });
    },
    onError: (err: Error) => toast({ title: "Could not turn it off", description: err.message, variant: "destructive" }),
  });

  const regenerate = useMutation({
    mutationFn: async () =>
      (await (await apiRequest("POST", "/api/auth/two-step/recovery-codes", { code })).json()) as { recoveryCodes: string[] },
    onSuccess: async (data) => {
      setCode("");
      setNewCodes(data.recoveryCodes);
      await refreshUser();
    },
    onError: (err: Error) => toast({ title: "Could not make new codes", description: err.message, variant: "destructive" }),
  });

  const requireRule = useMutation({
    mutationFn: async (required: boolean) => apiRequest("PUT", "/api/settings/two-step", { required }),
    onSuccess: (_res, required) => {
      queryClient.invalidateQueries({ queryKey: ["/api/settings"] });
      toast({ title: required ? "Two-step sign-in is now required for admins and DPOs" : "Two-step sign-in is no longer required" });
    },
    onError: (err: Error) => toast({ title: "Could not change the rule", description: err.message, variant: "destructive" }),
  });

  if (user?.isDemo) return null;
  const enabled = !!user?.twoStepEnabled;

  return (
    <Card data-testid="card-two-step">
      <CardHeader className="pb-3 flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <ShieldCheck className="w-4 h-4" /> Two-step sign-in
        </CardTitle>
        <Badge variant="outline" className={`text-[10px] ${enabled ? "bg-green-500/10 text-green-600 border-green-200" : ""}`}>
          {enabled ? "On" : "Off"}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {newCodes ? (
          <RecoveryCodes codes={newCodes} onDone={() => setNewCodes(null)} />
        ) : enabled ? (
          <>
            <p className="text-muted-foreground">
              Your account asks for a code from your authenticator app after your password. You have{" "}
              <strong>{user?.recoveryCodesLeft ?? 0}</strong> unused recovery codes.
            </p>
            {!turningOff ? (
              <div className="flex flex-wrap items-end gap-2">
                <div className="w-36">
                  <Label className="text-xs">Code from your app</Label>
                  <Input inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" className="h-8" />
                </div>
                <Button size="sm" variant="outline" disabled={code.trim().length < 6 || regenerate.isPending} onClick={() => regenerate.mutate()}>
                  {regenerate.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Make new recovery codes
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setTurningOff(true)}>
                  Turn off
                </Button>
              </div>
            ) : (
              <form
                className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
                onSubmit={(e) => {
                  e.preventDefault();
                  disable.mutate();
                }}
              >
                <div>
                  <Label className="text-xs">Your password</Label>
                  <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                </div>
                <div>
                  <Label className="text-xs">Code from your app</Label>
                  <Input inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} required minLength={6} />
                </div>
                <div className="flex gap-2">
                  <Button type="submit" size="sm" variant="destructive" disabled={disable.isPending}>
                    {disable.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Turn off
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setTurningOff(false)}>
                    Cancel
                  </Button>
                </div>
              </form>
            )}
          </>
        ) : settingUp ? (
          <TwoStepSetup
            onFinished={async () => {
              setSettingUp(false);
              await refreshUser();
              toast({ title: "Two-step sign-in is on" });
            }}
          />
        ) : (
          <>
            <p className="text-muted-foreground">
              Add a second check when you sign in: a code from an app on your phone. Strongly recommended for admins and Data
              Protection Officers, who can see and change the school's records.
            </p>
            <Button size="sm" onClick={() => setSettingUp(true)} data-testid="button-two-step-begin">
              <Smartphone className="w-4 h-4 mr-2" /> Set up two-step sign-in
            </Button>
          </>
        )}

        {isAdmin && (
          <div className="flex items-start justify-between gap-4 rounded-md border p-3" data-testid="row-require-two-step">
            <div>
              <p className="font-medium">Require it for admins and DPOs</p>
              <p className="text-xs text-muted-foreground">
                Every admin and Data Protection Officer must set up two-step sign-in before they can use HavonaShield. Turn it on for
                your own account first.
              </p>
            </div>
            <Switch
              checked={!!school?.requireTwoStep}
              disabled={requireRule.isPending || (!enabled && !school?.requireTwoStep)}
              onCheckedChange={(required) => requireRule.mutate(required)}
              aria-label="Require two-step sign-in for admins and DPOs"
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
