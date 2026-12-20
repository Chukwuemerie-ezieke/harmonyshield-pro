import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Camera, CheckCircle2, Loader2, Plus, Search, XCircle } from "lucide-react";

const USES: { value: string; label: string; hint: string }[] = [
  { value: "internal_display", label: "Notice boards inside school", hint: "Class photos, displays seen only on the premises" },
  { value: "school_website", label: "School website", hint: "Public pages anyone can see" },
  { value: "social_media", label: "Social media", hint: "Facebook, Instagram, X, TikTok, YouTube" },
  { value: "parent_groups", label: "Class and parent WhatsApp groups", hint: "Groups with other parents in them" },
  { value: "printed_publicity", label: "Printed publicity", hint: "Banners, flyers, prospectus, magazine" },
  { value: "souvenirs", label: "Souvenirs", hint: "Graduation and event souvenirs, calendars" },
  { value: "press", label: "Newspapers, radio and TV", hint: "Shared with journalists" },
];
const useLabel = (u: string) => USES.find((x) => x.value === u)?.label ?? u;

const METHODS: Record<string, string> = {
  paper_form: "Signed paper form",
  email: "Email",
  in_person: "In person (noted by staff)",
  school_portal: "School portal",
  other: "Other",
};

interface ConsentRow {
  id: number;
  pupil: string;
  className: string | null;
  guardianName: string | null;
  uses: string[];
  allowedUses: string[];
  method: string;
  evidence: string | null;
  consentDate: string;
  validUntil: string;
  withdrawnAt: string | null;
  withdrawnNote: string | null;
  notes: string | null;
  recordedBy: string;
  status: "active" | "withdrawn" | "expired";
}

interface ConsentList {
  today: string;
  consents: ConsentRow[];
  summary: { total: number; active: number; withdrawn: number; expired: number };
}

/** End of the Nigerian school session (31 July) that contains the given date. */
function sessionEnd(today = new Date()): string {
  const year = today.getMonth() >= 7 ? today.getFullYear() + 1 : today.getFullYear();
  return `${year}-07-31`;
}

const emptyForm = () => ({
  pupil: "",
  className: "",
  guardianName: "",
  uses: [] as string[],
  method: "paper_form",
  evidence: "",
  consentDate: new Date().toISOString().slice(0, 10),
  validUntil: sessionEnd(),
  notes: "",
});

const statusBadge: Record<ConsentRow["status"], { label: string; className: string }> = {
  active: { label: "Active", className: "bg-green-500/10 text-green-600 border-green-200" },
  withdrawn: { label: "Withdrawn", className: "bg-red-500/10 text-red-600 border-red-200" },
  expired: { label: "Expired", className: "bg-gray-500/10 text-gray-600 border-gray-200" },
};

