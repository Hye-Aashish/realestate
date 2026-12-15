import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  LeadPriority,
  LeadStatus,
  PIPELINE_STAGES_ORDER,
  PermissionCode,
  PipelineStage,
  RoleCode,
  normalizeEmail,
  normalizePhone,
} from '@realestate/shared';
import { parse } from 'csv-parse/sync';
import { stringify } from 'csv-stringify/sync';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import {
  AssignLeadDto,
  CreateInteractionDto,
  CreateLeadDto,
  UpdateLeadStageDto,
} from './dto/crm.dto';

@Injectable()
export class CrmService {
  constructor(private readonly prisma: PrismaService) {}

  private canViewAllSites(user: AuthenticatedUser) {
    return (
      user.roleCode === RoleCode.HEAD_OFFICE ||
      user.permissions?.includes(PermissionCode.LEADS_VIEW_ALL_SITES) ||
      user.permissions?.includes(PermissionCode.PROJECTS_VIEW_ALL)
    );
  }

  private assertLeadAccess(
    user: AuthenticatedUser,
    lead: { projectId: string; assignedToId: string | null },
  ) {
    if (this.canViewAllSites(user)) return;
    if (!user.siteIds.includes(lead.projectId)) {
      throw new ForbiddenException('Lead belongs to an unassigned site');
    }
    if (
      user.roleCode === RoleCode.SALES_EXECUTIVE &&
      lead.assignedToId &&
      lead.assignedToId !== user.userId
    ) {
      throw new ForbiddenException('This lead is assigned to another executive');
    }
  }

  private async nextCustomerCode() {
    const last = await this.prisma.customer.findFirst({
      orderBy: { customerCode: 'desc' },
      select: { customerCode: true },
    });
    const num = last ? Number(last.customerCode.split('-').pop() || '0') : 0;
    return `SG-CUST-${String((Number.isFinite(num) ? num : 0) + 1).padStart(5, '0')}`;
  }

  private async nextLeadCode() {
    const last = await this.prisma.lead.findFirst({
      orderBy: { leadCode: 'desc' },
      select: { leadCode: true },
    });
    const num = last ? Number(last.leadCode.split('-').pop() || '0') : 0;
    return `SG-LD-${String((Number.isFinite(num) ? num : 0) + 1).padStart(5, '0')}`;
  }

