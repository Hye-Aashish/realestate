import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  FollowUpStatus,
  PipelineStage,
  RoleCode,
  SiteVisitStatus,
} from '@realestate/shared';
import {
  Attendance,
  AttendanceDocument,
  Customer,
  CustomerDocument,
  DailyTask,
  DailyTaskDocument,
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
  PipelineStageHistory,
  PipelineStageHistoryDocument,
  Project,
  ProjectDocument,
  SiteVisit,
  SiteVisitDocument,
  Unit,
  UnitDocument,
  User,
  UserDocument,
} from '../../database/schemas/all.schemas';
import { isValidObjectId, normalizeDoc, strId, toObjectId } from '../../database/mongo.helpers';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import {
  CompleteFollowUpDto,
  CompleteSiteVisitDto,
  CreateFollowUpDto,
  CreatePipelineStageDto,
  CreateSiteVisitDto,
  CreateTaskDto,
  UpdatePipelineStageDto,
} from './dto/pipeline.dto';

@Injectable()
export class PipelineService {
  constructor(
    @InjectModel(PipelineStageConfig.name)
    private readonly stageModel: Model<PipelineStageConfigDocument>,
    @InjectModel(PipelineStageHistory.name)
    private readonly stageHistoryModel: Model<PipelineStageHistoryDocument>,
    @InjectModel(Lead.name) private readonly leadModel: Model<LeadDocument>,
    @InjectModel(FollowUp.name) private readonly followUpModel: Model<FollowUpDocument>,
    @InjectModel(SiteVisit.name) private readonly siteVisitModel: Model<SiteVisitDocument>,
    @InjectModel(InteractionLog.name) private readonly interactionModel: Model<InteractionLogDocument>,
    @InjectModel(DailyTask.name) private readonly taskModel: Model<DailyTaskDocument>,
    @InjectModel(Attendance.name) private readonly attendanceModel: Model<AttendanceDocument>,
    @InjectModel(Customer.name) private readonly customerModel: Model<CustomerDocument>,
    @InjectModel(Project.name) private readonly projectModel: Model<ProjectDocument>,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(LeadSource.name) private readonly sourceModel: Model<LeadSourceDocument>,
    @InjectModel(Unit.name) private readonly unitModel: Model<UnitDocument>,
  ) {}

  // ==================== DYNAMIC PIPELINE STAGES ====================

  private async ensureDefaultStages() {
    const count = await this.stageModel.countDocuments();
    if (count > 0) return;
    const defaults = [
      { code: 'NEW_LEAD', name: 'New Lead', order: 1, color: '#4B4B4D', isDefault: true },
      { code: 'CONTACTED', name: 'Contacted', order: 2, color: '#25537B' },
      { code: 'INTERESTED', name: 'Interested', order: 3, color: '#7A4E1D' },
      { code: 'FOLLOW_UP', name: 'Follow-up', order: 4, color: '#B06D19' },
      { code: 'SITE_VISIT', name: 'Site Visit', order: 5, color: '#A02B2D' },
      { code: 'NEGOTIATION', name: 'Negotiation', order: 6, color: '#822022' },
      { code: 'BOOKING', name: 'Booking', order: 7, color: '#1E6B4B' },
      { code: 'AGREEMENT', name: 'Agreement', order: 8, color: '#1E6B4B' },
      { code: 'PAYMENT', name: 'Payment', order: 9, color: '#17543A' },
      { code: 'CLOSED', name: 'Closed', order: 10, color: '#14532D', isTerminalWon: true },
      { code: 'LOST', name: 'Lost', order: 11, color: '#6E6F73', isTerminalLost: true },
    ];
    await this.stageModel.insertMany(defaults);
  }

  private async normalizeStageOrders(orderedIds: string[]) {
    await Promise.all(
      orderedIds.map((id, idx) =>
        this.stageModel.updateOne({ _id: toObjectId(id) }, { $set: { order: idx + 1 } }),
      ),
    );
  }

  async listStages() {
    await this.ensureDefaultStages();
    const [stages, counts] = await Promise.all([
      this.stageModel.find().sort({ order: 1 }).lean(),
      this.leadModel.aggregate([{ $group: { _id: '$stage', count: { $sum: 1 } } }]),
    ]);
    const countMap = new Map(counts.map((c) => [c._id, c.count]));
    return stages.map((s) => ({
      ...normalizeDoc(s),
      leadCount: countMap.get(s.code) ?? 0,
    }));
  }

