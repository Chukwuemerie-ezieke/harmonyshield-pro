import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useRoute } from "wouter";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { ChevronLeft, Copy, LifeBuoy, MessageCircle, RotateCcw } from "lucide-react";
import { format } from "date-fns";
import { PaymentCheckLog } from "@/components/payment-check-log";

interface KitSummary {
  slug: string;
  title: string;
  category: string;
  audience: string;
  summary: string;
  itemCount: number;
  doneCount: number;
  messageCount: number;
}

interface KitDetail {
  slug: string;
  title: string;
  category: string;
  audience: string;
  summary: string;
  items: { key: string; text: string; detail?: string }[];
  messages?: { key: string; title: string; text: string }[];
  hasPaymentLog?: boolean;
  done: Record<string, { doneBy: string; doneAt: string }>;
}

export default function SafetyKits() {
  const [match, params] = useRoute("/safety-kits/:slug");
  return match && params?.slug ? <KitPage slug={params.slug} /> : <KitList />;
}

function KitList() {
  const { data, isLoading } = useQuery<{ categories: Record<string, string>; playbooks: KitSummary[] }>({ queryKey: ["/api/playbooks"] });

  if (isLoading) {
    return (
      <div className="space-y-4 max-w-5xl">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-xl font-semibold" data-testid="text-safety-kits-title">Safety Kits</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Short checklists and ready-to-send messages for the risks Nigerian schools meet most often
        </p>
      </div>
      {Object.entries(data?.categories ?? {}).map(([category, label]) => {
        const kits = data?.playbooks.filter((p) => p.category === category) ?? [];
        if (kits.length === 0) return null;
        return (
          <section key={category} className="space-y-3">
            <h2 className="text-sm font-medium text-muted-foreground">{label}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {kits.map((k) => (
                <Link key={k.slug} href={`/safety-kits/${k.slug}`}>
                  <Card className="h-full cursor-pointer hover:shadow-md transition-shadow" data-testid={`card-kit-${k.slug}`}>
                    <CardContent className="p-4 space-y-2">
                      <div className="flex items-center gap-2">
                        <LifeBuoy className="w-4 h-4 text-primary" />
                        <h3 className="text-sm font-medium">{k.title}</h3>
                      </div>
                      <p className="text-xs text-muted-foreground">{k.summary}</p>
                      <Progress value={k.itemCount ? (k.doneCount / k.itemCount) * 100 : 0} className="h-1.5" />
                      <p className="text-[11px] text-muted-foreground">
                        {k.doneCount} of {k.itemCount} done
                        {k.messageCount > 0 ? ` · ${k.messageCount} messages to send` : ""}
                      </p>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function KitPage({ slug }: { slug: string }) {
  const { hasRole, user } = useAuth();
  const { toast } = useToast();
  const readOnly = !!user?.isDemo;
  const { data: kit, isLoading } = useQuery<KitDetail>({ queryKey: ["/api/playbooks", slug] });

  const tick = useMutation({
    mutationFn: async ({ key, done }: { key: string; done: boolean }) => apiRequest("PUT", `/api/playbooks/${slug}/items/${key}`, { done }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/playbooks"] });
    },
    onError: (err: Error) => toast({ title: "Could not save", description: err.message, variant: "destructive" }),
  });

  const reset = useMutation({
    mutationFn: async () => apiRequest("POST", `/api/playbooks/${slug}/reset`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/playbooks"] });
      toast({ title: "Checklist cleared", description: "Everyone can start ticking it again." });
    },
  });

  if (isLoading || !kit) {
    return (
      <div className="space-y-4 max-w-4xl">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const doneCount = kit.items.filter((i) => kit.done[i.key]).length;

  return (
    <div className="space-y-6 max-w-4xl">
      <Link href="/safety-kits">
        <Button variant="ghost" size="sm">
          <ChevronLeft className="w-4 h-4 mr-1" /> All safety kits
        </Button>
      </Link>
      <div>
        <h1 className="text-xl font-semibold" data-testid="text-kit-title">{kit.title}</h1>
        <p className="text-sm text-muted-foreground mt-0.5">{kit.summary}</p>
        <p className="text-xs text-muted-foreground mt-1">For: {kit.audience}</p>
      </div>

      <Card>
        <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-sm font-medium">
            Checklist · {doneCount} of {kit.items.length} done
          </CardTitle>
          {hasRole("admin", "dpo") && !readOnly && doneCount > 0 && (
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => {
                if (window.confirm("Clear every tick on this checklist so it can be worked through again?")) reset.mutate();
              }}
            >
              <RotateCcw className="w-3 h-3 mr-1" /> Start again
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-1">
          <Progress value={(doneCount / kit.items.length) * 100} className="h-1.5 mb-3" />
          {kit.items.map((item) => {
            const done = kit.done[item.key];
            return (
              <label key={item.key} className="flex items-start gap-3 rounded-md p-2 hover:bg-muted/50 cursor-pointer" data-testid={`kit-item-${item.key}`}>
                <Checkbox
                  className="mt-0.5"
                  checked={!!done}
                  disabled={readOnly || tick.isPending}
                  onCheckedChange={(v) => tick.mutate({ key: item.key, done: v === true })}
                />
                <span className="text-sm">
                  <span className={done ? "text-muted-foreground" : ""}>{item.text}</span>
                  {item.detail && <span className="block text-xs text-muted-foreground mt-0.5">{item.detail}</span>}
                  {done && (
                    <span className="block text-[11px] text-green-600 mt-0.5">
                      Done by {done.doneBy}, {format(new Date(done.doneAt), "d MMM yyyy")}
                    </span>
                  )}
                </span>
              </label>
            );
          })}
        </CardContent>
      </Card>

      {kit.hasPaymentLog && <PaymentCheckLog />}

      {kit.messages && kit.messages.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-medium">Messages to send</h2>
          <p className="text-xs text-muted-foreground">
            Replace every part in [brackets] with your school's details before sending. Send from the school's official number or page.
          </p>
          {kit.messages.map((m) => (
            <Card key={m.key} data-testid={`kit-message-${m.key}`}>
              <CardContent className="p-4 space-y-3">
                <p className="text-sm font-medium">{m.title}</p>
                <pre className="whitespace-pre-wrap rounded-md bg-muted/50 p-3 text-xs font-sans">{m.text}</pre>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(m.text);
                        toast({ title: "Message copied", description: "Fill in the [brackets] before you send it." });
                      } catch {
                        toast({ title: "Could not copy. Select the text and copy it." });
                      }
                    }}
                  >
                    <Copy className="w-3 h-3 mr-1" /> Copy
                  </Button>
                  {/* Opens WhatsApp on this device with the text ready; nothing is sent to HavonaShield. */}
                  <Button asChild size="sm" variant="outline" className="h-7 text-xs">
                    <a href={`https://wa.me/?text=${encodeURIComponent(m.text)}`} target="_blank" rel="noopener noreferrer">
                      <MessageCircle className="w-3 h-3 mr-1" /> Open in WhatsApp
                    </a>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </section>
      )}

      {kit.category === "safety_kit" && (
        <p className="text-xs text-muted-foreground">
          Something already gone wrong? <Link href="/incidents" className="underline">Report it as an incident</Link> so the response is recorded.
        </p>
      )}
    </div>
  );
}
