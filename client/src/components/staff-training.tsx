import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Download, Users } from "lucide-react";

interface CourseProgress {
  courseId: number;
  status: string;
  score: number | null;
  completedAt: string | null;
}

interface StaffRow {
  id: number;
  name: string;
  role: string;
  department: string | null;
  isActive: boolean;
  completed: number;
  inProgress: number;
  percent: number;
  lastCompletedAt: string | null;
  courses: CourseProgress[];
}

interface TeamTraining {
  courses: { id: number; title: string }[];
  staff: StaffRow[];
  summary: { activeStaff: number; fullyTrained: number; notStarted: number; averagePercent: number };
}

const roleLabel: Record<string, string> = { admin: "Admin", dpo: "DPO", teacher: "Teacher", staff: "Staff" };

function formatDate(iso: string | null) {
  return iso ? new Date(iso).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" }) : "—";
}

function csvCell(v: string | number) {
  const s = String(v);
  // Quote everything, and stop spreadsheet apps treating a name as a formula.
  return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
}

/** Training completion for the whole school. Shown to admins and DPOs on the Training page. */
export function StaffTrainingProgress() {
  const { data, isLoading } = useQuery<TeamTraining>({ queryKey: ["/api/training/team"] });
  const [onlyUnfinished, setOnlyUnfinished] = useState(false);

  const rows = useMemo(() => {
    const active = data?.staff.filter((s) => s.isActive) ?? [];
    const total = data?.courses.length ?? 0;
    return onlyUnfinished ? active.filter((s) => s.completed < total) : active;
  }, [data, onlyUnfinished]);

  const stillToDo = (s: StaffRow) => {
    const done = new Set(s.courses.filter((c) => c.status === "completed").map((c) => c.courseId));
    return (data?.courses ?? []).filter((c) => !done.has(c.id)).map((c) => c.title);
  };

  const downloadCsv = () => {
    if (!data) return;
    const header = ["Name", "Role", "Department", ...data.courses.map((c) => c.title), "Completed", "Last completed"];
    const lines = data.staff
      .filter((s) => s.isActive)
      .map((s) => {
        const byCourse = new Map(s.courses.map((c) => [c.courseId, c]));
        const cells = data.courses.map((c) => {
          const p = byCourse.get(c.id);
          if (p?.status === "completed") return `Passed ${p.score ?? ""}% on ${formatDate(p.completedAt)}`;
          if (p?.status === "in_progress") return "In progress";
          return "Not started";
        });
        return [s.name, roleLabel[s.role] ?? s.role, s.department ?? "", ...cells, `${s.completed}/${data.courses.length}`, formatDate(s.lastCompletedAt)];
      });
    const csv = [header, ...lines].map((r) => r.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `staff-training-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isLoading) return <Skeleton className="h-64 w-full" />;
  if (!data) return null;
  const total = data.courses.length;

  return (
    <Card data-testid="card-staff-training">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Users className="w-4 h-4" /> Staff training progress
          </CardTitle>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <Switch id="only-unfinished" checked={onlyUnfinished} onCheckedChange={setOnlyUnfinished} />
              <Label htmlFor="only-unfinished" className="text-xs">Only staff who haven't finished</Label>
            </div>
            <Button variant="outline" size="sm" className="h-7 text-xs" onClick={downloadCsv} data-testid="button-download-training-csv">
              <Download className="w-3 h-3 mr-1" /> Download CSV
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
          {[
            ["Active staff", data.summary.activeStaff],
            ["Finished every course", data.summary.fullyTrained],
            ["Not started", data.summary.notStarted],
            ["Average completion", `${data.summary.averagePercent}%`],
          ].map(([label, value]) => (
            <div key={label} className="rounded-md border p-3">
              <p className="text-lg font-semibold">{value}</p>
              <p className="text-[11px] text-muted-foreground">{label}</p>
            </div>
          ))}
        </div>

        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">
            {onlyUnfinished ? "Everyone has finished every course." : "No staff accounts yet. Add staff under Settings → Team."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Completed</TableHead>
                  <TableHead className="hidden md:table-cell">Still to do</TableHead>
                  <TableHead className="hidden sm:table-cell">Last completed</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((s) => {
                  const todo = stillToDo(s);
                  return (
                    <TableRow key={s.id} data-testid={`row-staff-training-${s.id}`}>
                      <TableCell>
                        <p className="text-sm font-medium">{s.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {roleLabel[s.role] ?? s.role}
                          {s.department ? ` · ${s.department}` : ""}
                        </p>
                      </TableCell>
                      <TableCell className="min-w-[140px]">
                        <div className="flex items-center gap-2">
                          <Progress value={s.percent} className="h-1.5 w-20" />
                          <span className="text-xs">{s.completed}/{total}</span>
                        </div>
                        {s.inProgress > 0 && <Badge variant="outline" className="mt-1 text-[10px]">{s.inProgress} in progress</Badge>}
                      </TableCell>
                      <TableCell className="hidden md:table-cell text-xs text-muted-foreground max-w-[320px]">
                        {todo.length === 0 ? <span className="text-green-600">All done</span> : todo.join(", ")}
                      </TableCell>
                      <TableCell className="hidden sm:table-cell text-xs">{formatDate(s.lastCompletedAt)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
