import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  LeadPriority,
  LeadStatus,
  PIPELINE_STAGES_ORDER,
  PermissionCode,
  PipelineStage,
  RoleCode,
  normalizeEmail,
  normalizePhone,
} from '../../shared';
import { parse } from 'csv-parse/sync';
import { stringify } from 'csv-stringify/sync';
import {
  Booking,
  BookingDocument,
  Customer,
  CustomerDocument,
  FollowUp,
  FollowUpDocument,
  InteractionLog,
  InteractionLogDocument,
  Lead,
  LeadAssignmentHistory,
  LeadAssignmentHistoryDocument,
  LeadDocument,
  LeadSource,
  LeadSourceDocument,
  PipelineStageConfig,
  PipelineStageConfigDocument,
  PipelineStageHistory,
  PipelineStageHistoryDocument,
  Project,
  ProjectDocument,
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
} from '../../database/schemas/all.schemas';
import { isValidObjectId, normalizeDoc, strId, toObjectId } from '../../database/mongo.helpers';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import {
  AssignLeadDto,
  CreateInteractionDto,
  CreateLeadDto,
  UpdateLeadStageDto,
} from './dto/crm.dto';

@Injectable()
export class CrmService {
  constructor(
    @InjectModel(Customer.name) private readonly customerModel: Model<CustomerDocument>,
    @InjectModel(Lead.name) private readonly leadModel: Model<LeadDocument>,
    @InjectModel(LeadSource.name) private readonly sourceModel: Model<LeadSourceDocument>,
    @InjectModel(Project.name) private readonly projectModel: Model<ProjectDocument>,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(SiteVisit.name) private readonly siteVisitModel: Model<SiteVisitDocument>,
    @InjectModel(InteractionLog.name) private readonly interactionModel: Model<InteractionLogDocument>,
    @InjectModel(FollowUp.name) private readonly followUpModel: Model<FollowUpDocument>,
    @InjectModel(PipelineStageConfig.name)
    private readonly stageConfigModel: Model<PipelineStageConfigDocument>,
    @InjectModel(PipelineStageHistory.name)
    private readonly stageHistoryModel: Model<PipelineStageHistoryDocument>,
    @InjectModel(LeadAssignmentHistory.name)
    private readonly assignmentHistoryModel: Model<LeadAssignmentHistoryDocument>,
    @InjectModel(Unit.name) private readonly unitModel: Model<UnitDocument>,
    @InjectModel(Tower.name) private readonly towerModel: Model<TowerDocument>,
    @InjectModel(Booking.name) private readonly bookingModel: Model<BookingDocument>,
    @InjectModel(SupportTicket.name) private readonly ticketModel: Model<SupportTicketDocument>,
  ) {}

  private canViewAllSites(user: AuthenticatedUser) {
    return (
      user.roleCode === RoleCode.HEAD_OFFICE ||
      user.permissions?.includes(PermissionCode.LEADS_VIEW_ALL_SITES) ||
      user.permissions?.includes(PermissionCode.PROJECTS_VIEW_ALL)
    );
  }

  private assertLeadAccess(
    user: AuthenticatedUser,
    lead: { projectId: any; assignedToId?: any },
  ) {
    if (this.canViewAllSites(user)) return;
    const pId = strId(lead.projectId);
    if (!user.siteIds.includes(pId)) {
      throw new ForbiddenException('Lead belongs to an unassigned site');
    }
    const assignee = lead.assignedToId ? strId(lead.assignedToId) : null;
    if (user.roleCode === RoleCode.SALES_EXECUTIVE && assignee && assignee !== user.userId) {
      throw new ForbiddenException('This lead is assigned to another executive');
    }
  }

  private async nextCustomerCode() {
    const last = await this.customerModel
      .findOne()
      .sort({ customerCode: -1 })
      .select('customerCode')
      .lean();
    const num = last ? Number(last.customerCode.split('-').pop() || '0') : 0;
    return `SG-CUST-${String((Number.isFinite(num) ? num : 0) + 1).padStart(5, '0')}`;
  }

  private async nextLeadCode() {
    const last = await this.leadModel.findOne().sort({ leadCode: -1 }).select('leadCode').lean();
    const num = last ? Number(last.leadCode.split('-').pop() || '0') : 0;
    return `SG-LD-${String((Number.isFinite(num) ? num : 0) + 1).padStart(5, '0')}`;
  }

