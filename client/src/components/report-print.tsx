import { useEffect } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { BRAND } from "@/lib/brand";
import { Printer, X } from "lucide-react";

interface ReportSummary {
  generatedAt: string;
  generatedBy: { name: string; role: string };
  school: {
    name: string; address: string | null; state: string | null; lga: string | null; type: string;
    studentCount: number | null; ndpcRegNumber: string | null; isDemo: boolean;
  };
  compliance: {
    score: number;
    counts: { compliant: number; partial: number; nonCompliant: number; notStarted: number };
    items: { title: string; description: string | null; status: string; dueDate: string | null; updatedAt: string | null; weight: number | null }[];
  };
  incidents: {
    periodStart: string;
    open: number;
    list: {
      id: number; type: string; severity: string; status: string; affectedSystems: string | null;
      affectedCount: number | null; createdAt: string; resolvedAt: string | null;
    }[];
  };
  training: { staffCount: number; fullyTrained: number; averagePercent: number; courses: { title: string; passed: number }[] };
}

const statusLabel: Record<string, string> = {
  compliant: "Done", partial: "Partly done", non_compliant: "Not done", not_started: "Not started",
};
const roleLabel: Record<string, string> = { admin: "Administrator", dpo: "Data Protection Officer", teacher: "Teacher", staff: "Staff" };
const words = (s: string) => s.replace(/_/g, " ").replace(/^\w/, (ch) => ch.toUpperCase());
const day = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" }) : "—";

/**
 * Full-screen, print-ready school report. "Print or save as PDF" uses the browser's own
 * print dialog, so the report never leaves the user's device through a third-party service.
 */
