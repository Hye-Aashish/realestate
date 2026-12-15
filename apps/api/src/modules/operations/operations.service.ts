import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { FollowUpStatus, PermissionCode, RoleCode, UnitStatus } from '@realestate/shared';
import {
  Booking,
  BookingDocument,
  ConstructionUpdate,
  ConstructionUpdateDocument,
  Customer,
  CustomerDocument,
  FollowUp,
  FollowUpDocument,
  InteractionLog,
  InteractionLogDocument,
  Lead,
  LeadDocument,
  LeadSource,
  LeadSourceDocument,
  PipelineStageConfig,
  PipelineStageConfigDocument,
  Project,
  ProjectDocument,
  Role,
  RoleDocument,
  SiteVisit,
  SiteVisitDocument,
  SupportTicket,
  SupportTicketDocument,
  Tower,
  TowerDocument,
  Unit,
  UnitDocument,
  User,
  UserDocument,
  UserSiteAccess,
  UserSiteAccessDocument,
} from '../../database/schemas/all.schemas';
import { isValidObjectId, normalizeDoc, strId, toObjectId } from '../../database/mongo.helpers';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';

@Injectable()
export class OperationsService {
  constructor(
    @InjectModel(Project.name) private readonly projectModel: Model<ProjectDocument>,
    @InjectModel(Tower.name) private readonly towerModel: Model<TowerDocument>,
    @InjectModel(Unit.name) private readonly unitModel: Model<UnitDocument>,
    @InjectModel(Lead.name) private readonly leadModel: Model<LeadDocument>,
    @InjectModel(LeadSource.name) private readonly sourceModel: Model<LeadSourceDocument>,
    @InjectModel(Customer.name) private readonly customerModel: Model<CustomerDocument>,
    @InjectModel(SiteVisit.name) private readonly siteVisitModel: Model<SiteVisitDocument>,
    @InjectModel(FollowUp.name) private readonly followUpModel: Model<FollowUpDocument>,
    @InjectModel(Booking.name) private readonly bookingModel: Model<BookingDocument>,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(Role.name) private readonly roleModel: Model<RoleDocument>,
    @InjectModel(UserSiteAccess.name) private readonly siteAccessModel: Model<UserSiteAccessDocument>,
    @InjectModel(InteractionLog.name) private readonly interactionModel: Model<InteractionLogDocument>,
    @InjectModel(PipelineStageConfig.name)
    private readonly stageModel: Model<PipelineStageConfigDocument>,
    @InjectModel(SupportTicket.name) private readonly ticketModel: Model<SupportTicketDocument>,
    @InjectModel(ConstructionUpdate.name)
    private readonly constructionModel: Model<ConstructionUpdateDocument>,
  ) {}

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
      return isValidObjectId(projectId) ? { projectId: toObjectId(projectId) } : { projectId };
    }
    if (this.canViewAllSites(user)) {
      return {};
    }
    return { projectId: { $in: user.siteIds.filter(isValidObjectId).map(toObjectId) } };
  }

  // ==================== MANAGEMENT DASHBOARDS (OVERALL / SITE-WISE / EMPLOYEE-WISE) ====================

  async getDashboards(user: AuthenticatedUser) {
    const canViewAll = this.canViewAllSites(user);
    const siteObjIds = user.siteIds.filter(isValidObjectId).map(toObjectId);
    const projectFilter = canViewAll ? {} : { _id: { $in: siteObjIds } };
    const scopedFilter = canViewAll ? {} : { projectId: { $in: siteObjIds } };

    let employeeIdsFilter: any = null;
    if (!canViewAll) {
      const accesses = await this.siteAccessModel
        .find({ projectId: { $in: siteObjIds } })
        .lean();
      employeeIdsFilter = accesses.map((a) => a.userId);
    }

    const [
      projects,
      leads,
      visits,
      followUps,
      bookings,
      units,
      employees,
      roles,
      interactions,
      stages,
      tickets,
      constructionUpdates,
      customers,
      sources,
    ] = await Promise.all([
      this.projectModel.find({ isActive: true, ...projectFilter }).sort({ code: 1 }).lean(),
      this.leadModel.find(scopedFilter).sort({ updatedAt: -1 }).lean(),
      this.siteVisitModel.find(scopedFilter).sort({ scheduledAt: 1 }).lean(),
      this.followUpModel.find(scopedFilter).lean(),
      this.bookingModel.find(scopedFilter).sort({ createdAt: -1 }).lean(),
      this.unitModel.find(scopedFilter).lean(),
      this.userModel
        .find(
          employeeIdsFilter
            ? { isActive: true, _id: { $in: employeeIdsFilter } }
            : { isActive: true },
        )
        .select('employeeCode fullName roleId')
        .lean(),
      this.roleModel.find().select('name code').lean(),
      this.interactionModel.find(scopedFilter).sort({ createdAt: -1 }).lean(),
      this.stageModel.find().sort({ order: 1 }).lean(),
      this.ticketModel.find(scopedFilter).sort({ createdAt: -1 }).lean(),
      this.constructionModel.find(scopedFilter).sort({ createdAt: -1 }).lean(),
      this.customerModel.find().select('fullName customerCode primaryPhone').lean(),
      this.sourceModel.find().select('code name').lean(),
    ]);

    const projMap = new Map(projects.map((p) => [strId(p._id), p]));
    const custMap = new Map(customers.map((c) => [strId(c._id), c]));
    const srcMap = new Map(sources.map((s) => [strId(s._id), s]));
    const unitMap = new Map(units.map((u) => [strId(u._id), u]));
    const roleMap = new Map(roles.map((r) => [strId(r._id), r]));
    const allUsers = await this.userModel.find().select('fullName').lean();
    const userMap = new Map(allUsers.map((u) => [strId(u._id), u]));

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
    const marketingLeads = leads.filter((l) => {
      const src = srcMap.get(strId(l.sourceId));
      return src && ['WEBSITE', 'FACEBOOK', 'INSTAGRAM', 'HOARDING'].includes(src.code);
    }).length;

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
      const pid = strId(p._id);
      const latest = constructionUpdates.find((cu) => strId(cu.projectId) === pid);
      return {
        projectId: pid,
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
      const key = srcMap.get(strId(l.sourceId))?.name || 'Direct';
      const entry = sourceMap.get(key) || { name: key, total: 0, won: 0, hot: 0 };
      entry.total++;
      if (l.status === 'WON') entry.won++;
      if (l.priority === 'HOT' || l.priority === 'URGENT') entry.hot++;
      sourceMap.set(key, entry);
    }
    const sourceBreakdown = Array.from(sourceMap.values()).sort((a, b) => b.total - a.total);

    const siteWise = projects.map((p) => {
      const pid = strId(p._id);
      const pLeads = leads.filter((l) => strId(l.projectId) === pid);
      const pVisits = visits.filter((v) => strId(v.projectId) === pid);
      const pBookings = activeBookings.filter((b) => strId(b.projectId) === pid);
      const pUnits = units.filter((u) => strId(u.projectId) === pid);
      const revenue = pBookings.reduce((s, b) => s + b.totalDealAmount, 0);
      const collected = pBookings.reduce((s, b) => s + b.paidAmount, 0);

      return {
        projectId: pid,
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
      const empId = strId(emp._id);
      const eLeads = leads.filter((l) => strId(l.assignedToId) === empId);
      const eCalls = interactions.filter((i) => strId(i.employeeId) === empId);
      const eFollowUps = followUps.filter((f) => strId(f.assignedToId) === empId);
      const eVisits = visits.filter((v) => strId(v.attendedById) === empId);
      const eBookings = activeBookings.filter((b) => strId(b.executiveId) === empId);
      const revenue = eBookings.reduce((s, b) => s + b.totalDealAmount, 0);

      return {
        employeeId: empId,
        employeeCode: emp.employeeCode,
        fullName: emp.fullName,
        roleName: roleMap.get(strId(emp.roleId))?.name || '',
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
        id: strId(b._id),
        bookingCode: b.bookingCode,
        customerName: custMap.get(strId(b.customerId))?.fullName || 'Buyer',
        projectName: projMap.get(strId(b.projectId))?.name || 'Site',
        unitNumber: unitMap.get(strId(b.unitId))?.unitNumber || '',
        unitType: unitMap.get(strId(b.unitId))?.unitType || '',
        totalDealAmount: b.totalDealAmount,
        paidAmount: b.paidAmount,
        status: b.status,
      })),
      recentInteractions: interactions.slice(0, 6).map((i) => ({
        id: strId(i._id),
        customerId: strId(i.customerId),
        customerName: custMap.get(strId(i.customerId))?.fullName || 'Buyer',
        projectName: projMap.get(strId(i.projectId))?.name || 'Site',
        employeeName: (i.employeeId && userMap.get(strId(i.employeeId))?.fullName) || 'System',
        channel: i.channel,
        summary: i.summary,
        createdAt: i.createdAt,
      })),
      upcomingVisits: visits
        .filter((v) => v.status === 'SCHEDULED')
        .slice(0, 5)
        .map((v) => ({
          id: strId(v._id),
          customerId: strId(v.customerId),
          customerName: custMap.get(strId(v.customerId))?.fullName || 'Buyer',
          phone: custMap.get(strId(v.customerId))?.primaryPhone || '',
          projectName: projMap.get(strId(v.projectId))?.name || 'Site',
          attendedBy: userMap.get(strId(v.attendedById))?.fullName || 'Staff',
          scheduledAt: v.scheduledAt,
        })),
      openSupportTickets: tickets
        .filter((t) => t.status === 'OPEN' || t.status === 'IN_PROGRESS')
        .slice(0, 4)
        .map((t) => ({
          id: strId(t._id),
          ticketCode: t.ticketCode,
          subject: t.subject,
          customerName: custMap.get(strId(t.customerId))?.fullName || 'Buyer',
          projectName: projMap.get(strId(t.projectId))?.name || 'Site',
          priority: t.priority,
          status: t.status,
          slaDueAt: t.slaDueAt,
        })),
      crossSiteBuyers: leads
        .filter((l) => l.isCrossSiteRevisit)
        .slice(0, 5)
        .map((l) => ({
          leadId: strId(l._id),
          customerId: strId(l.customerId),
          customerCode: custMap.get(strId(l.customerId))?.customerCode || '',
          customerName: custMap.get(strId(l.customerId))?.fullName || 'Buyer',
          projectName: projMap.get(strId(l.projectId))?.name || 'Site',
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
    if (filters.budgetMin) where.budgetMax = { $gte: filters.budgetMin };
    if (filters.budgetMax) where.budgetMin = { $lte: filters.budgetMax };

    if (filters.sourceCode) {
      const src = await this.sourceModel.findOne({ code: filters.sourceCode }).lean();
      if (!src) return { totalMatched: 0, uniqueCustomers: 0, results: [] };
      where.sourceId = src._id;
    }

    if (filters.city || filters.customerType) {
      const custFilter: any = {};
      if (filters.city) {
        custFilter.city = new RegExp(filters.city.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      }
      if (filters.customerType) custFilter.customerType = filters.customerType;
      const matchingCustomers = await this.customerModel.find(custFilter).select('_id').lean();
      where.customerId = { $in: matchingCustomers.map((c) => c._id) };
    }

    const leads = await this.leadModel.find(where).sort({ updatedAt: -1 }).lean();
    const [customers, projects, sources, users] = await Promise.all([
      this.customerModel.find().lean(),
      this.projectModel.find().select('name city').lean(),
      this.sourceModel.find().select('code name').lean(),
      this.userModel.find().select('fullName').lean(),
    ]);

    const custMap = new Map(customers.map((c) => [strId(c._id), normalizeDoc(c)]));
    const projMap = new Map(projects.map((p) => [strId(p._id), normalizeDoc(p)]));
    const srcMap = new Map(sources.map((s) => [strId(s._id), normalizeDoc(s)]));
    const userMap = new Map(users.map((u) => [strId(u._id), normalizeDoc(u)]));

    return {
      totalMatched: leads.length,
      uniqueCustomers: new Set(leads.map((l) => strId(l.customerId))).size,
      results: leads.map((l) => ({
        ...normalizeDoc(l),
        customer: custMap.get(strId(l.customerId)) || null,
        project: projMap.get(strId(l.projectId)) || null,
        source: srcMap.get(strId(l.sourceId)) || null,
        assignedTo: l.assignedToId ? userMap.get(strId(l.assignedToId)) || null : null,
      })),
    };
  }

  // ==================== REPORTS CENTER (MODULE 15) ====================

  async getReports(user: AuthenticatedUser, projectId?: string) {
    const where = this.scopeWhere(user, projectId);
    const [leads, bookings, visits, interactions, stages, dashboards, sources, projects, customers, units] =
      await Promise.all([
        this.leadModel.find(where).lean(),
        this.bookingModel.find(where).lean(),
        this.siteVisitModel.find(where).lean(),
        this.interactionModel.find(where).lean(),
        this.stageModel.find().sort({ order: 1 }).lean(),
        this.getDashboards(user),
        this.sourceModel.find().select('name').lean(),
        this.projectModel.find().select('name').lean(),
        this.customerModel.find().select('fullName').lean(),
        this.unitModel.find().select('unitNumber').lean(),
      ]);

    const srcMap = new Map(sources.map((s) => [strId(s._id), s.name]));
    const projMap = new Map(projects.map((p) => [strId(p._id), p.name]));
    const custMap = new Map(customers.map((c) => [strId(c._id), c.fullName]));
    const unitMap = new Map(units.map((u) => [strId(u._id), u.unitNumber]));

    const bySource = new Map<string, { source: string; total: number; won: number; lost: number }>();
    for (const l of leads) {
      const key = srcMap.get(strId(l.sourceId)) || 'Direct';
      const row = bySource.get(key) || { source: key, total: 0, won: 0, lost: 0 };
      row.total++;
      if (l.status === 'WON') row.won++;
      if (l.status === 'LOST') row.lost++;
      bySource.set(key, row);
    }

    const funnel = stages.map((st) => ({
      order: st.order,
      stage: st.name,
      code: st.code,
      count: leads.filter((l) => l.stage === st.code).length,
    }));

    const activeBookings = bookings.filter((b) => b.status !== 'CANCELLED');
    const financialBookings = activeBookings.map((b) => ({
      bookingCode: b.bookingCode,
      customerName: custMap.get(strId(b.customerId)) || 'Buyer',
      projectName: projMap.get(strId(b.projectId)) || 'Site',
      unitNumber: unitMap.get(strId(b.unitId)) || '',
      totalDealAmount: b.totalDealAmount,
      paidAmount: b.paidAmount,
      outstandingAmount: Math.max(0, b.totalDealAmount - b.paidAmount),
      agreementStatus: b.agreementStatus,
    }));

    const lostLeads = leads
      .filter((l) => l.status === 'LOST')
      .map((l) => ({
        leadCode: l.leadCode,
        customerName: custMap.get(strId(l.customerId)) || 'Buyer',
        projectName: projMap.get(strId(l.projectId)) || 'Site',
        source: srcMap.get(strId(l.sourceId)) || 'Direct',
        lostReason: l.lostReason || 'Not specified',
      }));

    const siteWiseReport = projectId
      ? dashboards.siteWise.filter((s) => s.projectId === projectId)
      : dashboards.siteWise;

    const employeeReport = projectId
      ? dashboards.employeeWise.map((emp) => {
          const eLeads = leads.filter((l) => strId(l.assignedToId) === emp.employeeId);
          const eVisits = visits.filter((v) => strId(v.attendedById) === emp.employeeId);
          const eBookings = activeBookings.filter((b) => strId(b.executiveId) === emp.employeeId);
          const eCalls = interactions.filter((i) => strId(i.employeeId) === emp.employeeId);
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

    const [tickets, customers, projects, users] = await Promise.all([
      this.ticketModel.find(where).sort({ createdAt: -1 }).lean(),
      this.customerModel.find().select('customerCode fullName primaryPhone').lean(),
      this.projectModel.find().select('name').lean(),
      this.userModel.find().select('fullName').lean(),
    ]);

    const custMap = new Map(customers.map((c) => [strId(c._id), normalizeDoc(c)]));
    const projMap = new Map(projects.map((p) => [strId(p._id), normalizeDoc(p)]));
    const userMap = new Map(users.map((u) => [strId(u._id), normalizeDoc(u)]));

    return tickets.map((t) => ({
      ...normalizeDoc(t),
      customer: custMap.get(strId(t.customerId)) || null,
      project: projMap.get(strId(t.projectId)) || null,
      assignedTo: t.assignedToId ? userMap.get(strId(t.assignedToId)) || null : null,
    }));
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
    const last = await this.ticketModel
      .findOne()
      .sort({ ticketCode: -1 })
      .select('ticketCode')
      .lean();
    const num = last ? Number(last.ticketCode.split('-').pop() || '0') : 0;
    const ticketCode = `SG-TKT-${String((Number.isFinite(num) ? num : 0) + 1).padStart(4, '0')}`;
    const slaHours = dto.priority === 'URGENT' ? 4 : dto.priority === 'HIGH' ? 12 : 48;

    const created = await this.ticketModel.create({
      ticketCode,
      customerId: toObjectId(dto.customerId),
      projectId: toObjectId(dto.projectId),
      assignedToId: isValidObjectId(dto.assignedToId)
        ? toObjectId(dto.assignedToId!)
        : toObjectId(user.userId),
      category: dto.category || 'SERVICE_REQUEST',
      subject: dto.subject,
      description: dto.description,
      priority: dto.priority || 'MEDIUM',
      status: 'OPEN',
      slaDueAt: new Date(Date.now() + slaHours * 3600000),
    });

    const [customer, project] = await Promise.all([
      this.customerModel.findById(dto.customerId).select('fullName customerCode').lean(),
      this.projectModel.findById(dto.projectId).select('name').lean(),
    ]);

    return {
      ...normalizeDoc(created),
      customer: normalizeDoc(customer),
      project: normalizeDoc(project),
    };
  }

  async updateTicket(
    user: AuthenticatedUser,
    id: string,
    dto: { status?: string; resolutionNote?: string; csatRating?: number; assignedToId?: string },
  ) {
    if (!isValidObjectId(id)) throw new NotFoundException('Support ticket not found');
    const existing = await this.ticketModel.findById(id).lean();
    if (!existing) throw new NotFoundException('Support ticket not found');
    this.assertProjectAccess(user, strId(existing.projectId));

    const isResolved = dto.status === 'RESOLVED' || dto.status === 'CLOSED';
    const patch: any = { ...dto };
    if (dto.assignedToId && isValidObjectId(dto.assignedToId)) {
      patch.assignedToId = toObjectId(dto.assignedToId);
    }
    if (isResolved) patch.resolvedAt = new Date();

    const updated = await this.ticketModel.findByIdAndUpdate(id, { $set: patch }, { new: true }).lean();
    return normalizeDoc(updated);
  }

  // ==================== CONSTRUCTION PROGRESS (MODULE 19) ====================

  async listConstructionUpdates(user: AuthenticatedUser, projectId?: string) {
    const where = this.scopeWhere(user, projectId);
    const projectFilter = projectId
      ? { _id: toObjectId(projectId) }
      : this.canViewAllSites(user)
      ? { isActive: true }
      : { isActive: true, _id: { $in: user.siteIds.filter(isValidObjectId).map(toObjectId) } };

    const [updates, projects, towers] = await Promise.all([
      this.constructionModel.find(where).sort({ createdAt: -1 }).lean(),
      this.projectModel.find(projectFilter).sort({ code: 1 }).lean(),
      this.towerModel.find().select('projectId name').lean(),
    ]);

    const projMap = new Map(
      projects.map((p) => [
        strId(p._id),
        {
          id: strId(p._id),
          code: p.code,
          name: p.name,
          city: p.city,
          expectedCompletion: p.expectedCompletion,
        },
      ]),
    );
    const towerMap = new Map(towers.map((t) => [strId(t._id), { id: strId(t._id), name: t.name }]));

    const hydratedUpdates = updates.map((u) => ({
      ...normalizeDoc(u),
      project: projMap.get(strId(u.projectId)) || null,
      tower: u.towerId ? towerMap.get(strId(u.towerId)) || null : null,
    }));

    const projectProgress = projects.map((p) => {
      const pid = strId(p._id);
      const pUpdates = hydratedUpdates.filter((u) => strId(u.projectId) === pid);
      const pTowers = towers
        .filter((t) => strId(t.projectId) === pid)
        .map((t) => ({ id: strId(t._id), name: t.name }));
      return {
        projectId: pid,
        code: p.code,
        name: p.name,
        city: p.city,
        expectedCompletion: p.expectedCompletion,
        towers: pTowers,
        overallProgressPercent: pUpdates.length > 0 ? pUpdates[0].progressPercent : 0,
        latestMilestone: pUpdates[0]?.milestoneTitle || 'Planning / Foundation',
        updatesCount: pUpdates.length,
      };
    });

    return { projectProgress, updates: hydratedUpdates };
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
    const created = await this.constructionModel.create({
      projectId: toObjectId(dto.projectId),
      towerId: isValidObjectId(dto.towerId) ? toObjectId(dto.towerId!) : null,
      milestoneTitle: dto.milestoneTitle,
      floorRange: dto.floorRange,
      progressPercent: Math.min(100, Math.max(0, Number(dto.progressPercent))),
      expectedCompletion: dto.expectedCompletion,
      summary: dto.summary,
      updatedByName: user.fullName,
    });

    if (dto.expectedCompletion) {
      await this.projectModel.updateOne(
        { _id: toObjectId(dto.projectId) },
        { $set: { expectedCompletion: dto.expectedCompletion } },
      );
    }

    return normalizeDoc(created);
  }
}