  async getLeadSources() {
    const sources = await this.sourceModel.find({ isActive: true }).sort({ name: 1 }).lean();
    return normalizeDoc(sources);
  }

  async listCustomers(user: AuthenticatedUser) {
    const canAll =
      this.canViewAllSites(user) || user.permissions?.includes(PermissionCode.CROSS_SITE_VIEW);

    let where: any = {};
    if (!canAll) {
      const siteLeads = await this.leadModel
        .find({ projectId: { $in: user.siteIds.filter(isValidObjectId).map(toObjectId) } })
        .select('customerId')
        .lean();
      where = { _id: { $in: siteLeads.map((l) => l.customerId) } };
    }

    const customers = await this.customerModel
      .find(where)
      .select('customerCode fullName primaryPhone email city preferredConfig customerType')
      .sort({ fullName: 1 })
      .lean();
    return normalizeDoc(customers);
  }

  async lookupCustomerCrossSite(phone?: string, email?: string) {
    const normPhone = normalizePhone(phone);
    const normEmail = normalizeEmail(email);

    if (!normPhone && !normEmail) {
      return { found: false, customer: null };
    }

    const orConds: any[] = [];
    if (normPhone) {
      orConds.push({ primaryPhone: normPhone }, { secondaryPhone: normPhone });
    }
    if (normEmail) {
      orConds.push({ email: normEmail });
    }

    const customer = await this.customerModel.findOne({ $or: orConds }).lean();
    if (!customer) return { found: false, customer: null };

    const [leads, siteVisits, interactions, projects, users, sources] = await Promise.all([
      this.leadModel.find({ customerId: customer._id }).sort({ createdAt: -1 }).lean(),
      this.siteVisitModel.find({ customerId: customer._id }).sort({ scheduledAt: -1 }).lean(),
      this.interactionModel
        .find({ customerId: customer._id })
        .sort({ createdAt: -1 })
        .limit(15)
        .lean(),
      this.projectModel.find().select('code name city').lean(),
      this.userModel.find().select('fullName employeeCode').lean(),
      this.sourceModel.find().select('code name').lean(),
    ]);

    const projMap = new Map(projects.map((p) => [strId(p._id), normalizeDoc(p)]));
    const userMap = new Map(users.map((u) => [strId(u._id), normalizeDoc(u)]));
    const srcMap = new Map(sources.map((s) => [strId(s._id), normalizeDoc(s)]));

    const hydratedLeads = leads.map((l) => ({
      ...normalizeDoc(l),
      project: projMap.get(strId(l.projectId)) || null,
      assignedTo: l.assignedToId ? userMap.get(strId(l.assignedToId)) || null : null,
      source: srcMap.get(strId(l.sourceId)) || null,
    }));

    const hydratedVisits = siteVisits.map((v) => ({
      ...normalizeDoc(v),
      project: projMap.get(strId(v.projectId)) || { name: 'Site' },
      attendedBy: userMap.get(strId(v.attendedById)) || { fullName: 'Staff' },
    }));

    const hydratedInteractions = interactions.map((i) => ({
      ...normalizeDoc(i),
      project: projMap.get(strId(i.projectId)) || { name: 'Site' },
      employee: i.employeeId ? userMap.get(strId(i.employeeId)) || null : null,
    }));

    const completedVisits = hydratedVisits.filter((v) => v.status === 'COMPLETED');
    const lastVisit = completedVisits[0] || hydratedVisits[0] || null;

    return {
      found: true,
      customer: {
        id: strId(customer._id),
        customerCode: customer.customerCode,
        fullName: customer.fullName,
        primaryPhone: customer.primaryPhone,
        email: customer.email,
        preferredConfig: customer.preferredConfig,
        preferredBudgetMin: customer.preferredBudgetMin,
        preferredBudgetMax: customer.preferredBudgetMax,
        totalProjectsInquired: new Set(leads.map((l) => strId(l.projectId))).size,
        totalSiteVisits: completedVisits.length,
        scheduledVisitsCount: siteVisits.length,
        lastVisitDate: lastVisit ? lastVisit.visitedAt || lastVisit.scheduledAt : null,
        lastAttendedBy:
          lastVisit?.attendedBy?.fullName ?? hydratedLeads[0]?.assignedTo?.fullName ?? null,
        lastProjectVisited:
          lastVisit?.project?.name ?? hydratedLeads[0]?.project?.name ?? null,
        previousDiscussions: hydratedVisits
          .filter((v) => v.discussionSummary)
          .map((v) => ({
            project: v.project.name,
            attendedBy: v.attendedBy.fullName,
            date: v.visitedAt || v.scheduledAt,
            summary: v.discussionSummary,
            budgetDiscussed: v.budgetDiscussed,
          })),
        leads: hydratedLeads,
        recentInteractions: hydratedInteractions,
      },
    };
  }

