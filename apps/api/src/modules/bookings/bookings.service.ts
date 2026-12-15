import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PermissionCode, PipelineStage, RoleCode, UnitStatus } from '@realestate/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import {
  CancelBookingDto,
  CreateBookingDto,
  RecordPaymentDto,
  UpdateBookingDto,
} from './dto/bookings.dto';

@Injectable()
export class BookingsService {
  constructor(private readonly prisma: PrismaService) {}

  private canViewAllSites(user: AuthenticatedUser) {
    return (
      user.roleCode === RoleCode.HEAD_OFFICE ||
      user.permissions?.includes(PermissionCode.PROJECTS_VIEW_ALL)
    );
  }

  private assertProjectAccess(user: AuthenticatedUser, projectId: string) {
    if (!this.canViewAllSites(user) && !user.siteIds.includes(projectId)) {
      throw new ForbiddenException('Booking belongs to an unassigned project');
    }
  }

  private async nextBookingCode() {
    const last = await this.prisma.booking.findFirst({
      orderBy: { bookingCode: 'desc' },
      select: { bookingCode: true },
    });
    const num = last ? Number(last.bookingCode.split('-').pop() || '0') : 0;
    return `SG-BK-${String((Number.isFinite(num) ? num : 0) + 1).padStart(5, '0')}`;
  }

  private async nextReceiptCode() {
    const last = await this.prisma.bookingPayment.findFirst({
      orderBy: { receiptCode: 'desc' },
      select: { receiptCode: true },
    });
    const num = last ? Number(last.receiptCode.split('-').pop() || '0') : 0;
    return `SG-RCPT-${String((Number.isFinite(num) ? num : 0) + 1).padStart(5, '0')}`;
  }