  async createStage(dto: CreatePipelineStageDto) {
    await this.ensureDefaultStages();
    const existing = await this.stageModel.find().sort({ order: 1 }).lean();
    const rawCode = (dto.code || dto.name)
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    if (!rawCode) throw new BadRequestException('Stage name is required');

    const duplicate = existing.find((s) => s.code === rawCode);
    const finalCode = duplicate ? `${rawCode}_${Date.now().toString().slice(-4)}` : rawCode;

    if (dto.isDefault) {
      await this.stageModel.updateMany({}, { $set: { isDefault: false } });
    }

    const insertPos = Math.min(Math.max(dto.order ?? existing.length + 1, 1), existing.length + 1);
    const created = await this.stageModel.create({
      code: finalCode,
      name: dto.name.trim(),
      order: insertPos,
      color: dto.color || '#A02B2D',
      isDefault: dto.isDefault ?? false,
      isTerminalWon: dto.isTerminalWon ?? false,
      isTerminalLost: dto.isTerminalLost ?? false,
    });

    const orderedIds = existing.map((s) => strId(s._id));
    orderedIds.splice(insertPos - 1, 0, strId(created._id));
    await this.normalizeStageOrders(orderedIds);

    return this.listStages();
  }

  async updateStage(id: string, dto: UpdatePipelineStageDto) {
    if (!isValidObjectId(id)) throw new NotFoundException('Stage not found');
    const target = await this.stageModel.findById(id).lean();
    if (!target) throw new NotFoundException('Stage not found');

    if (dto.isDefault) {
      await this.stageModel.updateMany({}, { $set: { isDefault: false } });
    }

    await this.stageModel.updateOne(
      { _id: target._id },
      {
        $set: {
          name: dto.name !== undefined ? dto.name.trim() : target.name,
          color: dto.color !== undefined ? dto.color : target.color,
          isDefault: dto.isDefault !== undefined ? dto.isDefault : target.isDefault,
          isTerminalWon: dto.isTerminalWon !== undefined ? dto.isTerminalWon : target.isTerminalWon,
          isTerminalLost:
            dto.isTerminalLost !== undefined ? dto.isTerminalLost : target.isTerminalLost,
        },
      },
    );

    if (dto.order !== undefined) {
      const all = await this.stageModel.find().sort({ order: 1 }).lean();
      const withoutTarget = all.filter((s) => strId(s._id) !== id).map((s) => strId(s._id));
      const clampedPos = Math.min(Math.max(dto.order, 1), all.length);
      withoutTarget.splice(clampedPos - 1, 0, id);
      await this.normalizeStageOrders(withoutTarget);
    }

    return this.listStages();
  }

  async reorderStages(stageIds: string[]) {
    const existing = await this.stageModel.find().sort({ order: 1 }).lean();
    const validSet = new Set(existing.map((s) => strId(s._id)));
    const filtered = stageIds.filter((id) => validSet.has(id));
    for (const s of existing) {
      const idStr = strId(s._id);
      if (!filtered.includes(idStr)) filtered.push(idStr);
    }
    await this.normalizeStageOrders(filtered);
    return this.listStages();
  }

  async deleteStage(id: string, moveToStageCode?: string) {
    if (!isValidObjectId(id)) throw new NotFoundException('Stage not found');
    const all = await this.stageModel.find().sort({ order: 1 }).lean();
    const target = all.find((s) => strId(s._id) === id);
    if (!target) throw new NotFoundException('Stage not found');
    if (all.length <= 1) {
      throw new BadRequestException('At least one pipeline stage must remain');
    }

    const leadsCount = await this.leadModel.countDocuments({ stage: target.code });
    if (leadsCount > 0) {
      if (!moveToStageCode || moveToStageCode === target.code) {
        throw new BadRequestException(
          `This stage has ${leadsCount} lead(s). Select another stage to move them before deleting.`,
        );
      }
      const dest = all.find((s) => s.code === moveToStageCode);
      if (!dest) throw new BadRequestException('Destination stage not found');

      await this.leadModel.updateMany({ stage: target.code }, { $set: { stage: dest.code } });
    }

    await this.stageModel.deleteOne({ _id: target._id });

    const remaining = all.filter((s) => strId(s._id) !== id).map((s) => strId(s._id));
    await this.normalizeStageOrders(remaining);

    if (target.isDefault && remaining.length > 0) {
      await this.stageModel.updateOne({ _id: toObjectId(remaining[0]) }, { $set: { isDefault: true } });
    }

    return this.listStages();
  }

  // ==================== FOLLOW-UPS ====================

