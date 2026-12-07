"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, Copy, Loader2, Plus, Trash2, Webhook } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

interface Endpoint {
  id: string;
  url: string;
  events: string[];
  is_active: boolean;
  last_delivery_at: string | null;
  failure_count: number;
  created_at: string;
}

const AVAILABLE_EVENTS = [
  "message.received",
  "message.status_updated",
  "conversation.created",
] as const;

export function WebhooksSettings() {
  const { canEditSettings } = useAuth();
  const [endpoints, setEndpoints] = useState<Endpoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [events, setEvents] = useState<string[]>(["message.received"]);
  const [saving, setSaving] = useState(false);
  const [secretOnce, setSecretOnce] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    if (!canEditSettings) {
      setLoading(false);
      return;
    }
    try {
      const res = await fetch("/api/account/webhooks", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { endpoints: Endpoint[] };
        setEndpoints(data.endpoints);
      }
    } finally {
      setLoading(false);
    }
  }, [canEditSettings]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!canEditSettings) return null;

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (events.length === 0) {
      toast.error("Select at least one event");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/account/webhooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, events }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Failed to register webhook");
        return;
      }
      setOpen(false);
      setUrl("");
      setSecretOnce(data.endpoint?.secret ?? null);
      toast.success("Outbound webhook registered");
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(ep: Endpoint, next: boolean) {
    const res = await fetch(`/api/account/webhooks/${ep.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: next }),
    });
    if (!res.ok) {
      toast.error("Failed to update webhook");
      return;
    }
    await load();
  }

  async function handleDelete(ep: Endpoint) {
    const res = await fetch(`/api/account/webhooks/${ep.id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      toast.error("Failed to delete webhook");
      return;
    }
    toast.success("Webhook removed");
    await load();
  }

  return (
    <Card className="mt-6">
      <CardHeader className="flex flex-row items-center justify-between gap-4">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Webhook className="h-4 w-4 text-primary" />
            Outbound Webhooks
          </CardTitle>
          <p className="mt-1 text-xs text-muted-foreground">
            Receive signed <code className="font-mono">X-CosmoShift-Signature</code> POST events when messages or conversations occur.
          </p>
        </div>
        <Button size="sm" onClick={() => setOpen(true)}>
          <Plus className="mr-1.5 h-4 w-4" />
          Add Webhook
        </Button>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading webhooks...
          </div>
        ) : endpoints.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">
            No outbound webhook endpoints registered yet.
          </p>
        ) : (
          <div className="divide-y divide-border">
            {endpoints.map((ep) => (
              <div
                key={ep.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-mono text-xs text-foreground">
                      {ep.url}
                    </span>
                    <Badge variant={ep.is_active ? "secondary" : "destructive"}>
                      {ep.is_active ? "Active" : "Disabled"}
                    </Badge>
                    {ep.failure_count > 0 && (
                      <Badge variant="outline">
                        {ep.failure_count} failures
                      </Badge>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {ep.events.map((ev) => (
                      <Badge key={ev} variant="outline" className="text-[10px]">
                        {ev}
                      </Badge>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    checked={ep.is_active}
                    onCheckedChange={(v) => void handleToggle(ep, v)}
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void handleDelete(ep)}
                    className="text-destructive hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Register Outbound Webhook</DialogTitle>
            <DialogDescription>
              Endpoint must use HTTPS and resolve to a public address.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Endpoint URL</Label>
              <Input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://hooks.example.com/cosmoshift"
                required
              />
            </div>
            <div className="space-y-2">
              <Label>Events</Label>
              {AVAILABLE_EVENTS.map((ev) => {
                const checked = events.includes(ev);
                return (
                  <label key={ev} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={checked}
                      onCheckedChange={(c) => {
                        setEvents((prev) =>
                          c ? [...prev, ev] : prev.filter((x) => x !== ev),
                        );
                      }}
                    />
                    <span className="font-mono text-xs">{ev}</span>
                  </label>
                );
              })}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Register"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!secretOnce} onOpenChange={(o) => !o && setSecretOnce(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Signing Secret Created</DialogTitle>
            <DialogDescription>
              Copy this signing secret now to verify <code>X-CosmoShift-Signature</code> headers. It will not be shown again.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-md border border-border bg-muted p-3 font-mono text-xs break-all">
            {secretOnce}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                if (secretOnce) void navigator.clipboard.writeText(secretOnce);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? <Check className="mr-1.5 h-4 w-4" /> : <Copy className="mr-1.5 h-4 w-4" />}
              {copied ? "Copied" : "Copy Secret"}
            </Button>
            <Button onClick={() => setSecretOnce(null)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