export default function Consents() {
  const { hasRole, user } = useAuth();
  const { toast } = useToast();
  const canEdit = hasRole("admin", "dpo") && !user?.isDemo;
  const [search, setSearch] = useState("");
  const [checkUse, setCheckUse] = useState("social_media");
  const [editing, setEditing] = useState<ConsentRow | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);

  const { data, isLoading } = useQuery<ConsentList>({ queryKey: ["/api/consents"] });

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        ...form,
        className: form.className || null,
        guardianName: form.guardianName || null,
        evidence: form.evidence || null,
        notes: form.notes || null,
      };
      const res = editing
        ? await apiRequest("PUT", `/api/consents/${editing.id}`, payload)
        : await apiRequest("POST", "/api/consents", payload);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/consents"] });
      setOpen(false);
      toast({ title: editing ? "Consent record updated" : "Consent recorded" });
    },
    onError: (err: Error) => toast({ title: "Could not save", description: err.message, variant: "destructive" }),
  });

  const withdraw = useMutation({
    mutationFn: async ({ id, note }: { id: number; note: string | null }) => apiRequest("POST", `/api/consents/${id}/withdraw`, { note }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/consents"] });
      toast({ title: "Consent withdrawn", description: "Remove this pupil's photos from any place they were used." });
    },
    onError: (err: Error) => toast({ title: "Could not withdraw", description: err.message, variant: "destructive" }),
  });

  const remove = useMutation({
    mutationFn: async (id: number) => apiRequest("DELETE", `/api/consents/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/consents"] });
      toast({ title: "Record deleted" });
    },
    onError: (err: Error) => toast({ title: "Could not delete", description: err.message, variant: "destructive" }),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.consents ?? []).filter(
      (r) => !q || r.pupil.toLowerCase().includes(q) || (r.className ?? "").toLowerCase().includes(q) || (r.guardianName ?? "").toLowerCase().includes(q),
    );
  }, [data, search]);

  const openNew = () => {
    setEditing(null);
    setForm(emptyForm());
    setOpen(true);
  };
  const openEdit = (r: ConsentRow) => {
    setEditing(r);
    setForm({
      pupil: r.pupil,
      className: r.className ?? "",
      guardianName: r.guardianName ?? "",
      uses: r.uses,
      method: r.method,
      evidence: r.evidence ?? "",
      consentDate: r.consentDate,
      validUntil: r.validUntil,
      notes: r.notes ?? "",
    });
    setOpen(true);
  };

  if (isLoading) {
    return (
      <div className="space-y-4 max-w-5xl">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  const notCovered = filtered.filter((r) => !r.allowedUses.includes(checkUse)).length;

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold" data-testid="text-consents-title">Photo and media consent</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Check before you post: which pupils' photos may be used, and where</p>
        </div>
        {canEdit && (
          <Button size="sm" onClick={openNew} data-testid="button-add-consent">
            <Plus className="w-4 h-4 mr-2" /> Record consent
          </Button>
        )}
      </div>

      <p className="rounded-md border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-muted-foreground">
        Pupils under 18 are children under the NDPA, so a parent or guardian must agree before the school uses their photo for
        publicity (NDPA ss.26 and 31). Agreement must be given for each use, can be withdrawn at any time, and the school must be able
        to prove it. In 2026 a Nigerian court awarded damages against a school that used a student's photo without valid consent. Record
        only what you need here; the photos themselves are never stored in HavonaShield.
      </p>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          ["Records", data?.summary.total ?? 0],
          ["Active", data?.summary.active ?? 0],
          ["Withdrawn", data?.summary.withdrawn ?? 0],
          ["Expired", data?.summary.expired ?? 0],
        ].map(([label, n]) => (
          <Card key={label as string}>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="text-xl font-semibold">{n}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="h-8 pl-8 text-sm"
            placeholder="Search pupil, class or parent"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            data-testid="input-consent-search"
          />
        </div>
        <span className="text-xs text-muted-foreground">Check use:</span>
        <Select value={checkUse} onValueChange={setCheckUse}>
          <SelectTrigger className="w-60 h-8 text-xs" data-testid="select-check-use">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {USES.map((u) => (
              <SelectItem key={u.value} value={u.value}>{u.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="text-xs text-muted-foreground ml-auto">
          {notCovered} of {filtered.length} shown may <strong>not</strong> be used for {useLabel(checkUse).toLowerCase()}
        </span>
      </div>

      <div className="space-y-2">
        {filtered.length === 0 && (
          <Card>
            <CardContent className="p-8 text-center text-muted-foreground">
              <Camera className="w-8 h-8 mx-auto mb-2 opacity-40" />
              <p className="text-sm">
                {data?.consents.length ? "No records match your search." : "No consent records yet. Pupils without a record must not appear in publicity."}
              </p>
            </CardContent>
          </Card>
        )}
        {filtered.map((r) => {
          const ok = r.allowedUses.includes(checkUse);
          return (
            <Card key={r.id} data-testid={`card-consent-${r.id}`}>
              <CardContent className="p-4 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  {ok ? (
                    <CheckCircle2 className="w-4 h-4 text-green-600" aria-label="Allowed for the selected use" />
                  ) : (
                    <XCircle className="w-4 h-4 text-red-600" aria-label="Not allowed for the selected use" />
                  )}
                  <span className="text-sm font-medium">{r.pupil}</span>
                  {r.className && <span className="text-xs text-muted-foreground">{r.className}</span>}
                  <Badge variant="outline" className={`text-[10px] ${statusBadge[r.status].className}`}>{statusBadge[r.status].label}</Badge>
                  <span className="text-[10px] text-muted-foreground ml-auto">
                    {r.status === "withdrawn" ? `Withdrawn ${r.withdrawnAt?.slice(0, 10)}` : `Valid until ${r.validUntil}`}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {r.uses.length === 0 && <span className="text-xs text-muted-foreground">No uses agreed</span>}
                  {r.uses.map((u) => (
                    <Badge key={u} variant="outline" className={`text-[10px] ${r.status === "active" ? "" : "line-through opacity-60"}`}>
                      {useLabel(u)}
                    </Badge>
                  ))}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {r.guardianName ? `Agreed by ${r.guardianName} · ` : ""}
                  {METHODS[r.method] ?? r.method} on {r.consentDate}
                  {r.evidence ? ` · Kept: ${r.evidence}` : ""}
                  {r.withdrawnNote ? ` · ${r.withdrawnNote}` : ""}
                </p>
                {canEdit && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => openEdit(r)}>Edit</Button>
                    {r.status !== "withdrawn" && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={() => {
                          const note = window.prompt("Consent withdrawn. Note (optional), e.g. how the parent told the school:");
                          if (note !== null) withdraw.mutate({ id: r.id, note: note.trim() || null });
                        }}
                      >
                        Record withdrawal
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs text-red-600"
                      onClick={() => {
                        if (window.confirm(`Delete this record for ${r.pupil} permanently? Use this for erasure requests or mistakes.`)) remove.mutate(r.id);
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit consent record" : "Record photo and media consent"}</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate();
            }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Pupil (name or admission number)</Label>
                <Input value={form.pupil} onChange={(e) => setForm({ ...form, pupil: e.target.value })} required minLength={2} data-testid="input-consent-pupil" />
              </div>
              <div>
                <Label className="text-xs">Class</Label>
                <Input value={form.className} onChange={(e) => setForm({ ...form, className: e.target.value })} placeholder="e.g. JSS 2B" />
              </div>
            </div>
            <div>
              <Label className="text-xs">Parent or guardian who agreed</Label>
              <Input value={form.guardianName} onChange={(e) => setForm({ ...form, guardianName: e.target.value })} />
            </div>
            <fieldset className="space-y-2">
              <legend className="text-xs font-medium">Uses they agreed to (leave unticked anything they did not agree to)</legend>
              {USES.map((u) => (
                <label key={u.value} className="flex items-start gap-2 text-xs">
                  <Checkbox
                    checked={form.uses.includes(u.value)}
                    onCheckedChange={(v) =>
                      setForm({ ...form, uses: v === true ? [...form.uses, u.value] : form.uses.filter((x) => x !== u.value) })
                    }
                    data-testid={`checkbox-use-${u.value}`}
                  />
                  <span>
                    <strong>{u.label}</strong> <span className="text-muted-foreground">{u.hint}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <Label className="text-xs">How they agreed</Label>
                <Select value={form.method} onValueChange={(method) => setForm({ ...form, method })}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(METHODS).map(([value, label]) => (
                      <SelectItem key={value} value={value}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Date agreed</Label>
                <Input type="date" value={form.consentDate} onChange={(e) => setForm({ ...form, consentDate: e.target.value })} required />
              </div>
              <div>
                <Label className="text-xs">Valid until</Label>
                <Input type="date" value={form.validUntil} onChange={(e) => setForm({ ...form, validUntil: e.target.value })} required />
              </div>
            </div>
            <div>
              <Label className="text-xs">Where the signed form or message is kept</Label>
              <Input value={form.evidence} onChange={(e) => setForm({ ...form, evidence: e.target.value })} placeholder="e.g. Admissions file, cabinet 2" />
            </div>
            <div>
              <Label className="text-xs">Notes (optional)</Label>
              <Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="e.g. no close-up photos" />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={save.isPending} data-testid="button-save-consent">
                {save.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