  async getCustomer360(customerId: string) {
    if (!isValidObjectId(customerId)) throw new NotFoundException('Customer not found');
    const customer = await this.customerModel.findById(customerId).lean();
    if (!customer) throw new NotFoundException('Customer not found');

    const [
      leads,
      siteVisits,
      interactions,
      followUps,
      bookings,
      tickets,
      projects,
      users,
      sources,
      units,
      towers,
    ] = await Promise.all([
      this.leadModel.find({ customerId: customer._id }).sort({ createdAt: -1 }).lean(),
      this.siteVisitModel.find({ customerId: customer._id }).sort({ scheduledAt: -1 }).lean(),
      this.interactionModel.find({ customerId: customer._id }).sort({ createdAt: -1 }).lean(),
      this.followUpModel.find({ customerId: customer._id }).sort({ scheduledAt: -1 }).lean(),
      this.bookingModel.find({ customerId: customer._id }).sort({ createdAt: -1 }).lean(),
      this.ticketModel.find({ customerId: customer._id }).sort({ createdAt: -1 }).lean(),
      this.projectModel.find().select('code name city').lean(),
      this.userModel.find().select('fullName employeeCode phone').lean(),
      this.sourceModel.find().select('code name').lean(),
      this.unitModel.find().select('unitNumber unitType towerId').lean(),
      this.towerModel.find().select('name').lean(),
    ]);

    const leadIds = leads.map((l) => l._id);
    const stageHistories = leadIds.length
      ? await this.stageHistoryModel.find({ leadId: { $in: leadIds } }).sort({ createdAt: -1 }).lean()
      : ([] as any[]);

    const projMap = new Map(projects.map((p) => [strId(p._id), normalizeDoc(p)]));
    const userMap = new Map(users.map((u) => [strId(u._id), normalizeDoc(u)]));
    const srcMap = new Map(sources.map((s) => [strId(s._id), normalizeDoc(s)]));
    const towerMap = new Map(towers.map((t) => [strId(t._id), normalizeDoc(t)]));
    const unitMap = new Map(
      units.map((u) => [
        strId(u._id),
        {
          id: strId(u._id),
          unitNumber: u.unitNumber,
          unitType: u.unitType,
          tower: towerMap.get(strId(u.towerId)) || null,
        },
      ]),
    );

    const hydratedLeads = leads.map((l) => ({
      ...normalizeDoc(l),
      project: projMap.get(strId(l.projectId)) || null,
      assignedTo: l.assignedToId ? userMap.get(strId(l.assignedToId)) || null : null,
      source: srcMap.get(strId(l.sourceId)) || null,
      stageHistories: stageHistories
        .filter((sh) => strId(sh.leadId) === strId(l._id))
        .map((sh) => ({
          ...normalizeDoc(sh),
          changedBy: sh.changedById ? userMap.get(strId(sh.changedById)) || null : null,
        })),
    }));

    const hydratedVisits = siteVisits.map((v) => ({
      ...normalizeDoc(v),
      project: projMap.get(strId(v.projectId)) || { name: 'Site' },
      attendedBy: userMap.get(strId(v.attendedById)) || { fullName: 'Staff' },
      interestedUnit: v.interestedUnitId ? unitMap.get(strId(v.interestedUnitId)) || null : null,
    }));

    const hydratedInteractions = interactions.map((i) => ({
      ...normalizeDoc(i),
      project: projMap.get(strId(i.projectId)) || { name: 'Site' },
      employee: i.employeeId ? userMap.get(strId(i.employeeId)) || null : null,
    }));

    const hydratedFollowUps = followUps.map((f) => ({
      ...normalizeDoc(f),
      project: projMap.get(strId(f.projectId)) || { name: 'Site' },
      assignedTo: userMap.get(strId(f.assignedToId)) || null,
    }));

    const hydratedBookings = bookings.map((b) => {
      const { totalDealAmount: _td, bookingAmount: _ba, paidAmount: _pa, ...rest } = normalizeDoc(b);
      return {
        ...rest,
        project: projMap.get(strId(b.projectId)) || null,
        unit: unitMap.get(strId(b.unitId)) || null,
      };
    });

    const hydratedTickets = tickets.map((t) => ({
      ...normalizeDoc(t),
      project: projMap.get(strId(t.projectId)) || null,
      assignedTo: t.assignedToId ? userMap.get(strId(t.assignedToId)) || null : null,
    }));

    const crossSiteSummary = {
      uniqueProjectsCount: new Set(leads.map((l) => strId(l.projectId))).size,
      totalLeadsCount: leads.length,
      totalCompletedVisits: siteVisits.filter((v) => v.status === 'COMPLETED').length,
      totalBookingsCount: bookings.filter((b) => b.status !== 'CANCELLED').length,
      openTicketsCount: tickets.filter(
        (t) => t.status === 'OPEN' || t.status === 'IN_PROGRESS',
      ).length,
      executivesInvolved: Array.from(
        new Set(
          [
            ...hydratedLeads.map((l) => l.assignedTo?.fullName).filter(Boolean),
            ...hydratedVisits.map((v) => v.attendedBy?.fullName).filter(Boolean),
          ] as string[],
        ),
      ),
    };

    return {
      ...normalizeDoc(customer),
      leads: hydratedLeads,
      siteVisits: hydratedVisits,
      interactions: hydratedInteractions,
      followUps: hydratedFollowUps,
      bookings: hydratedBookings,
      supportTickets: hydratedTickets,
      crossSiteSummary,
    };
  }

