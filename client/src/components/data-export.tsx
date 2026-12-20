import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { Database, Download, Loader2 } from "lucide-react";

/** Lets a school administrator download everything HavonaShield holds for the school. */
export function DataExportSettings() {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  const download = async () => {
    setBusy(true);
    try {
      const res = await apiRequest("GET", "/api/settings/export");
      const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "havonashield-export.json";
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
      toast({ title: "Download started", description: "Store the file safely: it contains staff names and email addresses." });
    } catch (err) {
      toast({ title: "Could not download the data", description: (err as Error).message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <Database className="w-4 h-4" /> Your school's data
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-muted-foreground">
          Download everything HavonaShield holds for your school as one file: staff accounts (without passwords), the checklist,
          incidents, training records and the activity log. Use it to answer a staff member's request for their data, or to keep a copy.
        </p>
        <Button size="sm" variant="outline" onClick={download} disabled={busy} data-testid="button-export-school-data">
          {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />} Download all school data
        </Button>
        <p className="text-xs text-muted-foreground">
          How we handle this data: <a className="underline" href="/privacy" target="_blank" rel="noopener">privacy notice</a>,{" "}
          <a className="underline" href="/dpa" target="_blank" rel="noopener">data processing agreement</a> and{" "}
          <a className="underline" href="/terms" target="_blank" rel="noopener">terms of service</a>. Activity records are kept for 12 months,
          and sign-in IP addresses for 90 days.
        </p>
      </CardContent>
    </Card>
  );
}
