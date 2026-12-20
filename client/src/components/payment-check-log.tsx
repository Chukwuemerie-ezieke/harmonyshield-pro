import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Plus } from "lucide-react";
import { format } from "date-fns";

const CHANNELS: Record<string, string> = {
  email: "Email",
  sms: "SMS",
  whatsapp: "WhatsApp",
  phone_call: "Phone call",
  letter: "Letter or invoice",
  in_person: "In person",
};

const OUTCOMES: Record<string, { label: string; className: string }> = {
  pending: { label: "Not checked yet: do not pay", className: "bg-yellow-500/10 text-yellow-700 border-yellow-200" },
  confirmed_genuine: { label: "Confirmed genuine", className: "bg-green-500/10 text-green-600 border-green-200" },
  suspected_fraud: { label: "Suspected fraud", className: "bg-red-500/10 text-red-600 border-red-200" },
};

interface PaymentCheck {
  id: number;
  payee: string;
  request: string;
  receivedVia: string;
  amountNaira: number | null;
  calledBack: boolean;
  outcome: string;
  notes: string | null;
  checkedBy: string;
  createdAt: string;
}

const emptyForm = { payee: "", request: "", receivedVia: "whatsapp", amountNaira: "", calledBack: false, outcome: "pending", notes: "" };

/** The bursar's log of checks on payment requests and bank-detail changes. */
export function PaymentCheckLog() {
  const { user, hasRole } = useAuth();
  const { toast } = useToast();
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const readOnly = !!user?.isDemo;
  const { data: checks } = useQuery<PaymentCheck[]>({ queryKey: ["/api/payment-checks"] });

  const create = useMutation({
    mutationFn: async () =>
      apiRequest("POST", "/api/payment-checks", {
        ...form,
        amountNaira: form.amountNaira ? Number(form.amountNaira.replace(/[^\d]/g, "")) : null,
        notes: form.notes || null,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/payment-checks"] });
      setForm(emptyForm);
      setAdding(false);
      toast({ title: "Check recorded" });
    },
    onError: (err: Error) => toast({ title: "Could not save", description: err.message, variant: "destructive" }),
  });

  const update = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: Partial<PaymentCheck> }) => apiRequest("PUT", `/api/payment-checks/${id}`, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/payment-checks"] }),
    onError: (err: Error) => toast({ title: "Could not save", description: err.message, variant: "destructive" }),
  });

  return (
    <Card data-testid="card-payment-check-log">
      <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-sm font-medium">Payment check log</CardTitle>
        {!readOnly && !adding && (
          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setAdding(true)} data-testid="button-add-payment-check">
            <Plus className="w-3 h-3 mr-1" /> Record a check
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-xs text-muted-foreground">
          Record every request to pay a new account or change bank details, and how you checked it.{" "}
          {hasRole("admin", "dpo") ? "You see the whole school's log." : "You see the checks you recorded."} Never type account,
          card or phone numbers here.
        </p>

        {adding && (
          <form
            className="rounded-md border p-3 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              create.mutate();
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label className="text-xs">Who would be paid</Label>
                <Input value={form.payee} onChange={(e) => setForm({ ...form, payee: e.target.value })} placeholder="e.g. Uniform supplier" required minLength={2} />
              </div>
              <div>
                <Label className="text-xs">Request came by</Label>
                <Select value={form.receivedVia} onValueChange={(receivedVia) => setForm({ ...form, receivedVia })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(CHANNELS).map(([v, l]) => (
                      <SelectItem key={v} value={v}>{l}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label className="text-xs">What was asked</Label>
              <Input
                value={form.request}
                onChange={(e) => setForm({ ...form, request: e.target.value })}
                placeholder="e.g. Pay this term's invoice into a new account at another bank"
                required
                minLength={5}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-3 items-end">
              <div>
                <Label className="text-xs">Amount in naira (optional)</Label>
                <Input inputMode="numeric" value={form.amountNaira} onChange={(e) => setForm({ ...form, amountNaira: e.target.value })} />
              </div>
              <label className="flex items-center gap-2 text-xs pb-2">
                <Checkbox checked={form.calledBack} onCheckedChange={(v) => setForm({ ...form, calledBack: v === true })} />
                Called back on a number already on file
              </label>
              <div>
                <Label className="text-xs">Outcome</Label>
                <Select value={form.outcome} onValueChange={(outcome) => setForm({ ...form, outcome })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(OUTCOMES).map(([v, o]) => (
                      <SelectItem key={v} value={v}>{o.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label className="text-xs">Notes (optional)</Label>
              <Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="e.g. Supplier's manager said they have not changed banks" />
            </div>
            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={create.isPending}>
                {create.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Save
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setAdding(false)}>Cancel</Button>
            </div>
          </form>
        )}

        {checks?.length === 0 && !adding && <p className="text-xs text-muted-foreground">No checks recorded yet.</p>}
        {checks?.map((p) => (
          <div key={p.id} className="rounded-md border p-3 space-y-1" data-testid={`payment-check-${p.id}`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{p.payee}</span>
              {p.amountNaira ? <span className="text-xs text-muted-foreground">₦{p.amountNaira.toLocaleString("en-NG")}</span> : null}
              <Badge variant="outline" className={`text-[10px] ${OUTCOMES[p.outcome]?.className ?? ""}`}>{OUTCOMES[p.outcome]?.label ?? p.outcome}</Badge>
              <span className="text-[10px] text-muted-foreground ml-auto">{format(new Date(p.createdAt), "d MMM yyyy")}</span>
            </div>
            <p className="text-xs">{p.request}</p>
            <p className="text-[11px] text-muted-foreground">
              By {CHANNELS[p.receivedVia] ?? p.receivedVia} · {p.calledBack ? "Called back on a known number" : "Not called back"} · Checked by {p.checkedBy}
              {p.notes ? ` · ${p.notes}` : ""}
            </p>
            {!readOnly && p.outcome === "pending" && (
              <div className="flex flex-wrap gap-2 pt-1">
                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => update.mutate({ id: p.id, data: { outcome: "confirmed_genuine", calledBack: true } })}>
                  Confirmed by phone
                </Button>
                <Button size="sm" variant="outline" className="h-7 text-xs text-red-600" onClick={() => update.mutate({ id: p.id, data: { outcome: "suspected_fraud" } })}>
                  Suspected fraud
                </Button>
              </div>
            )}
            {p.outcome === "suspected_fraud" && (
              <p className="text-[11px] text-red-600">
                Do not pay. <Link href="/incidents" className="underline">Report it as an incident</Link> and warn other staff.
              </p>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