  async getLeadDetail(user: AuthenticatedUser, leadId: string) {
    if (!isValidObjectId(leadId)) throw new NotFoundException('Lead not found');
    const lead = await this.leadModel.findById(leadId).lean();
    if (!lead) throw new NotFoundException('Lead not found');
    this.assertLeadAccess(user, lead);

    const [
      customer,
      project,
      source,
      assignedTo,
      stageHistories,
      interactions,
      followUps,
      siteVisits,
      users,
      projects,
    ] = await Promise.all([
      this.customerModel.findById(lead.customerId).lean(),
      this.projectModel.findById(lead.projectId).select('code name location city').lean(),
      this.sourceModel.findById(lead.sourceId).select('code name').lean(),
      lead.assignedToId
        ? this.userModel.findById(lead.assignedToId).select('fullName employeeCode phone').lean()
        : null,
      this.stageHistoryModel.find({ leadId: lead._id }).sort({ createdAt: -1 }).lean(),
      this.interactionModel.find({ leadId: lead._id }).sort({ createdAt: -1 }).lean(),
      this.followUpModel.find({ leadId: lead._id }).sort({ scheduledAt: -1 }).lean(),
      this.siteVisitModel.find({ leadId: lead._id }).sort({ scheduledAt: -1 }).lean(),
      this.userModel.find().select('fullName employeeCode').lean(),
      this.projectModel.find().select('name').lean(),
    ]);

    if (!customer) throw new NotFoundException('Customer not found');
    const userMap = new Map(users.map((u) => [strId(u._id), normalizeDoc(u)]));
    const projMap = new Map(projects.map((p) => [strId(p._id), normalizeDoc(p)]));

    const hydratedLead = {
      ...normalizeDoc(lead),
      customer: normalizeDoc(customer),
      project: normalizeDoc(project),
      source: normalizeDoc(source),
      assignedTo: normalizeDoc(assignedTo),
      stageHistories: stageHistories.map((sh) => ({
        ...normalizeDoc(sh),
        changedBy: sh.changedById ? userMap.get(strId(sh.changedById)) || null : null,
      })),
      interactions: interactions.map((i) => ({
        ...normalizeDoc(i),
        project: projMap.get(strId(i.projectId)) || null,
        employee: i.employeeId ? userMap.get(strId(i.employeeId)) || null : null,
      })),
      followUps: followUps.map((f) => ({
        ...normalizeDoc(f),
        assignedTo: userMap.get(strId(f.assignedToId)) || null,
      })),
      siteVisits: siteVisits.map((v) => ({
        ...normalizeDoc(v),
        project: projMap.get(strId(v.projectId)) || { name: 'Site' },
        attendedBy: userMap.get(strId(v.attendedById)) || { fullName: 'Staff' },
      })),
    };

    const crossSite = await this.lookupCustomerCrossSite(customer.primaryPhone);
    return {
      lead: hydratedLead,
      crossSiteCustomer: crossSite.customer,
    };
  }

