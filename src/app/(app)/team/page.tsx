"use client";

import * as React from "react";
import { toast } from "sonner";
import { UserCog, Shield, Plus, Pencil, Trash2, KeyRound } from "lucide-react";
import { ROLES } from "@/lib/constants";
import { ALL_MODULE_KEYS, MODULE_DEFINITIONS, isFullAccessRole } from "@/lib/access";
import { apiFetch } from "@/lib/fetcher";
import { PageHeader, EmptyState } from "@/components/ui/common";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Label, NativeSelect } from "@/components/ui/input";

interface RoleRow {
  id: string;
  key: string;
  name: string;
}

interface MemberRow {
  id: string;
  full_name: string;
  email: string;
  designation: string | null;
  is_active: boolean;
  role_id: string;
  module_access: string[] | null;
  roles?: { id: string; name: string; key: string } | null;
}

interface TeamResponse {
  members: MemberRow[];
  roles: RoleRow[];
  currentUserRole?: string;
  currentUserId?: string;
}

export default function TeamPage() {
  const [members, setMembers] = React.useState<MemberRow[]>([]);
  const [roles, setRoles] = React.useState<RoleRow[]>([]);
  const [currentUserRole, setCurrentUserRole] = React.useState<string>("");
  const [currentUserId, setCurrentUserId] = React.useState<string>("");

  const [modalOpen, setModalOpen] = React.useState(false);
  const [editingMember, setEditingMember] = React.useState<MemberRow | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<MemberRow | null>(null);

  const [form, setForm] = React.useState({
    full_name: "",
    email: "",
    password: "",
    designation: "",
    role_id: "",
    is_active: true,
    full_access: false,
    module_access: ["dashboard", "tasks", "projects"] as string[],
  });

  const load = React.useCallback(async () => {
    const res = await apiFetch<TeamResponse>("/api/team");
    if (res.data) {
      setMembers(res.data.members ?? []);
      setRoles(res.data.roles ?? []);
      setCurrentUserRole(res.data.currentUserRole ?? "");
      setCurrentUserId(res.data.currentUserId ?? "");
    }
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  const isAdmin = isFullAccessRole(currentUserRole);

  const openAddModal = () => {
    setEditingMember(null);
    const defaultRole = roles.find((r) => r.key === "designer") || roles[0];
    setForm({
      full_name: "",
      email: "",
      password: "",
      designation: "",
      role_id: defaultRole?.id || "",
      is_active: true,
      full_access: false,
      module_access: ["dashboard", "tasks", "projects"],
    });
    setModalOpen(true);
  };

  const openEditModal = (m: MemberRow) => {
    setEditingMember(m);
    const roleIsFull = isFullAccessRole(m.roles?.key);
    const hasCustomArray = Array.isArray(m.module_access);
    setForm({
      full_name: m.full_name,
      email: m.email,
      password: "",
      designation: m.designation || "",
      role_id: m.role_id || m.roles?.id || "",
      is_active: m.is_active,
      full_access: roleIsFull || !hasCustomArray,
      module_access: hasCustomArray ? (m.module_access as string[]) : ALL_MODULE_KEYS,
    });
    setModalOpen(true);
  };

  const selectedRoleKey = roles.find((r) => r.id === form.role_id)?.key;
  const selectedRoleIsAdmin = isFullAccessRole(selectedRoleKey);

  const toggleModule = (key: string) => {
    setForm((p) => ({
      ...p,
      full_access: false,
      module_access: p.module_access.includes(key)
        ? p.module_access.filter((k) => k !== key)
        : [...p.module_access, key],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedAccess =
      selectedRoleIsAdmin || form.full_access ? null : form.module_access;

    if (editingMember) {
      const res = await apiFetch("/api/team", {
        method: "PATCH",
        body: JSON.stringify({
          id: editingMember.id,
          full_name: form.full_name,
          designation: form.designation || null,
          role_id: form.role_id,
          is_active: form.is_active,
          module_access: resolvedAccess,
        }),
      });
      if (res.error) return toast.error(res.error);
      toast.success(`Updated ${form.full_name} & access permissions.`);
    } else {
      const res = await apiFetch("/api/team", {
        method: "POST",
        body: JSON.stringify({
          full_name: form.full_name,
          email: form.email,
          password: form.password || undefined,
          designation: form.designation || undefined,
          role_id: form.role_id,
          module_access: resolvedAccess,
        }),
      });
      if (res.error) return toast.error(res.error);
      toast.success(
        form.password
          ? `Team member ${form.full_name} created.`
          : `Invitation sent to ${form.email}.`
      );
    }

    setModalOpen(false);
    load();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await apiFetch(`/api/team?id=${encodeURIComponent(deleteTarget.id)}`, {
      method: "DELETE",
    });
    if (res.error) return toast.error(res.error);
    toast.success(`Removed ${deleteTarget.full_name}.`);
    setDeleteTarget(null);
    load();
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Team Members & Roles"
        description="Invite-only access control powered by Supabase Auth and PostgreSQL Row Level Security. Super Admins & Founders control per-member function access."
        actions={
          isAdmin ? (
            <Button size="sm" onClick={openAddModal}>
              <Plus className="h-3.5 w-3.5" /> Add Team Member
            </Button>
          ) : undefined
        }
      />

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
        {ROLES.map((r) => (
          <Card key={r.key}>
            <CardContent className="p-2.5 text-center text-[11px] font-medium flex items-center justify-center gap-1">
              <Shield className="h-3 w-3 text-[#FF5C35]" />
              {r.label}
            </CardContent>
          </Card>
        ))}
      </div>

      {members.length === 0 ? (
        <EmptyState
          icon={UserCog}
          title="No team members loaded"
          description="Add team members to grant role-based and function-specific access."
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Active Team</CardTitle>
            <CardDescription>
              Super Admin &amp; Founder can add, edit, remove members, and restrict which CRM functions each member can access.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-y border-[var(--border)] bg-[var(--surface)]">
                <tr>
                  <th className="p-3">Name</th>
                  <th className="p-3">Email</th>
                  <th className="p-3">Role</th>
                  <th className="p-3">Function Access</th>
                  <th className="p-3">Status</th>
                  {isAdmin && <th className="p-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {members.map((m) => {
                  const full = isFullAccessRole(m.roles?.key) || !Array.isArray(m.module_access);
                  const accessCount = Array.isArray(m.module_access) ? m.module_access.length : 0;
                  return (
                    <tr key={m.id}>
                      <td className="p-3">
                        <div className="font-medium">{m.full_name}</div>
                        {m.designation && (
                          <div className="text-[10px] text-[var(--muted-foreground)]">{m.designation}</div>
                        )}
                      </td>
                      <td className="p-3">{m.email}</td>
                      <td className="p-3">
                        <Badge variant="default">{m.roles?.name || "Member"}</Badge>
                      </td>
                      <td className="p-3">
                        {full ? (
                          <Badge variant="outline" className="text-[10px]">
                            Full Access
                          </Badge>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            <Badge variant="secondary" className="text-[10px]">
                              {accessCount} / {ALL_MODULE_KEYS.length} functions
                            </Badge>
                          </div>
                        )}
                      </td>
                      <td className="p-3">
                        <Badge variant={m.is_active ? "success" : "danger"}>
                          {m.is_active ? "Active" : "Inactive"}
                        </Badge>
                      </td>
                      {isAdmin && (
                        <td className="p-3 text-right whitespace-nowrap">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-[11px] mr-1"
                            onClick={() => openEditModal(m)}
                          >
                            <Pencil className="h-3 w-3 mr-1" /> Edit / Access
                          </Button>
                          {m.id !== currentUserId && (
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7"
                              onClick={() => setDeleteTarget(m)}
                              title="Remove Member"
                            >
                              <Trash2 className="h-3.5 w-3.5 text-red-500" />
                            </Button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingMember ? `Edit Member & Access — ${editingMember.full_name}` : "Add Team Member"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label>Full Name *</Label>
                <Input
                  required
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  placeholder="e.g. Priya Sharma"
                />
              </div>
              <div>
                <Label>Email *</Label>
                <Input
                  required
                  type="email"
                  disabled={Boolean(editingMember)}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="priya@twopencils.design"
                />
              </div>
              {!editingMember && (
                <div>
                  <Label>Password (Optional — leave blank to email invite)</Label>
                  <Input
                    type="password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="Min 8 chars for immediate login"
                  />
                </div>
              )}
              <div>
                <Label>Role *</Label>
                <NativeSelect
                  value={form.role_id}
                  onChange={(e) => setForm({ ...form, role_id: e.target.value })}
                >
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div>
                <Label>Designation</Label>
                <Input
                  value={form.designation}
                  onChange={(e) => setForm({ ...form, designation: e.target.value })}
                  placeholder="e.g. Senior Designer"
                />
              </div>
              {editingMember && (
                <div>
                  <Label>Account Status</Label>
                  <NativeSelect
                    value={form.is_active ? "active" : "inactive"}
                    onChange={(e) => setForm({ ...form, is_active: e.target.value === "active" })}
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive (Blocked)</option>
                  </NativeSelect>
                </div>
              )}
            </div>

            <div className="rounded-lg border border-[var(--border)] p-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold">
                  <KeyRound className="h-3.5 w-3.5 text-[#FF5C35]" />
                  Function / Module Access
                </div>
                {!selectedRoleIsAdmin && (
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-6 text-[11px]"
                      onClick={() => setForm((p) => ({ ...p, full_access: true, module_access: ALL_MODULE_KEYS }))}
                    >
                      Full Access
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-6 text-[11px]"
                      onClick={() => setForm((p) => ({ ...p, full_access: false, module_access: [] }))}
                    >
                      Clear All
                    </Button>
                  </div>
                )}
              </div>

              {selectedRoleIsAdmin ? (
                <p className="text-[11px] text-[var(--muted-foreground)]">
                  Super Admin and Founder roles always have full access to all functions.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {MODULE_DEFINITIONS.map((mod) => {
                    const checked = form.full_access || form.module_access.includes(mod.key);
                    return (
                      <label
                        key={mod.key}
                        className="flex items-start gap-2 rounded border border-[var(--border)] p-2 cursor-pointer hover:bg-[var(--muted)]/40"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleModule(mod.key)}
                          className="mt-0.5"
                        />
                        <div className="min-w-0">
                          <div className="font-medium leading-tight">{mod.label}</div>
                          <div className="text-[10px] text-[var(--muted-foreground)] truncate">
                            {mod.description}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">{editingMember ? "Save Changes" : "Add Member"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove Team Member</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-[var(--muted-foreground)]">
            Are you sure you want to remove <strong>{deleteTarget?.full_name}</strong> ({deleteTarget?.email})? They will immediately lose access to Two Pencils OS.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDelete}>
              Remove Member
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
