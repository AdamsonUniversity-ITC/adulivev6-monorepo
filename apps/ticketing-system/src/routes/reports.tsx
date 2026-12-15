import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CircleHelp } from "lucide-react";
import { Fragment, useEffect, useMemo, useState } from "react";

import { AccessDeniedState } from "@/components/access-denied-state";
import { LoadingState } from "@/components/loading-state";
import { PageShell } from "@/components/page-shell";
import { PriorityBadge, StatusBadge } from "@/components/ticket-badges";
import { requireReportsAccess } from "@/lib/admin-guards";
import {
  fetchCurrentBoard,
  fetchTatReport,
  type TatStaffReport,
  type TatSummary,
} from "@/lib/aduts-api";
import { getAxiosStatus } from "@/lib/axios-status";
import { formatDuration } from "@/lib/format-duration";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Label } from "@repo/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@repo/ui/components/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@repo/ui/components/tooltip";

import { ReportDatePicker, parseReportDate } from "./-report-date-picker";
import { ReportDemandTab } from "./-report-demand";
import { ReportServiceTab } from "./-report-service";

export const Route = createFileRoute("/reports")({
  beforeLoad: async ({ context }) => {
    await requireReportsAccess(context.queryClient);
  },
  component: ReportsPage,
});

/** Exact decimal hours, shown on hover for anyone who wants the raw figure. */
function exactHours(value: number | null | undefined) {
  if (value === null || value === undefined) return undefined;
  return `${value.toFixed(2)} hours`;
}

