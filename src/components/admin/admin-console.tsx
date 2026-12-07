"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Building2,
  Check,
  Copy,
  KeyRound,
  Loader2,
  PauseCircle,
  PlayCircle,
  Plus,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CURRENCIES } from "@/lib/currency";

interface WorkspaceRow {
  id: string;
  name: string;
  owner_user_id: string;
  default_currency: string;
  status: "active" | "suspended";
  plan_type: "trial" | "paid";
  trial_started_at: string | null;
  trial_ends_at: string | null;
  max_seats: number | null;
  notes: string | null;
  member_count: number;
  whatsapp_status: string;
  owner: { full_name: string | null; email: string } | null;
  created_at: string;
}

interface AdminUserRow {
  id: string;
  user_id: string;
  full_name: string | null;
  email: string;
  account_id: string | null;
  account_role: string | null;
  must_change_password: boolean;
  is_platform_admin: boolean;
  accounts: { id: string; name: string; status: string } | null;
  created_at: string;
}

interface IssuedCredential {
  title: string;
  workspaceName?: string;
  email: string;
  password: string;
  role: string;
}

export function AdminConsole() {
  const [workspaces, setWorkspaces] = useState<WorkspaceRow[]>([]);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [wsOpen, setWsOpen] = useState(false);
  const [wsName, setWsName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [wsPassword, setWsPassword] = useState("");
  const [wsMaxSeats, setWsMaxSeats] = useState("");
  const [wsCurrency, setWsCurrency] = useState("USD");
  const [wsPlanType, setWsPlanType] = useState<"trial" | "paid">("trial");
  const [wsTrialDays, setWsTrialDays] = useState("14");
  const [wsMustChange, setWsMustChange] = useState(true);
  const [wsSaving, setWsSaving] = useState(false);

  const [userOpen, setUserOpen] = useState(false);
  const [uAccountId, setUAccountId] = useState("");
  const [uFullName, setUFullName] = useState("");
  const [uEmail, setUEmail] = useState("");
  const [uRole, setURole] = useState<"admin" | "agent" | "viewer">("agent");
  const [uPassword, setUPassword] = useState("");
  const [uMustChange, setUMustChange] = useState(true);
  const [uSaving, setUSaving] = useState(false);

  const [issued, setIssued] = useState<IssuedCredential | null>(null);
  const [copied, setCopied] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [wRes, uRes] = await Promise.all([
        fetch("/api/admin/workspaces", { cache: "no-store" }),
        fetch("/api/admin/users", { cache: "no-store" }),
      ]);
      if (!wRes.ok || !uRes.ok) {
        const err = await (wRes.ok ? uRes : wRes).json().catch(() => ({}));
        toast.error(err.error || "Failed to load CosmoShift admin data");
        return;
      }
      const wData = (await wRes.json()) as { workspaces: WorkspaceRow[] };
      const uData = (await uRes.json()) as { users: AdminUserRow[] };
      setWorkspaces(wData.workspaces);
      setUsers(uData.users);
      if (!uAccountId && wData.workspaces.length > 0) {
        setUAccountId(wData.workspaces[0].id);
      }
    } catch {
      toast.error("Network error loading CosmoShift admin console");
    } finally {
      setLoading(false);
    }
  }, [uAccountId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleCreateWorkspace(e: React.FormEvent) {
    e.preventDefault();
    setWsSaving(true);
    try {
      const res = await fetch("/api/admin/workspaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceName: wsName,
          ownerName,
          ownerEmail,
          password: wsPassword || undefined,
          defaultCurrency: wsCurrency,
          planType: wsPlanType,
          trialDays: wsPlanType === "trial" ? Number(wsTrialDays) || 14 : undefined,
          maxSeats: wsMaxSeats ? Number(wsMaxSeats) : null,
          mustChangePassword: wsMustChange,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Failed to create workspace");
        return;
      }
      setWsOpen(false);
      setWsName("");
      setOwnerName("");
      setOwnerEmail("");
      setWsPassword("");
      setWsMaxSeats("");
      setIssued({
        title: "Workspace & Owner Credentials Provisioned",
        workspaceName: data.workspace?.name,
        email: data.user?.email,
        password: data.temporaryPassword,
        role: "owner",
      });
      toast.success("Workspace created");
      await loadData();
    } finally {
      setWsSaving(false);
    }
  }

  async function handleProvisionUser(e: React.FormEvent) {
    e.preventDefault();
    setUSaving(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: uAccountId,
          fullName: uFullName,
          email: uEmail,
          role: uRole,
          password: uPassword || undefined,
          mustChangePassword: uMustChange,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Failed to provision user");
        return;
      }
      const ws = workspaces.find((w) => w.id === uAccountId);
      setUserOpen(false);
      setUFullName("");
      setUEmail("");
      setUPassword("");
      setIssued({
        title: "User Credentials Provisioned",
        workspaceName: ws?.name,
        email: data.user?.email,
        password: data.temporaryPassword,
        role: data.user?.account_role ?? uRole,
      });
      toast.success("User provisioned");
      await loadData();
    } finally {
      setUSaving(false);
    }
  }

  async function handleToggleWorkspaceStatus(ws: WorkspaceRow) {
    const nextStatus = ws.status === "active" ? "suspended" : "active";
    setBusyId(ws.id);
    try {
      const res = await fetch(`/api/admin/workspaces/${ws.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || "Failed to update workspace");
        return;
      }
      toast.success(
        nextStatus === "suspended" ? "Workspace suspended" : "Workspace reactivated",
      );
      await loadData();
    } finally {
      setBusyId(null);
    }
  }

  async function handleExtendTrial(ws: WorkspaceRow, days = 7) {
    setBusyId(ws.id);
    try {
      const res = await fetch(`/api/admin/workspaces/${ws.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ extend_trial_days: days }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || "Failed to extend trial");
        return;
      }
      toast.success(`Extended trial by ${days} days`);
      await loadData();
    } finally {
      setBusyId(null);
    }
  }

  async function handleUpgradeToPaid(ws: WorkspaceRow) {
    setBusyId(ws.id);
    try {
      const res = await fetch(`/api/admin/workspaces/${ws.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan_type: "paid" }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || "Failed to upgrade workspace");
        return;
      }
      toast.success("Upgraded workspace to Paid");
      await loadData();
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteWorkspace(ws: WorkspaceRow) {
    if (!confirm(`Delete workspace "${ws.name}" and all its users? This cannot be undone.`)) {
      return;
    }
    setBusyId(ws.id);
    try {
      const res = await fetch(`/api/admin/workspaces/${ws.id}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Failed to delete workspace");
        return;
      }
      toast.success("Workspace deleted");
      await loadData();
    } finally {
      setBusyId(null);
    }
  }

  async function handleResetPassword(u: AdminUserRow) {
    setBusyId(u.user_id);
    try {
      const res = await fetch(`/api/admin/users/${u.user_id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resetPassword: true, mustChangePassword: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Failed to reset password");
        return;
      }
      setIssued({
        title: "Temporary Password Issued",
        workspaceName: u.accounts?.name,
        email: u.email,
        password: data.temporaryPassword,
        role: u.account_role ?? "agent",
      });
      toast.success("Password reset");
      await loadData();
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteUser(u: AdminUserRow) {
    if (!confirm(`Delete user "${u.email}"?`)) return;
    setBusyId(u.user_id);
    try {
      const res = await fetch(`/api/admin/users/${u.user_id}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Failed to delete user");
        return;
      }
      toast.success("User deleted");
      await loadData();
    } finally {
      setBusyId(null);
    }
  }

  function copyCredentials() {
    if (!issued) return;
    const text = [
      `WhatsApp CRM by CosmoShift Login`,
      issued.workspaceName ? `Workspace: ${issued.workspaceName}` : null,
      `Email: ${issued.email}`,
      `Password: ${issued.password}`,
      `Role: ${issued.role}`,
    ]
      .filter(Boolean)
      .join("\n");
    void navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-12 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading CosmoShift Admin Console...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            <h2 className="text-xl font-semibold text-foreground">
              CosmoShift Platform Administration
            </h2>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Provision client workspaces, issue user credentials, and manage platform access.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => setUserOpen(true)}>
            <UserPlus className="mr-1.5 h-4 w-4" />
            Provision User
          </Button>
          <Button onClick={() => setWsOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            New Workspace
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              TOTAL WORKSPACES
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">{workspaces.length}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              PROVISIONED USERS
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">{users.length}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              CONNECTED WHATSAPP
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {workspaces.filter((w) => w.whatsapp_status === "connected").length}
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="workspaces">
        <TabsList>
          <TabsTrigger value="workspaces">
            <Building2 className="mr-1.5 h-4 w-4" />
            Workspaces ({workspaces.length})
          </TabsTrigger>
          <TabsTrigger value="users">
            <Users className="mr-1.5 h-4 w-4" />
            Users & Credentials ({users.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="workspaces" className="mt-4">
          <Card>
            <CardContent className="divide-y divide-border p-0">
              {workspaces.map((ws) => (
                <div
                  key={ws.id}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-foreground">{ws.name}</span>
                      <Badge variant={ws.status === "active" ? "secondary" : "destructive"}>
                        {ws.status}
                      </Badge>
                      {ws.plan_type === "trial" ? (
                        (() => {
                          const ms = ws.trial_ends_at
                            ? new Date(ws.trial_ends_at).getTime() - Date.now()
                            : 0;
                          const days = Math.ceil(ms / 86_400_000);
                          return ms > 0 ? (
                            <Badge variant="outline" className="border-amber-500/40 text-amber-400">
                              Trial ({days}d left)
                            </Badge>
                          ) : (
                            <Badge variant="destructive">Trial Expired</Badge>
                          );
                        })()
                      ) : (
                        <Badge variant="outline">Paid</Badge>
                      )}
                      <Badge variant="outline">
                        WA: {ws.whatsapp_status}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Owner: {ws.owner?.full_name || ws.owner?.email || "—"} ({ws.owner?.email || "—"}) · Seats:{" "}
                      {ws.member_count}
                      {ws.max_seats ? ` / ${ws.max_seats}` : " (unlimited)"} · Currency: {ws.default_currency}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {ws.plan_type === "trial" && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyId === ws.id}
                          onClick={() => void handleExtendTrial(ws, 7)}
                        >
                          +7d Trial
                        </Button>
                        <Button
                          size="sm"
                          variant="default"
                          disabled={busyId === ws.id}
                          onClick={() => void handleUpgradeToPaid(ws)}
                        >
                          Upgrade Paid
                        </Button>
                      </>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === ws.id}
                      onClick={() => void handleToggleWorkspaceStatus(ws)}
                    >
                      {ws.status === "active" ? (
                        <>
                          <PauseCircle className="mr-1.5 h-3.5 w-3.5" />
                          Suspend
                        </>
                      ) : (
                        <>
                          <PlayCircle className="mr-1.5 h-3.5 w-3.5" />
                          Activate
                        </>
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busyId === ws.id}
                      onClick={() => void handleDeleteWorkspace(ws)}
                      className="text-destructive hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="users" className="mt-4">
          <Card>
            <CardContent className="divide-y divide-border p-0">
              {users.map((u) => (
                <div
                  key={u.user_id}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-foreground">
                        {u.full_name || u.email}
                      </span>
                      <Badge variant="outline">{u.account_role ?? "—"}</Badge>
                      {u.is_platform_admin && (
                        <Badge className="bg-primary/15 text-primary">
                          CosmoShift Admin
                        </Badge>
                      )}
                      {u.must_change_password && (
                        <Badge variant="secondary">Must change password</Badge>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {u.email} · Workspace: {u.accounts?.name ?? "Unassigned"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === u.user_id}
                      onClick={() => void handleResetPassword(u)}
                    >
                      <KeyRound className="mr-1.5 h-3.5 w-3.5" />
                      Reset Password
                    </Button>
                    {u.account_role !== "owner" && !u.is_platform_admin && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busyId === u.user_id}
                        onClick={() => void handleDeleteUser(u)}
                        className="text-destructive hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* New Workspace Modal */}
      <Dialog open={wsOpen} onOpenChange={setWsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Client Workspace & Owner</DialogTitle>
            <DialogDescription>
              Creates a new WhatsApp CRM workspace and provisions its owner login credentials.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateWorkspace} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Workspace Name</Label>
              <Input
                value={wsName}
                onChange={(e) => setWsName(e.target.value)}
                placeholder="Acme Logistics"
                required
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Owner Full Name</Label>
                <Input
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="Jane Doe"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Owner Email</Label>
                <Input
                  type="email"
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  placeholder="jane@acme.com"
                  required
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Temporary Password (leave blank to auto-generate)</Label>
              <Input
                value={wsPassword}
                onChange={(e) => setWsPassword(e.target.value)}
                placeholder="Auto-generated strong password"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Max Seats (optional)</Label>
                <Input
                  type="number"
                  min={1}
                  value={wsMaxSeats}
                  onChange={(e) => setWsMaxSeats(e.target.value)}
                  placeholder="Unlimited"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Default Currency</Label>
                <Select value={wsCurrency} onValueChange={(v) => v && setWsCurrency(v)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CURRENCIES.map((c) => (
                      <SelectItem key={c.code} value={c.code}>
                        {c.code} — {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Plan Type</Label>
                <Select
                  value={wsPlanType}
                  onValueChange={(v) => v && setWsPlanType(v as "trial" | "paid")}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="trial">Free Trial</SelectItem>
                    <SelectItem value="paid">Paid / Full Access</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {wsPlanType === "trial" && (
                <div className="space-y-1.5">
                  <Label>Trial Duration (days)</Label>
                  <Input
                    type="number"
                    min={1}
                    max={365}
                    value={wsTrialDays}
                    onChange={(e) => setWsTrialDays(e.target.value)}
                  />
                </div>
              )}
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
              <span className="text-sm text-foreground">
                Require password change on first login
              </span>
              <Switch checked={wsMustChange} onCheckedChange={setWsMustChange} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setWsOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={wsSaving}>
                {wsSaving ? "Provisioning..." : "Create & Issue Credentials"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Provision User Modal */}
      <Dialog open={userOpen} onOpenChange={setUserOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Provision User Credentials</DialogTitle>
            <DialogDescription>
              Create a user inside an existing workspace and issue their login credentials.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleProvisionUser} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Workspace</Label>
              <Select value={uAccountId} onValueChange={(v) => v && setUAccountId(v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select workspace" />
                </SelectTrigger>
                <SelectContent>
                  {workspaces.map((ws) => (
                    <SelectItem key={ws.id} value={ws.id}>
                      {ws.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Full Name</Label>
                <Input
                  value={uFullName}
                  onChange={(e) => setUFullName(e.target.value)}
                  placeholder="Alex Rivera"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Role</Label>
                <Select
                  value={uRole}
                  onValueChange={(v) =>
                    v && setURole(v as "admin" | "agent" | "viewer")
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="admin">Admin</SelectItem>
                    <SelectItem value="agent">Agent</SelectItem>
                    <SelectItem value="viewer">Viewer</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Email</Label>
              <Input
                type="email"
                value={uEmail}
                onChange={(e) => setUEmail(e.target.value)}
                placeholder="alex@acme.com"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Temporary Password (leave blank to auto-generate)</Label>
              <Input
                value={uPassword}
                onChange={(e) => setUPassword(e.target.value)}
                placeholder="Auto-generated strong password"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Plan Type</Label>
                <Select
                  value={wsPlanType}
                  onValueChange={(v) => v && setWsPlanType(v as "trial" | "paid")}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="trial">Free Trial</SelectItem>
                    <SelectItem value="paid">Paid / Full Access</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {wsPlanType === "trial" && (
                <div className="space-y-1.5">
                  <Label>Trial Duration (days)</Label>
                  <Input
                    type="number"
                    min={1}
                    max={365}
                    value={wsTrialDays}
                    onChange={(e) => setWsTrialDays(e.target.value)}
                  />
                </div>
              )}
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
              <span className="text-sm text-foreground">
                Require password change on first login
              </span>
              <Switch checked={uMustChange} onCheckedChange={setUMustChange} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setUserOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={uSaving}>
                {uSaving ? "Provisioning..." : "Create User"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* One-Time Issued Credentials Modal */}
      <Dialog open={!!issued} onOpenChange={(o) => !o && setIssued(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{issued?.title}</DialogTitle>
            <DialogDescription>
              Copy and share these credentials securely with the user. The password will not be shown again.
            </DialogDescription>
          </DialogHeader>
          {issued && (
            <div className="space-y-2 rounded-lg border border-border bg-muted/50 p-4 font-mono text-xs">
              {issued.workspaceName && (
                <div>Workspace: {issued.workspaceName}</div>
              )}
              <div>Email: {issued.email}</div>
              <div>Password: {issued.password}</div>
              <div>Role: {issued.role}</div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={copyCredentials}>
              {copied ? (
                <>
                  <Check className="mr-1.5 h-4 w-4" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="mr-1.5 h-4 w-4" />
                  Copy Credentials
                </>
              )}
            </Button>
            <Button onClick={() => setIssued(null)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
