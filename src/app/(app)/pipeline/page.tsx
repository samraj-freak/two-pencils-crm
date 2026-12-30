"use client";

import * as React from "react";
import {
  DndContext,
  DragEndEvent,
  useDraggable,
  useDroppable,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { toast } from "sonner";
import { Kanban, RefreshCw } from "lucide-react";
import { PIPELINE_STAGES } from "@/lib/constants";
import { apiFetch } from "@/lib/fetcher";
import { formatDateIN, formatINR } from "@/lib/utils";
import type { Lead } from "@/lib/types";
import { PageHeader, EmptyState } from "@/components/ui/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Label, Textarea } from "@/components/ui/input";

function DealCard({ lead }: { lead: Lead }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: lead.id,
    data: { lead },
  });
  const style = {
    transform: CSS.Translate.toString(transform),
    opacity: isDragging ? 0.5 : 1,
  };
  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      className="rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] p-3 shadow-xs cursor-grab active:cursor-grabbing hover:border-[#FF5C35]/50 transition-colors space-y-1.5 text-xs"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="font-semibold text-[var(--foreground)] leading-snug">{lead.business_name}</span>
        <Badge variant={lead.lead_score >= 80 ? "default" : "outline"} className="text-[10px] px-1.5">
          {lead.lead_score}
        </Badge>
      </div>
      <div className="text-[11px] text-[var(--muted-foreground)] truncate">
        {lead.contact_person || "No contact"} · {lead.city || "No city"}
      </div>
      {lead.service_requirement && (
        <div className="text-[10px] text-[#d94320] dark:text-[#ff8365] truncate">{lead.service_requirement}</div>
      )}
      <div className="flex items-center justify-between pt-1 border-t border-[var(--border)]/60 text-[11px]">
        <span className="font-semibold tabular-nums">{formatINR(lead.estimated_value)}</span>
        <span className="text-[10px] text-[var(--muted-foreground)]">
          {lead.next_follow_up_at ? `FU: ${formatDateIN(lead.next_follow_up_at)}` : "No FU"}
        </span>
      </div>
    </div>
  );
}

function StageColumn({ stage, leads }: { stage: (typeof PIPELINE_STAGES)[number]; leads: Lead[] }) {
  const { isOver, setNodeRef } = useDroppable({ id: stage.key });
  const stageValue = leads.reduce((s, l) => s + Number(l.estimated_value || 0), 0);

  return (
    <div
      ref={setNodeRef}
      className={`flex w-[264px] shrink-0 flex-col rounded-xl border bg-[var(--surface)] p-2.5 transition-colors ${
        isOver ? "border-[#FF5C35] bg-[#FF5C35]/[0.04]" : "border-[var(--border)]"
      }`}
    >
      <div className="mb-2.5 flex items-center justify-between px-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: stage.color }} />
          <span className="truncate text-xs font-semibold">{stage.label}</span>
          <Badge variant="outline" className="text-[10px] px-1.5">{leads.length}</Badge>
        </div>
        <span className="text-[10px] font-medium tabular-nums text-[var(--muted-foreground)]">
          {formatINR(stageValue, { compact: true })}
        </span>
      </div>
      <div className="flex-1 space-y-2 min-h-[200px]">
        {leads.map((l) => <DealCard key={l.id} lead={l} />)}
        {leads.length === 0 && (
          <div className="rounded-lg border border-dashed border-[var(--border)] py-8 text-center text-[10px] text-[var(--muted-foreground)]">
            Drop deal here
          </div>
        )}
      </div>
    </div>
  );
}