  async getLeadSources() {
    return this.prisma.leadSource.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
    });
  }

  async listCustomers(user: AuthenticatedUser) {
    const canAll =
      this.canViewAllSites(user) || user.permissions?.includes(PermissionCode.CROSS_SITE_VIEW);
    const where: any = canAll
      ? {}
      : {
          leads: {
            some: {
              projectId: { in: user.siteIds },
            },
          },
        };

    return this.prisma.customer.findMany({
      where,
      select: {
        id: true,
        customerCode: true,
        fullName: true,
        primaryPhone: true,
        email: true,
        city: true,
        preferredConfig: true,
        customerType: true,
      },
      orderBy: { fullName: 'asc' },
    });
  }

  /**
   * Cross-Site Customer Lookup (Module 2):
   * Checks whether a phone/email already belongs to an existing Customer across all 15+ sites
   * and returns full prior history (visited projects, executives, budget, discussions, visit count).
   */
  async lookupCustomerCrossSite(phone?: string, email?: string) {
    const normPhone = normalizePhone(phone);
    const normEmail = normalizeEmail(email);

    if (!normPhone && !normEmail) {
      return { found: false, customer: null };
    }

    const customer = await this.prisma.customer.findFirst({
      where: {
        OR: [
          ...(normPhone ? [{ primaryPhone: normPhone }, { secondaryPhone: normPhone }] : []),
          ...(normEmail ? [{ email: normEmail }] : []),
        ],
      },
      include: {
        leads: {
          include: {
            project: { select: { id: true, code: true, name: true, city: true } },
            assignedTo: { select: { id: true, fullName: true, employeeCode: true } },
            source: { select: { code: true, name: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
        siteVisits: {
          include: {
            project: { select: { id: true, name: true } },
            attendedBy: { select: { id: true, fullName: true, employeeCode: true } },
          },
          orderBy: { scheduledAt: 'desc' },
        },
        interactions: {
          include: {
            project: { select: { id: true, name: true } },
            employee: { select: { id: true, fullName: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 15,
        },
      },
    });

    if (!customer) {
      return { found: false, customer: null };
    }

    const completedVisits = customer.siteVisits.filter((v) => v.status === 'COMPLETED');
    const lastVisit = completedVisits[0] || customer.siteVisits[0] || null;

    return {
      found: true,
      customer: {
        id: customer.id,
        customerCode: customer.customerCode,
        fullName: customer.fullName,
        primaryPhone: customer.primaryPhone,
        email: customer.email,
        preferredConfig: customer.preferredConfig,
        preferredBudgetMin: customer.preferredBudgetMin,
        preferredBudgetMax: customer.preferredBudgetMax,
        totalProjectsInquired: new Set(customer.leads.map((l) => l.projectId)).size,
        totalSiteVisits: completedVisits.length,
        scheduledVisitsCount: customer.siteVisits.length,
        lastVisitDate: lastVisit ? (lastVisit.visitedAt || lastVisit.scheduledAt) : null,
        lastAttendedBy: lastVisit?.attendedBy?.fullName ?? customer.leads[0]?.assignedTo?.fullName ?? null,
        lastProjectVisited: lastVisit?.project?.name ?? customer.leads[0]?.project?.name ?? null,
        previousDiscussions: customer.siteVisits
          .filter((v) => v.discussionSummary)
          .map((v) => ({
            project: v.project.name,
            attendedBy: v.attendedBy.fullName,
            date: v.visitedAt || v.scheduledAt,
            summary: v.discussionSummary,
            budgetDiscussed: v.budgetDiscussed,
          })),
        leads: customer.leads,
        recentInteractions: customer.interactions,
      },
    };
  }

  async getCustomer360(customerId: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      include: {
        leads: {
          include: {
            project: { select: { id: true, code: true, name: true, city: true } },
            assignedTo: { select: { id: true, fullName: true, employeeCode: true, phone: true } },
            source: { select: { code: true, name: true } },
            stageHistories: {
              include: { changedBy: { select: { fullName: true } } },
              orderBy: { createdAt: 'desc' },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
        siteVisits: {
          include: {
            project: { select: { id: true, name: true } },
            attendedBy: { select: { id: true, fullName: true, employeeCode: true } },
            interestedUnit: { select: { id: true, unitNumber: true, unitType: true } },
          },
          orderBy: { scheduledAt: 'desc' },
        },
        interactions: {
          include: {
            project: { select: { id: true, name: true } },
            employee: { select: { id: true, fullName: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
        followUps: {
          include: {
            project: { select: { id: true, name: true } },
            assignedTo: { select: { id: true, fullName: true } },
          },
          orderBy: { scheduledAt: 'desc' },
        },
        bookings: {
          include: {
            project: { select: { id: true, name: true } },
            unit: {
              select: {
                id: true,
                unitNumber: true,
                unitType: true,
                tower: { select: { name: true } },
              },
            },
            payments: { orderBy: { paidAt: 'desc' } },
          },
          orderBy: { createdAt: 'desc' },
        },
        supportTickets: {
          include: {
            project: { select: { id: true, name: true } },
            assignedTo: { select: { id: true, fullName: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!customer) throw new NotFoundException('Customer not found');

    const crossSiteSummary = {
      uniqueProjectsCount: new Set(customer.leads.map((l) => l.projectId)).size,
      totalLeadsCount: customer.leads.length,
      totalCompletedVisits: customer.siteVisits.filter((v) => v.status === 'COMPLETED').length,
      totalBookingsCount: customer.bookings.filter((b) => b.status !== 'CANCELLED').length,
      openTicketsCount: customer.supportTickets.filter(
        (t) => t.status === 'OPEN' || t.status === 'IN_PROGRESS',
      ).length,
      executivesInvolved: Array.from(
        new Set(
          [
            ...customer.leads.map((l) => l.assignedTo?.fullName).filter(Boolean),
            ...customer.siteVisits.map((v) => v.attendedBy?.fullName).filter(Boolean),
          ] as string[],
        ),
      ),
    };

    return { ...customer, crossSiteSummary };
  }

  async getLeadDetail(user: AuthenticatedUser, leadId: string) {
    const lead = await this.prisma.lead.findUnique({
      where: { id: leadId },
      include: {
        customer: true,
        project: { select: { id: true, code: true, name: true, location: true, city: true } },
        source: { select: { code: true, name: true } },
        assignedTo: { select: { id: true, fullName: true, employeeCode: true, phone: true } },
        stageHistories: {
          include: { changedBy: { select: { fullName: true } } },
          orderBy: { createdAt: 'desc' },
        },
        interactions: {
          include: {
            project: { select: { id: true, name: true } },
            employee: { select: { id: true, fullName: true, employeeCode: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
        followUps: {
          include: { assignedTo: { select: { fullName: true } } },
          orderBy: { scheduledAt: 'desc' },
        },
        siteVisits: {
          include: {
            project: { select: { name: true } },
            attendedBy: { select: { fullName: true } },
          },
          orderBy: { scheduledAt: 'desc' },
        },
      },
    });
    if (!lead) throw new NotFoundException('Lead not found');
    this.assertLeadAccess(user, lead);

    const crossSite = await this.lookupCustomerCrossSite(lead.customer.primaryPhone);
    return {
      lead,
      crossSiteCustomer: crossSite.customer,
    };
  }

  async createLead(user: AuthenticatedUser, dto: CreateLeadDto) {
    if (user.roleCode !== RoleCode.HEAD_OFFICE && !user.siteIds.includes(dto.projectId)) {
      throw new ForbiddenException('You do not have access to create leads for this project');
    }

    const normPhone = normalizePhone(dto.phone);
    if (!normPhone || normPhone.length < 8) {
      throw new BadRequestException('Valid phone number is required');
    }
    const normEmail = normalizeEmail(dto.email);

    const source = await this.prisma.leadSource.findUnique({ where: { code: dto.sourceCode } });
    if (!source) throw new BadRequestException('Invalid lead source code');

    // Step 1: Check existing Customer across ALL 15+ sites
    let customer = await this.prisma.customer.findFirst({
      where: {
        OR: [
          { primaryPhone: normPhone },
          ...(normEmail ? [{ email: normEmail }] : []),
        ],
      },
    });

    let isCrossSiteRevisit = false;
    if (!customer) {
      const customerCode = await this.nextCustomerCode();
      customer = await this.prisma.customer.create({
        data: {
          customerCode,
          fullName: dto.fullName.trim(),
          primaryPhone: normPhone,
          secondaryPhone: dto.secondaryPhone ? normalizePhone(dto.secondaryPhone) : null,
          email: normEmail || null,
          city: dto.city,
          preferredBudgetMin: dto.budgetMin,
          preferredBudgetMax: dto.budgetMax,
          preferredConfig: dto.preferredUnitType,
        },
      });
    } else {
      // Check if lead already exists on the SAME project (Duplicate Prevention!)
      const existingSameSiteLead = await this.prisma.lead.findFirst({
        where: {
          customerId: customer.id,
          projectId: dto.projectId,
          status: LeadStatus.ACTIVE,
        },
        include: {
          project: { select: { name: true } },
          assignedTo: { select: { fullName: true } },
        },
      });
      if (existingSameSiteLead) {
        return {
          duplicateDetected: true,
          isCrossSiteRevisit: false,
          message: `Duplicate active lead detected for ${customer.customerCode} on ${existingSameSiteLead.project.name} (assigned to ${existingSameSiteLead.assignedTo?.fullName ?? 'Unassigned'}).`,
          lead: existingSameSiteLead,
          customer,
        };
      }

      const otherSiteLeads = await this.prisma.lead.count({
        where: { customerId: customer.id, projectId: { not: dto.projectId } },
      });
      isCrossSiteRevisit = otherSiteLeads > 0;
    }

    const leadCode = await this.nextLeadCode();
    const assigneeId = dto.assignedToId || (user.roleCode === RoleCode.SALES_EXECUTIVE ? user.userId : null);
    const defaultStage = await this.prisma.pipelineStageConfig.findFirst({
      orderBy: [{ isDefault: 'desc' }, { order: 'asc' }],
    });
    const initialStageCode = defaultStage?.code || PipelineStage.NEW_LEAD;

    const lead = await this.prisma.lead.create({
      data: {
        leadCode,
        customerId: customer.id,
        projectId: dto.projectId,
        sourceId: source.id,
        assignedToId: assigneeId,
        createdById: user.userId,
        stage: initialStageCode,
        status: LeadStatus.ACTIVE,
        priority: dto.priority || LeadPriority.WARM,
        budgetMin: dto.budgetMin,
        budgetMax: dto.budgetMax,
        preferredUnitType: dto.preferredUnitType,
        notesSummary: dto.notesSummary,
        isCrossSiteRevisit,
      },
      include: {
        customer: true,
        project: { select: { id: true, code: true, name: true } },
        source: true,
        assignedTo: { select: { id: true, fullName: true, employeeCode: true } },
      },
    });

    await this.prisma.pipelineStageHistory.create({
      data: {
        leadId: lead.id,
        fromStage: null,
        toStage: initialStageCode,
        changedById: user.userId,
        note: isCrossSiteRevisit
          ? 'Lead created — Cross-Site Customer Revisit automatically detected'
          : 'Lead created',
      },
    });

    const crossSiteContext = isCrossSiteRevisit
      ? await this.lookupCustomerCrossSite(customer.primaryPhone)
      : null;

    return {
      duplicateDetected: false,
      isCrossSiteRevisit,
      lead,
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
      where.assignedToId = user.userId;
    } else if (
      user.roleCode !== RoleCode.HEAD_OFFICE &&
      !user.permissions?.includes(PermissionCode.LEADS_VIEW_ALL_SITES)
    ) {
      where.projectId = { in: user.siteIds };
    }

    if (filters.projectId) {
      if (!this.canViewAllSites(user) && !user.siteIds.includes(filters.projectId)) {
        throw new ForbiddenException('Project not assigned to your account');
      }
      where.projectId = filters.projectId;
    }
    if (filters.stage) where.stage = filters.stage;
    if (filters.priority) where.priority = filters.priority;
    if (filters.status) where.status = filters.status;
    if (filters.assignedToId) where.assignedToId = filters.assignedToId;
    if (filters.crossSiteOnly) where.isCrossSiteRevisit = true;

    if (filters.search) {
      const q = filters.search.trim();
      where.OR = [
        { leadCode: { contains: q, mode: 'insensitive' } },
        { customer: { fullName: { contains: q, mode: 'insensitive' } } },
        { customer: { primaryPhone: { contains: q, mode: 'insensitive' } } },
        { customer: { customerCode: { contains: q, mode: 'insensitive' } } },
      ];
    }

    return this.prisma.lead.findMany({
      where,
      include: {
        customer: {
          select: {
            id: true,
            customerCode: true,
            fullName: true,
            primaryPhone: true,
            email: true,
            preferredConfig: true,
          },
        },
        project: { select: { id: true, code: true, name: true, city: true } },
        source: { select: { code: true, name: true } },
        assignedTo: { select: { id: true, fullName: true, employeeCode: true } },
        _count: { select: { followUps: true, siteVisits: true, interactions: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async assignLead(user: AuthenticatedUser, leadId: string, dto: AssignLeadDto) {
    const lead = await this.prisma.lead.findUnique({ where: { id: leadId } });
    if (!lead) throw new NotFoundException('Lead not found');

    if (user.roleCode !== RoleCode.HEAD_OFFICE && !user.siteIds.includes(lead.projectId)) {
      throw new ForbiddenException('Lead belongs to an unassigned site');
    }

    const updated = await this.prisma.lead.update({
      where: { id: leadId },
      data: { assignedToId: dto.assignedToId },
      include: { assignedTo: { select: { id: true, fullName: true, employeeCode: true } } },
    });

    await this.prisma.leadAssignmentHistory.create({
      data: {
        leadId,
        fromUserId: lead.assignedToId,
        toUserId: dto.assignedToId,
        assignedById: user.userId,
        reason: dto.reason || 'Lead assigned',
      },
    });

    return updated;
  }

  async updateLeadStage(user: AuthenticatedUser, leadId: string, dto: UpdateLeadStageDto) {
    const lead = await this.prisma.lead.findUnique({ where: { id: leadId } });
    if (!lead) throw new NotFoundException('Lead not found');
    this.assertLeadAccess(user, lead);

    const stageConfig = await this.prisma.pipelineStageConfig.findUnique({
      where: { code: dto.stage },
    });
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

    const updated = await this.prisma.lead.update({
      where: { id: leadId },
      data: {
        stage: dto.stage,
        status: nextStatus,
        lostReason: isLost ? dto.lostReason : lead.lostReason,
      },
    });

    await this.prisma.pipelineStageHistory.create({
      data: {
        leadId,
        fromStage: lead.stage,
        toStage: dto.stage,
        changedById: user.userId,
        note: dto.note || dto.lostReason,
      },
    });

    return updated;
  }

  async updatePriority(user: AuthenticatedUser, leadId: string, priority: string) {
    const lead = await this.prisma.lead.findUnique({ where: { id: leadId } });
    if (!lead) throw new NotFoundException('Lead not found');
    this.assertLeadAccess(user, lead);
    if (!Object.values(LeadPriority).includes(priority as LeadPriority)) {
      throw new BadRequestException('Invalid lead priority');
    }
    return this.prisma.lead.update({
      where: { id: leadId },
      data: { priority },
    });
  }

  async logInteraction(user: AuthenticatedUser, leadId: string, dto: CreateInteractionDto) {
    const lead = await this.prisma.lead.findUnique({ where: { id: leadId } });
    if (!lead) throw new NotFoundException('Lead not found');
    this.assertLeadAccess(user, lead);

    const log = await this.prisma.interactionLog.create({
      data: {
        customerId: lead.customerId,
        leadId: lead.id,
        projectId: lead.projectId,
        employeeId: user.userId,
        channel: dto.channel,
        direction: dto.direction || 'OUTBOUND',
        outcome: dto.outcome,
        summary: dto.summary,
        durationSeconds: dto.durationSeconds,
      },
      include: { employee: { select: { fullName: true } } },
    });

    await this.prisma.lead.update({
      where: { id: lead.id },
      data: { lastContactedAt: new Date() },
    });

    return log;
  }

  async importLeadsCsv(user: AuthenticatedUser, projectId: string, csvText: string) {
    if (user.roleCode !== RoleCode.HEAD_OFFICE && !user.siteIds.includes(projectId)) {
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
          priority: r.priority || LeadPriority.WARM,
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
      CustomerCode: l.customer.customerCode,
      CustomerName: l.customer.fullName,
      Phone: l.customer.primaryPhone,
      Email: l.customer.email || '',
      Project: l.project.name,
      Source: l.source.name,
      Stage: l.stage,
      Status: l.status,
      Priority: l.priority,
      AssignedTo: l.assignedTo?.fullName || 'Unassigned',
      CrossSiteRevisit: l.isCrossSiteRevisit ? 'YES' : 'NO',
      CreatedAt: l.createdAt.toISOString(),
    }));

    return stringify(records, { header: true });
  }
}