export function ReportPrintView({ onClose }: { onClose: () => void }) {
  const { data, isLoading, error } = useQuery<ReportSummary>({ queryKey: ["/api/reports/summary"], staleTime: 0 });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.classList.add("printing-report");
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.classList.remove("printing-report");
    };
  }, [onClose]);

  // Rendered straight into <body> so printing can hide everything else on the page.
  return createPortal(
    <div className="fixed inset-0 z-50 overflow-y-auto bg-background report-print-root" role="dialog" aria-modal="true" aria-label="School report">
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b bg-background/95 px-4 py-3 print:hidden">
        <p className="text-sm text-muted-foreground">
          Choose <strong>Save as PDF</strong> as the printer to keep a PDF copy.
        </p>
        <div className="flex gap-2">
          <Button size="sm" onClick={() => window.print()} disabled={!data} data-testid="button-print-report">
            <Printer className="w-4 h-4 mr-2" /> Print or save as PDF
          </Button>
          <Button size="sm" variant="outline" onClick={onClose} data-testid="button-close-report">
            <X className="w-4 h-4 mr-1" /> Close
          </Button>
        </div>
      </div>

      <article className="report-page mx-auto max-w-[800px] bg-white px-8 py-10 text-[13px] leading-relaxed text-gray-900">
        {isLoading && <Skeleton className="h-96 w-full" />}
        {error && <p className="text-red-600">Could not build the report: {(error as Error).message}</p>}
        {data && (
          <>
            <header className="mb-6 border-b-2 border-gray-900 pb-4">
              <p className="text-xs uppercase tracking-wide text-gray-600">{BRAND.name} · Data protection and cybersecurity report</p>
              <h1 className="mt-1 text-2xl font-semibold">{data.school.name}</h1>
              <p className="text-gray-700">
                {[data.school.address, data.school.lga, data.school.state].filter(Boolean).join(", ") || "Address not recorded"}
              </p>
              <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-xs text-gray-700">
                <div><dt className="inline font-medium">NDPC registration: </dt><dd className="inline">{data.school.ndpcRegNumber || "Not recorded"}</dd></div>
                <div><dt className="inline font-medium">School type: </dt><dd className="inline">{words(data.school.type)}</dd></div>
                <div><dt className="inline font-medium">Prepared: </dt><dd className="inline">{day(data.generatedAt)}</dd></div>
                <div>
                  <dt className="inline font-medium">Prepared by: </dt>
                  <dd className="inline">{data.generatedBy.name}, {roleLabel[data.generatedBy.role] ?? data.generatedBy.role}</dd>
                </div>
              </dl>
              {data.school.isDemo && <p className="mt-2 text-xs font-semibold text-amber-700">SAMPLE REPORT FROM THE DEMO SCHOOL. NOT REAL DATA.</p>}
            </header>

            <section className="mb-6">
              <h2 className="mb-2 text-base font-semibold">1. Summary</h2>
              <table className="w-full border-collapse text-left">
                <tbody>
                  <tr className="border-b"><th className="py-1 pr-4 font-medium">Compliance score</th><td>{data.compliance.score}%</td></tr>
                  <tr className="border-b">
                    <th className="py-1 pr-4 font-medium">Checklist items</th>
                    <td>
                      {data.compliance.counts.compliant} done, {data.compliance.counts.partial} partly done, {data.compliance.counts.nonCompliant} not done,{" "}
                      {data.compliance.counts.notStarted} not started
                    </td>
                  </tr>
                  <tr className="border-b">
                    <th className="py-1 pr-4 font-medium">Security incidents (last 12 months)</th>
                    <td>{data.incidents.list.length} recorded, {data.incidents.open} still open</td>
                  </tr>
                  <tr className="border-b">
                    <th className="py-1 pr-4 font-medium">Staff training</th>
                    <td>
                      {data.training.fullyTrained} of {data.training.staffCount} active staff finished every course; average completion {data.training.averagePercent}%
                    </td>
                  </tr>
                </tbody>
              </table>
            </section>

            <section className="mb-6 break-inside-avoid-page">
              <h2 className="mb-2 text-base font-semibold">2. Compliance checklist</h2>
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b-2 border-gray-800">
                    <th className="py-1 pr-2">Item</th><th className="py-1 pr-2">Status</th><th className="py-1 pr-2">Due</th><th className="py-1">Last updated</th>
                  </tr>
                </thead>
                <tbody>
                  {data.compliance.items.map((item) => (
                    <tr key={item.title} className="border-b align-top">
                      <td className="py-1 pr-2">
                        <span className="font-medium">{item.title}</span>
                        {item.description && <span className="block text-gray-600">{item.description}</span>}
                      </td>
                      <td className="py-1 pr-2 whitespace-nowrap">{statusLabel[item.status] ?? words(item.status)}</td>
                      <td className="py-1 pr-2 whitespace-nowrap">{day(item.dueDate)}</td>
                      <td className="py-1 whitespace-nowrap">{day(item.updatedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="mb-6">
              <h2 className="mb-2 text-base font-semibold">3. Security incidents since {day(data.incidents.periodStart)}</h2>
              {data.incidents.list.length === 0 ? (
                <p>No incidents were recorded in this period.</p>
              ) : (
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b-2 border-gray-800">
                      <th className="py-1 pr-2">Reported</th><th className="py-1 pr-2">Type</th><th className="py-1 pr-2">Severity</th>
                      <th className="py-1 pr-2">Status</th><th className="py-1 pr-2">Systems affected</th><th className="py-1 pr-2">People affected</th><th className="py-1">Resolved</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.incidents.list.map((i) => (
                      <tr key={i.id} className="border-b align-top">
                        <td className="py-1 pr-2 whitespace-nowrap">{day(i.createdAt)}</td>
                        <td className="py-1 pr-2">{words(i.type)}</td>
                        <td className="py-1 pr-2">{words(i.severity)}</td>
                        <td className="py-1 pr-2">{words(i.status)}</td>
                        <td className="py-1 pr-2">{i.affectedSystems || "—"}</td>
                        <td className="py-1 pr-2">{i.affectedCount ?? 0}</td>
                        <td className="py-1 whitespace-nowrap">{day(i.resolvedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            <section className="mb-6">
              <h2 className="mb-2 text-base font-semibold">4. Staff training</h2>
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b-2 border-gray-800"><th className="py-1 pr-2">Course</th><th className="py-1">Staff who passed</th></tr>
                </thead>
                <tbody>
                  {data.training.courses.map((course) => (
                    <tr key={course.title} className="border-b">
                      <td className="py-1 pr-2">{course.title}</td>
                      <td className="py-1">{course.passed} of {data.training.staffCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <footer className="mt-8 border-t pt-3 text-[11px] text-gray-600">
              <p>
                This report is built from what {data.school.name} recorded in {BRAND.name}. It is a management summary, not a certificate of
                compliance and not a filing with the Nigeria Data Protection Commission.
              </p>
              <p className="mt-1">{BRAND.name} by {BRAND.company}</p>
            </footer>
          </>
        )}
      </article>
    </div>,
    document.body,
  );
}