  async createLead(user: AuthenticatedUser, dto: CreateLeadDto) {
    if (!this.canViewAllSites(user) && !user.siteIds.includes(dto.projectId)) {
      throw new ForbiddenException('You do not have access to create leads for this project');
    }
    if (!isValidObjectId(dto.projectId)) throw new BadRequestException('Invalid projectId');

    const normPhone = normalizePhone(dto.phone);
    if (!normPhone || normPhone.length < 8) {
      throw new BadRequestException('Valid phone number is required');
    }
    const normEmail = normalizeEmail(dto.email);

    const source = await this.sourceModel.findOne({ code: dto.sourceCode }).lean();
    if (!source) throw new BadRequestException('Invalid lead source code');

    const orConds: any[] = [{ primaryPhone: normPhone }];
    if (normEmail) orConds.push({ email: normEmail });
    let customer: any = await this.customerModel.findOne({ $or: orConds }).lean();

    let isCrossSiteRevisit = false;
    const targetProjectObjId = toObjectId(dto.projectId);

    if (!customer) {
      const customerCode = await this.nextCustomerCode();
      const createdCust = await this.customerModel.create({
        customerCode,
        fullName: dto.fullName.trim(),
        primaryPhone: normPhone,
        secondaryPhone: dto.secondaryPhone ? normalizePhone(dto.secondaryPhone) : null,
        email: normEmail || null,
        city: dto.city,
        preferredBudgetMin: dto.budgetMin,
        preferredBudgetMax: dto.budgetMax,
        preferredConfig: dto.preferredUnitType,
      });
      customer = createdCust.toObject();
    } else {
      const existingSameSiteLead = await this.leadModel
        .findOne({
          customerId: customer._id,
          projectId: targetProjectObjId,
          status: LeadStatus.ACTIVE,
        })
        .lean();

      if (existingSameSiteLead) {
        const [proj, assignee] = await Promise.all([
          this.projectModel.findById(existingSameSiteLead.projectId).select('name').lean(),
          existingSameSiteLead.assignedToId
            ? this.userModel.findById(existingSameSiteLead.assignedToId).select('fullName').lean()
            : null,
        ]);
        return {
          duplicateDetected: true,
          isCrossSiteRevisit: false,
          message: `Duplicate active lead detected for ${customer.customerCode} on ${proj?.name || 'project'} (assigned to ${assignee?.fullName ?? 'Unassigned'}).`,
          lead: normalizeDoc(existingSameSiteLead),
          customer: normalizeDoc(customer),
        };
      }

      const otherSiteLeads = await this.leadModel.countDocuments({
        customerId: customer._id,
        projectId: { $ne: targetProjectObjId },
      });
      isCrossSiteRevisit = otherSiteLeads > 0;
    }

    const leadCode = await this.nextLeadCode();
    const assigneeId =
      dto.assignedToId || (user.roleCode === RoleCode.SALES_EXECUTIVE ? user.userId : null);

    const defaultStage = await this.stageConfigModel
      .findOne()
      .sort({ isDefault: -1, order: 1 })
      .lean();
    const initialStageCode = defaultStage?.code || PipelineStage.NEW_LEAD;

    const createdLead = await this.leadModel.create({
      leadCode,
      customerId: customer._id,
      projectId: targetProjectObjId,
      sourceId: source._id,
      assignedToId: isValidObjectId(assigneeId) ? toObjectId(assigneeId!) : null,
      createdById: isValidObjectId(user.userId) ? toObjectId(user.userId) : null,
      stage: initialStageCode,
      status: LeadStatus.ACTIVE,
      priority: this.normalizePriority(dto.priority),
      budgetMin: dto.budgetMin,
      budgetMax: dto.budgetMax,
      preferredUnitType: dto.preferredUnitType,
      notesSummary: dto.notesSummary,
      isCrossSiteRevisit,
    });

    await this.stageHistoryModel.create({
      leadId: createdLead._id,
      fromStage: null,
      toStage: initialStageCode,
      changedById: isValidObjectId(user.userId) ? toObjectId(user.userId) : null,
      note: isCrossSiteRevisit
        ? 'Lead created — Cross-Site Customer Revisit automatically detected'
        : 'Lead created',
    });

    const [project, assignee] = await Promise.all([
      this.projectModel.findById(targetProjectObjId).select('code name').lean(),
      createdLead.assignedToId
        ? this.userModel.findById(createdLead.assignedToId).select('fullName employeeCode').lean()
        : null,
    ]);

    const crossSiteContext = isCrossSiteRevisit
      ? await this.lookupCustomerCrossSite(customer.primaryPhone)
      : null;

    return {
      duplicateDetected: false,
      isCrossSiteRevisit,
      lead: {
        ...normalizeDoc(createdLead),
        customer: normalizeDoc(customer),
        project: normalizeDoc(project),
        source: normalizeDoc(source),
        assignedTo: normalizeDoc(assignee),
      },
      crossSiteHistory: crossSiteContext?.customer ?? null,
    };
  }