  async createFollowUp(user: AuthenticatedUser, dto: CreateFollowUpDto) {
    if (!isValidObjectId(dto.leadId)) throw new NotFoundException('Lead not found');
    const lead = await this.leadModel.findById(dto.leadId).lean();
    if (!lead) throw new NotFoundException('Lead not found');

    const followUp = await this.followUpModel.create({
      leadId: lead._id,
      customerId: lead.customerId,
      projectId: lead.projectId,
      assignedToId: lead.assignedToId || toObjectId(user.userId),
      scheduledAt: new Date(dto.scheduledAt),
      channel: dto.channel || 'CALL',
      notes: dto.notes,
      status: FollowUpStatus.PENDING,
    });

    await this.leadModel.updateOne(
      { _id: lead._id },
      { $set: { nextFollowUpAt: new Date(dto.scheduledAt) } },
    );

    return normalizeDoc(followUp);
  }

  async listFollowUps(user: AuthenticatedUser, overdueOnly = false) {
    const now = new Date();
    await this.followUpModel.updateMany(
      { status: FollowUpStatus.PENDING, scheduledAt: { $lt: now } },
      { $set: { status: FollowUpStatus.MISSED } },
    );

    const where: any = {};
    if (user.roleCode === RoleCode.SALES_EXECUTIVE) {
      where.assignedToId = toObjectId(user.userId);
    } else if (user.roleCode !== RoleCode.HEAD_OFFICE) {
      where.projectId = { $in: user.siteIds.filter(isValidObjectId).map(toObjectId) };
    }
    if (overdueOnly) {
      where.status = FollowUpStatus.MISSED;
    }

    const [followUps, leads, customers, projects, users] = await Promise.all([
      this.followUpModel.find(where).sort({ scheduledAt: 1 }).lean(),
      this.leadModel.find().select('leadCode stage priority').lean(),
      this.customerModel.find().select('customerCode fullName primaryPhone').lean(),
      this.projectModel.find().select('name').lean(),
      this.userModel.find().select('fullName').lean(),
    ]);

    const leadMap = new Map(leads.map((l) => [strId(l._id), normalizeDoc(l)]));
    const custMap = new Map(customers.map((c) => [strId(c._id), normalizeDoc(c)]));
    const projMap = new Map(projects.map((p) => [strId(p._id), normalizeDoc(p)]));
    const userMap = new Map(users.map((u) => [strId(u._id), normalizeDoc(u)]));

    return followUps.map((f) => ({
      ...normalizeDoc(f),
      lead: leadMap.get(strId(f.leadId)) || null,
      customer: custMap.get(strId(f.customerId)) || null,
      project: projMap.get(strId(f.projectId)) || null,
      assignedTo: userMap.get(strId(f.assignedToId)) || null,
    }));
  }

  async completeFollowUp(user: AuthenticatedUser, id: string, dto: CompleteFollowUpDto) {
    if (!isValidObjectId(id)) throw new NotFoundException('Follow-up not found');
    const followUp = await this.followUpModel.findById(id).lean();
    if (!followUp) throw new NotFoundException('Follow-up not found');

    const updated = await this.followUpModel
      .findByIdAndUpdate(
        id,
        {
          $set: {
            status: FollowUpStatus.COMPLETED,
            completedAt: new Date(),
            outcome: dto.outcome,
          },
        },
        { new: true },
      )
      .lean();

    await this.interactionModel.create({
      customerId: followUp.customerId,
      leadId: followUp.leadId,
      projectId: followUp.projectId,
      employeeId: toObjectId(user.userId),
      channel: followUp.channel,
      direction: 'OUTBOUND',
      outcome: 'COMPLETED',
      summary: `Follow-up completed: ${dto.outcome}`,
    });

    if (dto.nextScheduledAt) {
      await this.createFollowUp(user, {
        leadId: strId(followUp.leadId),
        scheduledAt: dto.nextScheduledAt,
        channel: followUp.channel,
        notes: dto.nextNotes,
      });
    }

    return normalizeDoc(updated);
  }

  // ==================== SITE VISITS ====================

  async createSiteVisit(user: AuthenticatedUser, dto: CreateSiteVisitDto) {
    if (!isValidObjectId(dto.leadId)) throw new NotFoundException('Lead not found');
    const lead = await this.leadModel.findById(dto.leadId).lean();
    if (!lead) throw new NotFoundException('Lead not found');

    const attendedById =
      (isValidObjectId(dto.attendedById) ? toObjectId(dto.attendedById!) : null) ||
      lead.assignedToId ||
      toObjectId(user.userId);

    const visit = await this.siteVisitModel.create({
      leadId: lead._id,
      customerId: lead.customerId,
      projectId: lead.projectId,
      attendedById,
      interestedUnitId: isValidObjectId(dto.interestedUnitId) ? toObjectId(dto.interestedUnitId!) : null,
      scheduledAt: new Date(dto.scheduledAt),
      status: SiteVisitStatus.SCHEDULED,
    });

    const [customer, project, attendedBy] = await Promise.all([
      this.customerModel.findById(lead.customerId).select('fullName primaryPhone customerCode').lean(),
      this.projectModel.findById(lead.projectId).select('name').lean(),
      this.userModel.findById(attendedById).select('fullName').lean(),
    ]);

    return {
      ...normalizeDoc(visit),
      customer: normalizeDoc(customer),
      project: normalizeDoc(project),
      attendedBy: normalizeDoc(attendedBy),
    };
  }