export default function PipelinePage() {
  const [leads, setLeads] = React.useState<Lead[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [wonLead, setWonLead] = React.useState<Lead | null>(null);
  const [createProjectOnWin, setCreateProjectOnWin] = React.useState(true);
  const [lostLead, setLostLead] = React.useState<Lead | null>(null);
  const [lostReason, setLostReason] = React.useState("");
  const [lostCompetitor, setLostCompetitor] = React.useState("");
  const [reconnectDate, setReconnectDate] = React.useState("");

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const load = React.useCallback(async () => {
    setLoading(true);
    const res = await apiFetch<{ leads: Lead[] }>("/api/leads");
    setLeads(res.data?.leads ?? []);
    setLoading(false);
  }, []);

  React.useEffect(() => { load(); }, [load]);

  const moveStage = async (leadId: string, newStage: string, extra?: Record<string, unknown>) => {
    const prev = leads;
    setLeads((curr) => curr.map((l) => (l.id === leadId ? { ...l, status: newStage } : l)));
    const res = await apiFetch(`/api/leads/${leadId}`, {
      method: "PATCH",
      body: JSON.stringify({ status: newStage, ...extra }),
    });
    if (res.error) {
      setLeads(prev);
      toast.error(res.error);
      return;
    }
    toast.success(`Moved to ${PIPELINE_STAGES.find((s) => s.key === newStage)?.label || newStage}`);
    if (newStage === "won") load();
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;
    const leadId = String(active.id);
    const newStage = String(over.id);
    const lead = leads.find((l) => l.id === leadId);
    if (!lead || lead.status === newStage) return;

    if (newStage === "won") {
      setWonLead(lead);
    } else if (newStage === "lost") {
      setLostLead(lead);
    } else {
      moveStage(leadId, newStage);
    }
  };

  const totalPipeline = leads
    .filter((l) => !["won", "lost"].includes(l.status))
    .reduce((s, l) => s + Number(l.estimated_value || 0), 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Sales Pipeline"
        description={`11-stage drag-and-drop Kanban · Active pipeline value: ${formatINR(totalPipeline)}`}
        actions={
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
        }
      />

      {leads.length === 0 && !loading ? (
        <EmptyState
          icon={Kanban}
          title="No deals in pipeline"
          description="Add leads in All Leads or import Two_Pencils_Day1.xlsx to start dragging opportunities through the 11-stage pipeline."
        />
      ) : (
        <div className="overflow-x-auto pb-4">
          <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
            <div className="flex gap-3 min-w-max">
              {PIPELINE_STAGES.map((stage) => (
                <StageColumn
                  key={stage.key}
                  stage={stage}
                  leads={leads.filter((l) => l.status === stage.key)}
                />
              ))}
            </div>
          </DndContext>
        </div>
      )}

      {/* Won Conversion Dialog */}
      <Dialog open={Boolean(wonLead)} onOpenChange={(o) => !o && setWonLead(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mark Deal Won — {wonLead?.business_name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <p className="text-[var(--muted-foreground)]">
              Marking this deal as Won will automatically create a <strong>Client record</strong> with a tailored service onboarding checklist and stop active follow-up reminders.
            </p>
            <label className="flex items-center gap-2 font-medium">
              <input type="checkbox" checked={createProjectOnWin} onChange={(e) => setCreateProjectOnWin(e.target.checked)} />
              Also create a starter Project linked to this client
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setWonLead(null)}>Cancel</Button>
            <Button
              onClick={async () => {
                if (!wonLead) return;
                await moveStage(wonLead.id, "won", {
                  create_client_on_win: true,
                  create_project_on_win: createProjectOnWin,
                });
                setWonLead(null);
              }}
            >
              Confirm Won &amp; Onboard
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Lost Reason Dialog */}
      <Dialog open={Boolean(lostLead)} onOpenChange={(o) => !o && setLostLead(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mark Deal Lost — {lostLead?.business_name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div><Label>Reason Lost *</Label><Textarea value={lostReason} onChange={(e) => setLostReason(e.target.value)} placeholder="Budget mismatch, timing, chose another agency..." /></div>
            <div><Label>Competitor (optional)</Label><Input value={lostCompetitor} onChange={(e) => setLostCompetitor(e.target.value)} /></div>
            <div><Label>Future Reconnect Date (optional)</Label><Input type="date" value={reconnectDate} onChange={(e) => setReconnectDate(e.target.value)} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLostLead(null)}>Cancel</Button>
            <Button
              variant="destructive"
              onClick={async () => {
                if (!lostLead) return;
                await moveStage(lostLead.id, "lost", {
                  lost_reason: lostReason,
                  lost_competitor: lostCompetitor || null,
                  reconnect_date: reconnectDate || null,
                });
                setLostLead(null);
                setLostReason("");
                setLostCompetitor("");
                setReconnectDate("");
              }}
            >
              Confirm Lost
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
