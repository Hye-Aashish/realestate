import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { FollowUpStatus, PermissionCode, RoleCode, UnitStatus } from '@realestate/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';

@Injectable()
export class OperationsService {
  constructor(private readonly prisma: PrismaService) {}

  private canViewAllSites(user: AuthenticatedUser) {
    return (
      user.roleCode === RoleCode.HEAD_OFFICE ||
      user.permissions?.includes(PermissionCode.PROJECTS_VIEW_ALL)
    );
  }

  private assertProjectAccess(user: AuthenticatedUser, projectId: string) {
    if (!this.canViewAllSites(user) && !user.siteIds.includes(projectId)) {
      throw new ForbiddenException('Project not assigned to your account');
    }
  }

  private scopeWhere(user: AuthenticatedUser, projectId?: string) {
    if (projectId) {
      this.assertProjectAccess(user, projectId);
      return { projectId };
    }
    if (this.canViewAllSites(user)) {
      return {};
    }
    return { projectId: { in: user.siteIds } };
  }

  // ==================== MANAGEMENT DASHBOARDS (OVERALL / SITE-WISE / EMPLOYEE-WISE) ====================

  async getDashboards(user: AuthenticatedUser) {
    const canViewAll =
      user.roleCode === RoleCode.HEAD_OFFICE ||
      user.permissions?.includes(PermissionCode.PROJECTS_VIEW_ALL);
    const projectFilter = canViewAll ? {} : { id: { in: user.siteIds } };
    const scopedFilter = canViewAll ? {} : { projectId: { in: user.siteIds } };

    const [
      projects,
      leads,
      visits,
      followUps,
      bookings,
      units,
      employees,
      interactions,
      stages,
      tickets,
      constructionUpdates,
    ] = await Promise.all([
      this.prisma.project.findMany({
        where: { isActive: true, ...projectFilter },
        orderBy: { code: 'asc' },
      }),
      this.prisma.lead.findMany({
        where: scopedFilter,
        include: {
          source: { select: { code: true, name: true } },
          customer: { select: { id: true, fullName: true, customerCode: true, primaryPhone: true } },
          project: { select: { name: true } },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.siteVisit.findMany({
        where: scopedFilter,
        include: {
          customer: { select: { id: true, fullName: true, primaryPhone: true } },
          project: { select: { name: true } },
          attendedBy: { select: { fullName: true } },
        },
        orderBy: { scheduledAt: 'asc' },
      }),
      this.prisma.followUp.findMany({ where: scopedFilter }),
      this.prisma.booking.findMany({
        where: scopedFilter,
        include: {
          customer: { select: { fullName: true, customerCode: true } },
          project: { select: { name: true } },
          unit: { select: { unitNumber: true, unitType: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.unit.findMany({ where: scopedFilter }),
      this.prisma.user.findMany({
        where: canViewAll
          ? { isActive: true }
          : { isActive: true, siteAccesses: { some: { projectId: { in: user.siteIds } } } },
        select: {
          id: true,
          employeeCode: true,
          fullName: true,
          role: { select: { name: true, code: true } },
        },
      }),
      this.prisma.interactionLog.findMany({
        where: scopedFilter,
        include: {
          customer: { select: { id: true, fullName: true } },
          project: { select: { name: true } },
          employee: { select: { fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.pipelineStageConfig.findMany({ orderBy: { order: 'asc' } }),
      this.prisma.supportTicket.findMany({
        where: scopedFilter,
        include: {
          customer: { select: { fullName: true } },
          project: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.constructionUpdate.findMany({
        where: scopedFilter,
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const activeBookings = bookings.filter((b) => b.status !== 'CANCELLED');
    const totalDealValue = activeBookings.reduce((s, b) => s + b.totalDealAmount, 0);
    const totalCollected = activeBookings.reduce((s, b) => s + b.paidAmount, 0);
    const totalOutstanding = Math.max(0, totalDealValue - totalCollected);

    const activeLeads = leads.filter((l) => l.status === 'ACTIVE').length;
    const wonLeads = leads.filter((l) => l.status === 'WON').length;
    const lostLeads = leads.filter((l) => l.status === 'LOST').length;
    const repeatVisits = leads.filter((l) => l.isCrossSiteRevisit).length;
    const pendingFollowUps = followUps.filter(
      (f) => f.status === FollowUpStatus.PENDING || f.status === FollowUpStatus.MISSED,
    ).length;
    const overdueFollowUps = followUps.filter((f) => f.status === FollowUpStatus.MISSED).length;
    const marketingLeads = leads.filter((l) =>
      ['WEBSITE', 'FACEBOOK', 'INSTAGRAM', 'HOARDING'].includes(l.source.code),
    ).length;

    const availableUnits = units.filter((u) => u.status === UnitStatus.AVAILABLE).length;
    const reservedUnits = units.filter((u) => u.status === UnitStatus.RESERVED).length;
    const bookedUnits = units.filter((u) => u.status === UnitStatus.BOOKED).length;
    const soldUnits = units.filter((u) => u.status === UnitStatus.SOLD).length;

    const openTickets = tickets.filter(
      (t) => t.status === 'OPEN' || t.status === 'IN_PROGRESS',
    ).length;
    const overdueTickets = tickets.filter(
      (t) =>
        (t.status === 'OPEN' || t.status === 'IN_PROGRESS') && new Date(t.slaDueAt) < new Date(),
    ).length;

    const constructionByProject = projects.map((p) => {
      const latest = constructionUpdates.find((cu) => cu.projectId === p.id);
      return {
        projectId: p.id,
        code: p.code,
        name: p.name,
        city: p.city,
        progressPercent: latest?.progressPercent ?? 0,
        milestoneTitle: latest?.milestoneTitle ?? 'Planning / Foundation',
        expectedCompletion: p.expectedCompletion || 'TBD',
      };
    });
    const activeConstructionProjects = constructionByProject.filter((c) => c.progressPercent > 0);
    const avgConstructionPercent =
      activeConstructionProjects.length > 0
        ? Math.round(
            activeConstructionProjects.reduce((s, c) => s + c.progressPercent, 0) /
              activeConstructionProjects.length,
          )
        : 0;

    const overall = {
      totalSites: projects.length,
      totalLeads: leads.length,
      activeLeads,
      wonLeads,
      lostLeads,
      totalVisits: visits.length,
      completedVisits: visits.filter((v) => v.status === 'COMPLETED').length,
      repeatSiteVisits: repeatVisits,
      totalBookings: activeBookings.length,
      totalDealValue,
      totalCollected,
      totalOutstanding,
      collectionPercent:
        totalDealValue > 0 ? Math.round((totalCollected / totalDealValue) * 100) : 0,
      conversionRate:
        leads.length > 0 ? Number(((activeBookings.length / leads.length) * 100).toFixed(1)) : 0,
      pendingFollowUps,
      overdueFollowUps,
      marketingLeads,
      totalUnits: units.length,
      availableUnits,
      reservedUnits,
      bookedUnits,
      soldUnits,
      bookedOrSoldUnits: bookedUnits + soldUnits,
      openTickets,
      overdueTickets,
      avgConstructionPercent,
    };

    const funnelBreakdown = stages.map((st) => {
      const count = leads.filter((l) => l.stage === st.code).length;
      return {
        order: st.order,
        code: st.code,
        name: st.name,
        color: st.color || '#A02B2D',
        count,
        percent: leads.length > 0 ? Math.round((count / leads.length) * 100) : 0,
      };
    });

    const sourceMap = new Map<string, { name: string; total: number; won: number; hot: number }>();
    for (const l of leads) {
      const key = l.source.name;
      const entry = sourceMap.get(key) || { name: key, total: 0, won: 0, hot: 0 };
      entry.total++;
      if (l.status === 'WON') entry.won++;
      if (l.priority === 'HOT' || l.priority === 'URGENT') entry.hot++;
      sourceMap.set(key, entry);
    }
    const sourceBreakdown = Array.from(sourceMap.values()).sort((a, b) => b.total - a.total);

    const siteWise = projects.map((p) => {
      const pLeads = leads.filter((l) => l.projectId === p.id);
      const pVisits = visits.filter((v) => v.projectId === p.id);
      const pBookings = activeBookings.filter((b) => b.projectId === p.id);
      const pUnits = units.filter((u) => u.projectId === p.id);
      const revenue = pBookings.reduce((s, b) => s + b.totalDealAmount, 0);
      const collected = pBookings.reduce((s, b) => s + b.paidAmount, 0);

      return {
        projectId: p.id,
        code: p.code,
        name: p.name,
        city: p.city,
        leads: pLeads.length,
        visits: pVisits.length,
        bookings: pBookings.length,
        revenue,
        collected,
        availableUnits: pUnits.filter((u) => u.status === UnitStatus.AVAILABLE).length,
        totalUnits: pUnits.length,
        conversionRate:
          pLeads.length > 0 ? Number(((pBookings.length / pLeads.length) * 100).toFixed(1)) : 0,
      };
    });

    const employeeWise = employees.map((emp) => {
      const eLeads = leads.filter((l) => l.assignedToId === emp.id);
      const eCalls = interactions.filter((i) => i.employeeId === emp.id);
      const eFollowUps = followUps.filter((f) => f.assignedToId === emp.id);
      const eVisits = visits.filter((v) => v.attendedById === emp.id);
      const eBookings = activeBookings.filter((b) => b.executiveId === emp.id);
      const revenue = eBookings.reduce((s, b) => s + b.totalDealAmount, 0);

      return {
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        fullName: emp.fullName,
        roleName: emp.role.name,
        leadsAssigned: eLeads.length,
        interactions: eCalls.length,
        followUps: eFollowUps.length,
        siteVisits: eVisits.length,
        bookings: eBookings.length,
        revenue,
        conversionRate:
          eLeads.length > 0 ? Number(((eBookings.length / eLeads.length) * 100).toFixed(1)) : 0,
      };
    });

    const recentActivity = {
      recentBookings: activeBookings.slice(0, 5).map((b) => ({
        id: b.id,
        bookingCode: b.bookingCode,
        customerName: b.customer.fullName,
        projectName: b.project.name,
        unitNumber: b.unit.unitNumber,
        unitType: b.unit.unitType,
        totalDealAmount: b.totalDealAmount,
        paidAmount: b.paidAmount,
        status: b.status,
      })),
      recentInteractions: interactions.slice(0, 6).map((i) => ({
        id: i.id,
        customerId: i.customer.id,
        customerName: i.customer.fullName,
        projectName: i.project.name,
        employeeName: i.employee?.fullName || 'System',
        channel: i.channel,
        summary: i.summary,
        createdAt: i.createdAt,
      })),
      upcomingVisits: visits
        .filter((v) => v.status === 'SCHEDULED')
        .slice(0, 5)
        .map((v) => ({
          id: v.id,
          customerId: v.customer.id,
          customerName: v.customer.fullName,
          phone: v.customer.primaryPhone,
          projectName: v.project.name,
          attendedBy: v.attendedBy.fullName,
          scheduledAt: v.scheduledAt,
        })),
      openSupportTickets: tickets
        .filter((t) => t.status === 'OPEN' || t.status === 'IN_PROGRESS')
        .slice(0, 4)
        .map((t) => ({
          id: t.id,
          ticketCode: t.ticketCode,
          subject: t.subject,
          customerName: t.customer.fullName,
          projectName: t.project.name,
          priority: t.priority,
          status: t.status,
          slaDueAt: t.slaDueAt,
        })),
      crossSiteBuyers: leads
        .filter((l) => l.isCrossSiteRevisit)
        .slice(0, 5)
        .map((l) => ({
          leadId: l.id,
          customerId: l.customer.id,
          customerCode: l.customer.customerCode,
          customerName: l.customer.fullName,
          projectName: l.project.name,
          priority: l.priority,
        })),
    };

    return {
      overall,
      funnelBreakdown,
      sourceBreakdown,
      constructionSummary: constructionByProject.filter((c) => c.progressPercent > 0).slice(0, 6),
      recentActivity,
      siteWise,
      employeeWise,
    };
  }

  // ==================== CUSTOMER SEGMENTATION (MODULE 12) ====================

  async getSegment(
    user: AuthenticatedUser,
    filters: {
      projectId?: string;
      city?: string;
      unitType?: string;
      stage?: string;
      priority?: string;
      sourceCode?: string;
      customerType?: string;
      budgetMin?: number;
      budgetMax?: number;
      crossSiteOnly?: boolean;
    },
  ) {
    const where: any = this.scopeWhere(user, filters.projectId);
    if (filters.stage) where.stage = filters.stage;
    if (filters.priority) where.priority = filters.priority;
    if (filters.unitType) where.preferredUnitType = filters.unitType;
    if (filters.crossSiteOnly) where.isCrossSiteRevisit = true;
    if (filters.sourceCode) where.source = { code: filters.sourceCode };

    const customerWhere: any = {};
    if (filters.city) customerWhere.city = { contains: filters.city, mode: 'insensitive' };
    if (filters.customerType) customerWhere.customerType = filters.customerType;
    if (Object.keys(customerWhere).length > 0) where.customer = customerWhere;

    if (filters.budgetMin) where.budgetMax = { gte: filters.budgetMin };
    if (filters.budgetMax) where.budgetMin = { lte: filters.budgetMax };

    const leads = await this.prisma.lead.findMany({
      where,
      include: {
        customer: true,
        project: { select: { id: true, name: true, city: true } },
        source: { select: { code: true, name: true } },
        assignedTo: { select: { fullName: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return {
      totalMatched: leads.length,
      uniqueCustomers: new Set(leads.map((l) => l.customerId)).size,
      results: leads,
    };
  }

  // ==================== REPORTS CENTER (MODULE 15) ====================

  async getReports(user: AuthenticatedUser, projectId?: string) {
    const where = this.scopeWhere(user, projectId);
    const [leads, bookings, visits, interactions, stages, dashboards] = await Promise.all([
      this.prisma.lead.findMany({
        where,
        include: { source: true, project: true, customer: true },
      }),
      this.prisma.booking.findMany({
        where,
        include: { project: true, customer: true, unit: true, payments: true },
      }),
      this.prisma.siteVisit.findMany({ where }),
      this.prisma.interactionLog.findMany({ where }),
      this.prisma.pipelineStageConfig.findMany({ orderBy: { order: 'asc' } }),
      this.getDashboards(user),
    ]);

    // 1. Lead Source Report
    const bySource = new Map<string, { source: string; total: number; won: number; lost: number }>();
    for (const l of leads) {
      const key = l.source.name;
      const row = bySource.get(key) || { source: key, total: 0, won: 0, lost: 0 };
      row.total++;
      if (l.status === 'WON') row.won++;
      if (l.status === 'LOST') row.lost++;
      bySource.set(key, row);
    }

    // 2. Sales Funnel Analytics
    const funnel = stages.map((st) => ({
      order: st.order,
      stage: st.name,
      code: st.code,
      count: leads.filter((l) => l.stage === st.code).length,
    }));

    // 3. Payment Collection & Outstanding Report
    const activeBookings = bookings.filter((b) => b.status !== 'CANCELLED');
    const financialBookings = activeBookings.map((b) => ({
      bookingCode: b.bookingCode,
      customerName: b.customer.fullName,
      projectName: b.project.name,
      unitNumber: b.unit.unitNumber,
      totalDealAmount: b.totalDealAmount,
      paidAmount: b.paidAmount,
      outstandingAmount: Math.max(0, b.totalDealAmount - b.paidAmount),
      agreementStatus: b.agreementStatus,
    }));

    // 4. Lost Lead Reasons
    const lostLeads = leads
      .filter((l) => l.status === 'LOST')
      .map((l) => ({
        leadCode: l.leadCode,
        customerName: l.customer.fullName,
        projectName: l.project.name,
        source: l.source.name,
        lostReason: l.lostReason || 'Not specified',
      }));

    // 5. Filter siteWise and recompute employeeWise when projectId filter is active
    const siteWiseReport = projectId
      ? dashboards.siteWise.filter((s) => s.projectId === projectId)
      : dashboards.siteWise;

    const employeeReport = projectId
      ? dashboards.employeeWise.map((emp) => {
          const eLeads = leads.filter((l) => l.assignedToId === emp.employeeId);
          const eVisits = visits.filter((v) => v.attendedById === emp.employeeId);
          const eBookings = activeBookings.filter((b) => b.executiveId === emp.employeeId);
          const eCalls = interactions.filter((i) => i.employeeId === emp.employeeId);
          const revenue = eBookings.reduce((s, b) => s + b.totalDealAmount, 0);
          return {
            ...emp,
            leadsAssigned: eLeads.length,
            interactions: eCalls.length,
            siteVisits: eVisits.length,
            bookings: eBookings.length,
            revenue,
            conversionRate:
              eLeads.length > 0 ? Number(((eBookings.length / eLeads.length) * 100).toFixed(1)) : 0,
          };
        })
      : dashboards.employeeWise;

    return {
      leadSourceReport: Array.from(bySource.values()),
      siteWiseReport,
      employeeReport,
      funnelReport: funnel,
      paymentCollectionReport: financialBookings,
      lostLeadReport: lostLeads,
    };
  }

  // ==================== CUSTOMER SUPPORT / HELPDESK (MODULE 18) ====================

  async listTickets(user: AuthenticatedUser, projectId?: string, status?: string) {
    const where: any = this.scopeWhere(user, projectId);
    if (status) where.status = status;

    return this.prisma.supportTicket.findMany({
      where,
      include: {
        customer: { select: { id: true, customerCode: true, fullName: true, primaryPhone: true } },
        project: { select: { id: true, name: true } },
        assignedTo: { select: { id: true, fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createTicket(
    user: AuthenticatedUser,
    dto: {
      customerId: string;
      projectId: string;
      category: string;
      subject: string;
      description: string;
      priority?: string;
      assignedToId?: string;
    },
  ) {
    this.assertProjectAccess(user, dto.projectId);
    const last = await this.prisma.supportTicket.findFirst({
      orderBy: { ticketCode: 'desc' },
      select: { ticketCode: true },
    });
    const num = last ? Number(last.ticketCode.split('-').pop() || '0') : 0;
    const ticketCode = `SG-TKT-${String((Number.isFinite(num) ? num : 0) + 1).padStart(4, '0')}`;
    const slaHours = dto.priority === 'URGENT' ? 4 : dto.priority === 'HIGH' ? 12 : 48;

    return this.prisma.supportTicket.create({
      data: {
        ticketCode,
        customerId: dto.customerId,
        projectId: dto.projectId,
        assignedToId: dto.assignedToId || user.userId,
        category: dto.category || 'SERVICE_REQUEST',
        subject: dto.subject,
        description: dto.description,
        priority: dto.priority || 'MEDIUM',
        status: 'OPEN',
        slaDueAt: new Date(Date.now() + slaHours * 3600000),
      },
      include: {
        customer: { select: { fullName: true, customerCode: true } },
        project: { select: { name: true } },
      },
    });
  }

  async updateTicket(
    user: AuthenticatedUser,
    id: string,
    dto: { status?: string; resolutionNote?: string; csatRating?: number; assignedToId?: string },
  ) {
    const existing = await this.prisma.supportTicket.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Support ticket not found');
    this.assertProjectAccess(user, existing.projectId);

    const isResolved = dto.status === 'RESOLVED' || dto.status === 'CLOSED';
    return this.prisma.supportTicket.update({
      where: { id },
      data: {
        ...dto,
        resolvedAt: isResolved ? new Date() : undefined,
      },
    });
  }

  // ==================== CONSTRUCTION PROGRESS (MODULE 19) ====================

  async listConstructionUpdates(user: AuthenticatedUser, projectId?: string) {
    const where = this.scopeWhere(user, projectId);
    const [updates, projects] = await Promise.all([
      this.prisma.constructionUpdate.findMany({
        where,
        include: {
          project: { select: { id: true, code: true, name: true, city: true, expectedCompletion: true } },
          tower: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.project.findMany({
        where: projectId
          ? { id: projectId }
          : this.canViewAllSites(user)
          ? { isActive: true }
          : { isActive: true, id: { in: user.siteIds } },
        include: { towers: { select: { id: true, name: true } } },
        orderBy: { code: 'asc' },
      }),
    ]);

    const projectProgress = projects.map((p) => {
      const pUpdates = updates.filter((u) => u.projectId === p.id);
      const latestPercent = pUpdates.length > 0 ? pUpdates[0].progressPercent : 0;
      return {
        projectId: p.id,
        code: p.code,
        name: p.name,
        city: p.city,
        expectedCompletion: p.expectedCompletion,
        towers: p.towers,
        overallProgressPercent: latestPercent,
        latestMilestone: pUpdates[0]?.milestoneTitle || 'Planning / Foundation',
        updatesCount: pUpdates.length,
      };
    });

    return { projectProgress, updates };
  }

  async createConstructionUpdate(
    user: AuthenticatedUser,
    dto: {
      projectId: string;
      towerId?: string;
      milestoneTitle: string;
      floorRange?: string;
      progressPercent: number;
      expectedCompletion?: string;
      summary: string;
    },
  ) {
    this.assertProjectAccess(user, dto.projectId);
    const created = await this.prisma.constructionUpdate.create({
      data: {
        projectId: dto.projectId,
        towerId: dto.towerId || null,
        milestoneTitle: dto.milestoneTitle,
        floorRange: dto.floorRange,
        progressPercent: Math.min(100, Math.max(0, Number(dto.progressPercent))),
        expectedCompletion: dto.expectedCompletion,
        summary: dto.summary,
        updatedByName: user.fullName,
      },
    });

    if (dto.expectedCompletion) {
      await this.prisma.project.update({
        where: { id: dto.projectId },
        data: { expectedCompletion: dto.expectedCompletion },
      });
    }

    return created;
  }
}
