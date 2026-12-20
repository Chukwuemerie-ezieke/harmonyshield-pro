import { useAuth } from "@/lib/auth";
import { AuthShell } from "@/components/auth-shell";
import { TwoStepSetup } from "@/components/two-step";

/** Shown after sign-in when the school requires two-step sign-in for this user's role. */
export default function SetUpTwoStep() {
  const { refreshUser, logout } = useAuth();
  return (
    <AuthShell title="Set up two-step sign-in">
      <div className="space-y-4">
        <p className="text-sm text-gray-300">
          Your school requires admins and Data Protection Officers to sign in with a code from their phone as well as a password. It
          takes about two minutes.
        </p>
        <TwoStepSetup dark onFinished={() => void refreshUser()} />
        <button type="button" className="w-full text-center text-xs text-gray-400 hover:text-gray-300" onClick={logout}>
          Sign out
        </button>
      </div>
    </AuthShell>
  );
}
