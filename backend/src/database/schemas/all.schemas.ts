import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

// ==================== SECURITY, AUTH & RBAC ====================

@Schema({ collection: 'Role', timestamps: true })
export class Role {
  @Prop({ required: true, unique: true })
  code!: string;

  @Prop({ required: true })
  name!: string;

  @Prop()
  description?: string;

  @Prop({ default: true })
  isSystem!: boolean;
}
export type RoleDocument = HydratedDocument<Role>;
export const RoleSchema = SchemaFactory.createForClass(Role);

@Schema({ collection: 'Permission' })
export class Permission {
  @Prop({ required: true, unique: true })
  code!: string;

  @Prop({ required: true })
  name!: string;

  @Prop({ required: true })
  module!: string;
}
export type PermissionDocument = HydratedDocument<Permission>;
export const PermissionSchema = SchemaFactory.createForClass(Permission);

@Schema({ collection: 'RolePermission' })
export class RolePermission {
  @Prop({ type: Types.ObjectId, ref: 'Role', required: true })
  roleId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Permission', required: true })
  permissionId!: Types.ObjectId;
}
export type RolePermissionDocument = HydratedDocument<RolePermission>;
export const RolePermissionSchema = SchemaFactory.createForClass(RolePermission);
RolePermissionSchema.index({ roleId: 1, permissionId: 1 }, { unique: true });

@Schema({ collection: 'UserPermissionOverride' })
export class UserPermissionOverride {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Permission', required: true })
  permissionId!: Types.ObjectId;

  @Prop({ default: true })
  granted!: boolean;
}
export type UserPermissionOverrideDocument = HydratedDocument<UserPermissionOverride>;
export const UserPermissionOverrideSchema = SchemaFactory.createForClass(UserPermissionOverride);
UserPermissionOverrideSchema.index({ userId: 1, permissionId: 1 }, { unique: true });

@Schema({ collection: 'User', timestamps: true })
export class User {
  @Prop({ required: true, unique: true })
  employeeCode!: string;

  @Prop({ required: true })
  fullName!: string;

  @Prop({ required: true, unique: true })
  email!: string;

  @Prop({ required: true })
  phone!: string;

  @Prop()
  designation?: string;

  @Prop({ required: true })
  passwordHash!: string;

  @Prop({ type: Types.ObjectId, ref: 'Role', required: true })
  roleId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  managerId?: Types.ObjectId | null;

  @Prop({ default: true })
  isActive!: boolean;

  @Prop({ type: Date, default: null })
  lastLoginAt?: Date | null;
}
export type UserDocument = HydratedDocument<User>;
export const UserSchema = SchemaFactory.createForClass(User);

@Schema({ collection: 'UserSiteAccess' })
export class UserSiteAccess {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Project', required: true })
  projectId!: Types.ObjectId;

  @Prop({ default: () => new Date() })
  assignedAt!: Date;
}
export type UserSiteAccessDocument = HydratedDocument<UserSiteAccess>;
export const UserSiteAccessSchema = SchemaFactory.createForClass(UserSiteAccess);
UserSiteAccessSchema.index({ userId: 1, projectId: 1 }, { unique: true });

@Schema({ collection: 'RefreshToken', timestamps: { createdAt: true, updatedAt: false } })
export class RefreshToken {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ required: true })
  tokenHash!: string;

  @Prop({ required: true })
  expiresAt!: Date;

  @Prop({ type: Date, default: null })
  revokedAt?: Date | null;
}
export type RefreshTokenDocument = HydratedDocument<RefreshToken>;
export const RefreshTokenSchema = SchemaFactory.createForClass(RefreshToken);

@Schema({ collection: 'LoginHistory', timestamps: { createdAt: true, updatedAt: false } })
export class LoginHistory {
  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  userId?: Types.ObjectId | null;

  @Prop({ required: true })
  emailAttempted!: string;

  @Prop({ required: true })
  success!: boolean;

  @Prop()
  ipAddress?: string;

  @Prop()
  userAgent?: string;

  @Prop()
  failureReason?: string;

  createdAt?: Date;
}
export type LoginHistoryDocument = HydratedDocument<LoginHistory>;
export const LoginHistorySchema = SchemaFactory.createForClass(LoginHistory);
LoginHistorySchema.index({ userId: 1, createdAt: -1 });

