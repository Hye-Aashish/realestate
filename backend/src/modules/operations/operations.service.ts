import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  computeConstructionWeightedProgress,
  FollowUpStatus,
  LeadPriority,
  PermissionCode,
  PropertyType,
  RoleCode,
  UnitStatus,
} from '../../shared';
import {
  Booking,
  BookingDocument,
  ConstructionMilestone,
  ConstructionMilestoneDocument,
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
    @InjectModel(ConstructionMilestone.name)
    private readonly milestoneModel: Model<ConstructionMilestoneDocument>,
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
      constructionMilestones,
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
      this.milestoneModel.find(scopedFilter).sort({ order: 1 }).lean(),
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
    const completedBookings = activeBookings.filter((b) => b.status === 'COMPLETED').length;
    const allotmentIssuedCount = activeBookings.filter((b) => b.allotmentIssued).length;
    const agreementRegisteredCount = activeBookings.filter(
      (b) => b.agreementStatus === 'REGISTERED',
    ).length;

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
      const pMilestones = constructionMilestones.filter((m) => strId(m.projectId) === pid);
      const latest = constructionUpdates.find((cu) => strId(cu.projectId) === pid);
      const milestonePercent =
        pMilestones.length > 0 ? computeConstructionWeightedProgress(pMilestones) : null;
      const activeStage =
        pMilestones.find((m) => m.status === 'IN_PROGRESS') ||
        [...pMilestones].reverse().find((m) => m.status === 'COMPLETED') ||
        pMilestones[0];
      return {
        projectId: pid,
        code: p.code,
        name: p.name,
        city: p.city,
        progressPercent: milestonePercent ?? latest?.progressPercent ?? 0,
        milestoneTitle: activeStage?.stageName || latest?.milestoneTitle || 'Planning / Foundation',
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
      completedBookings,
      allotmentIssuedCount,
      agreementRegisteredCount,
      conversionRate:
        leads.length > 0 ? Number(((wonLeads / leads.length) * 100).toFixed(1)) : 0,
      pendingFollowUps,
      overdueFollowUps,
      marketingLeads,
      totalUnits: units.length,
      availableUnits,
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

    const sourceMap = new Map<string, { name: string; total: number; won: number; interested: number }>();
    for (const l of leads) {
      const key = srcMap.get(strId(l.sourceId))?.name || 'Direct';
      const entry = sourceMap.get(key) || { name: key, total: 0, won: 0, interested: 0 };
      entry.total++;
      if (l.status === 'WON') entry.won++;
      if (l.priority === LeadPriority.INTERESTED || l.priority === 'HOT' || l.priority === 'URGENT') {
        entry.interested++;
      }
      sourceMap.set(key, entry);
    }
    const sourceBreakdown = Array.from(sourceMap.values()).sort((a, b) => b.total - a.total);

    const siteWise = projects.map((p) => {
      const pid = strId(p._id);
      const pLeads = leads.filter((l) => strId(l.projectId) === pid);
      const pWonLeads = pLeads.filter((l) => l.status === 'WON').length;
      const pVisits = visits.filter((v) => strId(v.projectId) === pid);
      const pBookings = activeBookings.filter((b) => strId(b.projectId) === pid);
      const pUnits = units.filter((u) => strId(u.projectId) === pid);

      return {
        projectId: pid,
        code: p.code,
        name: p.name,
        city: p.city,
        leads: pLeads.length,
        visits: pVisits.length,
        bookings: pBookings.length,
        availableUnits: pUnits.filter((u) => u.status === UnitStatus.AVAILABLE).length,
        totalUnits: pUnits.length,
        conversionRate:
          pLeads.length > 0 ? Number(((pWonLeads / pLeads.length) * 100).toFixed(1)) : 0,
      };
    });

    const employeeWise = employees.map((emp) => {
      const empId = strId(emp._id);
      const eLeads = leads.filter((l) => strId(l.assignedToId) === empId);
      const eWonLeads = eLeads.filter((l) => l.status === 'WON').length;
      const eCalls = interactions.filter((i) => strId(i.employeeId) === empId);
      const eFollowUps = followUps.filter((f) => strId(f.assignedToId) === empId);
      const eVisits = visits.filter((v) => strId(v.attendedById) === empId);
      const eBookings = activeBookings.filter((b) => strId(b.executiveId) === empId);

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
        conversionRate:
          eLeads.length > 0 ? Number(((eWonLeads / eLeads.length) * 100).toFixed(1)) : 0,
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
        agreementStatus: b.agreementStatus,
        allotmentIssued: b.allotmentIssued,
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
    const bookingStatusReport = activeBookings.map((b) => ({
      bookingCode: b.bookingCode,
      customerName: custMap.get(strId(b.customerId)) || 'Buyer',
      projectName: projMap.get(strId(b.projectId)) || 'Site',
      unitNumber: unitMap.get(strId(b.unitId)) || '',
      agreementStatus: b.agreementStatus,
      kycPanVerified: b.kycPanVerified,
      kycAadhaarDone: b.kycAadhaarDone,
      allotmentIssued: b.allotmentIssued,
      status: b.status,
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
          const eWonLeads = eLeads.filter((l) => l.status === 'WON').length;
          const eVisits = visits.filter((v) => strId(v.attendedById) === emp.employeeId);
          const eBookings = activeBookings.filter((b) => strId(b.executiveId) === emp.employeeId);
          const eCalls = interactions.filter((i) => strId(i.employeeId) === emp.employeeId);
          return {
            ...emp,
            leadsAssigned: eLeads.length,
            interactions: eCalls.length,
            siteVisits: eVisits.length,
            bookings: eBookings.length,
            conversionRate:
              eLeads.length > 0 ? Number(((eWonLeads / eLeads.length) * 100).toFixed(1)) : 0,
          };
        })
      : dashboards.employeeWise;

    return {
      leadSourceReport: Array.from(bySource.values()),
      siteWiseReport,
      employeeReport,
      funnelReport: funnel,
      bookingStatusReport,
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
    if (!isValidObjectId(dto.customerId) || !isValidObjectId(dto.projectId)) {
      throw new BadRequestException('Invalid customerId or projectId');
    }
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

  private getDefaultStagesForPropertyType(propertyType?: string, floorCount = 5) {
    const pt = propertyType === 'PLOTTED' ? PropertyType.PLOT : propertyType || PropertyType.RESIDENTIAL;
    if (pt === PropertyType.PLOT) {
      return [
        { order: 1, stageName: 'Land Leveling & Plot Demarcation', category: 'CIVIL', weightPercent: 20, totalUnitsWork: 100, unitLabel: '%' },
        { order: 2, stageName: 'Internal Roads & Paving', category: 'CIVIL', weightPercent: 25, totalUnitsWork: 100, unitLabel: '%' },
        { order: 3, stageName: 'Drainage, Water & Electricity Lines', category: 'MEP', weightPercent: 25, totalUnitsWork: 100, unitLabel: '%' },
        { order: 4, stageName: 'Compound Wall & Entry Gate', category: 'STRUCTURE', weightPercent: 15, totalUnitsWork: 100, unitLabel: '%' },
        { order: 5, stageName: 'Garden, Street Lights & Handover', category: 'HANDOVER', weightPercent: 15, totalUnitsWork: 100, unitLabel: '%' },
      ];
    }
    if (pt === PropertyType.INDUSTRIAL) {
      return [
        { order: 1, stageName: 'Site Grading & Soil Compaction', category: 'CIVIL', weightPercent: 15, totalUnitsWork: 100, unitLabel: '%' },
        { order: 2, stageName: 'Heavy RCC Foundation & Plinth', category: 'STRUCTURE', weightPercent: 20, totalUnitsWork: 100, unitLabel: '%' },
        { order: 3, stageName: 'PEB Steel Structure & Roofing', category: 'STRUCTURE', weightPercent: 25, totalUnitsWork: 100, unitLabel: '%' },
        { order: 4, stageName: 'Industrial Trimix Flooring & Loading Bays', category: 'CIVIL', weightPercent: 15, totalUnitsWork: 100, unitLabel: '%' },
        { order: 5, stageName: 'HT Power, Fire Safety & Effluent Lines', category: 'MEP', weightPercent: 15, totalUnitsWork: 100, unitLabel: '%' },
        { order: 6, stageName: 'Boundary Wall, Weighbridge & Handover', category: 'HANDOVER', weightPercent: 10, totalUnitsWork: 100, unitLabel: '%' },
      ];
    }
    const floors = Math.max(1, floorCount);
    return [
      { order: 1, stageName: 'Site Clearing & Excavation', category: 'CIVIL', weightPercent: 8, totalUnitsWork: 100, unitLabel: '%' },
      { order: 2, stageName: 'Foundation & Plinth Work', category: 'STRUCTURE', weightPercent: 14, totalUnitsWork: 100, unitLabel: '%' },
      { order: 3, stageName: 'RCC Structure & Floor Slabs', category: 'STRUCTURE', weightPercent: 25, totalUnitsWork: floors, unitLabel: 'Floors' },
      { order: 4, stageName: 'Brickwork & Masonry', category: 'CIVIL', weightPercent: 15, totalUnitsWork: floors, unitLabel: 'Floors' },
      { order: 5, stageName: 'Plumbing, Electrical & Fire MEP', category: 'MEP', weightPercent: 12, totalUnitsWork: 100, unitLabel: '%' },
      { order: 6, stageName: 'Plastering & Waterproofing', category: 'FINISHING', weightPercent: 10, totalUnitsWork: 100, unitLabel: '%' },
      { order: 7, stageName: 'Flooring, Doors & Windows', category: 'FINISHING', weightPercent: 10, totalUnitsWork: 100, unitLabel: '%' },
      { order: 8, stageName: 'Painting, Lift & Final Handover', category: 'HANDOVER', weightPercent: 6, totalUnitsWork: 100, unitLabel: '%' },
    ];
  }

  private async ensureProjectMilestones(project: any, maxFloors: number) {
    const existing = await this.milestoneModel
      .find({ projectId: project._id })
      .sort({ order: 1 })
      .lean();
    if (existing.length > 0) return existing;

    const defaults = this.getDefaultStagesForPropertyType(project.propertyType, maxFloors);
    const docs = await this.milestoneModel.insertMany(
      defaults.map((d) => ({
        projectId: project._id,
        ...d,
        completedUnitsWork: 0,
        completionPercent: 0,
        status: 'PENDING',
      })),
    );
    return docs.map((d) => d.toObject());
  }

  async listConstructionUpdates(user: AuthenticatedUser, projectId?: string) {
    if (projectId && !isValidObjectId(projectId)) {
      return { projectProgress: [], updates: [], contractors: [] };
    }
    const where = this.scopeWhere(user, projectId);
    const projectFilter = projectId
      ? { _id: toObjectId(projectId) }
      : this.canViewAllSites(user)
      ? { isActive: true }
      : { isActive: true, _id: { $in: user.siteIds.filter(isValidObjectId).map(toObjectId) } };

    const [updates, projects, towers, contractorRole] = await Promise.all([
      this.constructionModel.find(where).sort({ createdAt: -1 }).lean(),
      this.projectModel.find(projectFilter).sort({ code: 1 }).lean(),
      this.towerModel.find().select('projectId name totalFloors').lean(),
      this.roleModel.findOne({ code: RoleCode.CONTRACTOR }).lean(),
    ]);

    // Ensure every accessible project has its stage-by-stage checklist initialized
    const milestonesByProject = new Map<string, any[]>();
    await Promise.all(
      projects.map(async (p) => {
        const pTowers = towers.filter((t) => strId(t.projectId) === strId(p._id));
        const maxFloors = pTowers.reduce((mx, t) => Math.max(mx, t.totalFloors || 5), 5);
        const ms = await this.ensureProjectMilestones(p, maxFloors);
        milestonesByProject.set(strId(p._id), ms);
      }),
    );

    const contractors = contractorRole
      ? await this.userModel
          .find({ roleId: contractorRole._id, isActive: true })
          .select('employeeCode fullName email phone')
          .lean()
      : [];

    const projMap = new Map(
      projects.map((p) => [
        strId(p._id),
        {
          id: strId(p._id),
          code: p.code,
          name: p.name,
          city: p.city,
          propertyType: p.propertyType,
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
      const pMilestones = (milestonesByProject.get(pid) || []).map((m) => ({
        ...normalizeDoc(m),
        tower: m.towerId ? towerMap.get(strId(m.towerId)) || null : null,
      }));
      const pTowers = towers
        .filter((t) => strId(t.projectId) === pid)
        .map((t) => ({ id: strId(t._id), name: t.name }));

      const autoPercent = computeConstructionWeightedProgress(pMilestones);
      const completedStages = pMilestones.filter((m) => m.completionPercent >= 100).length;
      const inProgressStage =
        pMilestones.find((m) => m.status === 'IN_PROGRESS') ||
        [...pMilestones].reverse().find((m) => m.status === 'COMPLETED') ||
        pMilestones[0];

      return {
        projectId: pid,
        code: p.code,
        name: p.name,
        city: p.city,
        propertyType: p.propertyType,
        expectedCompletion: p.expectedCompletion,
        towers: pTowers,
        overallProgressPercent: autoPercent,
        completedStagesCount: completedStages,
        totalStagesCount: pMilestones.length,
        latestMilestone:
          inProgressStage?.stageName || pUpdates[0]?.milestoneTitle || 'Planning / Foundation',
        milestones: pMilestones,
        updatesCount: pUpdates.length,
      };
    });

    return {
      projectProgress,
      updates: hydratedUpdates,
      contractors: normalizeDoc(contractors),
    };
  }

  async createConstructionMilestone(
    user: AuthenticatedUser,
    dto: {
      projectId: string;
      towerId?: string;
      stageName: string;
      category?: string;
      weightPercent?: number;
      totalUnitsWork?: number;
      unitLabel?: string;
      order?: number;
    },
  ) {
    if (!isValidObjectId(dto.projectId)) {
      throw new BadRequestException('Invalid projectId');
    }
    this.assertProjectAccess(user, dto.projectId);
    const projObjId = toObjectId(dto.projectId);
    const existingCount = await this.milestoneModel.countDocuments({ projectId: projObjId });
    const created = await this.milestoneModel.create({
      projectId: projObjId,
      towerId: isValidObjectId(dto.towerId) ? toObjectId(dto.towerId!) : null,
      order: dto.order ?? existingCount + 1,
      stageName: dto.stageName.trim(),
      category: dto.category || 'CIVIL',
      weightPercent: Math.max(1, Number(dto.weightPercent ?? 10)),
      totalUnitsWork: Math.max(1, Number(dto.totalUnitsWork ?? 100)),
      completedUnitsWork: 0,
      unitLabel: dto.unitLabel || '%',
      completionPercent: 0,
      status: 'PENDING',
    });
    return normalizeDoc(created);
  }

  async updateConstructionMilestone(
    user: AuthenticatedUser,
    milestoneId: string,
    dto: {
      completedUnitsWork?: number;
      completionPercent?: number;
      note?: string;
      expectedCompletion?: string;
    },
  ) {
    if (!isValidObjectId(milestoneId)) throw new NotFoundException('Construction stage not found');
    const existing = await this.milestoneModel.findById(milestoneId).lean();
    if (!existing) throw new NotFoundException('Construction stage not found');
    this.assertProjectAccess(user, strId(existing.projectId));

    const totalWork = Math.max(1, Number(existing.totalUnitsWork || 100));
    let completedUnitsWork = Number(existing.completedUnitsWork || 0);
    let completionPercent = Number(existing.completionPercent || 0);

    if (dto.completedUnitsWork !== undefined) {
      completedUnitsWork = Math.min(totalWork, Math.max(0, Number(dto.completedUnitsWork)));
      completionPercent = Math.round((completedUnitsWork / totalWork) * 100);
    } else if (dto.completionPercent !== undefined) {
      completionPercent = Math.min(100, Math.max(0, Math.round(Number(dto.completionPercent))));
      completedUnitsWork = Math.round((completionPercent / 100) * totalWork);
    }

    const status =
      completionPercent >= 100 ? 'COMPLETED' : completionPercent > 0 ? 'IN_PROGRESS' : 'PENDING';

    const updated = await this.milestoneModel
      .findByIdAndUpdate(
        milestoneId,
        {
          $set: {
            completedUnitsWork,
            completionPercent,
            status,
            lastUpdatedByName: user.fullName,
            ...(dto.note !== undefined ? { lastNote: dto.note.trim() } : {}),
          },
        },
        { new: true },
      )
      .lean();

    const allMilestones = await this.milestoneModel
      .find({ projectId: existing.projectId })
      .sort({ order: 1 })
      .lean();
    const overallProgressPercent = computeConstructionWeightedProgress(allMilestones);

    const summaryText =
      dto.note?.trim() ||
      `${existing.stageName}: ${
        existing.unitLabel === '%'
          ? `${completionPercent}%`
          : `${completedUnitsWork}/${totalWork} ${existing.unitLabel} (${completionPercent}%)`
      } — Auto site progress: ${overallProgressPercent}%`;

    const autoLog = await this.constructionModel.create({
      projectId: existing.projectId,
      towerId: existing.towerId || null,
      milestoneTitle: `${existing.stageName} (${completionPercent}%)`,
      floorRange:
        existing.unitLabel !== '%'
          ? `${completedUnitsWork}/${totalWork} ${existing.unitLabel}`
          : undefined,
      progressPercent: overallProgressPercent,
      expectedCompletion: dto.expectedCompletion || undefined,
      summary: summaryText,
      updatedByName: user.fullName,
    });

    if (dto.expectedCompletion) {
      await this.projectModel.updateOne(
        { _id: existing.projectId },
        { $set: { expectedCompletion: dto.expectedCompletion } },
      );
    }

    return {
      milestone: normalizeDoc(updated),
      overallProgressPercent,
      completedStagesCount: allMilestones.filter((m) => m.completionPercent >= 100).length,
      totalStagesCount: allMilestones.length,
      updateLog: normalizeDoc(autoLog),
    };
  }

  async deleteConstructionMilestone(user: AuthenticatedUser, milestoneId: string) {
    if (!isValidObjectId(milestoneId)) throw new NotFoundException('Construction stage not found');
    const existing = await this.milestoneModel.findById(milestoneId).lean();
    if (!existing) throw new NotFoundException('Construction stage not found');
    this.assertProjectAccess(user, strId(existing.projectId));
    await this.milestoneModel.deleteOne({ _id: existing._id });
    return { deleted: true };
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
    if (!isValidObjectId(dto.projectId)) {
      throw new BadRequestException('Invalid projectId');
    }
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
