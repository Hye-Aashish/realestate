import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { LeaveStatus, PipelineStage, RoleCode } from '@realestate/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import {
  CheckInDto,
  CreateEmployeeDto,
  CreateLeaveDto,
  UpdateEmployeeDto,
  UpsertTargetDto,
} from './dto/employees.dto';

@Injectable()
export class EmployeesService {
  constructor(private readonly prisma: PrismaService) {}

  async listRoles() {
    return this.prisma.role.findMany({
      select: { id: true, code: true, name: true, description: true },
      orderBy: { name: 'asc' },
    });
  }

  async listEmployees(user: AuthenticatedUser, projectId?: string) {
    const where: any = {};
    if (projectId) {
      where.siteAccesses = { some: { projectId } };
    } else if (user.roleCode !== RoleCode.HEAD_OFFICE) {
      where.siteAccesses = { some: { projectId: { in: user.siteIds } } };
    }

    const employees = await this.prisma.user.findMany({
      where,
      select: {
        id: true,
        employeeCode: true,
        fullName: true,
        email: true,
        phone: true,
        designation: true,
        isActive: true,
        lastLoginAt: true,
        manager: { select: { id: true, fullName: true, employeeCode: true } },
        role: { select: { id: true, code: true, name: true } },
        siteAccesses: { include: { project: { select: { id: true, code: true, name: true } } } },
        _count: {
          select: {
            assignedLeads: true,
            attendedVisits: true,
          },
        },
      },
      orderBy: { employeeCode: 'asc' },
    });

    return employees.map((e) => ({
      ...e,
      sites: e.siteAccesses.map((sa) => sa.project),
    }));
  }

  async createEmployee(dto: CreateEmployeeDto) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException('Email already registered');

    const role = await this.prisma.role.findUnique({ where: { code: dto.roleCode } });
    if (!role) throw new BadRequestException('Invalid roleCode');

    const last = await this.prisma.user.findFirst({
      orderBy: { employeeCode: 'desc' },
      select: { employeeCode: true },
    });
    const num = last ? Number(last.employeeCode.split('-').pop() || '0') : 0;
    const employeeCode = `SG-EMP-${String((Number.isFinite(num) ? num : 0) + 1).padStart(4, '0')}`;
    const passwordHash = await bcrypt.hash(dto.password, 10);