@Schema({ collection: 'ActivityLog', timestamps: { createdAt: true, updatedAt: false } })
export class ActivityLog {
  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  userId?: Types.ObjectId | null;

  @Prop({ required: true })
  action!: string;

  @Prop({ required: true })
  entityType!: string;

  @Prop({ type: String, default: null })
  entityId?: string | null;

  @Prop({ type: String, default: null, index: true })
  projectId?: string | null;

  @Prop()
  metadataJson?: string;

  @Prop()
  ipAddress?: string;

  createdAt?: Date;
}
export type ActivityLogDocument = HydratedDocument<ActivityLog>;
export const ActivityLogSchema = SchemaFactory.createForClass(ActivityLog);
ActivityLogSchema.index({ userId: 1, createdAt: -1 });
ActivityLogSchema.index({ entityType: 1, entityId: 1 });

// ==================== EMPLOYEES, ATTENDANCE, LEAVES & TARGETS ====================

@Schema({ collection: 'Attendance', timestamps: { createdAt: true, updatedAt: false } })
export class Attendance {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Project', default: null })
  projectId?: Types.ObjectId | null;

  @Prop({ required: true })
  date!: string;

  @Prop({ required: true })
  checkInAt!: Date;

  @Prop({ type: Date, default: null })
  checkOutAt?: Date | null;

  @Prop({ default: 'PRESENT' })
  status!: string;

  @Prop()
  locationTag?: string;

  @Prop()
  notes?: string;
}
export type AttendanceDocument = HydratedDocument<Attendance>;
export const AttendanceSchema = SchemaFactory.createForClass(Attendance);
AttendanceSchema.index({ userId: 1, date: 1 }, { unique: true });

@Schema({ collection: 'LeaveRequest', timestamps: { createdAt: true, updatedAt: false } })
export class LeaveRequest {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId!: Types.ObjectId;

  @Prop({ required: true })
  startDate!: string;

  @Prop({ required: true })
  endDate!: string;

  @Prop({ required: true })
  leaveType!: string;

  @Prop({ required: true })
  reason!: string;

  @Prop({ default: 'PENDING' })
  status!: string;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  reviewedById?: Types.ObjectId | null;

  @Prop({ type: Date, default: null })
  reviewedAt?: Date | null;

  @Prop()
  reviewNote?: string;
}
export type LeaveRequestDocument = HydratedDocument<LeaveRequest>;
export const LeaveRequestSchema = SchemaFactory.createForClass(LeaveRequest);

@Schema({ collection: 'SalesTarget', timestamps: true })
export class SalesTarget {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Project', default: null })
  projectId?: Types.ObjectId | null;

  @Prop({ required: true })
  month!: string;

  @Prop({ default: 0 })
  leadsTarget!: number;

  @Prop({ default: 0 })
  visitsTarget!: number;

  @Prop({ default: 0 })
  bookingsTarget!: number;

  @Prop({ default: 0 })
  revenueTarget!: number;
}
export type SalesTargetDocument = HydratedDocument<SalesTarget>;
export const SalesTargetSchema = SchemaFactory.createForClass(SalesTarget);
SalesTargetSchema.index({ userId: 1, month: 1 });

@Schema({ collection: 'DailyTask', timestamps: { createdAt: true, updatedAt: false } })
export class DailyTask {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Lead', default: null })
  leadId?: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'Project', default: null })
  projectId?: Types.ObjectId | null;

  @Prop({ required: true })
  title!: string;

  @Prop()
  description?: string;

  @Prop({ required: true })
  dueDate!: Date;

  @Prop({ default: 'PENDING' })
  status!: string;

  @Prop({ default: 'MEDIUM' })
  priority!: string;

  @Prop({ type: Date, default: null })
  completedAt?: Date | null;
}
export type DailyTaskDocument = HydratedDocument<DailyTask>;
export const DailyTaskSchema = SchemaFactory.createForClass(DailyTask);
DailyTaskSchema.index({ userId: 1, dueDate: 1 });

// ==================== PROJECTS, TOWERS, UNITS & OFFERS ====================

