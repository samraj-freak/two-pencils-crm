"use client";

import * as React from "react";
import { UserCog, Shield } from "lucide-react";
import { ROLES } from "@/lib/constants";
import { apiFetch } from "@/lib/fetcher";
import { PageHeader, EmptyState } from "@/components/ui/common";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface MemberRow { id: string; full_name: string; email: string; designation: string | null; is_active: boolean; roles?: { name: string; key: string } | null }

export default function TeamPage() {
  const [members, setMembers] = React.useState<MemberRow[]>([]);
  React.useEffect(() => {
    apiFetch<{ members: MemberRow[] }>("/api/team").then((r) => setMembers(r.data?.members ?? []));
  }, []);

  return (
    <div className="space-y-5">
      <PageHeader title="Team Members & Roles" description="Invite-only access control powered by Supabase Auth and PostgreSQL Row Level Security. No public admin accounts." />
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
        {ROLES.map((r) => (
          <Card key={r.key}><CardContent className="p-2.5 text-center text-[11px] font-medium flex items-center justify-center gap-1"><Shield className="h-3 w-3 text-[#FF5C35]" />{r.label}</CardContent></Card>
        ))}
      </div>
      {members.length === 0 ? (
        <EmptyState icon={UserCog} title="No team members loaded" description="Create users in Supabase Auth and link their profiles in public.profiles using the SQL snippet in README.md." />
      ) : (
        <Card>
          <CardHeader><CardTitle>Active Team</CardTitle><CardDescription>Financial data &amp; confidential quotations are restricted to authorised roles via RLS.</CardDescription></CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-y border-[var(--border)] bg-[var(--surface)]"><tr><th className="p-3">Name</th><th className="p-3">Email</th><th className="p-3">Role</th><th className="p-3">Status</th></tr></thead>
              <tbody className="divide-y divide-[var(--border)]">
                {members.map((m) => (
                  <tr key={m.id}>
                    <td className="p-3 font-medium">{m.full_name}</td>
                    <td className="p-3">{m.email}</td>
                    <td className="p-3"><Badge variant="default">{m.roles?.name || "Member"}</Badge></td>
                    <td className="p-3"><Badge variant={m.is_active ? "success" : "danger"}>{m.is_active ? "Active" : "Inactive"}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