    return this.prisma.user.create({
      data: {
        employeeCode,
        fullName: dto.fullName,
        email,
        phone: dto.phone,
        designation: dto.designation,
        passwordHash,
        roleId: role.id,
        managerId: dto.managerId || null,
        siteAccesses: dto.siteIds?.length
          ? {
              create: dto.siteIds.map((projectId) => ({ projectId })),
            }
          : undefined,
      },
      select: {
        id: true,
        employeeCode: true,
        fullName: true,
        email: true,
        phone: true,
        designation: true,
        role: { select: { code: true, name: true } },
      },
    });
  }

  async updateEmployee(id: string, dto: UpdateEmployeeDto) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('Employee not found');

    let roleId = user.roleId;
    if (dto.roleCode) {
      const role = await this.prisma.role.findUnique({ where: { code: dto.roleCode } });
      if (!role) throw new BadRequestException('Invalid roleCode');
      roleId = role.id;
    }

    return this.prisma.user.update({
      where: { id },
      data: {
        fullName: dto.fullName,
        phone: dto.phone,
        designation: dto.designation,
        roleId,
        managerId: dto.managerId,
        isActive: dto.isActive,
      },
      select: {
        id: true,
        employeeCode: true,
        fullName: true,
        email: true,
        phone: true,
        designation: true,
        isActive: true,
      },
    });
  }

  async assignSites(userId: string, siteIds: string[]) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('Employee not found');

    await this.prisma.$transaction([
      this.prisma.userSiteAccess.deleteMany({ where: { userId } }),
      ...siteIds.map((projectId) =>
        this.prisma.userSiteAccess.create({ data: { userId, projectId } }),
      ),
    ]);

    return { userId, siteIds };
  }

  // ==================== ATTENDANCE ====================

  async checkIn(userId: string, dto: CheckInDto) {
    const today = new Date().toISOString().slice(0, 10);
    const existing = await this.prisma.attendance.findUnique({
      where: { userId_date: { userId, date: today } },
    });
    if (existing) {
      return existing;
    }

    return this.prisma.attendance.create({
      data: {
        userId,
        projectId: dto.projectId || null,
        date: today,
        checkInAt: new Date(),
        status: 'PRESENT',
        locationTag: dto.locationTag || 'Office / Site',
        notes: dto.notes,
      },
    });
  }

  async checkOut(userId: string) {
    const today = new Date().toISOString().slice(0, 10);
    const existing = await this.prisma.attendance.findUnique({
      where: { userId_date: { userId, date: today } },
    });
    if (!existing) throw new BadRequestException('No check-in found for today');

    return this.prisma.attendance.update({
      where: { id: existing.id },
      data: { checkOutAt: new Date() },
    });
  }

  async listAttendance(user: AuthenticatedUser, date?: string) {
    const where: any = {};
    if (date) where.date = date;
    if (user.roleCode === RoleCode.SALES_EXECUTIVE) {
      where.userId = user.userId;
    } else if (user.roleCode !== RoleCode.HEAD_OFFICE) {
      where.user = { siteAccesses: { some: { projectId: { in: user.siteIds } } } };
    }

    return this.prisma.attendance.findMany({
      where,
      include: {
        user: { select: { id: true, employeeCode: true, fullName: true } },
        project: { select: { id: true, name: true } },
      },
      orderBy: [{ date: 'desc' }, { checkInAt: 'desc' }],
      take: 100,
    });
  }

  // ==================== LEAVE MANAGEMENT ====================

  async applyLeave(userId: string, dto: CreateLeaveDto) {
    return this.prisma.leaveRequest.create({
      data: {
        userId,
        startDate: dto.startDate,
        endDate: dto.endDate,
        leaveType: dto.leaveType,
        reason: dto.reason,
        status: LeaveStatus.PENDING,
      },
    });
  }

  async listLeaves(user: AuthenticatedUser) {
    const where: any = {};
    if (user.roleCode === RoleCode.SALES_EXECUTIVE) {
      where.userId = user.userId;
    } else if (user.roleCode !== RoleCode.HEAD_OFFICE) {
      where.user = { siteAccesses: { some: { projectId: { in: user.siteIds } } } };
    }

    return this.prisma.leaveRequest.findMany({
      where,
      include: {
        user: { select: { id: true, employeeCode: true, fullName: true } },
        reviewedBy: { select: { id: true, fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async decideLeave(leaveId: string, reviewerId: string, status: LeaveStatus, reviewNote?: string) {
    if (![LeaveStatus.APPROVED, LeaveStatus.REJECTED].includes(status)) {
      throw new BadRequestException('Status must be APPROVED or REJECTED');
    }

    const existing = await this.prisma.leaveRequest.findUnique({ where: { id: leaveId } });
    if (!existing) throw new NotFoundException('Leave request not found');

    return this.prisma.leaveRequest.update({
      where: { id: leaveId },
      data: {
        status,
        reviewedById: reviewerId,
        reviewedAt: new Date(),
        reviewNote,
      },
    });
  }

  // ==================== TARGETS & PERFORMANCE ====================

  async upsertTarget(dto: UpsertTargetDto) {
    const existing = await this.prisma.salesTarget.findFirst({
      where: {
        userId: dto.userId,
        projectId: dto.projectId || null,
        month: dto.month,
      },
    });

    if (existing) {
      return this.prisma.salesTarget.update({
        where: { id: existing.id },
        data: {
          leadsTarget: dto.leadsTarget,
          visitsTarget: dto.visitsTarget,
          bookingsTarget: dto.bookingsTarget,
          revenueTarget: dto.revenueTarget,
        },
      });
    }

    return this.prisma.salesTarget.create({
      data: {
        userId: dto.userId,
        projectId: dto.projectId || null,
        month: dto.month,
        leadsTarget: dto.leadsTarget,
        visitsTarget: dto.visitsTarget,
        bookingsTarget: dto.bookingsTarget,
        revenueTarget: dto.revenueTarget,
      },
    });
  }

  async listTargets(user: AuthenticatedUser, month?: string) {
    const targetMonth = month || new Date().toISOString().slice(0, 7);
    const where: any = { month: targetMonth };
    if (user.roleCode === RoleCode.SALES_EXECUTIVE) {
      where.userId = user.userId;
    } else if (user.roleCode !== RoleCode.HEAD_OFFICE) {
      where.OR = [
        { projectId: { in: user.siteIds } },
        { user: { siteAccesses: { some: { projectId: { in: user.siteIds } } } } },
      ];
    }

    return this.prisma.salesTarget.findMany({
      where,
      include: {
        user: { select: { id: true, fullName: true, employeeCode: true } },
        project: { select: { id: true, name: true } },
      },
    });
  }

  async getEmployeePerformance(employeeId: string) {
    const [totalLeads, completedVisits, wonLeads, interactions, target, bookings] = await Promise.all([
      this.prisma.lead.count({ where: { assignedToId: employeeId } }),
      this.prisma.siteVisit.count({
        where: { attendedById: employeeId, status: 'COMPLETED' },
      }),
      this.prisma.lead.count({
        where: {
          assignedToId: employeeId,
          OR: [
            { status: 'WON' },
            {
              stage: {
                in: [
                  PipelineStage.BOOKING,
                  PipelineStage.AGREEMENT,
                  PipelineStage.PAYMENT,
                  PipelineStage.CLOSED,
                ],
              },
            },
          ],
        },
      }),
      this.prisma.interactionLog.count({ where: { employeeId } }),
      this.prisma.salesTarget.findFirst({
        where: { userId: employeeId, month: new Date().toISOString().slice(0, 7) },
      }),
      this.prisma.booking.findMany({
        where: { executiveId: employeeId, status: { not: 'CANCELLED' } },
        select: { totalDealAmount: true, paidAmount: true },
      }),
    ]);

    return {
      employeeId,
      totalLeads,
      completedVisits,
      conversions: wonLeads,
      bookingsCount: bookings.length,
      bookedRevenue: bookings.reduce((s, b) => s + b.totalDealAmount, 0),
      conversionRate: totalLeads > 0 ? Number(((wonLeads / totalLeads) * 100).toFixed(1)) : 0,
      interactions,
      target,
    };
  }
}
