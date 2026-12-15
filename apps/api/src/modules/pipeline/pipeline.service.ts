import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  FollowUpStatus,
  PipelineStage,
  RoleCode,
  SiteVisitStatus,
} from '@realestate/shared';
import { PrismaService } from '../../prisma/prisma.service';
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
  constructor(private readonly prisma: PrismaService) {}

  // ==================== DYNAMIC PIPELINE STAGES ====================

  private async ensureDefaultStages() {
    const count = await this.prisma.pipelineStageConfig.count();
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
    for (const s of defaults) {
      await this.prisma.pipelineStageConfig.create({ data: s });
    }
  }

  private async normalizeStageOrders(orderedIds: string[], currentOrderById?: Map<string, number>) {
    const updates = orderedIds
      .map((id, idx) => ({ id, nextOrder: idx + 1 }))
      .filter(({ id, nextOrder }) => !currentOrderById || currentOrderById.get(id) !== nextOrder)
      .map(({ id, nextOrder }) =>
        this.prisma.pipelineStageConfig.update({
          where: { id },
          data: { order: nextOrder },
        }),
      );
    if (updates.length > 0) {
      await Promise.all(updates);
    }
  }

  async listStages() {
    await this.ensureDefaultStages();
    const stages = await this.prisma.pipelineStageConfig.findMany({
      orderBy: { order: 'asc' },
    });
    const counts = await this.prisma.lead.groupBy({
      by: ['stage'],
      _count: { _all: true },
    });
    const countMap = new Map(counts.map((c) => [c.stage, c._count._all]));
    return stages.map((s) => ({
      ...s,
      leadCount: countMap.get(s.code) ?? 0,
    }));
  }

  async createStage(dto: CreatePipelineStageDto) {
    await this.ensureDefaultStages();
    const existing = await this.prisma.pipelineStageConfig.findMany({ orderBy: { order: 'asc' } });
    const rawCode = (dto.code || dto.name)
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    if (!rawCode) throw new BadRequestException('Stage name is required');

    const duplicate = existing.find((s) => s.code === rawCode);
    const finalCode = duplicate ? `${rawCode}_${Date.now().toString().slice(-4)}` : rawCode;

    if (dto.isDefault) {
      await this.prisma.pipelineStageConfig.updateMany({ data: { isDefault: false } });
    }

    const insertPos = Math.min(Math.max(dto.order ?? existing.length + 1, 1), existing.length + 1);
    const created = await this.prisma.pipelineStageConfig.create({
      data: {
        code: finalCode,
        name: dto.name.trim(),
        order: insertPos,
        color: dto.color || '#A02B2D',
        isDefault: dto.isDefault ?? false,
        isTerminalWon: dto.isTerminalWon ?? false,
        isTerminalLost: dto.isTerminalLost ?? false,
      },
    });

    const orderedIds = existing.map((s) => s.id);
    orderedIds.splice(insertPos - 1, 0, created.id);
    await this.normalizeStageOrders(orderedIds);

    return this.listStages();
  }

  async updateStage(id: string, dto: UpdatePipelineStageDto) {
    const target = await this.prisma.pipelineStageConfig.findUnique({ where: { id } });
    if (!target) throw new NotFoundException('Stage not found');

    if (dto.isDefault) {
      await this.prisma.pipelineStageConfig.updateMany({ data: { isDefault: false } });
    }

    await this.prisma.pipelineStageConfig.update({
      where: { id },
      data: {
        name: dto.name !== undefined ? dto.name.trim() : target.name,
        color: dto.color !== undefined ? dto.color : target.color,
        isDefault: dto.isDefault !== undefined ? dto.isDefault : target.isDefault,
        isTerminalWon: dto.isTerminalWon !== undefined ? dto.isTerminalWon : target.isTerminalWon,
        isTerminalLost: dto.isTerminalLost !== undefined ? dto.isTerminalLost : target.isTerminalLost,
      },
    });

    if (dto.order !== undefined) {
      const all = await this.prisma.pipelineStageConfig.findMany({ orderBy: { order: 'asc' } });
      const withoutTarget = all.filter((s) => s.id !== id).map((s) => s.id);
      const clampedPos = Math.min(Math.max(dto.order, 1), all.length);
      withoutTarget.splice(clampedPos - 1, 0, id);
      await this.normalizeStageOrders(withoutTarget);
    }

    return this.listStages();
  }

  async reorderStages(stageIds: string[]) {
    const existing = await this.prisma.pipelineStageConfig.findMany({ orderBy: { order: 'asc' } });
    const validSet = new Set(existing.map((s) => s.id));
    const filtered = stageIds.filter((id) => validSet.has(id));
    for (const s of existing) {
      if (!filtered.includes(s.id)) filtered.push(s.id);
    }
    await this.normalizeStageOrders(filtered);
    return this.listStages();
  }

  async deleteStage(id: string, moveToStageCode?: string) {
    const all = await this.prisma.pipelineStageConfig.findMany({ orderBy: { order: 'asc' } });
    const target = all.find((s) => s.id === id);
    if (!target) throw new NotFoundException('Stage not found');
    if (all.length <= 1) {
      throw new BadRequestException('At least one pipeline stage must remain');
    }

    const leadsCount = await this.prisma.lead.count({ where: { stage: target.code } });
    if (leadsCount > 0) {
      if (!moveToStageCode || moveToStageCode === target.code) {
        throw new BadRequestException(
          `This stage has ${leadsCount} lead(s). Select another stage to move them before deleting.`,
        );
      }
      const dest = all.find((s) => s.code === moveToStageCode);
      if (!dest) throw new BadRequestException('Destination stage not found');

      await this.prisma.lead.updateMany({
        where: { stage: target.code },
        data: { stage: dest.code },
      });
    }

    await this.prisma.pipelineStageConfig.delete({ where: { id } });

    const remaining = all.filter((s) => s.id !== id).map((s) => s.id);
    await this.normalizeStageOrders(remaining);

    // Ensure a default stage exists if the deleted stage was default
    if (target.isDefault && remaining.length > 0) {
      await this.prisma.pipelineStageConfig.update({
        where: { id: remaining[0] },
        data: { isDefault: true },
      });
    }

    return this.listStages();
  }

  // ==================== FOLLOW-UPS ====================

  async createFollowUp(user: AuthenticatedUser, dto: CreateFollowUpDto) {
    const lead = await this.prisma.lead.findUnique({ where: { id: dto.leadId } });
    if (!lead) throw new NotFoundException('Lead not found');

    const followUp = await this.prisma.followUp.create({
      data: {
        leadId: lead.id,
        customerId: lead.customerId,
        projectId: lead.projectId,
        assignedToId: lead.assignedToId || user.userId,
        scheduledAt: new Date(dto.scheduledAt),
        channel: dto.channel || 'CALL',
        notes: dto.notes,
        status: FollowUpStatus.PENDING,
      },
    });

    await this.prisma.lead.update({
      where: { id: lead.id },
      data: { nextFollowUpAt: new Date(dto.scheduledAt) },
    });

    return followUp;
  }

  async listFollowUps(user: AuthenticatedUser, overdueOnly = false) {
    const now = new Date();
    // Auto-flag overdue pending follow-ups as MISSED
    await this.prisma.followUp.updateMany({
      where: {
        status: FollowUpStatus.PENDING,
        scheduledAt: { lt: now },
      },
      data: { status: FollowUpStatus.MISSED },
    });

    const where: any = {};
    if (user.roleCode === RoleCode.SALES_EXECUTIVE) {
      where.assignedToId = user.userId;
    } else if (user.roleCode !== RoleCode.HEAD_OFFICE) {
      where.projectId = { in: user.siteIds };
    }

    if (overdueOnly) {
      where.status = FollowUpStatus.MISSED;
    }

    return this.prisma.followUp.findMany({
      where,
      include: {
        lead: { select: { id: true, leadCode: true, stage: true, priority: true } },
        customer: { select: { id: true, customerCode: true, fullName: true, primaryPhone: true } },
        project: { select: { id: true, name: true } },
        assignedTo: { select: { id: true, fullName: true } },
      },
      orderBy: { scheduledAt: 'asc' },
    });
  }

  async completeFollowUp(user: AuthenticatedUser, id: string, dto: CompleteFollowUpDto) {
    const followUp = await this.prisma.followUp.findUnique({ where: { id } });
    if (!followUp) throw new NotFoundException('Follow-up not found');

    const updated = await this.prisma.followUp.update({
      where: { id },
      data: {
        status: FollowUpStatus.COMPLETED,
        completedAt: new Date(),
        outcome: dto.outcome,
      },
    });

    await this.prisma.interactionLog.create({
      data: {
        customerId: followUp.customerId,
        leadId: followUp.leadId,
        projectId: followUp.projectId,
        employeeId: user.userId,
        channel: followUp.channel,
        direction: 'OUTBOUND',
        outcome: 'COMPLETED',
        summary: `Follow-up completed: ${dto.outcome}`,
      },
    });

    if (dto.nextScheduledAt) {
      await this.createFollowUp(user, {
        leadId: followUp.leadId,
        scheduledAt: dto.nextScheduledAt,
        channel: followUp.channel,
        notes: dto.nextNotes,
      });
    }

    return updated;
  }

  // ==================== SITE VISITS ====================

  async createSiteVisit(user: AuthenticatedUser, dto: CreateSiteVisitDto) {
    const lead = await this.prisma.lead.findUnique({ where: { id: dto.leadId } });
    if (!lead) throw new NotFoundException('Lead not found');

    const visit = await this.prisma.siteVisit.create({
      data: {
        leadId: lead.id,
        customerId: lead.customerId,
        projectId: lead.projectId,
        attendedById: dto.attendedById || lead.assignedToId || user.userId,
        interestedUnitId: dto.interestedUnitId || null,
        scheduledAt: new Date(dto.scheduledAt),
        status: SiteVisitStatus.SCHEDULED,
      },
      include: {
        customer: { select: { id: true, fullName: true, primaryPhone: true, customerCode: true } },
        project: { select: { id: true, name: true } },
        attendedBy: { select: { id: true, fullName: true } },
      },
    });

    return visit;
  }

  async listSiteVisits(user: AuthenticatedUser) {
    const where: any = {};
    if (user.roleCode === RoleCode.SALES_EXECUTIVE) {
      where.attendedById = user.userId;
    } else if (user.roleCode !== RoleCode.HEAD_OFFICE) {
      where.projectId = { in: user.siteIds };
    }

    return this.prisma.siteVisit.findMany({
      where,
      include: {
        lead: { select: { id: true, leadCode: true, stage: true, isCrossSiteRevisit: true } },
        customer: { select: { id: true, customerCode: true, fullName: true, primaryPhone: true } },
        project: { select: { id: true, name: true, location: true } },
        attendedBy: { select: { id: true, fullName: true, employeeCode: true } },
        interestedUnit: { select: { id: true, unitNumber: true, unitType: true } },
      },
      orderBy: { scheduledAt: 'desc' },
    });
  }

  async completeSiteVisit(user: AuthenticatedUser, id: string, dto: CompleteSiteVisitDto) {
    const visit = await this.prisma.siteVisit.findUnique({ where: { id } });
    if (!visit) throw new NotFoundException('Site visit not found');

    const updated = await this.prisma.siteVisit.update({
      where: { id },
      data: {
        status: SiteVisitStatus.COMPLETED,
        visitedAt: new Date(),
        discussionSummary: dto.discussionSummary,
        budgetDiscussed: dto.budgetDiscussed,
        feedback: dto.feedback,
        interestedUnitId: dto.interestedUnitId || visit.interestedUnitId,
      },
    });

    await this.prisma.interactionLog.create({
      data: {
        customerId: visit.customerId,
        leadId: visit.leadId,
        projectId: visit.projectId,
        employeeId: user.userId,
        channel: 'SITE_VISIT',
        direction: 'INBOUND',
        outcome: 'VISITED',
        summary: dto.discussionSummary,
      },
    });

    // Advance lead stage to SITE_VISIT if earlier in the funnel
    const lead = await this.prisma.lead.findUnique({ where: { id: visit.leadId } });
    if (
      lead &&
      [
        PipelineStage.NEW_LEAD,
        PipelineStage.CONTACTED,
        PipelineStage.INTERESTED,
        PipelineStage.FOLLOW_UP,
      ].includes(lead.stage as PipelineStage)
    ) {
      await this.prisma.lead.update({
        where: { id: lead.id },
        data: { stage: PipelineStage.SITE_VISIT, lastContactedAt: new Date() },
      });
      await this.prisma.pipelineStageHistory.create({
        data: {
          leadId: lead.id,
          fromStage: lead.stage,
          toStage: PipelineStage.SITE_VISIT,
          changedById: user.userId,
          note: 'Site visit completed',
        },
      });
    }

    return updated;
  }

  // ==================== DAILY TASKS ====================

  async createTask(user: AuthenticatedUser, dto: CreateTaskDto) {
    return this.prisma.dailyTask.create({
      data: {
        userId: user.userId,
        leadId: dto.leadId || null,
        projectId: dto.projectId || null,
        title: dto.title,
        description: dto.description,
        dueDate: new Date(dto.dueDate),
        priority: dto.priority || 'MEDIUM',
      },
    });
  }

  async listTasks(user: AuthenticatedUser) {
    return this.prisma.dailyTask.findMany({
      where: { userId: user.userId },
      include: {
        lead: { select: { id: true, leadCode: true } },
        project: { select: { id: true, name: true } },
      },
      orderBy: [{ status: 'asc' }, { dueDate: 'asc' }],
    });
  }

  async updateTaskStatus(userId: string, taskId: string, status: string) {
    return this.prisma.dailyTask.updateMany({
      where: { id: taskId, userId },
      data: {
        status,
        completedAt: status === 'COMPLETED' ? new Date() : null,
      },
    });
  }

  // ==================== EMPLOYEE PANEL AGGREGATION ====================

  async getEmployeePanelSummary(user: AuthenticatedUser) {
    const today = new Date().toISOString().slice(0, 10);
    const [followUps, siteVisits, tasks, attendance, myLeads, revisitLeads] = await Promise.all([
      this.listFollowUps(user, false),
      this.listSiteVisits(user),
      this.listTasks(user),
      this.prisma.attendance.findUnique({
        where: { userId_date: { userId: user.userId, date: today } },
      }),
      this.prisma.lead.findMany({
        where:
          user.roleCode === RoleCode.HEAD_OFFICE
            ? {}
            : user.roleCode === RoleCode.SALES_EXECUTIVE
            ? { assignedToId: user.userId }
            : { projectId: { in: user.siteIds } },
        include: {
          customer: { select: { id: true, customerCode: true, fullName: true, primaryPhone: true } },
          project: { select: { id: true, name: true } },
          source: { select: { name: true } },
        },
        orderBy: { updatedAt: 'desc' },
        take: 25,
      }),
      this.prisma.lead.findMany({
        where: {
          isCrossSiteRevisit: true,
          ...(user.roleCode === RoleCode.SALES_EXECUTIVE
            ? { assignedToId: user.userId }
            : user.roleCode !== RoleCode.HEAD_OFFICE
            ? { projectId: { in: user.siteIds } }
            : {}),
        },
        include: {
          customer: { select: { id: true, customerCode: true, fullName: true, primaryPhone: true } },
          project: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
    ]);

    const overdueFollowUps = followUps.filter((f) => f.status === FollowUpStatus.MISSED);
    const pendingFollowUps = followUps.filter((f) => f.status === FollowUpStatus.PENDING);

    return {
      today,
      attendance,
      counts: {
        myLeads: myLeads.length,
        pendingFollowUps: pendingFollowUps.length,
        overdueFollowUps: overdueFollowUps.length,
        upcomingVisits: siteVisits.filter((v) => v.status === SiteVisitStatus.SCHEDULED).length,
        pendingTasks: tasks.filter((t) => t.status !== 'COMPLETED').length,
        crossSiteRevisits: revisitLeads.length,
      },
      overdueFollowUps,
      pendingFollowUps,
      siteVisits,
      tasks,
      myLeads,
      revisitAlerts: revisitLeads,
    };
  }
}