  async listSiteVisits(user: AuthenticatedUser) {
    const where: any = {};
    if (user.roleCode === RoleCode.SALES_EXECUTIVE) {
      where.attendedById = toObjectId(user.userId);
    } else if (user.roleCode !== RoleCode.HEAD_OFFICE) {
      where.projectId = { $in: user.siteIds.filter(isValidObjectId).map(toObjectId) };
    }

    const [visits, leads, customers, projects, users, units] = await Promise.all([
      this.siteVisitModel.find(where).sort({ scheduledAt: -1 }).lean(),
      this.leadModel.find().select('leadCode stage isCrossSiteRevisit').lean(),
      this.customerModel.find().select('customerCode fullName primaryPhone').lean(),
      this.projectModel.find().select('name location').lean(),
      this.userModel.find().select('fullName employeeCode').lean(),
      this.unitModel.find().select('unitNumber unitType').lean(),
    ]);

    const leadMap = new Map(leads.map((l) => [strId(l._id), normalizeDoc(l)]));
    const custMap = new Map(customers.map((c) => [strId(c._id), normalizeDoc(c)]));
    const projMap = new Map(projects.map((p) => [strId(p._id), normalizeDoc(p)]));
    const userMap = new Map(users.map((u) => [strId(u._id), normalizeDoc(u)]));
    const unitMap = new Map(units.map((u) => [strId(u._id), normalizeDoc(u)]));

    return visits.map((v) => ({
      ...normalizeDoc(v),
      lead: leadMap.get(strId(v.leadId)) || null,
      customer: custMap.get(strId(v.customerId)) || null,
      project: projMap.get(strId(v.projectId)) || null,
      attendedBy: userMap.get(strId(v.attendedById)) || null,
      interestedUnit: v.interestedUnitId ? unitMap.get(strId(v.interestedUnitId)) || null : null,
    }));
  }

  async completeSiteVisit(user: AuthenticatedUser, id: string, dto: CompleteSiteVisitDto) {
    if (!isValidObjectId(id)) throw new NotFoundException('Site visit not found');
    const visit = await this.siteVisitModel.findById(id).lean();
    if (!visit) throw new NotFoundException('Site visit not found');

    const updated = await this.siteVisitModel
      .findByIdAndUpdate(
        id,
        {
          $set: {
            status: SiteVisitStatus.COMPLETED,
            visitedAt: new Date(),
            discussionSummary: dto.discussionSummary,
            budgetDiscussed: dto.budgetDiscussed,
            feedback: dto.feedback,
            interestedUnitId: isValidObjectId(dto.interestedUnitId)
              ? toObjectId(dto.interestedUnitId!)
              : visit.interestedUnitId,
          },
        },
        { new: true },
      )
      .lean();

    await this.interactionModel.create({
      customerId: visit.customerId,
      leadId: visit.leadId,
      projectId: visit.projectId,
      employeeId: toObjectId(user.userId),
      channel: 'SITE_VISIT',
      direction: 'INBOUND',
      outcome: 'VISITED',
      summary: dto.discussionSummary,
    });

    const lead = await this.leadModel.findById(visit.leadId).lean();
    if (
      lead &&
      [
        PipelineStage.NEW_LEAD,
        PipelineStage.CONTACTED,
        PipelineStage.INTERESTED,
        PipelineStage.FOLLOW_UP,
      ].includes(lead.stage as PipelineStage)
    ) {
      await this.leadModel.updateOne(
        { _id: lead._id },
        { $set: { stage: PipelineStage.SITE_VISIT, lastContactedAt: new Date() } },
      );
      await this.stageHistoryModel.create({
        leadId: lead._id,
        fromStage: lead.stage,
        toStage: PipelineStage.SITE_VISIT,
        changedById: toObjectId(user.userId),
        note: 'Site visit completed',
      });
    }

    return normalizeDoc(updated);
  }

  // ==================== DAILY TASKS ====================