  async listLeads(
    user: AuthenticatedUser,
    filters: {
      projectId?: string;
      stage?: string;
      priority?: string;
      status?: string;
      assignedToId?: string;
      search?: string;
      crossSiteOnly?: boolean;
    },
  ) {
    const where: any = {};

    if (user.roleCode === RoleCode.SALES_EXECUTIVE) {
      where.assignedToId = toObjectId(user.userId);
    } else if (!this.canViewAllSites(user)) {
      where.projectId = { $in: user.siteIds.filter(isValidObjectId).map(toObjectId) };
    }

    if (filters.projectId) {
      if (!this.canViewAllSites(user) && !user.siteIds.includes(filters.projectId)) {
        throw new ForbiddenException('Project not assigned to your account');
      }
      if (!isValidObjectId(filters.projectId)) return [];
      where.projectId = toObjectId(filters.projectId);
    }
    if (filters.stage) where.stage = filters.stage;
    if (filters.priority) where.priority = filters.priority;
    if (filters.status) where.status = filters.status;
    if (filters.assignedToId && isValidObjectId(filters.assignedToId)) {
      where.assignedToId = toObjectId(filters.assignedToId);
    }
    if (filters.crossSiteOnly) where.isCrossSiteRevisit = true;

    if (filters.search) {
      const q = filters.search.trim();
      const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const matchingCustomers = await this.customerModel
        .find({
          $or: [{ fullName: regex }, { primaryPhone: regex }, { customerCode: regex }],
        })
        .select('_id')
        .lean();
      where.$or = [
        { leadCode: regex },
        { customerId: { $in: matchingCustomers.map((c) => c._id) } },
      ];
    }

    const leads = await this.leadModel.find(where).sort({ updatedAt: -1 }).lean();
    if (leads.length === 0) return [];

    const leadIds = leads.map((l) => l._id);
    const [customers, projects, sources, users, fuCounts, visitCounts, interCounts] =
      await Promise.all([
        this.customerModel
          .find({ _id: { $in: leads.map((l) => l.customerId) } })
          .select('customerCode fullName primaryPhone email preferredConfig')
          .lean(),
        this.projectModel.find().select('code name city').lean(),
        this.sourceModel.find().select('code name').lean(),
        this.userModel.find().select('fullName employeeCode').lean(),
        this.followUpModel.aggregate([
          { $match: { leadId: { $in: leadIds } } },
          { $group: { _id: '$leadId', count: { $sum: 1 } } },
        ]),
        this.siteVisitModel.aggregate([
          { $match: { leadId: { $in: leadIds } } },
          { $group: { _id: '$leadId', count: { $sum: 1 } } },
        ]),
        this.interactionModel.aggregate([
          { $match: { leadId: { $in: leadIds } } },
          { $group: { _id: '$leadId', count: { $sum: 1 } } },
        ]),
      ]);

    const custMap = new Map(customers.map((c) => [strId(c._id), normalizeDoc(c)]));
    const projMap = new Map(projects.map((p) => [strId(p._id), normalizeDoc(p)]));
    const srcMap = new Map(sources.map((s) => [strId(s._id), normalizeDoc(s)]));
    const userMap = new Map(users.map((u) => [strId(u._id), normalizeDoc(u)]));
    const fuMap = new Map(fuCounts.map((c) => [strId(c._id), c.count]));
    const visitMap = new Map(visitCounts.map((c) => [strId(c._id), c.count]));
    const interMap = new Map(interCounts.map((c) => [strId(c._id), c.count]));

    return leads.map((l) => {
      const id = strId(l._id);
      return {
        ...normalizeDoc(l),
        customer: custMap.get(strId(l.customerId)) || null,
        project: projMap.get(strId(l.projectId)) || null,
        source: srcMap.get(strId(l.sourceId)) || null,
        assignedTo: l.assignedToId ? userMap.get(strId(l.assignedToId)) || null : null,
        _count: {
          followUps: fuMap.get(id) || 0,
          siteVisits: visitMap.get(id) || 0,
          interactions: interMap.get(id) || 0,
        },
      };
    });
  }

