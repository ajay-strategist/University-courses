import { useState, useMemo } from 'react';
import { store, generateUUID } from '@/lib/store';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import {
  Calendar,
  Send,
  Eye,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Loader2,
  X,
  CalendarDays,
  Check,
} from 'lucide-react';
import { sendEmail } from '@/lib/emailService';
import {
  buildMonthlyToolReports,
  formatIsoToDDMMYYYY,
  getMonthRange,
  type WeeklyApprovalMode,
  type MonthlyToolReport,
} from '@/lib/weeklyReportEngine';

interface MonthlySummaryPanelProps {
  onLogCreated?: () => void;
}

export function MonthlySummaryPanel({ onLogCreated }: MonthlySummaryPanelProps) {
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'admin';

  // Month reference — YYYY-MM format for <input type="month">
  const [refMonth, setRefMonth] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });

  // Derive monthRange from first day of selected month
  const monthRange = useMemo(() => getMonthRange(`${refMonth}-01`), [refMonth]);

  const [hodBump, setHodBump] = useState(0);

  // Build reports
  const reports = useMemo(() => {
    const ceoProfile = store.profiles.find((p) => p.role === 'ceo' && p.email);
    const ceoEmail =
      ceoProfile?.email ||
      localStorage.getItem('uct_ceo_email') ||
      'info@thestrategist.co.in';
    return buildMonthlyToolReports(
      {
        batches: store.batches,
        colleges: store.colleges,
        courses: store.courses,
        batchCourses: store.batchCourses,
        batchCoordinators: store.batchCoordinators,
        profiles: store.profiles,
        students: store.students,
        sessions: store.sessions,
        attendance: store.attendance,
        assessments: store.assessments,
        assessmentMarks: store.assessmentMarks,
        trainerLogs: store.trainerLogs,
        academicSemesters: store.academicSemesters,
        ceoEmail,
      },
      `${refMonth}-01`
    );
  }, [
    refMonth,
    hodBump,
    store.profiles.length,
    store.batches.length,
    store.sessions.length,
    store.trainerLogs.length,
    store.assessments.length,
    store.assessmentMarks.length,
  ]);

  const [sentKeys, setSentKeys] = useState<Record<string, boolean>>({});
  const [sendingKey, setSendingKey] = useState<string | null>(null);
  const [isSendingAll, setIsSendingAll] = useState(false);

  // Batch HOD Emails (Weekly & Monthly only — excluded from Daily Attendance)
  const [batchHodDrafts, setBatchHodDrafts] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    store.batches.forEach((b) => {
      if (b.status === 'Active') map[b.id] = b.hod_emails || '';
    });
    return map;
  });
  const [savingHodBatchId, setSavingHodBatchId] = useState<string | null>(null);

  const handleSaveBatchHodEmails = async (batchId: string) => {
    const targetBatch = store.batches.find((b) => b.id === batchId);
    if (!targetBatch) return;
    setSavingHodBatchId(batchId);
    try {
      await store.saveBatch({
        ...targetBatch,
        hod_emails: (batchHodDrafts[batchId] || '').trim(),
      });
      setHodBump((n) => n + 1);
      toast.success(`HOD emails saved for ${targetBatch.code} (Weekly & Monthly Reports only)`);
    } catch (err: any) {
      toast.error('Failed to save HOD emails', { description: err.message });
    } finally {
      setSavingHodBatchId(null);
    }
  };

  // Per-Batch & Per-Course controls
  type ToolControlConfig = { active: boolean; mode: WeeklyApprovalMode };
  const [toolConfigs, setToolConfigs] = useState<Record<string, ToolControlConfig>>(() => {
    const map: Record<string, ToolControlConfig> = {};
    try {
      const saved = localStorage.getItem('uct_monthly_tool_configs');
      if (saved) Object.assign(map, JSON.parse(saved));
    } catch {
      // ignore
    }
    const seen = new Set<string>();
    for (const l of store.notificationLogs as any[]) {
      if (l.notification_type === 'monthly_summary_tool_config' && l.recipient_email && !seen.has(l.recipient_email)) {
        seen.add(l.recipient_email);
        const [activePart, modePart] = String(l.subject || '').split('|');
        map[l.recipient_email] = {
          active: activePart === 'inactive' ? false : true,
          mode: modePart === 'without_approval' ? 'without_approval' : 'with_approval',
        };
      }
    }
    return map;
  });
  const [savingToolKey, setSavingToolKey] = useState<string | null>(null);

  const getToolConfig = (key: string): ToolControlConfig =>
    toolConfigs[key] || { active: true, mode: 'with_approval' };

  const handleToolConfigChange = async (
    report: MonthlyToolReport,
    patch: Partial<ToolControlConfig>
  ) => {
    const current = getToolConfig(report.key);
    const next: ToolControlConfig = { ...current, ...patch };
    const nextMap = { ...toolConfigs, [report.key]: next };
    setToolConfigs(nextMap);
    try {
      localStorage.setItem('uct_monthly_tool_configs', JSON.stringify(nextMap));
    } catch { /* ignore */ }

    setSavingToolKey(report.key);
    try {
      await supabase.from('uct_notification_log').insert({
        id: generateUUID(),
        batch_id: report.batch.id,
        sender_id: profile?.id || null,
        recipient_email: report.key,
        subject: `${next.active ? 'active' : 'inactive'}|${next.mode}`,
        notification_type: 'monthly_summary_tool_config',
        status: 'sent',
        sent_at: new Date().toISOString(),
      });
      toast.success(
        `${report.batch.code} • ${report.course.code}: ${
          next.active ? 'Active' : 'Deactivated'
        } (${next.mode === 'with_approval' ? 'With Approval' : 'Without Approval'})`
      );
    } catch (err) {
      console.warn('Could not sync per-course monthly config to DB:', err);
    } finally {
      setSavingToolKey(null);
    }
  };

  const [previewReport, setPreviewReport] = useState<MonthlyToolReport | null>(null);
  const [editTo, setEditTo] = useState('');
  const [editCc, setEditCc] = useState('');

  const getReportStatus = (report: MonthlyToolReport): 'sent' | 'pending_approval' | 'ready' => {
    if (sentKeys[report.key]) return 'sent';
    const matchingLogs = store.notificationLogs.filter((l: any) => l.subject === report.subject);
    if (matchingLogs.some((l) => l.status === 'sent')) return 'sent';
    if (matchingLogs.some((l: any) => l.status === 'pending_approval')) return 'pending_approval';
    return 'ready';
  };

  const dispatchReport = async (
    report: MonthlyToolReport,
    customTo?: string,
    customCc?: string
  ) => {
    const smtpCfg =
      store.emailConfigs.find((c) => c.user_id === profile?.id && c.is_verified) ||
      store.emailConfigs.find((c) => c.is_verified) ||
      store.emailConfigs[0];

    if (!smtpCfg || !smtpCfg.smtp_user) {
      throw new Error('No verified SMTP configuration found. Please verify SMTP settings first.');
    }

    const toStr = customTo !== undefined ? customTo.trim() : report.toRecipients.join(', ');
    const ccStr = customCc !== undefined ? customCc.trim() : report.ccRecipients.join(', ');

    if (!toStr) {
      throw new Error(`No College Coordinator email assigned for batch ${report.batch.code}.`);
    }

    const res = await sendEmail({
      config: smtpCfg,
      to: toStr,
      cc: ccStr || undefined,
      subject: report.subject,
      html: report.html,
    });

    if (!res.success) {
      throw new Error(res.error || 'SMTP dispatch failed');
    }

    await store.saveNotificationLog({
      id: generateUUID(),
      sender_id: profile?.id || smtpCfg.user_id,
      recipient_email: toStr,
      session_date: `${report.monthStart} to ${report.monthEnd}`,
      absentee_count: report.repeatedAbsentees.length,
      status: 'sent',
      sent_at: new Date().toISOString(),
    });

    try {
      await supabase.from('uct_notification_log').insert({
        id: generateUUID(),
        batch_id: report.batch.id,
        sender_id: profile?.id || smtpCfg.user_id,
        recipient_email: toStr,
        subject: report.subject,
        notification_type: 'monthly_summary',
        status: 'sent',
        sent_at: new Date().toISOString(),
      });
    } catch { /* ignore */ }

    setSentKeys((prev) => ({ ...prev, [report.key]: true }));
    onLogCreated?.();
  };

  const handleOpenPreview = (report: MonthlyToolReport) => {
    setPreviewReport(report);
    setEditTo(report.toRecipients.join(', '));
    setEditCc(report.ccRecipients.join(', '));
  };

  const handleSendSingle = async (
    report: MonthlyToolReport,
    customTo?: string,
    customCc?: string
  ) => {
    setSendingKey(report.key);
    try {
      await dispatchReport(report, customTo, customCc);
      toast.success(`Monthly Summary sent for ${report.batch.code} (${report.course.name})!`);
      if (previewReport?.key === report.key) setPreviewReport(null);
    } catch (err: any) {
      toast.error('Failed to send Monthly Summary', { description: err.message });
    } finally {
      setSendingKey(null);
    }
  };

  const handleApproveAndSendAll = async () => {
    const unsent = reports.filter(
      (r) => getToolConfig(r.key).active && getReportStatus(r) !== 'sent'
    );
    if (unsent.length === 0) {
      toast.info('All active monthly reports for this month have already been sent.');
      return;
    }
    setIsSendingAll(true);
    let sent = 0;
    let failed = 0;
    for (const r of unsent) {
      try {
        await dispatchReport(r);
        sent++;
      } catch (err: any) {
        failed++;
        console.error(`Failed monthly report for ${r.batch.code} (${r.course.name}):`, err);
      }
    }
    setIsSendingAll(false);
    if (sent > 0) {
      toast.success(`Approved & sent ${sent} Monthly Summary report${sent === 1 ? '' : 's'}!`);
    }
    if (failed > 0) {
      toast.error(`${failed} report(s) failed to send. Check coordinator emails & SMTP settings.`);
    }
  };

  return (
    <div className="card-meridian p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between border-b border-border pb-4 gap-4">
        <div>
          <h2 className="font-heading font-bold text-lg text-foreground flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-primary" />
            Monthly Summary Mail (End of Month)
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Per-Batch &amp; Per-Active-Course monthly report (Current Semester). Skips courses with no monthly activity.
          </p>
        </div>
      </div>

      {/* Mode Explanation Banner */}
      <div className="text-xs rounded-xl px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border bg-muted/40 border-border/80 text-muted-foreground">
        <span>
          Configure <strong className="text-foreground">Active / Deactivated</strong> and{' '}
          <strong className="text-foreground">With Approval / Without Approval (Auto)</strong> individually for each Batch &amp; Course below.
        </span>
      </div>

      {/* HOD / Higher Authority Recipients (Weekly & Monthly Reports Only — No Daily Attendance) */}
      {isAdmin && store.batches.some((b) => b.status === 'Active') && (
        <div className="rounded-2xl border border-border bg-sunken/30 p-3.5 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
            <span className="text-xs font-mono font-bold text-foreground">
              HOD / Higher Authority Recipients (Weekly &amp; Monthly Reports Only)
            </span>
            <span className="text-[11px] text-muted-foreground">
              Excluded from Daily Attendance mails &bull; Comma-separated
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {store.batches
              .filter((b) => b.status === 'Active')
              .map((b) => (
                <div key={b.id} className="flex items-center gap-2 bg-card border border-border rounded-xl px-2.5 py-1.5">
                  <span className="text-[11px] font-mono font-bold text-primary shrink-0">{b.code}</span>
                  <Input
                    type="text"
                    value={batchHodDrafts[b.id] ?? b.hod_emails ?? ''}
                    onChange={(e) => setBatchHodDrafts((prev) => ({ ...prev, [b.id]: e.target.value }))}
                    placeholder="hod@college.ac.in, principal@college.ac.in"
                    className="h-7 text-xs font-mono bg-background"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={savingHodBatchId === b.id}
                    onClick={() => handleSaveBatchHodEmails(b.id)}
                    className="h-7 text-[11px] px-2.5 shrink-0"
                  >
                    {savingHodBatchId === b.id ? 'Saving...' : 'Save'}
                  </Button>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Month Selector & Bulk Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-sunken/40 p-3.5 rounded-2xl border border-border/70">
        <div className="flex flex-wrap items-center gap-2.5">
          <Calendar className="h-4 w-4 text-primary" />
          <span className="text-xs font-mono font-semibold text-foreground">Reporting Month:</span>
          <span className="text-xs font-mono px-2.5 py-1 rounded-lg bg-primary/10 text-primary font-bold border border-primary/20">
            {monthRange.monthLabel}
          </span>
          <Input
            type="month"
            value={refMonth}
            onChange={(e) => e.target.value && setRefMonth(e.target.value)}
            className="w-40 h-8 text-xs font-mono bg-background"
            title="Pick the month for the Monthly Summary"
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              const d = new Date();
              d.setMonth(d.getMonth() - 1);
              setRefMonth(
                `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
              );
            }}
            className="h-8 text-[11px] font-mono rounded-xl"
          >
            Previous Month
          </Button>
        </div>

        {reports.length > 0 && (
          <Button
            size="sm"
            onClick={handleApproveAndSendAll}
            disabled={isSendingAll}
            className="bg-primary text-primary-foreground text-xs font-semibold shadow-xs"
          >
            {isSendingAll ? (
              <>
                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> Sending All...
              </>
            ) : (
              <>
                <Check className="h-3.5 w-3.5 mr-1.5" /> Approve &amp; Send All (
                {reports.filter((r) => getToolConfig(r.key).active && getReportStatus(r) !== 'sent').length})
              </>
            )}
          </Button>
        )}
      </div>

      {/* Reports List */}
      {reports.length === 0 ? (
        <div className="p-8 text-center border border-dashed border-border rounded-2xl bg-sunken/10 space-y-1.5">
          <CalendarDays className="h-7 w-7 text-muted-foreground/40 mx-auto" />
          <p className="text-xs font-semibold text-foreground">
            No batch/course activity recorded for {monthRange.monthLabel}.
          </p>
          <p className="text-[11px] text-muted-foreground">
            Per the Activity Gate rule, Monthly Summary emails are only generated for courses with sessions, trainer logs, or assessments during that month.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {reports.map((r) => {
            const status = getReportStatus(r);
            const toolCfg = getToolConfig(r.key);
            const isToolActive = toolCfg.active;
            const isSavingThisTool = savingToolKey === r.key;
            return (
              <div
                key={r.key}
                className={`rounded-2xl border p-4 space-y-3 transition-all ${
                  isToolActive
                    ? 'border-border bg-card hover:border-primary/30'
                    : 'border-border/60 bg-muted/20 opacity-80'
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-heading font-bold text-sm text-foreground">{r.batch.code}</span>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-primary/10 text-primary font-semibold">
                        Sem {r.semester}
                      </span>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-accent/15 text-accent font-semibold">
                        {r.course.name} ({r.course.code})
                      </span>
                      {!isToolActive ? (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-destructive/15 text-destructive border border-destructive/25 font-bold">
                          Deactivated
                        </span>
                      ) : status === 'sent' ? (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-success/15 text-success border border-success/25 font-bold flex items-center gap-1">
                          <CheckCircle2 className="h-3 w-3" /> Sent
                        </span>
                      ) : status === 'pending_approval' ? (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-warning/15 text-warning border border-warning/25 font-bold flex items-center gap-1">
                          <Clock className="h-3 w-3" /> Pending Approval
                        </span>
                      ) : (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-semibold">
                          Ready to Review
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground font-mono flex flex-wrap gap-x-3 gap-y-0.5">
                      <span>Students: <strong className="text-foreground">{r.totalStudents}</strong></span>
                      <span>Att: <strong className="text-foreground">{r.overallAttendancePct !== null ? `${r.overallAttendancePct}%` : '—'}</strong></span>
                      <span>Hrs: <strong className="text-foreground">{r.totalHoursDelivered} hrs</strong></span>
                      <span>Risk Flagged: <strong className={r.riskRows.length > 0 ? 'text-destructive' : 'text-success'}>{r.riskRows.length}</strong></span>
                    </div>
                    <div className="text-[11px] text-muted-foreground truncate">
                      <strong>TO:</strong> {r.toRecipients.join(', ') || 'No College Coordinator email'}
                      {r.ccRecipients.length > 0 && (
                        <> &bull; <strong>CC:</strong> {r.ccRecipients.join(', ')}</>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleOpenPreview(r)}
                      className="h-8 text-xs rounded-xl"
                    >
                      <Eye className="h-3.5 w-3.5 mr-1" /> Preview
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => handleSendSingle(r)}
                      disabled={sendingKey === r.key || isSendingAll || !isToolActive}
                      className="h-8 text-xs rounded-xl bg-primary text-primary-foreground"
                    >
                      {sendingKey === r.key ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> Sending...
                        </>
                      ) : (
                        <>
                          <Send className="h-3.5 w-3.5 mr-1" /> {status === 'sent' ? 'Resend' : 'Approve & Send'}
                        </>
                      )}
                    </Button>
                  </div>
                </div>

                {/* Per-Batch & Per-Course Controls */}
                {isAdmin && (
                  <div className="pt-2.5 border-t border-border/60 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-mono font-semibold text-muted-foreground uppercase">
                        Course Status:
                      </span>
                      <div className="flex items-center gap-1 bg-sunken p-1 rounded-xl border border-border">
                        <button
                          type="button"
                          disabled={isSavingThisTool}
                          onClick={() => handleToolConfigChange(r, { active: true })}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer disabled:opacity-50 ${
                            toolCfg.active
                              ? 'bg-success text-white shadow-xs'
                              : 'text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          Active
                        </button>
                        <button
                          type="button"
                          disabled={isSavingThisTool}
                          onClick={() => handleToolConfigChange(r, { active: false })}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer disabled:opacity-50 ${
                            !toolCfg.active
                              ? 'bg-destructive text-white shadow-xs'
                              : 'text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          Deactivated
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-mono font-semibold text-muted-foreground uppercase">
                        Month-End Mode:
                      </span>
                      <div className="flex items-center gap-1 bg-sunken p-1 rounded-xl border border-border">
                        <button
                          type="button"
                          disabled={isSavingThisTool || !isToolActive}
                          onClick={() => handleToolConfigChange(r, { mode: 'with_approval' })}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer flex items-center gap-1 disabled:opacity-50 ${
                            toolCfg.mode === 'with_approval'
                              ? 'bg-primary text-primary-foreground shadow-xs'
                              : 'text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          <ShieldCheck className="h-3 w-3" /> With Approval
                        </button>
                        <button
                          type="button"
                          disabled={isSavingThisTool || !isToolActive}
                          onClick={() => handleToolConfigChange(r, { mode: 'without_approval' })}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer flex items-center gap-1 disabled:opacity-50 ${
                            toolCfg.mode === 'without_approval'
                              ? 'bg-accent text-accent-foreground shadow-xs'
                              : 'text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          <Send className="h-3 w-3" /> Without Approval (Auto)
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Email Preview & Approval Modal */}
      {previewReport && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-card border border-border rounded-2xl shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col my-auto overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-4 border-b border-border bg-card shrink-0">
              <div>
                <h3 className="text-base font-bold font-heading text-foreground">
                  Monthly Summary Preview &mdash; {previewReport.batch.code} ({previewReport.course.name})
                </h3>
                <p className="text-xs text-muted-foreground font-mono">{previewReport.subject}</p>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setPreviewReport(null)} className="h-8 w-8 rounded-full">
                <X className="h-4 w-4" />
              </Button>
            </div>

            {/* Editable TO / CC */}
            <div className="p-3.5 bg-muted/30 border-b border-border grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs shrink-0">
              <div>
                <label className="text-[10px] font-mono uppercase text-muted-foreground font-semibold">TO (College Coordinator)</label>
                <Input value={editTo} onChange={(e) => setEditTo(e.target.value)} className="mt-1 h-8 text-xs font-mono bg-background" />
              </div>
              <div>
                <label className="text-[10px] font-mono uppercase text-muted-foreground font-semibold">CC (Trainer, Admin, CEO)</label>
                <Input value={editCc} onChange={(e) => setEditCc(e.target.value)} className="mt-1 h-8 text-xs font-mono bg-background" />
              </div>
            </div>

            {/* HTML Preview */}
            <div className="flex-1 overflow-hidden bg-slate-100">
              <iframe
                title="Monthly Summary Email Preview"
                srcDoc={previewReport.html}
                className="w-full h-[58vh] border-0"
              />
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-border bg-card flex justify-end gap-2 shrink-0">
              <Button variant="outline" onClick={() => setPreviewReport(null)}>
                Close
              </Button>
              <Button
                onClick={() => handleSendSingle(previewReport, editTo, editCc)}
                disabled={sendingKey === previewReport.key}
                className="bg-primary text-primary-foreground font-semibold"
              >
                {sendingKey === previewReport.key ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> Sending...
                  </>
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5 mr-1.5" /> Approve &amp; Send Email
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
