import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { breachClock, describeMinutes, NDPC_DEADLINE_HOURS, type BreachClock } from "@shared/breach";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertTriangle, CheckCircle2, Copy, FileText, Timer } from "lucide-react";
import { format } from "date-fns";

/** Value for an <input type="datetime-local"> in the browser's own time zone. */
export function toLocalInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Re-renders every minute so the countdown stays current. */
function useNow(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function clockLabel(clock: BreachClock): string {
  switch (clock.state) {
    case "running":
      return `${describeMinutes(clock.minutesLeft)} left to tell the NDPC`;
    case "overdue":
      return `NDPC deadline passed ${describeMinutes(clock.minutesLeft)} ago`;
    case "reported":
      return "NDPC told in time";
    case "reported_late":
      return "NDPC told after 72 hours";
    case "not_required":
      return "NDPC notice not required (reason recorded)";
  }
}

export function clockTone(clock: BreachClock): string {
  if (clock.state === "overdue" || clock.state === "reported_late") return "bg-red-500/10 text-red-600 border-red-200";
  if (clock.state === "running") {
    return clock.minutesLeft < 24 * 60 ? "bg-red-500/10 text-red-600 border-red-200" : "bg-orange-500/10 text-orange-600 border-orange-200";
  }
  return "bg-green-500/10 text-green-600 border-green-200";
}

/** Small badge for incident lists. Recomputes from the record so it never goes stale. */
export function BreachClockBadge({ incident }: { incident: any }) {
  const now = useNow();
  const clock = breachClock(incident, now);
  if (!clock) return null;
  return (
    <Badge variant="outline" className={`text-[10px] ${clockTone(clock)}`} data-testid={`badge-breach-clock-${incident.id}`}>
      <Timer className="w-3 h-3 mr-1" />
      {clockLabel(clock)}
    </Badge>
  );
}

interface Notices {
  ndpc: { title: string; subject: string; body: string };
  people: { title: string; subject: string; body: string };
}

/** The 72-hour panel on an incident: countdown, decisions, dates and draft notices. */
export function BreachClockCard({ incident }: { incident: any }) {
  const { hasRole, user } = useAuth();
  const { toast } = useToast();
  const now = useNow();
  const canEdit = hasRole("admin", "dpo") && !user?.isDemo;
  const [ndpcReason, setNdpcReason] = useState(incident.ndpcDecisionReason ?? "");
  const [ndpcAt, setNdpcAt] = useState(incident.ndpcNotifiedAt ? toLocalInput(new Date(incident.ndpcNotifiedAt)) : toLocalInput(new Date()));
  const [peopleReason, setPeopleReason] = useState(incident.peopleDecisionReason ?? "");
  const [peopleAt, setPeopleAt] = useState(incident.peopleNotifiedAt ? toLocalInput(new Date(incident.peopleNotifiedAt)) : toLocalInput(new Date()));
  const [showNotice, setShowNotice] = useState<"ndpc" | "people" | null>(null);

  const { data: notices } = useQuery<Notices>({
    queryKey: ["/api/incidents", incident.id, "notices"],
    enabled: showNotice !== null && hasRole("admin", "dpo"),
  });

  const update = useMutation({
    mutationFn: async (data: Record<string, unknown>) => (await apiRequest("PUT", `/api/incidents/${incident.id}`, data)).json(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/incidents"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"] });
      toast({ title: "Breach record updated" });
    },
    onError: (err: Error) => toast({ title: "Could not save", description: err.message, variant: "destructive" }),
  });

  const clock = breachClock(incident, now);

  if (!clock) {
    if (!canEdit) return null;
    return (
      <Card>
        <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3 text-sm">
          <p className="text-muted-foreground">
            Could pupils', parents' or staff's personal data have been lost, seen or changed? If so, the NDPA gives the school{" "}
            {NDPC_DEADLINE_HOURS} hours to tell the NDPC.
          </p>
          <Button size="sm" variant="outline" onClick={() => update.mutate({ personalDataBreach: true })} data-testid="button-mark-breach">
            <Timer className="w-4 h-4 mr-2" /> Mark as a personal data breach
          </Button>
        </CardContent>
      </Card>
    );
  }

  const notice = showNotice && notices ? notices[showNotice] : null;

  return (
    <Card data-testid="card-breach-clock">
      <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <Timer className="w-4 h-4" /> 72-hour breach clock
        </CardTitle>
        <Badge variant="outline" className={clockTone(clock)} data-testid="text-breach-clock-state">
          {clockLabel(clock)}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <p className="text-muted-foreground">
          The school became aware on <strong>{format(new Date(clock.awareAt), "d MMM yyyy, HH:mm")}</strong>. If the breach is likely to
          put people at risk, the NDPC must be told by <strong>{format(new Date(clock.deadline), "d MMM yyyy, HH:mm")}</strong>, and the
          people affected must be told straight away if the risk to them is high (NDPA s.40).
        </p>

        {/* Step 1: the NDPC */}
        <div className="rounded-md border p-3 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="font-medium">1. The NDPC</p>
            {incident.ndpcNotifiedAt && (
              <span className="text-xs text-green-600 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Told on {format(new Date(incident.ndpcNotifiedAt), "d MMM yyyy, HH:mm")}
              </span>
            )}
          </div>
          {canEdit && !incident.ndpcNotifiedAt && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label className="text-xs">We sent the notice to the NDPC on</Label>
                <Input type="datetime-local" value={ndpcAt} onChange={(e) => setNdpcAt(e.target.value)} className="h-8 text-xs" />
                <Button size="sm" onClick={() => update.mutate({ ndpcNotifiedAt: fromLocalInput(ndpcAt) })} data-testid="button-ndpc-told">
                  Record as sent
                </Button>
              </div>
              <div className="space-y-2">
                <Label className="text-xs">Or: not required, because…</Label>
                <Textarea
                  rows={2}
                  className="text-xs"
                  placeholder="e.g. the lost laptop was encrypted, so no one can read the records"
                  value={ndpcReason}
                  onChange={(e) => setNdpcReason(e.target.value)}
                />
                <Button
                  size="sm"
                  variant="outline"
                  disabled={ndpcReason.trim().length < 10}
                  onClick={() => update.mutate({ ndpcDecision: "not_required", ndpcDecisionReason: ndpcReason })}
                >
                  Record decision
                </Button>
              </div>
            </div>
          )}
          {incident.ndpcDecision === "not_required" && !incident.ndpcNotifiedAt && (
            <p className="text-xs text-muted-foreground">Recorded reason: {incident.ndpcDecisionReason}</p>
          )}
          {hasRole("admin", "dpo") && (
            <Button size="sm" variant="ghost" onClick={() => setShowNotice("ndpc")} data-testid="button-ndpc-draft">
              <FileText className="w-4 h-4 mr-2" /> Draft notice to the NDPC
            </Button>
          )}
        </div>

        {/* Step 2: the people affected */}
        <div className="rounded-md border p-3 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="font-medium">2. The people affected (parents, pupils, staff)</p>
            {incident.peopleNotifiedAt && (
              <span className="text-xs text-green-600 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Told on {format(new Date(incident.peopleNotifiedAt), "d MMM yyyy, HH:mm")}
              </span>
            )}
          </div>
          {canEdit && !incident.peopleNotifiedAt && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label className="text-xs">We told them on</Label>
                <Input type="datetime-local" value={peopleAt} onChange={(e) => setPeopleAt(e.target.value)} className="h-8 text-xs" />
                <Button size="sm" onClick={() => update.mutate({ peopleNotifiedAt: fromLocalInput(peopleAt) })}>
                  Record as told
                </Button>
              </div>
              <div className="space-y-2">
                <Label className="text-xs">Or: not required, because…</Label>
                <Textarea rows={2} className="text-xs" value={peopleReason} onChange={(e) => setPeopleReason(e.target.value)} />
                <Button
                  size="sm"
                  variant="outline"
                  disabled={peopleReason.trim().length < 10}
                  onClick={() => update.mutate({ peopleDecision: "not_required", peopleDecisionReason: peopleReason })}
                >
                  Record decision
                </Button>
              </div>
            </div>
          )}
          {incident.peopleDecision === "not_required" && !incident.peopleNotifiedAt && (
            <p className="text-xs text-muted-foreground">Recorded reason: {incident.peopleDecisionReason}</p>
          )}
          {hasRole("admin", "dpo") && (
            <Button size="sm" variant="ghost" onClick={() => setShowNotice("people")} data-testid="button-people-draft">
              <FileText className="w-4 h-4 mr-2" /> Draft letter to parents and staff
            </Button>
          )}
        </div>

        {clock.state === "overdue" && (
          <p className="flex items-start gap-2 text-xs text-red-600">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            The 72 hours have passed. If the NDPC must be told, send the notice now and explain the delay in it.
          </p>
        )}
        {canEdit && (
          <button
            type="button"
            className="text-xs text-muted-foreground underline"
            onClick={() => update.mutate({ personalDataBreach: false })}
          >
            Not a personal data breach after all
          </button>
        )}
      </CardContent>

      <Dialog open={showNotice !== null} onOpenChange={(open) => !open && setShowNotice(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{notice?.title ?? "Draft"}</DialogTitle>
          </DialogHeader>
          {!notice ? (
            <p className="text-sm text-muted-foreground">Preparing the draft…</p>
          ) : (
            <div className="space-y-3 text-sm">
              <p className="text-xs text-muted-foreground">
                A draft for the Data Protection Officer to check. Fill in every part in [brackets] and remove anything that is not true.
                {showNotice === "ndpc"
                  ? " Send it through the NDPC's official breach reporting channel. HavonaShield does not send it for you."
                  : " Send it the way your school normally reaches parents and staff. Do not post it in a group chat that includes other people."}
              </p>
              <div>
                <Label className="text-xs">Subject</Label>
                <Input readOnly value={notice.subject} className="h-8 text-xs" />
              </div>
              <Textarea readOnly value={notice.body} rows={16} className="font-mono text-xs" data-testid="text-notice-body" />
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(`${notice.subject}\n\n${notice.body}`);
                    toast({ title: "Draft copied" });
                  } catch {
                    toast({ title: "Could not copy. Select the text and copy it." });
                  }
                }}
              >
                <Copy className="w-4 h-4 mr-2" /> Copy draft
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