function MetricInfo({ label }: { label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className="text-muted-foreground hover:text-foreground inline-flex shrink-0"
          aria-label={`About ${label}`}
        >
          <CircleHelp className="size-3.5" aria-hidden />
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-64 text-left">
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

function MetricLabel({
  title,
  tip,
  className = "text-sm font-medium",
}: {
  title: string;
  tip: string;
  className?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <span>{title}</span>
      <MetricInfo label={tip} />
    </span>
  );
}

function MetricCard({
  title,
  tip,
  summary,
  description,
  footnote,
}: {
  title: string;
  tip: string;
  summary?: TatSummary;
  description: string;
  footnote?: string;
}) {
  return (
    <Card className="shadow-sm">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium">
          <MetricLabel title={title} tip={tip} />
        </CardTitle>
        <p
          className="text-2xl font-semibold tabular-nums"
          title={exactHours(summary?.avg)}
        >
          {formatDuration(summary?.avg)}
        </p>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="text-muted-foreground space-y-1 text-sm">
        <p>Median {formatDuration(summary?.median)}</p>
        <p>n={summary?.count ?? 0}</p>
        {footnote ? <p>{footnote}</p> : null}
      </CardContent>
    </Card>
  );
}

function StaffMetric({
  title,
  tip,
  summary,
}: {
  title: string;
  tip: string;
  summary?: TatSummary;
}) {
  return (
    <div className="space-y-1">
      <p className="text-muted-foreground text-xs font-medium uppercase">
        <MetricLabel
          title={title}
          tip={tip}
          className="text-muted-foreground text-xs font-medium uppercase"
        />
      </p>
      <p className="text-lg font-semibold tabular-nums">
        {formatDuration(summary?.avg)}
      </p>
      <p className="text-muted-foreground text-xs">
        Median {formatDuration(summary?.median)} · n={summary?.count ?? 0}
      </p>
    </div>
  );
}

function StaffTatCard({ staff }: { staff: TatStaffReport }) {
  return (
    <Card className="shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base">
              {staff.name?.trim() || "Unknown"}
            </CardTitle>
            <CardDescription>
              Solely assigned tickets in this filter:{" "}
              <span className="text-foreground font-medium tabular-nums">
                {staff.ticket_count}
              </span>
              {staff.shared && staff.shared.shared_count > 0 ? (
                <>
                  {" · shared: "}
                  <span className="text-foreground font-medium tabular-nums">
                    {staff.shared.shared_count}
                  </span>
                </>
              ) : null}
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <StaffMetric
          title="Assigned → Resolved"
          tip="Hours from the last time this person was assigned the ticket until it was marked resolved. Excludes cancelled tickets."
          summary={staff.overall.assigned_to_resolved}
        />
        <StaffMetric
          title="Assigned → Closed"
          tip="Hours from the last time this person was assigned the ticket until it was closed. Excludes cancelled tickets."
          summary={staff.overall.assigned_to_closed}
        />
        <StaffMetric
          title="First Response"
          tip="Average time from ticket creation until the first staff public reply on tickets currently assigned to this person."
          summary={staff.overall.first_response}
        />
        <div className="space-y-1">
          <p className="text-muted-foreground text-xs font-medium uppercase">
            <MetricLabel
              title="Open dwell"
              tip="Average time these tickets spent in Open status."
              className="text-muted-foreground text-xs font-medium uppercase"
            />
          </p>
          <p className="tabular-nums">
            {formatDuration(staff.per_status.open?.avg)}
          </p>
        </div>
        <div className="space-y-1">
          <p className="text-muted-foreground text-xs font-medium uppercase">
            <MetricLabel
              title="In Progress dwell"
              tip="Average time these tickets spent In Progress."
              className="text-muted-foreground text-xs font-medium uppercase"
            />
          </p>
          <p className="tabular-nums">
            {formatDuration(staff.per_status.in_progress?.avg)}
          </p>
        </div>
        <div className="space-y-1">
          <p className="text-muted-foreground text-xs font-medium uppercase">
            <MetricLabel
              title="Resolved dwell"
              tip="Average time these tickets remained Resolved before closing."
              className="text-muted-foreground text-xs font-medium uppercase"
            />
          </p>
          <p className="tabular-nums">
            {formatDuration(staff.per_status.resolved?.avg)}
          </p>
        </div>
        {staff.shared && staff.shared.shared_count > 0 ? (
          <div className="space-y-1 sm:col-span-2 xl:col-span-3">
            <p className="text-muted-foreground text-xs font-medium uppercase">
              <MetricLabel
                title="Shared work · own handling time"
                tip="On shared tickets, hours from when this person was brought in until they signed off."
                className="text-muted-foreground text-xs font-medium uppercase"
              />
            </p>
            <p className="text-lg font-semibold tabular-nums">
              {formatDuration(staff.shared.handling_time.avg)}
            </p>
            <p className="text-muted-foreground text-xs">
              Median {formatDuration(staff.shared.handling_time.median)} · n=
              {staff.shared.handling_time.count}
              {staff.shared.pending_count > 0
                ? ` · ${staff.shared.pending_count} awaiting sign-off`
                : null}
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function ReportsPage() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [page, setPage] = useState(1);

  const boardQuery = useQuery({
    queryKey: ["aduts", "board"],
    queryFn: fetchCurrentBoard,
  });

  const reportQuery = useQuery({
    queryKey: [
      "aduts",
      "reports",
      "tat",
      from,
      to,
      sectionId,
      categoryId,
      page,
    ],
    queryFn: () =>
      fetchTatReport({
        from: from || undefined,
        to: to || undefined,
        section_id: sectionId ? Number(sectionId) : undefined,
        category_id: categoryId ? Number(categoryId) : undefined,
        page,
        per_page: 20,
      }),
  });

  const report = reportQuery.data;
  const meta = report?.per_application.meta;
  const scope = report?.scope;
  const isAdminScope = scope?.is_admin !== false;

  const sectionOptions = useMemo(() => {
    const sections = boardQuery.data?.sections ?? [];
    const allowed = scope?.allowed_section_ids ?? [];
    if (isAdminScope || allowed.length === 0) {
      return sections;
    }
    const allowedSet = new Set(allowed);
    return sections.filter((section) => allowedSet.has(section.id));
  }, [boardQuery.data?.sections, isAdminScope, scope?.allowed_section_ids]);

  const { headStaff, workingStaff } = useMemo(() => {
    const all = report?.per_staff ?? [];
    return {
      headStaff: all.filter((staff) => staff.is_section_head === true),
      workingStaff: all.filter((staff) => staff.is_section_head !== true),
    };
  }, [report?.per_staff]);

  useEffect(() => {
    if (isAdminScope) return;
    if (sectionOptions.length === 1) {
      const onlyId = String(sectionOptions[0]!.id);
      if (sectionId !== onlyId) {
        setSectionId(onlyId);
        setPage(1);
      }
      return;
    }
    if (
      sectionId &&
      !sectionOptions.some((section) => String(section.id) === sectionId)
    ) {
      setSectionId("");
      setPage(1);
    }
  }, [isAdminScope, sectionId, sectionOptions]);

  const showAllSectionsOption =
    isAdminScope || sectionOptions.length > 1;

  const forbidden =
    (boardQuery.isError && getAxiosStatus(boardQuery.error) === 403) ||
    (reportQuery.isError && getAxiosStatus(reportQuery.error) === 403);

  if (forbidden) {
    return (
      <AccessDeniedState
        description="You do not have permission to view reports."
        backTo="/"
        backLabel="Back to home"
      />
    );
  }

  return (
    <PageShell
      width="wide"
      title="Reports"
      description="Turnaround time by status, overall resolution, per staff, and per ticket."
    >
      <div className="space-y-6">
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle>Filters</CardTitle>
            <CardDescription>
              Filter by ticket created date, section, or category.
              {!isAdminScope
                ? " Section heads only see their own section(s)."
                : ""}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-2">
                <Label htmlFor="tat-from">From</Label>
                <ReportDatePicker
                  id="tat-from"
                  value={from}
                  onChange={(value) => {
                    setFrom(value ?? "");
                    setPage(1);
                  }}
                  placeholder="Start date"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="tat-to">To</Label>
                <ReportDatePicker
                  id="tat-to"
                  value={to}
                  onChange={(value) => {
                    setTo(value ?? "");
                    setPage(1);
                  }}
                  placeholder="End date"
                  disabledDate={(date) => {
                    const fromDate = parseReportDate(from);
                    if (!fromDate) return false;
                    return date < fromDate;
                  }}
                />
              </div>
              <div className="space-y-2">
                <Label>Section</Label>
                <Select
                  value={sectionId || "all"}
                  onValueChange={(value) => {
                    setSectionId(value === "all" ? "" : value);
                    setPage(1);
                  }}
                  disabled={!isAdminScope && sectionOptions.length <= 1}
                >
                  <SelectTrigger className="shadow-xs">
                    <SelectValue placeholder="All sections" />
                  </SelectTrigger>
                  <SelectContent>
                    {showAllSectionsOption ? (
                      <SelectItem value="all">
                        {isAdminScope
                          ? "All sections"
                          : "All my sections"}
                      </SelectItem>
                    ) : null}
                    {sectionOptions.map((section) => (
                      <SelectItem key={section.id} value={String(section.id)}>
                        {section.section_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Category</Label>
                <Select
                  value={categoryId || "all"}
                  onValueChange={(value) => {
                    setCategoryId(value === "all" ? "" : value);
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="shadow-xs">
                    <SelectValue placeholder="All categories" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All categories</SelectItem>
                    {(boardQuery.data?.categories ?? []).map((category) => (
                      <SelectItem key={category.id} value={String(category.id)}>
                        {category.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {reportQuery.isLoading ? (
          <LoadingState label="Loading report…" />
        ) : null}
        {reportQuery.isError ? (
          <p className="text-destructive text-sm">Could not load TAT report.</p>
        ) : null}

        {report ? (
          <Tabs defaultValue="turnaround" className="gap-6">
            <TabsList>
              <TabsTrigger value="turnaround">Turnaround</TabsTrigger>
              <TabsTrigger value="demand">Demand</TabsTrigger>
              <TabsTrigger value="service">Service and quality</TabsTrigger>
            </TabsList>

            <TabsContent value="turnaround" className="space-y-6">
            <div>
              <h2 className="mb-3 text-sm font-semibold tracking-wide uppercase">
                Section performance
              </h2>
              <p className="text-muted-foreground mb-3 text-sm">
                Section-level turnaround from ticket creation through handoff,
                resolution, and close.
              </p>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <MetricCard
                  title="Create → Resolved"
                  tip="Average hours from ticket creation until marked resolved. Excludes cancelled tickets."
                  summary={report.overall.create_to_resolved}
                  description="Average time from creation until marked resolved. Excludes cancelled tickets."
                />
                <MetricCard
                  title="Create → Closed"
                  tip="Average hours from ticket creation until closed. Excludes cancelled tickets."
                  summary={report.overall.create_to_closed}
                  description="Average time from creation until closed. Excludes cancelled tickets."
                />
                <MetricCard
                  title="First Response"
                  tip="Average hours from ticket creation until the first staff public reply."
                  summary={report.overall.first_response}
                  description="Average time from creation until the first staff public reply."
                />
                <MetricCard
                  title="Time to Assignment"
                  tip="Average hours from ticket creation until the first handoff from the section head to working staff."
                  summary={report.assignment_time}
                  description="Average wait from creation until a section head assigns the ticket to staff."
                  footnote={`${report.assignment_time.pending_count ?? 0} awaiting assignment`}
                />
              </div>
            </div>

            <div>
              <h2 className="mb-3 text-sm font-semibold tracking-wide uppercase">
                Per Status Dwell
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <MetricCard
                  title="Open"
                  tip="Average hours tickets spend in Open status before moving on."
                  summary={report.per_status.open}
                  description="Average time tickets spend in Open status."
                />
                <MetricCard
                  title="In Progress"
                  tip="Average hours tickets spend In Progress before moving on."
                  summary={report.per_status.in_progress}
                  description="Average time tickets spend In Progress."
                />
                <MetricCard
                  title="Resolved"
                  tip="Average hours tickets remain Resolved before closing."
                  summary={report.per_status.resolved}
                  description="Average time tickets remain Resolved before closing."
                />
              </div>
            </div>

            <div>
              <h2 className="mb-3 text-sm font-semibold tracking-wide uppercase">
                Section head performance
              </h2>
              <p className="text-muted-foreground mb-3 text-sm">
                Per section head. Clocks start when the ticket was last
                assigned to them. Shared tickets are counted separately from
                when each person was brought in until they signed off.
              </p>
              {headStaff.length > 0 ? (
                <div className="space-y-4">
                  {headStaff.map((staff) => (
                    <StaffTatCard key={staff.user_id} staff={staff} />
                  ))}
                </div>
              ) : (
                <Card className="shadow-sm">
                  <CardContent className="text-muted-foreground py-8 text-center text-sm">
                    No section heads in this scope.
                  </CardContent>
                </Card>
              )}
            </div>

            <div>
              <h2 className="mb-3 text-sm font-semibold tracking-wide uppercase">
                Staff performance
              </h2>
              <p className="text-muted-foreground mb-3 text-sm">
                Per working staff member. Clocks start when the ticket was last
                assigned to them. Shared tickets are counted separately from
                when each person was brought in until they signed off.
              </p>
              {workingStaff.length > 0 ? (
                <div className="space-y-4">
                  {workingStaff.map((staff) => (
                    <StaffTatCard key={staff.user_id} staff={staff} />
                  ))}
                </div>
              ) : (
                <Card className="shadow-sm">
                  <CardContent className="text-muted-foreground py-8 text-center text-sm">
                    No section staff in this scope.
                  </CardContent>
                </Card>
              )}
            </div>

            <Card className="shadow-sm">
              <CardHeader>
                <CardTitle>Per Application</CardTitle>
                <CardDescription>
                  TAT fields for each ticket in the filtered set.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[56rem] text-left text-sm">
                    <thead className="bg-muted/40 text-muted-foreground border-y text-xs tracking-wide uppercase">
                      <tr>
                        <th className="px-4 py-3 font-medium">Ticket</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium">Priority</th>
                        <th className="px-4 py-3 font-medium">Open</th>
                        <th className="px-4 py-3 font-medium">In Progress</th>
                        <th className="px-4 py-3 font-medium">Resolve</th>
                        <th className="px-4 py-3 font-medium">Close</th>
                        <th className="px-4 py-3 font-medium">Cancel</th>
                        <th className="px-4 py-3 font-medium">1st Resp.</th>
                        <th className="px-4 py-3 font-medium">Assign</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {report.per_application.data.map((row) => (
                        <Fragment key={row.id}>
                        <tr className="hover:bg-muted/30">
                          <td className="px-4 py-3">
                            <Link
                              to="/tickets/$ticketNumber"
                              params={{ ticketNumber: row.ticket_number }}
                              className="text-primary font-medium hover:underline"
                            >
                              {row.ticket_number}
                            </Link>
                            <p className="text-muted-foreground mt-0.5 max-w-[16rem] truncate text-xs">
                              {row.title}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge status={row.status} />
                          </td>
                          <td className="px-4 py-3">
                            <PriorityBadge priority={row.priority} />
                          </td>
                          <td className="px-4 py-3 tabular-nums">
                            {formatDuration(row.status_hours.open)}
                          </td>
                          <td className="px-4 py-3 tabular-nums">
                            {formatDuration(row.status_hours.in_progress)}
                          </td>
                          <td className="px-4 py-3 tabular-nums">
                            {formatDuration(row.resolve_hours)}
                          </td>
                          <td className="px-4 py-3 tabular-nums">
                            {formatDuration(row.close_hours)}
                          </td>
                          <td className="px-4 py-3 tabular-nums">
                            {formatDuration(row.cancel_hours)}
                          </td>
                          <td className="px-4 py-3 tabular-nums">
                            {formatDuration(row.first_response_hours)}
                          </td>
                          <td className="px-4 py-3 tabular-nums">
                            {formatDuration(row.assignment_hours)}
                          </td>
                        </tr>
                        {(row.shares ?? []).map((share) => (
                          <tr
                            key={`${row.id}-${share.section_id}`}
                            className="bg-muted/20 text-xs"
                          >
                            <td className="text-muted-foreground py-2 pr-4 pl-10">
                              {share.name?.trim() ||
                                share.section_name ||
                                "Unassigned"}
                              {share.is_owner ? " · owner" : ""}
                            </td>
                            <td
                              className="text-muted-foreground py-2"
                              colSpan={8}
                            >
                              {share.resolved_at
                                ? `Signed off in ${formatDuration(share.handling_hours)}`
                                : "Awaiting sign-off"}
                            </td>
                            <td className="px-4 py-2 tabular-nums">
                              {formatDuration(share.handling_hours)}
                            </td>
                          </tr>
                        ))}
                        </Fragment>
                      ))}
                      {report.per_application.data.length === 0 ? (
                        <tr>
                          <td
                            colSpan={10}
                            className="text-muted-foreground px-4 py-8 text-center"
                          >
                            No tickets in this range.
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>

                {meta && meta.last_page > 1 ? (
                  <div className="flex items-center justify-between border-t px-4 py-3">
                    <p className="text-muted-foreground text-sm">
                      Page {meta.current_page} of {meta.last_page} ·{" "}
                      {meta.total} tickets
                    </p>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                      >
                        Previous
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={page >= meta.last_page}
                        onClick={() => setPage((p) => p + 1)}
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                ) : null}
              </CardContent>
            </Card>
            </TabsContent>

            <TabsContent value="demand">
              <ReportDemandTab report={report} />
            </TabsContent>

            <TabsContent value="service">
              <ReportServiceTab report={report} />
            </TabsContent>
          </Tabs>
        ) : null}
      </div>
    </PageShell>
  );
}