@Schema({ collection: 'Project', timestamps: true })
export class Project {
  @Prop({ required: true, unique: true })
  code!: string;

  @Prop({ required: true })
  name!: string;

  @Prop({ required: true })
  location!: string;

  @Prop()
  village?: string;

  @Prop({ required: true })
  city!: string;

  @Prop()
  zone?: string;

  @Prop()
  reraNumber?: string;

  @Prop({ default: 'RESIDENTIAL' })
  propertyType!: string;

  @Prop({ default: 'ONGOING' })
  status!: string;

  @Prop({ default: 5 })
  defaultGstPercent!: number;

  @Prop({ default: 'EXCLUDED' })
  taxMode!: string;

  @Prop()
  expectedCompletion?: string;

  @Prop()
  description?: string;

  @Prop()
  amenitiesJson?: string;

  @Prop({ default: true })
  isActive!: boolean;
}
export type ProjectDocument = HydratedDocument<Project>;
export const ProjectSchema = SchemaFactory.createForClass(Project);

@Schema({ collection: 'Tower', timestamps: { createdAt: true, updatedAt: false } })
export class Tower {
  @Prop({ type: Types.ObjectId, ref: 'Project', required: true })
  projectId!: Types.ObjectId;

  @Prop({ required: true })
  name!: string;

  @Prop({ required: true })
  code!: string;

  @Prop({ required: true })
  totalFloors!: number;

  @Prop({ default: 4 })
  unitsPerFloor!: number;
}
export type TowerDocument = HydratedDocument<Tower>;
export const TowerSchema = SchemaFactory.createForClass(Tower);
TowerSchema.index({ projectId: 1, code: 1 }, { unique: true });

@Schema({ collection: 'Unit', timestamps: true })
export class Unit {
  @Prop({ type: Types.ObjectId, ref: 'Project', required: true })
  projectId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Tower', required: true })
  towerId!: Types.ObjectId;

  @Prop({ required: true })
  unitNumber!: string;

  @Prop()
  unitName?: string;

  @Prop({ required: true })
  floorNumber!: number;

  @Prop({ required: true })
  unitType!: string;

  @Prop()
  dimensions?: string;

  @Prop()
  widthFt?: number;

  @Prop()
  lengthFt?: number;

  @Prop()
  ratePerSqFt?: number;

  @Prop({ required: true })
  carpetAreaSqFt!: number;

  @Prop({ required: true })
  superBuiltUpSqFt!: number;

  @Prop()
  facing?: string;

  @Prop({ required: true })
  basePrice!: number;

  @Prop({ default: 0 })
  floorRiseAmount!: number;

  @Prop({ default: 0 })
  plcAmount!: number;

  @Prop({ default: 5 })
  gstPercent!: number;

  @Prop({ default: 'EXCLUDED' })
  taxMode!: string;

  @Prop({ required: true })
  totalPrice!: number;

  @Prop({ default: false })
  clientAgreementDone!: boolean;

  @Prop({ default: false })
  withoutPossessionAgreementDone!: boolean;

  @Prop({ default: 'AVAILABLE' })
  status!: string;

  @Prop({ type: Types.ObjectId, ref: 'Customer', default: null })
  buyerCustomerId?: Types.ObjectId | null;

  @Prop({ type: Date, default: null })
  reservedUntil?: Date | null;

  @Prop({ type: String, default: null })
  reservedForLeadId?: string | null;
}
export type UnitDocument = HydratedDocument<Unit>;
export const UnitSchema = SchemaFactory.createForClass(Unit);
UnitSchema.index({ towerId: 1, unitNumber: 1 }, { unique: true });
UnitSchema.index({ projectId: 1, status: 1 });

@Schema({ collection: 'ProjectOffer', timestamps: { createdAt: true, updatedAt: false } })
export class ProjectOffer {
  @Prop({ type: Types.ObjectId, ref: 'Project', required: true })
  projectId!: Types.ObjectId;

  @Prop({ required: true })
  title!: string;

  @Prop()
  description?: string;

  @Prop({ default: 'FLAT' })
  discountType!: string;

  @Prop({ required: true })
  discountValue!: number;

  @Prop({ required: true })
  validFrom!: Date;

