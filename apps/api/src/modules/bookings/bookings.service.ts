import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { PermissionCode, PipelineStage, RoleCode, UnitStatus } from '@realestate/shared';
import {
  Booking,
  BookingDocument,
  BookingPayment,
  BookingPaymentDocument,
  BookingRefund,
  BookingRefundDocument,
  Customer,
  CustomerDocument,
  InteractionLog,
  InteractionLogDocument,
  Lead,
  LeadDocument,
  PipelineStageHistory,
  PipelineStageHistoryDocument,
  Project,
  ProjectDocument,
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
  CancelBookingDto,
  CreateBookingDto,
  RecordPaymentDto,
  UpdateBookingDto,
} from './dto/bookings.dto';

@Injectable()
export class BookingsService {
  constructor(
    @InjectModel(Booking.name) private readonly bookingModel: Model<BookingDocument>,
    @InjectModel(BookingPayment.name) private readonly paymentModel: Model<BookingPaymentDocument>,
    @InjectModel(BookingRefund.name) private readonly refundModel: Model<BookingRefundDocument>,
    @InjectModel(Unit.name) private readonly unitModel: Model<UnitDocument>,
    @InjectModel(Tower.name) private readonly towerModel: Model<TowerDocument>,
    @InjectModel(Project.name) private readonly projectModel: Model<ProjectDocument>,
    @InjectModel(Customer.name) private readonly customerModel: Model<CustomerDocument>,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(Lead.name) private readonly leadModel: Model<LeadDocument>,
    @InjectModel(PipelineStageHistory.name)
    private readonly stageHistoryModel: Model<PipelineStageHistoryDocument>,
    @InjectModel(InteractionLog.name) private readonly interactionModel: Model<InteractionLogDocument>,
  ) {}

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
    const last = await this.bookingModel
      .findOne()
      .sort({ bookingCode: -1 })
      .select('bookingCode')
      .lean();
    const num = last ? Number(last.bookingCode.split('-').pop() || '0') : 0;
    return `SG-BK-${String((Number.isFinite(num) ? num : 0) + 1).padStart(5, '0')}`;
  }

  private async nextReceiptCode() {
    const last = await this.paymentModel
      .findOne()
      .sort({ receiptCode: -1 })
      .select('receiptCode')
      .lean();
    const num = last ? Number(last.receiptCode.split('-').pop() || '0') : 0;
    return `SG-RCPT-${String((Number.isFinite(num) ? num : 0) + 1).padStart(5, '0')}`;
  }

  async listBookings(user: AuthenticatedUser, projectId?: string, status?: string) {
    const where: any = {};
    if (projectId) {
      this.assertProjectAccess(user, projectId);
      if (!isValidObjectId(projectId)) return [];
      where.projectId = toObjectId(projectId);
    } else if (user.roleCode === RoleCode.SALES_EXECUTIVE) {
      where.executiveId = toObjectId(user.userId);
    } else if (!this.canViewAllSites(user)) {
      where.projectId = { $in: user.siteIds.filter(isValidObjectId).map(toObjectId) };
    }
    if (status) where.status = status;

    const bookings = await this.bookingModel.find(where).sort({ createdAt: -1 }).lean();
    if (bookings.length === 0) return [];

    const bookingIds = bookings.map((b) => b._id);
    const [customers, projects, units, towers, users, payments, refunds] = await Promise.all([
      this.customerModel.find().select('customerCode fullName primaryPhone').lean(),
      this.projectModel.find().select('code name city').lean(),
      this.unitModel.find().select('unitNumber unitType floorNumber towerId').lean(),
      this.towerModel.find().select('name').lean(),
      this.userModel.find().select('fullName employeeCode').lean(),
      this.paymentModel.find({ bookingId: { $in: bookingIds } }).sort({ paidAt: -1 }).lean(),
      this.refundModel.find({ bookingId: { $in: bookingIds } }).sort({ createdAt: -1 }).lean(),
    ]);

    const custMap = new Map(customers.map((c) => [strId(c._id), normalizeDoc(c)]));
    const projMap = new Map(projects.map((p) => [strId(p._id), normalizeDoc(p)]));
    const towerMap = new Map(towers.map((t) => [strId(t._id), normalizeDoc(t)]));
    const unitMap = new Map(
      units.map((u) => [
        strId(u._id),
        {
          id: strId(u._id),
          unitNumber: u.unitNumber,
          unitType: u.unitType,
          floorNumber: u.floorNumber,
          tower: towerMap.get(strId(u.towerId)) || null,
        },
      ]),
    );
    const userMap = new Map(users.map((u) => [strId(u._id), normalizeDoc(u)]));

    return bookings.map((b) => {
      const bId = strId(b._id);
      return {
        ...normalizeDoc(b),
        customer: custMap.get(strId(b.customerId)) || null,
        project: projMap.get(strId(b.projectId)) || null,
        unit: unitMap.get(strId(b.unitId)) || null,
        executive: b.executiveId ? userMap.get(strId(b.executiveId)) || null : null,
        payments: normalizeDoc(payments.filter((p) => strId(p.bookingId) === bId)),
        refunds: normalizeDoc(refunds.filter((r) => strId(r.bookingId) === bId)),
      };
    });
  }

  async createBooking(user: AuthenticatedUser, dto: CreateBookingDto) {
    if (!this.canViewAllSites(user) && !user.siteIds.includes(dto.projectId)) {
      throw new ForbiddenException('You do not have access to book units in this project');
    }
    if (!isValidObjectId(dto.unitId) || !isValidObjectId(dto.projectId) || !isValidObjectId(dto.customerId)) {
      throw new BadRequestException('Invalid unit, project, or customer reference');
    }

    const unit = await this.unitModel.findById(dto.unitId).lean();
    if (!unit || strId(unit.projectId) !== dto.projectId) {
      throw new NotFoundException('Unit not found in selected project');
    }
    if (![UnitStatus.AVAILABLE, UnitStatus.RESERVED].includes(unit.status as UnitStatus)) {
      throw new BadRequestException(
        `Unit ${unit.unitNumber} is currently ${unit.status} and cannot be booked`,
      );
    }

    const bookingCode = await this.nextBookingCode();
    const receiptCode = await this.nextReceiptCode();

    const booking = await this.bookingModel.create({
      bookingCode,
      customerId: toObjectId(dto.customerId),
      leadId: isValidObjectId(dto.leadId) ? toObjectId(dto.leadId!) : null,
      projectId: toObjectId(dto.projectId),
      unitId: toObjectId(dto.unitId),
      executiveId: toObjectId(user.userId),
      totalDealAmount: dto.totalDealAmount,
      bookingAmount: dto.bookingAmount,
      paidAmount: dto.bookingAmount,
      status: 'CONFIRMED',
      agreementStatus: 'DRAFT',
      notes: dto.notes,
    });

    const payment = await this.paymentModel.create({
      bookingId: booking._id,
      receiptCode,
      milestone: 'Booking Token',
      amount: dto.bookingAmount,
      paymentMode: dto.paymentMode || 'NEFT',
      referenceNo: dto.referenceNo || 'TOKEN-INIT',
      remarks: 'Initial booking amount',
    });

    await this.unitModel.updateOne(
      { _id: unit._id },
      { $set: { status: UnitStatus.BOOKED, reservedForLeadId: null, reservedUntil: null } },
    );

    if (dto.leadId && isValidObjectId(dto.leadId)) {
      const lead = await this.leadModel.findById(dto.leadId).lean();
      if (lead) {
        await this.leadModel.updateOne(
          { _id: lead._id },
          { $set: { stage: PipelineStage.BOOKING, status: 'WON' } },
        );
        await this.stageHistoryModel.create({
          leadId: lead._id,
          fromStage: lead.stage,
          toStage: PipelineStage.BOOKING,
          changedById: toObjectId(user.userId),
          note: `Unit ${unit.unitNumber} booked (${bookingCode})`,
        });
      }
    }

    const [customer, project] = await Promise.all([
      this.customerModel.findById(dto.customerId).lean(),
      this.projectModel.findById(dto.projectId).lean(),
    ]);

    return {
      ...normalizeDoc(booking),
      customer: normalizeDoc(customer),
      project: normalizeDoc(project),
      unit: normalizeDoc(unit),
      payments: [normalizeDoc(payment)],
    };
  }

  async updateBooking(user: AuthenticatedUser, id: string, dto: UpdateBookingDto) {
    if (!isValidObjectId(id)) throw new NotFoundException('Booking not found');
    const existing = await this.bookingModel.findById(id).lean();
    if (!existing) throw new NotFoundException('Booking not found');
    this.assertProjectAccess(user, strId(existing.projectId));

    const updated = await this.bookingModel
      .findByIdAndUpdate(id, { $set: dto }, { new: true })
      .lean();

    if (dto.status === 'COMPLETED' || dto.agreementStatus === 'REGISTERED') {
      await this.unitModel.updateOne(
        { _id: existing.unitId },
        { $set: { status: UnitStatus.SOLD } },
      );
      if (existing.leadId) {
        const lead = await this.leadModel.findById(existing.leadId).lean();
        if (lead && lead.stage !== PipelineStage.CLOSED) {
          await this.leadModel.updateOne(
            { _id: lead._id },
            { $set: { stage: PipelineStage.CLOSED, status: 'WON' } },
          );
          await this.stageHistoryModel.create({
            leadId: lead._id,
            fromStage: lead.stage,
            toStage: PipelineStage.CLOSED,
            changedById: toObjectId(user.userId),
            note: `Booking ${existing.bookingCode} completed/registered`,
          });
        }
      }
    }

    return normalizeDoc(updated);
  }

  async recordPayment(user: AuthenticatedUser, bookingId: string, dto: RecordPaymentDto) {
    if (!isValidObjectId(bookingId)) throw new NotFoundException('Booking not found');
    const booking = await this.bookingModel.findById(bookingId).lean();
    if (!booking) throw new NotFoundException('Booking not found');
    this.assertProjectAccess(user, strId(booking.projectId));
    if (booking.status === 'CANCELLED') {
      throw new BadRequestException('Cannot record payment on a cancelled booking');
    }

    const receiptCode = await this.nextReceiptCode();
    const payment = await this.paymentModel.create({
      bookingId: booking._id,
      receiptCode,
      milestone: dto.milestone,
      amount: dto.amount,
      paymentMode: dto.paymentMode || 'NEFT',
      referenceNo: dto.referenceNo,
      remarks: dto.remarks,
    });

    const newPaid = booking.paidAmount + dto.amount;
    await this.bookingModel.updateOne(
      { _id: booking._id },
      {
        $set: {
          paidAmount: newPaid,
          status: newPaid >= booking.totalDealAmount ? 'COMPLETED' : booking.status,
        },
      },
    );

    if (newPaid >= booking.totalDealAmount) {
      await this.unitModel.updateOne(
        { _id: booking.unitId },
        { $set: { status: UnitStatus.SOLD } },
      );
    }

    return normalizeDoc(payment);
  }

  async cancelBooking(user: AuthenticatedUser, bookingId: string, dto: CancelBookingDto) {
    if (!isValidObjectId(bookingId)) throw new NotFoundException('Booking not found');
    const booking = await this.bookingModel.findById(bookingId).lean();
    if (!booking) throw new NotFoundException('Booking not found');
    this.assertProjectAccess(user, strId(booking.projectId));
    if (booking.status === 'CANCELLED') {
      throw new BadRequestException('Booking is already cancelled');
    }

    const refundAmount = Math.max(0, booking.paidAmount - dto.deductionAmount);

    const [updated, refund] = await Promise.all([
      this.bookingModel
        .findByIdAndUpdate(bookingId, { $set: { status: 'CANCELLED' } }, { new: true })
        .lean(),
      this.refundModel.create({
        bookingId: booking._id,
        cancellationReason: dto.cancellationReason,
        deductionAmount: dto.deductionAmount,
        refundAmount,
        status: refundAmount === 0 ? 'PROCESSED' : 'PENDING',
        processedAt: refundAmount === 0 ? new Date() : null,
      }),
      this.unitModel.updateOne(
        { _id: booking.unitId },
        { $set: { status: UnitStatus.AVAILABLE } },
      ),
    ]);

    if (booking.leadId) {
      await this.interactionModel.create({
        customerId: booking.customerId,
        leadId: booking.leadId,
        projectId: booking.projectId,
        employeeId: toObjectId(user.userId),
        channel: 'NOTE',
        direction: 'INTERNAL',
        outcome: 'CANCELLED',
        summary: `Booking ${booking.bookingCode} cancelled (${dto.cancellationReason}). Refundable: ₹${refundAmount}`,
      });
    }

    return { booking: normalizeDoc(updated), refund: normalizeDoc(refund) };
  }

  async processRefund(user: AuthenticatedUser, refundId: string, referenceNo: string) {
    if (!isValidObjectId(refundId)) throw new NotFoundException('Refund record not found');
    const refund = await this.refundModel.findById(refundId).lean();
    if (!refund) throw new NotFoundException('Refund record not found');

    const booking = await this.bookingModel.findById(refund.bookingId).lean();
    if (!booking) throw new NotFoundException('Booking not found');
    this.assertProjectAccess(user, strId(booking.projectId));

    const updated = await this.refundModel
      .findByIdAndUpdate(
        refundId,
        {
          $set: {
            status: 'PROCESSED',
            referenceNo,
            processedAt: new Date(),
          },
        },
        { new: true },
      )
      .lean();
    return normalizeDoc(updated);
  }
}