  async listBookings(user: AuthenticatedUser, projectId?: string, status?: string) {
    const where: any = {};
    if (projectId) {
      this.assertProjectAccess(user, projectId);
      where.projectId = projectId;
    } else if (user.roleCode === RoleCode.SALES_EXECUTIVE) {
      where.executiveId = user.userId;
    } else if (!this.canViewAllSites(user)) {
      where.projectId = { in: user.siteIds };
    }
    if (status) where.status = status;

    return this.prisma.booking.findMany({
      where,
      include: {
        customer: { select: { id: true, customerCode: true, fullName: true, primaryPhone: true } },
        project: { select: { id: true, code: true, name: true, city: true } },
        unit: {
          select: {
            id: true,
            unitNumber: true,
            unitType: true,
            floorNumber: true,
            tower: { select: { name: true } },
          },
        },
        executive: { select: { id: true, fullName: true, employeeCode: true } },
        payments: { orderBy: { paidAt: 'desc' } },
        refunds: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createBooking(user: AuthenticatedUser, dto: CreateBookingDto) {
    if (user.roleCode !== RoleCode.HEAD_OFFICE && !user.siteIds.includes(dto.projectId)) {
      throw new ForbiddenException('You do not have access to book units in this project');
    }

    const unit = await this.prisma.unit.findUnique({ where: { id: dto.unitId } });
    if (!unit || unit.projectId !== dto.projectId) {
      throw new NotFoundException('Unit not found in selected project');
    }
    if (![UnitStatus.AVAILABLE, UnitStatus.RESERVED].includes(unit.status as UnitStatus)) {
      throw new BadRequestException(`Unit ${unit.unitNumber} is currently ${unit.status} and cannot be booked`);
    }

    const bookingCode = await this.nextBookingCode();
    const receiptCode = await this.nextReceiptCode();

    const booking = await this.prisma.booking.create({
      data: {
        bookingCode,
        customerId: dto.customerId,
        leadId: dto.leadId || null,
        projectId: dto.projectId,
        unitId: dto.unitId,
        executiveId: user.userId,
        totalDealAmount: dto.totalDealAmount,
        bookingAmount: dto.bookingAmount,
        paidAmount: dto.bookingAmount,
        status: 'CONFIRMED',
        agreementStatus: 'DRAFT',
        notes: dto.notes,
        payments: {
          create: {
            receiptCode,
            milestone: 'Booking Token',
            amount: dto.bookingAmount,
            paymentMode: dto.paymentMode || 'NEFT',
            referenceNo: dto.referenceNo || 'TOKEN-INIT',
            remarks: 'Initial booking amount',
          },
        },
      },
      include: {
        customer: true,
        project: true,
        unit: true,
        payments: true,
      },
    });

    await this.prisma.unit.update({
      where: { id: dto.unitId },
      data: { status: UnitStatus.BOOKED, reservedForLeadId: null, reservedUntil: null },
    });

    if (dto.leadId) {
      const lead = await this.prisma.lead.findUnique({ where: { id: dto.leadId } });
      if (lead) {
        await this.prisma.lead.update({
          where: { id: lead.id },
          data: { stage: PipelineStage.BOOKING, status: 'WON' },
        });
        await this.prisma.pipelineStageHistory.create({
          data: {
            leadId: lead.id,
            fromStage: lead.stage,
            toStage: PipelineStage.BOOKING,
            changedById: user.userId,
            note: `Unit ${unit.unitNumber} booked (${bookingCode})`,
          },
        });
      }
    }

    return booking;
  }

  async updateBooking(user: AuthenticatedUser, id: string, dto: UpdateBookingDto) {
    const existing = await this.prisma.booking.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Booking not found');
    this.assertProjectAccess(user, existing.projectId);

    const updated = await this.prisma.booking.update({
      where: { id },
      data: dto,
    });

    if (dto.status === 'COMPLETED' || dto.agreementStatus === 'REGISTERED') {
      await this.prisma.unit.update({
        where: { id: existing.unitId },
        data: { status: UnitStatus.SOLD },
      });
      if (existing.leadId) {
        const lead = await this.prisma.lead.findUnique({ where: { id: existing.leadId } });
        if (lead && lead.stage !== PipelineStage.CLOSED) {
          await this.prisma.lead.update({
            where: { id: lead.id },
            data: { stage: PipelineStage.CLOSED, status: 'WON' },
          });
          await this.prisma.pipelineStageHistory.create({
            data: {
              leadId: lead.id,
              fromStage: lead.stage,
              toStage: PipelineStage.CLOSED,
              changedById: user.userId,
              note: `Booking ${existing.bookingCode} completed/registered`,
            },
          });
        }
      }
    }

    return updated;
  }

  async recordPayment(user: AuthenticatedUser, bookingId: string, dto: RecordPaymentDto) {
    const booking = await this.prisma.booking.findUnique({ where: { id: bookingId } });
    if (!booking) throw new NotFoundException('Booking not found');
    this.assertProjectAccess(user, booking.projectId);
    if (booking.status === 'CANCELLED') {
      throw new BadRequestException('Cannot record payment on a cancelled booking');
    }

    const receiptCode = await this.nextReceiptCode();

    const payment = await this.prisma.bookingPayment.create({
      data: {
        bookingId,
        receiptCode,
        milestone: dto.milestone,
        amount: dto.amount,
        paymentMode: dto.paymentMode || 'NEFT',
        referenceNo: dto.referenceNo,
        remarks: dto.remarks,
      },
    });

    const newPaid = booking.paidAmount + dto.amount;
    await this.prisma.booking.update({
      where: { id: bookingId },
      data: {
        paidAmount: newPaid,
        status: newPaid >= booking.totalDealAmount ? 'COMPLETED' : booking.status,
      },
    });

    if (newPaid >= booking.totalDealAmount) {
      await this.prisma.unit.update({
        where: { id: booking.unitId },
        data: { status: UnitStatus.SOLD },
      });
    }

    return payment;
  }

  async cancelBooking(user: AuthenticatedUser, bookingId: string, dto: CancelBookingDto) {
    const booking = await this.prisma.booking.findUnique({ where: { id: bookingId } });
    if (!booking) throw new NotFoundException('Booking not found');
    this.assertProjectAccess(user, booking.projectId);
    if (booking.status === 'CANCELLED') {
      throw new BadRequestException('Booking is already cancelled');
    }

    const refundAmount = Math.max(0, booking.paidAmount - dto.deductionAmount);

    const [updated, refund] = await Promise.all([
      this.prisma.booking.update({
        where: { id: bookingId },
        data: { status: 'CANCELLED' },
      }),
      this.prisma.bookingRefund.create({
        data: {
          bookingId,
          cancellationReason: dto.cancellationReason,
          deductionAmount: dto.deductionAmount,
          refundAmount,
          status: refundAmount === 0 ? 'PROCESSED' : 'PENDING',
          processedAt: refundAmount === 0 ? new Date() : null,
        },
      }),
      this.prisma.unit.update({
        where: { id: booking.unitId },
        data: { status: UnitStatus.AVAILABLE },
      }),
    ]);

    if (booking.leadId) {
      await this.prisma.interactionLog.create({
        data: {
          customerId: booking.customerId,
          leadId: booking.leadId,
          projectId: booking.projectId,
          employeeId: user.userId,
          channel: 'NOTE',
          direction: 'INTERNAL',
          outcome: 'CANCELLED',
          summary: `Booking ${booking.bookingCode} cancelled (${dto.cancellationReason}). Refundable: ₹${refundAmount}`,
        },
      });
    }

    return { booking: updated, refund };
  }

  async processRefund(user: AuthenticatedUser, refundId: string, referenceNo: string) {
    const refund = await this.prisma.bookingRefund.findUnique({
      where: { id: refundId },
      include: { booking: true },
    });
    if (!refund) throw new NotFoundException('Refund record not found');
    this.assertProjectAccess(user, refund.booking.projectId);

    return this.prisma.bookingRefund.update({
      where: { id: refundId },
      data: {
        status: 'PROCESSED',
        referenceNo,
        processedAt: new Date(),
      },
    });
  }
}
