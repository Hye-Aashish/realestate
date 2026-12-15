import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcryptjs';
import { Model } from 'mongoose';
import { LeaveStatus, PipelineStage, RoleCode } from '@realestate/shared';
import {
  Attendance,
  AttendanceDocument,
  Booking,
  BookingDocument,
  InteractionLog,
  InteractionLogDocument,
  Lead,
  LeadDocument,
  LeaveRequest,
  LeaveRequestDocument,
  Project,
  ProjectDocument,
  Role,
  RoleDocument,
  SalesTarget,
  SalesTargetDocument,
  SiteVisit,
  SiteVisitDocument,
  User,
  UserDocument,
  UserSiteAccess,
  UserSiteAccessDocument,
} from '../../database/schemas/all.schemas';
import { isValidObjectId, normalizeDoc, strId, toObjectId } from '../../database/mongo.helpers';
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
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(Role.name) private readonly roleModel: Model<RoleDocument>,
    @InjectModel(UserSiteAccess.name) private readonly siteAccessModel: Model<UserSiteAccessDocument>,
    @InjectModel(Project.name) private readonly projectModel: Model<ProjectDocument>,
    @InjectModel(Attendance.name) private readonly attendanceModel: Model<AttendanceDocument>,
    @InjectModel(LeaveRequest.name) private readonly leaveModel: Model<LeaveRequestDocument>,
    @InjectModel(SalesTarget.name) private readonly targetModel: Model<SalesTargetDocument>,
    @InjectModel(Lead.name) private readonly leadModel: Model<LeadDocument>,
    @InjectModel(SiteVisit.name) private readonly siteVisitModel: Model<SiteVisitDocument>,
    @InjectModel(InteractionLog.name) private readonly interactionModel: Model<InteractionLogDocument>,
    @InjectModel(Booking.name) private readonly bookingModel: Model<BookingDocument>,
  ) {}

  async listRoles() {
    const roles = await this.roleModel
      .find()
      .select('code name description')
      .sort({ name: 1 })
      .lean();
    return normalizeDoc(roles);
  }

  async listEmployees(user: AuthenticatedUser, projectId?: string) {
    const filterSiteIds = projectId
      ? [toObjectId(projectId)]
      : user.roleCode !== RoleCode.HEAD_OFFICE
      ? user.siteIds.filter(isValidObjectId).map(toObjectId)
      : null;

    let userIdsFilter: any = null;
    if (filterSiteIds) {
      const accesses = await this.siteAccessModel
        .find({ projectId: { $in: filterSiteIds } })
        .lean();
      userIdsFilter = accesses.map((a) => a.userId);
    }

    const where = userIdsFilter ? { _id: { $in: userIdsFilter } } : {};
    const [employees, roles, allAccesses, projects, leadCounts, visitCounts] = await Promise.all([
      this.userModel.find(where).sort({ employeeCode: 1 }).lean(),
      this.roleModel.find().select('code name').lean(),
      this.siteAccessModel.find().lean(),
      this.projectModel.find().select('code name').lean(),
      this.leadModel.aggregate([
        { $match: { assignedToId: { $ne: null } } },
        { $group: { _id: '$assignedToId', count: { $sum: 1 } } },
      ]),
      this.siteVisitModel.aggregate([
        { $group: { _id: '$attendedById', count: { $sum: 1 } } },
      ]),
    ]);

    const roleMap = new Map(roles.map((r) => [strId(r._id), normalizeDoc(r)]));
    const projMap = new Map(projects.map((p) => [strId(p._id), normalizeDoc(p)]));
    const empById = new Map(employees.map((e) => [strId(e._id), e]));
    const leadCountMap = new Map(leadCounts.map((c) => [strId(c._id), c.count]));
    const visitCountMap = new Map(visitCounts.map((c) => [strId(c._id), c.count]));

    const sitesByUser = new Map<string, any[]>();
    for (const acc of allAccesses) {
      const uId = strId(acc.userId);
      const proj = projMap.get(strId(acc.projectId));
      if (!proj) continue;
      const arr = sitesByUser.get(uId) || [];
      arr.push(proj);
      sitesByUser.set(uId, arr);
    }

    return employees.map((e) => {
      const id = strId(e._id);
      const mgr = e.managerId ? empById.get(strId(e.managerId)) : null;
      const sites = sitesByUser.get(id) || [];
      return {
        id,
        employeeCode: e.employeeCode,
        fullName: e.fullName,
        email: e.email,
        phone: e.phone,
        designation: e.designation,
        isActive: e.isActive,
        lastLoginAt: e.lastLoginAt,
        manager: mgr
          ? { id: strId(mgr._id), fullName: mgr.fullName, employeeCode: mgr.employeeCode }
          : null,
        role: roleMap.get(strId(e.roleId)) || { id: strId(e.roleId), code: '', name: '' },
        sites,
        _count: {
          assignedLeads: leadCountMap.get(id) || 0,
          attendedVisits: visitCountMap.get(id) || 0,
        },
      };
    });
  }

  async createEmployee(dto: CreateEmployeeDto) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.userModel.findOne({ email }).lean();
    if (existing) throw new ConflictException('Email already registered');

    const role = await this.roleModel.findOne({ code: dto.roleCode }).lean();
    if (!role) throw new BadRequestException('Invalid roleCode');

    const last = await this.userModel
      .findOne()
      .sort({ employeeCode: -1 })
      .select('employeeCode')
      .lean();
    const num = last ? Number(last.employeeCode.split('-').pop() || '0') : 0;
    const employeeCode = `SG-EMP-${String((Number.isFinite(num) ? num : 0) + 1).padStart(4, '0')}`;
    const passwordHash = await bcrypt.hash(dto.password, 10);

    const created = await this.userModel.create({
      employeeCode,
      fullName: dto.fullName,
      email,
      phone: dto.phone,
      designation: dto.designation,
      passwordHash,
      roleId: role._id,
      managerId: isValidObjectId(dto.managerId) ? toObjectId(dto.managerId!) : null,
    });

    if (dto.siteIds?.length) {
      await this.siteAccessModel.insertMany(
        dto.siteIds
          .filter(isValidObjectId)
          .map((projectId) => ({ userId: created._id, projectId: toObjectId(projectId) })),
      );
    }

    return {
      id: strId(created._id),
      employeeCode: created.employeeCode,
      fullName: created.fullName,
      email: created.email,
      phone: created.phone,
      designation: created.designation,
      role: { code: role.code, name: role.name },
    };
  }

  async updateEmployee(id: string, dto: UpdateEmployeeDto) {
    if (!isValidObjectId(id)) throw new NotFoundException('Employee not found');
    const user = await this.userModel.findById(id).lean();
    if (!user) throw new NotFoundException('Employee not found');

    let roleId = user.roleId;
    if (dto.roleCode) {
      const role = await this.roleModel.findOne({ code: dto.roleCode }).lean();
      if (!role) throw new BadRequestException('Invalid roleCode');
      roleId = role._id;
    }

    const patch: any = { roleId };
    if (dto.fullName !== undefined) patch.fullName = dto.fullName;
    if (dto.phone !== undefined) patch.phone = dto.phone;
    if (dto.designation !== undefined) patch.designation = dto.designation;
    if (dto.managerId !== undefined) {
      patch.managerId = isValidObjectId(dto.managerId) ? toObjectId(dto.managerId) : null;
    }
    if (dto.isActive !== undefined) patch.isActive = dto.isActive;

    const updated = await this.userModel
      .findByIdAndUpdate(id, { $set: patch }, { new: true })
      .select('employeeCode fullName email phone designation isActive')
      .lean();
    return normalizeDoc(updated);
  }

  async assignSites(userId: string, siteIds: string[]) {
    if (!isValidObjectId(userId)) throw new NotFoundException('Employee not found');
    const user = await this.userModel.findById(userId).lean();
    if (!user) throw new NotFoundException('Employee not found');

    await this.siteAccessModel.deleteMany({ userId: user._id });
    const validIds = siteIds.filter(isValidObjectId);
    if (validIds.length > 0) {
      await this.siteAccessModel.insertMany(
        validIds.map((pid) => ({ userId: user._id, projectId: toObjectId(pid) })),
      );
    }

    return { userId, siteIds };
  }

  // ==================== ATTENDANCE ====================

  async checkIn(userId: string, dto: CheckInDto) {
    const today = new Date().toISOString().slice(0, 10);
    const uObjId = toObjectId(userId);
    const existing = await this.attendanceModel.findOne({ userId: uObjId, date: today }).lean();
    if (existing) return normalizeDoc(existing);

    const created = await this.attendanceModel.create({
      userId: uObjId,
      projectId: isValidObjectId(dto.projectId) ? toObjectId(dto.projectId!) : null,
      date: today,
      checkInAt: new Date(),
      status: 'PRESENT',
      locationTag: dto.locationTag || 'Office / Site',
      notes: dto.notes,
    });
    return normalizeDoc(created);
  }

  async checkOut(userId: string) {
    const today = new Date().toISOString().slice(0, 10);
    const uObjId = toObjectId(userId);
    const existing = await this.attendanceModel.findOne({ userId: uObjId, date: today }).lean();
    if (!existing) throw new BadRequestException('No check-in found for today');

    const updated = await this.attendanceModel
      .findByIdAndUpdate(existing._id, { $set: { checkOutAt: new Date() } }, { new: true })
      .lean();
    return normalizeDoc(updated);
  }

  async listAttendance(user: AuthenticatedUser, date?: string) {
    const where: any = {};
    if (date) where.date = date;

    if (user.roleCode === RoleCode.SALES_EXECUTIVE) {
      where.userId = toObjectId(user.userId);
    } else if (user.roleCode !== RoleCode.HEAD_OFFICE) {
      const accesses = await this.siteAccessModel
        .find({ projectId: { $in: user.siteIds.filter(isValidObjectId).map(toObjectId) } })
        .lean();
      where.userId = { $in: accesses.map((a) => a.userId) };
    }

    const [records, users, projects] = await Promise.all([
      this.attendanceModel.find(where).sort({ date: -1, checkInAt: -1 }).limit(100).lean(),
      this.userModel.find().select('employeeCode fullName').lean(),
      this.projectModel.find().select('name').lean(),
    ]);

    const userMap = new Map(users.map((u) => [strId(u._id), normalizeDoc(u)]));
    const projMap = new Map(projects.map((p) => [strId(p._id), normalizeDoc(p)]));

    return records.map((a) => ({
      ...normalizeDoc(a),
      user: userMap.get(strId(a.userId)) || { id: strId(a.userId), employeeCode: '', fullName: '' },
      project: a.projectId ? projMap.get(strId(a.projectId)) || null : null,
    }));
  }

  // ==================== LEAVE MANAGEMENT ====================

  async applyLeave(userId: string, dto: CreateLeaveDto) {
    const created = await this.leaveModel.create({
      userId: toObjectId(userId),
      startDate: dto.startDate,
      endDate: dto.endDate,
      leaveType: dto.leaveType,
      reason: dto.reason,
      status: LeaveStatus.PENDING,
    });
    return normalizeDoc(created);
  }

  async listLeaves(user: AuthenticatedUser) {
    const where: any = {};
    if (user.roleCode === RoleCode.SALES_EXECUTIVE) {
      where.userId = toObjectId(user.userId);
    } else if (user.roleCode !== RoleCode.HEAD_OFFICE) {
      const accesses = await this.siteAccessModel
        .find({ projectId: { $in: user.siteIds.filter(isValidObjectId).map(toObjectId) } })
        .lean();
      where.userId = { $in: accesses.map((a) => a.userId) };
    }

    const [leaves, users] = await Promise.all([
      this.leaveModel.find(where).sort({ createdAt: -1 }).lean(),
      this.userModel.find().select('employeeCode fullName').lean(),
    ]);
    const userMap = new Map(users.map((u) => [strId(u._id), normalizeDoc(u)]));

    return leaves.map((l) => ({
      ...normalizeDoc(l),
      user: userMap.get(strId(l.userId)) || { id: strId(l.userId), employeeCode: '', fullName: '' },
      reviewedBy: l.reviewedById ? userMap.get(strId(l.reviewedById)) || null : null,
    }));
  }

  async decideLeave(leaveId: string, reviewerId: string, status: LeaveStatus, reviewNote?: string) {
    if (![LeaveStatus.APPROVED, LeaveStatus.REJECTED].includes(status)) {
      throw new BadRequestException('Status must be APPROVED or REJECTED');
    }
    if (!isValidObjectId(leaveId)) throw new NotFoundException('Leave request not found');

    const updated = await this.leaveModel
      .findByIdAndUpdate(
        leaveId,
        {
          $set: {
            status,
            reviewedById: toObjectId(reviewerId),
            reviewedAt: new Date(),
            reviewNote,
          },
        },
        { new: true },
      )
      .lean();
    if (!updated) throw new NotFoundException('Leave request not found');
    return normalizeDoc(updated);
  }

  // ==================== TARGETS & PERFORMANCE ====================

  async upsertTarget(dto: UpsertTargetDto) {
    const userObjId = toObjectId(dto.userId);
    const projObjId = isValidObjectId(dto.projectId) ? toObjectId(dto.projectId!) : null;

    const existing = await this.targetModel
      .findOne({ userId: userObjId, projectId: projObjId, month: dto.month })
      .lean();

    if (existing) {
      const updated = await this.targetModel
        .findByIdAndUpdate(
          existing._id,
          {
            $set: {
              leadsTarget: dto.leadsTarget,
              visitsTarget: dto.visitsTarget,
              bookingsTarget: dto.bookingsTarget,
              revenueTarget: dto.revenueTarget,
            },
          },
          { new: true },
        )
        .lean();
      return normalizeDoc(updated);
    }

    const created = await this.targetModel.create({
      userId: userObjId,
      projectId: projObjId,
      month: dto.month,
      leadsTarget: dto.leadsTarget,
      visitsTarget: dto.visitsTarget,
      bookingsTarget: dto.bookingsTarget,
      revenueTarget: dto.revenueTarget,
    });
    return normalizeDoc(created);
  }

  async listTargets(user: AuthenticatedUser, month?: string) {
    const targetMonth = month || new Date().toISOString().slice(0, 7);
    const where: any = { month: targetMonth };

    if (user.roleCode === RoleCode.SALES_EXECUTIVE) {
      where.userId = toObjectId(user.userId);
    } else if (user.roleCode !== RoleCode.HEAD_OFFICE) {
      const siteObjIds = user.siteIds.filter(isValidObjectId).map(toObjectId);
      const accesses = await this.siteAccessModel
        .find({ projectId: { $in: siteObjIds } })
        .lean();
      where.$or = [
        { projectId: { $in: siteObjIds } },
        { userId: { $in: accesses.map((a) => a.userId) } },
      ];
    }

    const [targets, users, projects] = await Promise.all([
      this.targetModel.find(where).lean(),
      this.userModel.find().select('fullName employeeCode').lean(),
      this.projectModel.find().select('name').lean(),
    ]);
    const userMap = new Map(users.map((u) => [strId(u._id), normalizeDoc(u)]));
    const projMap = new Map(projects.map((p) => [strId(p._id), normalizeDoc(p)]));

    return targets.map((t) => ({
      ...normalizeDoc(t),
      user: userMap.get(strId(t.userId)) || { id: strId(t.userId), fullName: '', employeeCode: '' },
      project: t.projectId ? projMap.get(strId(t.projectId)) || null : null,
    }));
  }

  async getEmployeePerformance(employeeId: string) {
    if (!isValidObjectId(employeeId)) throw new NotFoundException('Employee not found');
    const empObjId = toObjectId(employeeId);
    const currentMonth = new Date().toISOString().slice(0, 7);

    const [totalLeads, completedVisits, wonLeads, interactions, target, bookings] =
      await Promise.all([
        this.leadModel.countDocuments({ assignedToId: empObjId }),
        this.siteVisitModel.countDocuments({ attendedById: empObjId, status: 'COMPLETED' }),
        this.leadModel.countDocuments({
          assignedToId: empObjId,
          $or: [
            { status: 'WON' },
            {
              stage: {
                $in: [
                  PipelineStage.BOOKING,
                  PipelineStage.AGREEMENT,
                  PipelineStage.PAYMENT,
                  PipelineStage.CLOSED,
                ],
              },
            },
          ],
        }),
        this.interactionModel.countDocuments({ employeeId: empObjId }),
        this.targetModel.findOne({ userId: empObjId, month: currentMonth }).lean(),
        this.bookingModel
          .find({ executiveId: empObjId, status: { $ne: 'CANCELLED' } })
          .select('totalDealAmount paidAmount')
          .lean(),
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
      target: normalizeDoc(target),
    };
  }
}