  @Prop({ required: true })
  validTo!: Date;

  @Prop({ default: true })
  isActive!: boolean;
}
export type ProjectOfferDocument = HydratedDocument<ProjectOffer>;
export const ProjectOfferSchema = SchemaFactory.createForClass(ProjectOffer);

// ==================== CENTRALIZED CRM & CROSS-SITE TRACKING ====================

@Schema({ collection: 'Customer', timestamps: true })
export class Customer {
  @Prop({ required: true, unique: true })
  customerCode!: string;

  @Prop({ required: true })
  fullName!: string;

  @Prop({ required: true, unique: true })
  primaryPhone!: string;

  @Prop({ type: String, default: null })
  secondaryPhone?: string | null;

  @Prop({ type: String, default: null, index: true })
  email?: string | null;

  @Prop()
  city?: string;

  @Prop()
  preferredBudgetMin?: number;

  @Prop()
  preferredBudgetMax?: number;

  @Prop()
  preferredConfig?: string;

  @Prop({ default: 'FIRST_TIME_BUYER' })
  customerType!: string;
}
export type CustomerDocument = HydratedDocument<Customer>;
export const CustomerSchema = SchemaFactory.createForClass(Customer);

@Schema({ collection: 'LeadSource' })
export class LeadSource {
  @Prop({ required: true, unique: true })
  code!: string;

  @Prop({ required: true })
  name!: string;

  @Prop({ default: true })
  isActive!: boolean;
}
export type LeadSourceDocument = HydratedDocument<LeadSource>;
export const LeadSourceSchema = SchemaFactory.createForClass(LeadSource);

@Schema({ collection: 'Lead', timestamps: true })
export class Lead {
  @Prop({ required: true, unique: true })
  leadCode!: string;

  @Prop({ type: Types.ObjectId, ref: 'Customer', required: true, index: true })
  customerId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Project', required: true })
  projectId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'LeadSource', required: true })
  sourceId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null, index: true })
  assignedToId?: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  createdById?: Types.ObjectId | null;

  @Prop({ default: 'NEW_LEAD' })
  stage!: string;

  @Prop({ default: 'ACTIVE' })
  status!: string;

  @Prop({ default: 'INTERESTED' })
  priority!: string;

  @Prop()
  budgetMin?: number;

  @Prop()
  budgetMax?: number;

  @Prop()
  preferredUnitType?: string;

  @Prop({ type: String, default: null })
  lostReason?: string | null;

  @Prop()
  notesSummary?: string;

  @Prop({ default: false })
  isCrossSiteRevisit!: boolean;

  @Prop({ type: Date, default: null })
  lastContactedAt?: Date | null;

  @Prop({ type: Date, default: null })
  nextFollowUpAt?: Date | null;

  createdAt?: Date;
  updatedAt?: Date;
}
export type LeadDocument = HydratedDocument<Lead>;
export const LeadSchema = SchemaFactory.createForClass(Lead);
LeadSchema.index({ projectId: 1, stage: 1 });

@Schema({ collection: 'LeadAssignmentHistory', timestamps: { createdAt: true, updatedAt: false } })
export class LeadAssignmentHistory {
  @Prop({ type: Types.ObjectId, ref: 'Lead', required: true })
  leadId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  fromUserId?: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  toUserId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  assignedById?: Types.ObjectId | null;

  @Prop()
  reason?: string;
}
export type LeadAssignmentHistoryDocument = HydratedDocument<LeadAssignmentHistory>;
export const LeadAssignmentHistorySchema = SchemaFactory.createForClass(LeadAssignmentHistory);

@Schema({ collection: 'PipelineStageHistory', timestamps: { createdAt: true, updatedAt: false } })
export class PipelineStageHistory {
  @Prop({ type: Types.ObjectId, ref: 'Lead', required: true })
  leadId!: Types.ObjectId;

  @Prop({ type: String, default: null })
  fromStage?: string | null;

  @Prop({ required: true })
  toStage!: string;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  changedById?: Types.ObjectId | null;

  @Prop()
  note?: string;

  createdAt?: Date;
}
export type PipelineStageHistoryDocument = HydratedDocument<PipelineStageHistory>;
export const PipelineStageHistorySchema = SchemaFactory.createForClass(PipelineStageHistory);
PipelineStageHistorySchema.index({ leadId: 1, createdAt: -1 });