  async assignLead(user: AuthenticatedUser, leadId: string, dto: AssignLeadDto) {
    if (!isValidObjectId(leadId) || !isValidObjectId(dto.assignedToId)) {
      throw new NotFoundException('Lead or user not found');
    }
    const lead = await this.leadModel.findById(leadId).lean();
    if (!lead) throw new NotFoundException('Lead not found');

    if (!this.canViewAllSites(user) && !user.siteIds.includes(strId(lead.projectId))) {
      throw new ForbiddenException('Lead belongs to an unassigned site');
    }

    const updated = await this.leadModel
      .findByIdAndUpdate(leadId, { $set: { assignedToId: toObjectId(dto.assignedToId) } }, { new: true })
      .lean();
    const assignee = await this.userModel
      .findById(dto.assignedToId)
      .select('fullName employeeCode')
      .lean();

    await this.assignmentHistoryModel.create({
      leadId: lead._id,
      fromUserId: lead.assignedToId || null,
      toUserId: toObjectId(dto.assignedToId),
      assignedById: toObjectId(user.userId),
      reason: dto.reason || 'Lead assigned',
    });

    return {
      ...normalizeDoc(updated),
      assignedTo: normalizeDoc(assignee),
    };
  }

  async updateLeadStage(user: AuthenticatedUser, leadId: string, dto: UpdateLeadStageDto) {
    if (!isValidObjectId(leadId)) throw new NotFoundException('Lead not found');
    const lead = await this.leadModel.findById(leadId).lean();
    if (!lead) throw new NotFoundException('Lead not found');
    this.assertLeadAccess(user, lead);

    const stageConfig = await this.stageConfigModel.findOne({ code: dto.stage }).lean();
    const fallbackValid = [...PIPELINE_STAGES_ORDER, PipelineStage.LOST].includes(
      dto.stage as PipelineStage,
    );
    if (!stageConfig && !fallbackValid) {
      throw new BadRequestException('Invalid pipeline stage');
    }

    const isLost = stageConfig ? stageConfig.isTerminalLost : dto.stage === PipelineStage.LOST;
    const isWon = stageConfig ? stageConfig.isTerminalWon : dto.stage === PipelineStage.CLOSED;

    if (isLost && !dto.lostReason) {
      throw new BadRequestException('Lost reason is required when marking a lead Lost');
    }

    const nextStatus = isLost
      ? LeadStatus.LOST
      : isWon
      ? LeadStatus.WON
      : LeadStatus.ACTIVE;

    const updated = await this.leadModel
      .findByIdAndUpdate(
        leadId,
        {
          $set: {
            stage: dto.stage,
            status: nextStatus,
            lostReason: isLost ? dto.lostReason : lead.lostReason,
          },
        },
        { new: true },
      )
      .lean();

    await this.stageHistoryModel.create({
      leadId: lead._id,
      fromStage: lead.stage,
      toStage: dto.stage,
      changedById: toObjectId(user.userId),
      note: dto.note || dto.lostReason,
    });

    return normalizeDoc(updated);
  }

  private normalizePriority(raw?: string): LeadPriority {
    const val = (raw || '').trim().toUpperCase();
    if (val === 'INTERESTED' || val === 'HOT' || val === 'URGENT') {
      return LeadPriority.INTERESTED;
    }
    if (val === 'CALL_LATER' || val === 'WARM') {
      return LeadPriority.CALL_LATER;
    }
    if (val === 'NOT_INTERESTED' || val === 'COLD') {
      return LeadPriority.NOT_INTERESTED;
    }
    return LeadPriority.INTERESTED;
  }

