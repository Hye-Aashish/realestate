import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PipelineStage, RoleCode, UnitStatus } from '@realestate/shared';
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

  async listBookings(user: AuthenticatedUser, projectId?: string, status?: string) {
    const where: any = {};
    if (projectId) {
      if (user.roleCode !== RoleCode.HEAD_OFFICE && !user.siteIds.includes(projectId)) {
        throw new ForbiddenException('Project not assigned');
      }
      where.projectId = projectId;
    } else if (user.roleCode === RoleCode.SALES_EXECUTIVE) {
      where.executiveId = user.userId;
    } else if (user.roleCode !== RoleCode.HEAD_OFFICE) {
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

    const count = await this.prisma.booking.count();
    const bookingCode = `SG-BK-${String(count + 1).padStart(5, '0')}`;
    const receiptCount = await this.prisma.bookingPayment.count();
    const receiptCode = `SG-RCPT-${String(receiptCount + 1).padStart(5, '0')}`;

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

  async updateBooking(id: string, dto: UpdateBookingDto) {
    const existing = await this.prisma.booking.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Booking not found');

    const updated = await this.prisma.booking.update({
      where: { id },
      data: dto,
    });

    if (dto.status === 'COMPLETED' || dto.agreementStatus === 'REGISTERED') {
      await this.prisma.unit.update({
        where: { id: existing.unitId },
        data: { status: UnitStatus.SOLD },
      });
    }

    return updated;
  }

  async recordPayment(bookingId: string, dto: RecordPaymentDto) {
    const booking = await this.prisma.booking.findUnique({ where: { id: bookingId } });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.status === 'CANCELLED') {
      throw new BadRequestException('Cannot record payment on a cancelled booking');
    }

    const receiptCount = await this.prisma.bookingPayment.count();
    const receiptCode = `SG-RCPT-${String(receiptCount + 1).padStart(5, '0')}`;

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

    return payment;
  }

  async cancelBooking(bookingId: string, dto: CancelBookingDto) {
    const booking = await this.prisma.booking.findUnique({ where: { id: bookingId } });
    if (!booking) throw new NotFoundException('Booking not found');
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

    return { booking: updated, refund };
  }

  async processRefund(refundId: string, referenceNo: string) {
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