@Schema({ collection: 'InteractionLog', timestamps: { createdAt: true, updatedAt: false } })
export class InteractionLog {
  @Prop({ type: Types.ObjectId, ref: 'Customer', required: true })
  customerId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Lead', required: true })
  leadId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Project', required: true })
  projectId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  employeeId?: Types.ObjectId | null;

  @Prop({ required: true })
  channel!: string;

  @Prop({ default: 'OUTBOUND' })
  direction!: string;

  @Prop()
  outcome?: string;

  @Prop({ required: true })
  summary!: string;

  @Prop({ type: Number, default: null })
  durationSeconds?: number | null;

  createdAt?: Date;
}
export type InteractionLogDocument = HydratedDocument<InteractionLog>;
export const InteractionLogSchema = SchemaFactory.createForClass(InteractionLog);
InteractionLogSchema.index({ customerId: 1, createdAt: -1 });
InteractionLogSchema.index({ leadId: 1, createdAt: -1 });

@Schema({ collection: 'FollowUp', timestamps: { createdAt: true, updatedAt: false } })
export class FollowUp {
  @Prop({ type: Types.ObjectId, ref: 'Lead', required: true })
  leadId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Customer', required: true })
  customerId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Project', required: true, index: true })
  projectId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  assignedToId!: Types.ObjectId;

  @Prop({ required: true })
  scheduledAt!: Date;

  @Prop({ type: Date, default: null })
  completedAt?: Date | null;

  @Prop({ default: 'PENDING' })
  status!: string;

  @Prop({ default: 'CALL' })
  channel!: string;

  @Prop()
  notes?: string;

  @Prop()
  outcome?: string;
}
export type FollowUpDocument = HydratedDocument<FollowUp>;
export const FollowUpSchema = SchemaFactory.createForClass(FollowUp);
FollowUpSchema.index({ assignedToId: 1, status: 1, scheduledAt: 1 });

@Schema({ collection: 'SiteVisit', timestamps: { createdAt: true, updatedAt: false } })
export class SiteVisit {
  @Prop({ type: Types.ObjectId, ref: 'Lead', required: true })
  leadId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Customer', required: true })
  customerId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Project', required: true })
  projectId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  attendedById!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Unit', default: null })
  interestedUnitId?: Types.ObjectId | null;

  @Prop({ required: true })
  scheduledAt!: Date;

  @Prop({ type: Date, default: null })
  visitedAt?: Date | null;

  @Prop({ default: 'SCHEDULED' })
  status!: string;

  @Prop({ type: String, default: null })
  discussionSummary?: string | null;

  @Prop({ type: Number, default: null })
  budgetDiscussed?: number | null;

  @Prop({ type: String, default: null })
  feedback?: string | null;
}
export type SiteVisitDocument = HydratedDocument<SiteVisit>;
export const SiteVisitSchema = SchemaFactory.createForClass(SiteVisit);
SiteVisitSchema.index({ customerId: 1, visitedAt: -1 });
SiteVisitSchema.index({ projectId: 1, scheduledAt: -1 });
SiteVisitSchema.index({ attendedById: 1, scheduledAt: -1 });

// ==================== DYNAMIC PIPELINE STAGES ====================

@Schema({ collection: 'PipelineStageConfig', timestamps: true })
export class PipelineStageConfig {
  @Prop({ required: true, unique: true })
  code!: string;

  @Prop({ required: true })
  name!: string;

  @Prop({ required: true, index: true })
  order!: number;

  @Prop({ default: '#A02B2D' })
  color!: string;

  @Prop({ default: false })
  isDefault!: boolean;

  @Prop({ default: false })
  isTerminalWon!: boolean;

  @Prop({ default: false })
  isTerminalLost!: boolean;
}
export type PipelineStageConfigDocument = HydratedDocument<PipelineStageConfig>;
export const PipelineStageConfigSchema = SchemaFactory.createForClass(PipelineStageConfig);

// ==================== BOOKINGS, PAYMENTS, REFUNDS, SUPPORT & CONSTRUCTION ====================