  async updatePriority(user: AuthenticatedUser, leadId: string, priority: string) {
    if (!isValidObjectId(leadId)) throw new NotFoundException('Lead not found');
    const lead = await this.leadModel.findById(leadId).lean();
    if (!lead) throw new NotFoundException('Lead not found');
    this.assertLeadAccess(user, lead);

    if (!Object.values(LeadPriority).includes(priority as LeadPriority)) {
      throw new BadRequestException('Invalid lead priority');
    }
    const updated = await this.leadModel
      .findByIdAndUpdate(leadId, { $set: { priority } }, { new: true })
      .lean();
    return normalizeDoc(updated);
  }

  async logInteraction(user: AuthenticatedUser, leadId: string, dto: CreateInteractionDto) {
    if (!isValidObjectId(leadId)) throw new NotFoundException('Lead not found');
    const lead = await this.leadModel.findById(leadId).lean();
    if (!lead) throw new NotFoundException('Lead not found');
    this.assertLeadAccess(user, lead);

    const log = await this.interactionModel.create({
      customerId: lead.customerId,
      leadId: lead._id,
      projectId: lead.projectId,
      employeeId: toObjectId(user.userId),
      channel: dto.channel,
      direction: dto.direction || 'OUTBOUND',
      outcome: dto.outcome,
      summary: dto.summary,
      durationSeconds: dto.durationSeconds,
    });

    await this.leadModel.updateOne({ _id: lead._id }, { $set: { lastContactedAt: new Date() } });
    const emp = await this.userModel.findById(user.userId).select('fullName').lean();

    return {
      ...normalizeDoc(log),
      employee: emp ? { fullName: emp.fullName } : null,
    };
  }

  async importLeadsCsv(user: AuthenticatedUser, projectId: string, csvText: string) {
    if (!this.canViewAllSites(user) && !user.siteIds.includes(projectId)) {
      throw new ForbiddenException('Access denied to import into this project');
    }

    const rows = parse(csvText, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    }) as Array<Record<string, string>>;

    const results = {
      totalRows: rows.length,
      created: 0,
      crossSiteRevisits: 0,
      duplicatesSkipped: 0,
      errors: [] as string[],
    };

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const fullName = r.fullName || r.name || r.Name || '';
      const phone = r.phone || r.mobile || r.Phone || '';
      if (!fullName || !phone) {
        results.errors.push(`Row ${i + 2}: missing name or phone`);
        continue;
      }

      try {
        const res = await this.createLead(user, {
          fullName,
          phone,
          email: r.email || r.Email || undefined,
          city: r.city || r.City || undefined,
          projectId,
          sourceCode: r.sourceCode || 'CSV_IMPORT',
          priority: this.normalizePriority(r.priority),
          budgetMin: r.budgetMin ? Number(r.budgetMin) : undefined,
          budgetMax: r.budgetMax ? Number(r.budgetMax) : undefined,
          preferredUnitType: r.unitType || r.configuration || undefined,
          notesSummary: r.notes || undefined,
        });
        if (res.duplicateDetected) {
          results.duplicatesSkipped++;
        } else {
          results.created++;
          if (res.isCrossSiteRevisit) results.crossSiteRevisits++;
        }
      } catch (err: any) {
        results.errors.push(`Row ${i + 2}: ${err.message}`);
      }
    }

    return results;
  }

  async exportLeadsCsv(user: AuthenticatedUser, projectId?: string) {
    const leads = await this.listLeads(user, { projectId });
    const records = leads.map((l) => ({
      LeadCode: l.leadCode,
      CustomerCode: l.customer?.customerCode || '',
      CustomerName: l.customer?.fullName || '',
      Phone: l.customer?.primaryPhone || '',
      Email: l.customer?.email || '',
      Project: l.project?.name || '',
      Source: l.source?.name || '',
      Stage: l.stage,
      Status: l.status,
      Priority: l.priority,
      AssignedTo: l.assignedTo?.fullName || 'Unassigned',
      CrossSiteRevisit: l.isCrossSiteRevisit ? 'YES' : 'NO',
      CreatedAt: new Date(l.createdAt).toISOString(),
    }));

    return stringify(records, { header: true });
  }
}