  async createTask(user: AuthenticatedUser, dto: CreateTaskDto) {
    const created = await this.taskModel.create({
      userId: toObjectId(user.userId),
      leadId: isValidObjectId(dto.leadId) ? toObjectId(dto.leadId!) : null,
      projectId: isValidObjectId(dto.projectId) ? toObjectId(dto.projectId!) : null,
      title: dto.title,
      description: dto.description,
      dueDate: new Date(dto.dueDate),
      priority: dto.priority || 'MEDIUM',
    });
    return normalizeDoc(created);
  }

  async listTasks(user: AuthenticatedUser) {
    const [tasks, leads, projects] = await Promise.all([
      this.taskModel.find({ userId: toObjectId(user.userId) }).sort({ status: 1, dueDate: 1 }).lean(),
      this.leadModel.find().select('leadCode').lean(),
      this.projectModel.find().select('name').lean(),
    ]);
    const leadMap = new Map(leads.map((l) => [strId(l._id), normalizeDoc(l)]));
    const projMap = new Map(projects.map((p) => [strId(p._id), normalizeDoc(p)]));

    return tasks.map((t) => ({
      ...normalizeDoc(t),
      lead: t.leadId ? leadMap.get(strId(t.leadId)) || null : null,
      project: t.projectId ? projMap.get(strId(t.projectId)) || null : null,
    }));
  }

  async updateTaskStatus(userId: string, taskId: string, status: string) {
    if (!isValidObjectId(taskId)) return { modifiedCount: 0 };
    return this.taskModel.updateMany(
      { _id: toObjectId(taskId), userId: toObjectId(userId) },
      {
        $set: {
          status,
          completedAt: status === 'COMPLETED' ? new Date() : null,
        },
      },
    );
  }

  // ==================== EMPLOYEE PANEL AGGREGATION ====================

  async getEmployeePanelSummary(user: AuthenticatedUser) {
    const today = new Date().toISOString().slice(0, 10);
    const leadScope =
      user.roleCode === RoleCode.HEAD_OFFICE
        ? {}
        : user.roleCode === RoleCode.SALES_EXECUTIVE
        ? { assignedToId: toObjectId(user.userId) }
        : { projectId: { $in: user.siteIds.filter(isValidObjectId).map(toObjectId) } };

    const [followUps, siteVisits, tasks, attendance, myLeadsRaw, revisitRaw, customers, projects, sources] =
      await Promise.all([
        this.listFollowUps(user, false),
        this.listSiteVisits(user),
        this.listTasks(user),
        this.attendanceModel.findOne({ userId: toObjectId(user.userId), date: today }).lean(),
        this.leadModel.find(leadScope).sort({ updatedAt: -1 }).limit(25).lean(),
        this.leadModel
          .find({ isCrossSiteRevisit: true, ...leadScope })
          .sort({ createdAt: -1 })
          .limit(10)
          .lean(),
        this.customerModel.find().select('customerCode fullName primaryPhone').lean(),
        this.projectModel.find().select('name').lean(),
        this.sourceModel.find().select('name').lean(),
      ]);

    const custMap = new Map(customers.map((c) => [strId(c._id), normalizeDoc(c)]));
    const projMap = new Map(projects.map((p) => [strId(p._id), normalizeDoc(p)]));
    const srcMap = new Map(sources.map((s) => [strId(s._id), normalizeDoc(s)]));

    const myLeads = myLeadsRaw.map((l) => ({
      ...normalizeDoc(l),
      customer: custMap.get(strId(l.customerId)) || null,
      project: projMap.get(strId(l.projectId)) || null,
      source: srcMap.get(strId(l.sourceId)) || null,
    }));

    const revisitAlerts = revisitRaw.map((l) => ({
      ...normalizeDoc(l),
      customer: custMap.get(strId(l.customerId)) || null,
      project: projMap.get(strId(l.projectId)) || null,
    }));

    const overdueFollowUps = followUps.filter((f) => f.status === FollowUpStatus.MISSED);
    const pendingFollowUps = followUps.filter((f) => f.status === FollowUpStatus.PENDING);

    return {
      today,
      attendance: normalizeDoc(attendance),
      counts: {
        myLeads: myLeads.length,
        pendingFollowUps: pendingFollowUps.length,
        overdueFollowUps: overdueFollowUps.length,
        upcomingVisits: siteVisits.filter((v) => v.status === SiteVisitStatus.SCHEDULED).length,
        pendingTasks: tasks.filter((t) => t.status !== 'COMPLETED').length,
        crossSiteRevisits: revisitAlerts.length,
      },
      overdueFollowUps,
      pendingFollowUps,
      siteVisits,
      tasks,
      myLeads,
      revisitAlerts,
    };
  }
}