@Schema({ collection: 'Booking', timestamps: true })
export class Booking {
  @Prop({ required: true, unique: true })
  bookingCode!: string;

  @Prop({ type: Types.ObjectId, ref: 'Customer', required: true, index: true })
  customerId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Lead', default: null })
  leadId?: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'Project', required: true })
  projectId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Unit', required: true })
  unitId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  executiveId?: Types.ObjectId | null;

  @Prop({ default: () => new Date() })
  bookingDate!: Date;

  @Prop({ required: true })
  totalDealAmount!: number;

  @Prop({ required: true })
  bookingAmount!: number;

  @Prop({ default: 0 })
  paidAmount!: number;

  @Prop({ default: 'CONFIRMED' })
  status!: string;

  @Prop({ default: 'DRAFT' })
  agreementStatus!: string;

  @Prop({ default: false })
  kycPanVerified!: boolean;

  @Prop({ default: false })
  kycAadhaarDone!: boolean;

  @Prop({ default: false })
  allotmentIssued!: boolean;

  @Prop()
  notes?: string;

  createdAt?: Date;
}
export type BookingDocument = HydratedDocument<Booking>;
export const BookingSchema = SchemaFactory.createForClass(Booking);
BookingSchema.index({ projectId: 1, status: 1 });

@Schema({ collection: 'BookingPayment' })
export class BookingPayment {
  @Prop({ type: Types.ObjectId, ref: 'Booking', required: true, index: true })
  bookingId!: Types.ObjectId;

  @Prop({ required: true, unique: true })
  receiptCode!: string;

  @Prop({ required: true })
  milestone!: string;

  @Prop({ required: true })
  amount!: number;

  @Prop({ default: 'NEFT' })
  paymentMode!: string;

  @Prop()
  referenceNo?: string;

  @Prop({ default: () => new Date() })
  paidAt!: Date;

  @Prop()
  remarks?: string;
}
export type BookingPaymentDocument = HydratedDocument<BookingPayment>;
export const BookingPaymentSchema = SchemaFactory.createForClass(BookingPayment);

@Schema({ collection: 'BookingRefund', timestamps: { createdAt: true, updatedAt: false } })
export class BookingRefund {
  @Prop({ type: Types.ObjectId, ref: 'Booking', required: true })
  bookingId!: Types.ObjectId;

  @Prop({ required: true })
  cancellationReason!: string;

  @Prop({ default: 0 })
  deductionAmount!: number;

  @Prop({ required: true })
  refundAmount!: number;

  @Prop({ default: 'PENDING' })
  status!: string;

  @Prop()
  referenceNo?: string;

  @Prop({ type: Date, default: null })
  processedAt?: Date | null;
}
export type BookingRefundDocument = HydratedDocument<BookingRefund>;
export const BookingRefundSchema = SchemaFactory.createForClass(BookingRefund);

@Schema({ collection: 'SupportTicket', timestamps: true })
export class SupportTicket {
  @Prop({ required: true, unique: true })
  ticketCode!: string;

  @Prop({ type: Types.ObjectId, ref: 'Customer', required: true, index: true })
  customerId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Project', required: true })
  projectId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  assignedToId?: Types.ObjectId | null;

  @Prop({ default: 'SERVICE_REQUEST' })
  category!: string;

  @Prop({ required: true })
  subject!: string;

  @Prop({ required: true })
  description!: string;

  @Prop({ default: 'MEDIUM' })
  priority!: string;

  @Prop({ default: 'OPEN' })
  status!: string;

  @Prop({ required: true })
  slaDueAt!: Date;

  @Prop({ type: Date, default: null })
  resolvedAt?: Date | null;

  @Prop()
  resolutionNote?: string;

  @Prop({ type: Number, default: null })
  csatRating?: number | null;
}
export type SupportTicketDocument = HydratedDocument<SupportTicket>;
export const SupportTicketSchema = SchemaFactory.createForClass(SupportTicket);
SupportTicketSchema.index({ projectId: 1, status: 1 });

@Schema({ collection: 'ConstructionUpdate', timestamps: { createdAt: true, updatedAt: false } })
export class ConstructionUpdate {
  @Prop({ type: Types.ObjectId, ref: 'Project', required: true })
  projectId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Tower', default: null })
  towerId?: Types.ObjectId | null;

  @Prop({ required: true })
  milestoneTitle!: string;

  @Prop()
  floorRange?: string;

  @Prop({ required: true })
  progressPercent!: number;

  @Prop()
  expectedCompletion?: string;

  @Prop({ required: true })
  summary!: string;

  @Prop()
  updatedByName?: string;

  createdAt?: Date;
}
export type ConstructionUpdateDocument = HydratedDocument<ConstructionUpdate>;
export const ConstructionUpdateSchema = SchemaFactory.createForClass(ConstructionUpdate);
ConstructionUpdateSchema.index({ projectId: 1, createdAt: -1 });

@Schema({ collection: 'ConstructionMilestone', timestamps: true })
export class ConstructionMilestone {
  @Prop({ type: Types.ObjectId, ref: 'Project', required: true, index: true })
  projectId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Tower', default: null })
  towerId?: Types.ObjectId | null;

  @Prop({ required: true, default: 1 })
  order!: number;

  @Prop({ required: true })
  stageName!: string;

  @Prop({ default: 'CIVIL' })
  category!: string;

  @Prop({ default: 10 })
  weightPercent!: number;

  @Prop({ default: 100 })
  totalUnitsWork!: number;

  @Prop({ default: 0 })
  completedUnitsWork!: number;

  @Prop({ default: '%' })
  unitLabel!: string;

  @Prop({ default: 0 })
  completionPercent!: number;

  @Prop({ default: 'PENDING' })
  status!: string;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  assignedContractorId?: Types.ObjectId | null;

  @Prop({ type: String, default: null })
  lastUpdatedByName?: string | null;

  @Prop({ type: String, default: null })
  lastNote?: string | null;
}
export type ConstructionMilestoneDocument = HydratedDocument<ConstructionMilestone>;
export const ConstructionMilestoneSchema = SchemaFactory.createForClass(ConstructionMilestone);
ConstructionMilestoneSchema.index({ projectId: 1, order: 1 });

export const MONGOOSE_MODELS = [
  { name: Role.name, schema: RoleSchema },
  { name: Permission.name, schema: PermissionSchema },
  { name: RolePermission.name, schema: RolePermissionSchema },
  { name: UserPermissionOverride.name, schema: UserPermissionOverrideSchema },
  { name: User.name, schema: UserSchema },
  { name: UserSiteAccess.name, schema: UserSiteAccessSchema },
  { name: RefreshToken.name, schema: RefreshTokenSchema },
  { name: LoginHistory.name, schema: LoginHistorySchema },
  { name: ActivityLog.name, schema: ActivityLogSchema },
  { name: Attendance.name, schema: AttendanceSchema },
  { name: LeaveRequest.name, schema: LeaveRequestSchema },
  { name: SalesTarget.name, schema: SalesTargetSchema },
  { name: DailyTask.name, schema: DailyTaskSchema },
  { name: Project.name, schema: ProjectSchema },
  { name: Tower.name, schema: TowerSchema },
  { name: Unit.name, schema: UnitSchema },
  { name: ProjectOffer.name, schema: ProjectOfferSchema },
  { name: Customer.name, schema: CustomerSchema },
  { name: LeadSource.name, schema: LeadSourceSchema },
  { name: Lead.name, schema: LeadSchema },
  { name: LeadAssignmentHistory.name, schema: LeadAssignmentHistorySchema },
  { name: PipelineStageHistory.name, schema: PipelineStageHistorySchema },
  { name: InteractionLog.name, schema: InteractionLogSchema },
  { name: FollowUp.name, schema: FollowUpSchema },
  { name: SiteVisit.name, schema: SiteVisitSchema },
  { name: PipelineStageConfig.name, schema: PipelineStageConfigSchema },
  { name: Booking.name, schema: BookingSchema },
  { name: BookingPayment.name, schema: BookingPaymentSchema },
  { name: BookingRefund.name, schema: BookingRefundSchema },
  { name: SupportTicket.name, schema: SupportTicketSchema },
  { name: ConstructionUpdate.name, schema: ConstructionUpdateSchema },
  { name: ConstructionMilestone.name, schema: ConstructionMilestoneSchema },
];
