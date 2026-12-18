import 'dotenv/config';
import mongoose from 'mongoose';
import * as bcrypt from 'bcryptjs';
import {
  LeadPriority,
  PermissionCode,
  PipelineStage,
  PropertyType,
  RoleCode,
  ROLE_LABELS,
  UnitStatus,
  UnitType,
  normalizePhone,
} from '../shared';
import {
  Attendance,
  AttendanceSchema,
  Booking,
  BookingPayment,
  BookingPaymentSchema,
  BookingSchema,
  ConstructionMilestone,
  ConstructionMilestoneSchema,
  ConstructionUpdate,
  ConstructionUpdateSchema,
  Customer,
  CustomerSchema,
  DailyTask,
  DailyTaskSchema,
  FollowUp,
  FollowUpSchema,
  InteractionLog,
  InteractionLogSchema,
  Lead,
  LeadSchema,
  LeadSource,
  LeadSourceSchema,
  LeaveRequest,
  LeaveRequestSchema,
  Permission,
  PermissionSchema,
  PipelineStageConfig,
  PipelineStageConfigSchema,
  PipelineStageHistory,
  PipelineStageHistorySchema,
  Project,
  ProjectOffer,
  ProjectOfferSchema,
  ProjectSchema,
  Role,
  RolePermission,
  RolePermissionSchema,
  RoleSchema,
  SalesTarget,
  SalesTargetSchema,
  SiteVisit,
  SiteVisitSchema,
  SupportTicket,
  SupportTicketSchema,
  Tower,
  TowerSchema,
  Unit,
  UnitSchema,
  User,
  UserSchema,
  UserSiteAccess,
  UserSiteAccessSchema,
} from './schemas/all.schemas';

const RoleModel = mongoose.model(Role.name, RoleSchema);
const PermissionModel = mongoose.model(Permission.name, PermissionSchema);
const RolePermissionModel = mongoose.model(RolePermission.name, RolePermissionSchema);
const UserModel = mongoose.model(User.name, UserSchema);
const UserSiteAccessModel = mongoose.model(UserSiteAccess.name, UserSiteAccessSchema);
const SalesTargetModel = mongoose.model(SalesTarget.name, SalesTargetSchema);
const AttendanceModel = mongoose.model(Attendance.name, AttendanceSchema);
const LeaveRequestModel = mongoose.model(LeaveRequest.name, LeaveRequestSchema);
const DailyTaskModel = mongoose.model(DailyTask.name, DailyTaskSchema);
const ProjectModel = mongoose.model(Project.name, ProjectSchema);
const TowerModel = mongoose.model(Tower.name, TowerSchema);
const UnitModel = mongoose.model(Unit.name, UnitSchema);
const ProjectOfferModel = mongoose.model(ProjectOffer.name, ProjectOfferSchema);
const CustomerModel = mongoose.model(Customer.name, CustomerSchema);
const LeadSourceModel = mongoose.model(LeadSource.name, LeadSourceSchema);
const LeadModel = mongoose.model(Lead.name, LeadSchema);
const PipelineStageConfigModel = mongoose.model(PipelineStageConfig.name, PipelineStageConfigSchema);
const PipelineStageHistoryModel = mongoose.model(PipelineStageHistory.name, PipelineStageHistorySchema);
const InteractionLogModel = mongoose.model(InteractionLog.name, InteractionLogSchema);
const FollowUpModel = mongoose.model(FollowUp.name, FollowUpSchema);
const SiteVisitModel = mongoose.model(SiteVisit.name, SiteVisitSchema);
const BookingModel = mongoose.model(Booking.name, BookingSchema);
const BookingPaymentModel = mongoose.model(BookingPayment.name, BookingPaymentSchema);
const SupportTicketModel = mongoose.model(SupportTicket.name, SupportTicketSchema);
const ConstructionUpdateModel = mongoose.model(ConstructionUpdate.name, ConstructionUpdateSchema);
const ConstructionMilestoneModel = mongoose.model(
  ConstructionMilestone.name,
  ConstructionMilestoneSchema,
);

async function main() {
  const uri = process.env.MONGODB_URI || process.env.DATABASE_URL;
  if (!uri) throw new Error('MONGODB_URI or DATABASE_URL is required');
  await mongoose.connect(uri);
  console.log('Connected to MongoDB. Seeding Shyam Group Real Estate Platform...');

  // 1. Seed Permissions
  const permissionEntries = Object.values(PermissionCode).map((code) => ({
    code,
    name: code.replace('.', ' ').replace(/_/g, ' ').toUpperCase(),
    module: code.split('.')[0].toUpperCase(),
  }));

  for (const perm of permissionEntries) {
    await PermissionModel.findOneAndUpdate({ code: perm.code }, perm, {
      upsert: true,
      new: true,
    });
  }
  const allPermissions = await PermissionModel.find().lean();
  const permByCode = new Map(allPermissions.map((p) => [p.code, p._id]));

  // 2. Seed System & Custom Roles
  const rolePermissionsMap: Record<RoleCode, PermissionCode[]> = {
    [RoleCode.HEAD_OFFICE]: Object.values(PermissionCode),
    [RoleCode.PROJECT_MANAGER]: [
      PermissionCode.PROJECTS_MANAGE,
      PermissionCode.UNITS_MANAGE,
      PermissionCode.LEADS_VIEW_ASSIGNED_SITES,
      PermissionCode.LEADS_CREATE,
      PermissionCode.LEADS_ASSIGN,
      PermissionCode.LEADS_IMPORT_EXPORT,
      PermissionCode.CROSS_SITE_VIEW,
      PermissionCode.EMPLOYEES_MANAGE,
      PermissionCode.ATTENDANCE_APPROVE,
      PermissionCode.TARGETS_MANAGE,
      PermissionCode.CONSTRUCTION_MANAGE,
      PermissionCode.CONSTRUCTION_UPDATE,
      PermissionCode.SECURITY_LOGS_VIEW,
    ],
    [RoleCode.SITE_MANAGER]: [
      PermissionCode.UNITS_MANAGE,
      PermissionCode.LEADS_VIEW_ASSIGNED_SITES,
      PermissionCode.LEADS_CREATE,
      PermissionCode.LEADS_ASSIGN,
      PermissionCode.LEADS_IMPORT_EXPORT,
      PermissionCode.CROSS_SITE_VIEW,
      PermissionCode.ATTENDANCE_APPROVE,
      PermissionCode.TARGETS_MANAGE,
      PermissionCode.CONSTRUCTION_MANAGE,
      PermissionCode.CONSTRUCTION_UPDATE,
    ],
    [RoleCode.TEAM_LEADER]: [
      PermissionCode.LEADS_VIEW_ASSIGNED_SITES,
      PermissionCode.LEADS_CREATE,
      PermissionCode.LEADS_ASSIGN,
      PermissionCode.CROSS_SITE_VIEW,
      PermissionCode.TARGETS_MANAGE,
    ],
    [RoleCode.SALES_EXECUTIVE]: [
      PermissionCode.LEADS_VIEW_ASSIGNED_SITES,
      PermissionCode.LEADS_CREATE,
      PermissionCode.CROSS_SITE_VIEW,
    ],
    [RoleCode.CONTRACTOR]: [
      PermissionCode.CONSTRUCTION_UPDATE,
    ],
  };

  const roleRecords: Record<string, mongoose.Types.ObjectId> = {};
  for (const code of Object.values(RoleCode)) {
    const role = await RoleModel.findOneAndUpdate(
      { code },
      {
        $set: { name: ROLE_LABELS[code] },
        $setOnInsert: {
          code,
          description: `${ROLE_LABELS[code]} system role`,
          isSystem: true,
        },
      },
      { upsert: true, new: true },
    );
    roleRecords[code] = role._id;

    for (const pCode of rolePermissionsMap[code]) {
      const permId = permByCode.get(pCode);
      if (permId) {
        await RolePermissionModel.findOneAndUpdate(
          { roleId: role._id, permissionId: permId },
          { $setOnInsert: { roleId: role._id, permissionId: permId } },
          { upsert: true },
        );
      }
    }
  }

  const customRoles = [
    {
      code: 'MARKETING_MANAGER',
      name: 'Marketing Manager',
      description: 'Views leads across all 15+ sites, imports/exports campaigns, tracks cross-site attribution',
      perms: [
        PermissionCode.PROJECTS_VIEW_ALL,
        PermissionCode.LEADS_VIEW_ALL_SITES,
        PermissionCode.LEADS_CREATE,
        PermissionCode.LEADS_IMPORT_EXPORT,
        PermissionCode.CROSS_SITE_VIEW,
      ],
    },
    {
      code: 'SUPPORT_EXECUTIVE',
      name: 'Customer Support',
      description: 'Views assigned sites and full customer 360 history to handle buyer inquiries',
      perms: [PermissionCode.LEADS_VIEW_ASSIGNED_SITES, PermissionCode.CROSS_SITE_VIEW],
    },
    {
      code: 'SALES_COORDINATOR',
      name: 'Sales Coordinator',
      description: 'Manages lead assignment, unit availability, and follow-up tracking for assigned sites',
      perms: [
        PermissionCode.UNITS_MANAGE,
        PermissionCode.LEADS_VIEW_ASSIGNED_SITES,
        PermissionCode.LEADS_CREATE,
        PermissionCode.LEADS_ASSIGN,
        PermissionCode.CROSS_SITE_VIEW,
      ],
    },
  ];

  for (const cr of customRoles) {
    const role = await RoleModel.findOneAndUpdate(
      { code: cr.code },
      {
        $set: { name: cr.name, description: cr.description },
        $setOnInsert: { code: cr.code, isSystem: false },
      },
      { upsert: true, new: true },
    );
    roleRecords[cr.code] = role._id;
    for (const pCode of cr.perms) {
      const permId = permByCode.get(pCode);
      if (permId) {
        await RolePermissionModel.findOneAndUpdate(
          { roleId: role._id, permissionId: permId },
          { $setOnInsert: { roleId: role._id, permissionId: permId } },
          { upsert: true },
        );
      }
    }
  }

  // 3. Seed 15 Projects / Sites
  const sitesData = [
    { code: 'SG-SITE-01', name: 'Shyam Residency', location: 'Vesu', city: 'Surat', zone: 'South Surat', propertyType: 'RESIDENTIAL', status: 'ONGOING' },
    { code: 'SG-SITE-02', name: 'Shyam Greens', location: 'Adajan', city: 'Surat', zone: 'West Surat', propertyType: 'RESIDENTIAL', status: 'ONGOING' },
    { code: 'SG-SITE-03', name: 'Shyam Heights', location: 'Pal', city: 'Surat', zone: 'West Surat', propertyType: 'RESIDENTIAL', status: 'READY_TO_MOVE' },
    { code: 'SG-SITE-04', name: 'Shyam Skyline', location: 'VIP Road', city: 'Surat', zone: 'South Surat', propertyType: 'MIXED', status: 'ONGOING' },
    { code: 'SG-SITE-05', name: 'Shyam Meadows', location: 'Dumas Road', city: 'Surat', zone: 'South Surat', propertyType: 'RESIDENTIAL', status: 'UPCOMING' },
    { code: 'SG-SITE-06', name: 'Shyam Sapphire', location: 'Piplod', city: 'Surat', zone: 'South Surat', propertyType: 'RESIDENTIAL', status: 'ONGOING' },
    { code: 'SG-SITE-07', name: 'Shyam Avenue', location: 'Althan', city: 'Surat', zone: 'South Surat', propertyType: 'COMMERCIAL', status: 'READY_TO_MOVE' },
    { code: 'SG-SITE-08', name: 'Shyam Crest', location: 'Gota', city: 'Ahmedabad', zone: 'North West', propertyType: 'RESIDENTIAL', status: 'ONGOING' },
    { code: 'SG-SITE-09', name: 'Shyam Horizon', location: 'Sindhu Bhavan Road', city: 'Ahmedabad', zone: 'West', propertyType: 'MIXED', status: 'ONGOING' },
    { code: 'SG-SITE-10', name: 'Shyam Plaza', location: 'Prahlad Nagar', city: 'Ahmedabad', zone: 'West', propertyType: 'COMMERCIAL', status: 'READY_TO_MOVE' },
    { code: 'SG-SITE-11', name: 'Shyam Enclave', location: 'Bopal', city: 'Ahmedabad', zone: 'West', propertyType: 'RESIDENTIAL', status: 'ONGOING' },
    { code: 'SG-SITE-12', name: 'Shyam Courtyard', location: 'Alkapuri', city: 'Vadodara', zone: 'Central', propertyType: 'RESIDENTIAL', status: 'ONGOING' },
    { code: 'SG-SITE-13', name: 'Shyam Vista', location: 'Gotri', city: 'Vadodara', zone: 'West', propertyType: 'RESIDENTIAL', status: 'UPCOMING' },
    { code: 'SG-SITE-14', name: 'Shyam Heritage', location: 'Jahangirpura', city: 'Surat', zone: 'North West', propertyType: PropertyType.PLOT, status: 'ONGOING' },
    { code: 'SG-SITE-15', name: 'Shyam Emerald', location: 'Bhatar', city: 'Surat', zone: 'Central', propertyType: 'RESIDENTIAL', status: 'READY_TO_MOVE' },
  ];

  const projects: any[] = [];
  for (let idx = 0; idx < sitesData.length; idx++) {
    const s = sitesData[idx];
    const project = await ProjectModel.findOneAndUpdate(
      { code: s.code },
      {
        $set: s,
        $setOnInsert: {
          reraNumber: `PR/GJ/SURAT/${2025 + (idx % 2)}/00${idx + 10}`,
          expectedCompletion: '2027-12',
          description: `${s.name} — Premium ${s.propertyType.toLowerCase()} development at ${s.location}, ${s.city}.`,
          amenitiesJson: JSON.stringify(['Clubhouse', '24x7 Security', 'Landscaped Garden', 'Gym', 'EV Charging']),
          isActive: true,
        },
      },
      { upsert: true, new: true },
    );
    projects.push(project);

    const existingTowers = await TowerModel.countDocuments({ projectId: project._id });
    if (existingTowers === 0) {
      for (const tc of ['A', 'B']) {
        const tower = await TowerModel.create({
          projectId: project._id,
          name: `Tower ${tc}`,
          code: tc,
          totalFloors: 5,
          unitsPerFloor: 4,
        });

        const unitConfigs = [UnitType.TWO_BHK, UnitType.THREE_BHK, UnitType.FOUR_BHK, UnitType.ONE_BHK];
        const statusPool = [
          UnitStatus.AVAILABLE,
          UnitStatus.AVAILABLE,
          UnitStatus.AVAILABLE,
          UnitStatus.BOOKED,
          UnitStatus.SOLD,
        ];

        for (let floor = 1; floor <= 3; floor++) {
          for (let pos = 1; pos <= 4; pos++) {
            const unitType = unitConfigs[(pos - 1) % unitConfigs.length];
            const basePrice =
              unitType === UnitType.ONE_BHK
                ? 3200000
                : unitType === UnitType.TWO_BHK
                ? 4800000
                : unitType === UnitType.THREE_BHK
                ? 7200000
                : 9800000;
            const floorRise = (floor - 1) * 75000;
            const plc = pos === 1 ? 150000 : 0;
            const gstPercent = 5;
            const totalPrice = (basePrice + floorRise + plc) * (1 + gstPercent / 100);
            const status = statusPool[(floor + pos + idx) % statusPool.length];

            await UnitModel.create({
              projectId: project._id,
              towerId: tower._id,
              unitNumber: `${tc}-${floor}0${pos}`,
              floorNumber: floor,
              unitType,
              carpetAreaSqFt:
                unitType === UnitType.ONE_BHK ? 580 : unitType === UnitType.TWO_BHK ? 850 : unitType === UnitType.THREE_BHK ? 1220 : 1650,
              superBuiltUpSqFt:
                unitType === UnitType.ONE_BHK ? 820 : unitType === UnitType.TWO_BHK ? 1180 : unitType === UnitType.THREE_BHK ? 1680 : 2250,
              facing: pos % 2 === 0 ? 'EAST' : 'NORTH',
              basePrice,
              floorRiseAmount: floorRise,
              plcAmount: plc,
              gstPercent,
              totalPrice,
              status,
            });
          }
        }
      }

      await ProjectOfferModel.create({
        projectId: project._id,
        title: 'Early Bird Zero Floor-Rise Offer',
        description: 'Special booking discount valid on select 2BHK and 3BHK residences.',
        discountType: 'FLAT',
        discountValue: 150000,
        validFrom: new Date('2026-12-01'),
        validTo: new Date('2027-03-31'),
        isActive: true,
      });
    }
  }

  // 4. Seed Employees
  const passwordHash = await bcrypt.hash('Password@123', 10);
  const usersSeed = [
    { employeeCode: 'SG-EMP-0001', fullName: 'Vikram Shyam (Director)', email: 'headoffice@shyamgroup.com', phone: '+919800000001', designation: 'Managing Director', roleCode: RoleCode.HEAD_OFFICE, siteIndices: projects.map((_, i) => i) },
    { employeeCode: 'SG-EMP-0002', fullName: 'Aarav Mehta', email: 'pm@shyamgroup.com', phone: '+919800000002', designation: 'Senior Project Manager', roleCode: RoleCode.PROJECT_MANAGER, siteIndices: [0, 1, 2, 3] },
    { employeeCode: 'SG-EMP-0003', fullName: 'Neha Desai', email: 'sitemanager@shyamgroup.com', phone: '+919800000003', designation: 'Site Manager - Vesu & Adajan', roleCode: RoleCode.SITE_MANAGER, siteIndices: [0, 1] },
    { employeeCode: 'SG-EMP-0004', fullName: 'Rohan Joshi', email: 'tl@shyamgroup.com', phone: '+919800000004', designation: 'Sales Team Leader', roleCode: RoleCode.TEAM_LEADER, siteIndices: [0, 1, 2] },
    { employeeCode: 'SG-EMP-0005', fullName: 'Priya Shah', email: 'sales1@shyamgroup.com', phone: '+919800000005', designation: 'Senior Sales Executive', roleCode: RoleCode.SALES_EXECUTIVE, siteIndices: [0] },
    { employeeCode: 'SG-EMP-0006', fullName: 'Karan Patel', email: 'sales2@shyamgroup.com', phone: '+919800000006', designation: 'Sales Executive', roleCode: RoleCode.SALES_EXECUTIVE, siteIndices: [1, 2] },
    { employeeCode: 'SG-EMP-0007', fullName: 'Sneha Kulkarni', email: 'marketing@shyamgroup.com', phone: '+919800000007', designation: 'Marketing & Lead Manager', roleCode: 'MARKETING_MANAGER', siteIndices: projects.map((_, i) => i) },
    { employeeCode: 'SG-EMP-0008', fullName: 'Devendra Rana', email: 'support@shyamgroup.com', phone: '+919800000008', designation: 'Customer Support Desk', roleCode: 'SUPPORT_EXECUTIVE', siteIndices: [0, 1, 2, 3, 4] },
    { employeeCode: 'SG-EMP-0009', fullName: 'Anjali Verma', email: 'coordinator@shyamgroup.com', phone: '+919800000009', designation: 'Sales & Inventory Coordinator', roleCode: 'SALES_COORDINATOR', siteIndices: [0, 1, 2, 3] },
    { employeeCode: 'SG-EMP-0010', fullName: 'Ramesh Patel (Contractor)', email: 'contractor@shyamgroup.com', phone: '+919800000010', designation: 'Civil Contractor / Builder', roleCode: RoleCode.CONTRACTOR, siteIndices: [0, 1, 2, 3, 4] },
  ];

  const userByEmail = new Map<string, any>();
  for (const u of usersSeed) {
    const user = await UserModel.findOneAndUpdate(
      { email: u.email },
      {
        $set: { fullName: u.fullName, roleId: roleRecords[u.roleCode] },
        $setOnInsert: {
          employeeCode: u.employeeCode,
          email: u.email,
          phone: u.phone,
          designation: u.designation,
          passwordHash,
          isActive: true,
        },
      },
      { upsert: true, new: true },
    );
    userByEmail.set(u.email, user);

    for (const sIdx of u.siteIndices) {
      await UserSiteAccessModel.findOneAndUpdate(
        { userId: user._id, projectId: projects[sIdx]._id },
        { $setOnInsert: { userId: user._id, projectId: projects[sIdx]._id, assignedAt: new Date() } },
        { upsert: true },
      );
    }
  }

  const tl = userByEmail.get('tl@shyamgroup.com');
  const sm = userByEmail.get('sitemanager@shyamgroup.com');
  const sales1 = userByEmail.get('sales1@shyamgroup.com');
  const sales2 = userByEmail.get('sales2@shyamgroup.com');
  if (tl && sales1 && sales2) {
    await UserModel.updateMany({ _id: { $in: [sales1._id, sales2._id] } }, { $set: { managerId: tl._id } });
  }
  if (sm && tl) {
    await UserModel.updateOne({ _id: tl._id }, { $set: { managerId: sm._id } });
  }

  // 5. Lead Sources & Dynamic Stages
  const sourcesSeed = [
    { code: 'WEBSITE', name: 'Project Website' },
    { code: 'FACEBOOK', name: 'Facebook Ads' },
    { code: 'INSTAGRAM', name: 'Instagram Ads' },
    { code: 'WALK_IN', name: 'Site Walk-in' },
    { code: 'CHANNEL_PARTNER', name: 'Channel Partner / Broker' },
    { code: 'REFERRAL', name: 'Customer Referral' },
    { code: 'HOARDING', name: 'Outdoor Hoarding' },
    { code: 'COLD_CALL', name: 'Outbound Call' },
    { code: 'CSV_IMPORT', name: 'Bulk Import' },
  ];
  for (const src of sourcesSeed) {
    await LeadSourceModel.findOneAndUpdate(
      { code: src.code },
      { $set: { name: src.name }, $setOnInsert: { code: src.code, isActive: true } },
      { upsert: true },
    );
  }
  const websiteSource = await LeadSourceModel.findOne({ code: 'WEBSITE' });
  const fbSource = await LeadSourceModel.findOne({ code: 'FACEBOOK' });
  const walkInSource = await LeadSourceModel.findOne({ code: 'WALK_IN' });

  const stageCount = await PipelineStageConfigModel.countDocuments();
  if (stageCount === 0) {
    const defaultStages = [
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
    await PipelineStageConfigModel.insertMany(defaultStages);
  }

  // 6. Seed Sample Customers, Leads, Visits, FollowUps, Bookings, Tickets, Construction Updates (if empty)
  const custCount = await CustomerModel.countDocuments();
  if (custCount === 0 && websiteSource && fbSource && walkInSource && sales1 && sales2) {
    const currentMonth = new Date().toISOString().slice(0, 7);
    await SalesTargetModel.create({
      userId: sales1._id,
      projectId: projects[0]._id,
      month: currentMonth,
      leadsTarget: 40,
      visitsTarget: 15,
      bookingsTarget: 4,
    });

    const rajesh = await CustomerModel.create({
      customerCode: 'SG-CUST-00001',
      fullName: 'Rajeshbhai Patel',
      primaryPhone: normalizePhone('9825011223'),
      email: 'rajesh.patel@example.com',
      city: 'Surat',
      preferredBudgetMin: 6500000,
      preferredBudgetMax: 8500000,
      preferredConfig: '3BHK',
      customerType: 'UPGRADER',
    });

    const leadRajesh1 = await LeadModel.create({
      leadCode: 'SG-LD-00001',
      customerId: rajesh._id,
      projectId: projects[0]._id,
      sourceId: walkInSource._id,
      assignedToId: sales1._id,
      createdById: sales1._id,
      stage: PipelineStage.SITE_VISIT,
      status: 'ACTIVE',
      priority: LeadPriority.INTERESTED,
      budgetMin: 6500000,
      budgetMax: 8000000,
      preferredUnitType: '3BHK',
      notesSummary: 'Visited Shyam Residency Tower A sample flat. Liked 3BHK layout, wants East facing.',
      lastContactedAt: new Date(Date.now() - 3 * 86400000),
    });

    await SiteVisitModel.create({
      leadId: leadRajesh1._id,
      customerId: rajesh._id,
      projectId: projects[0]._id,
      attendedById: sales1._id,
      scheduledAt: new Date(Date.now() - 3 * 86400000),
      visitedAt: new Date(Date.now() - 3 * 86400000),
      status: 'COMPLETED',
      budgetDiscussed: 7400000,
      discussionSummary: 'Tour of 3BHK sample flat at Shyam Residency.',
      feedback: 'Very positive on floor plan.',
    });

    await InteractionLogModel.create({
      customerId: rajesh._id,
      leadId: leadRajesh1._id,
      projectId: projects[0]._id,
      employeeId: sales1._id,
      channel: 'CALL',
      direction: 'OUTBOUND',
      outcome: 'CONNECTED',
      summary: 'Discussed East-facing 3BHK on 3rd floor and early bird offer.',
      durationSeconds: 320,
    });

    const leadRajesh2 = await LeadModel.create({
      leadCode: 'SG-LD-00002',
      customerId: rajesh._id,
      projectId: projects[1]._id,
      sourceId: fbSource._id,
      assignedToId: sales2._id,
      createdById: sm?._id ?? sales2._id,
      stage: PipelineStage.FOLLOW_UP,
      status: 'ACTIVE',
      priority: LeadPriority.CALL_LATER,
      budgetMin: 7000000,
      budgetMax: 8500000,
      preferredUnitType: '3BHK',
      isCrossSiteRevisit: true,
      notesSummary: 'Inquired via Facebook Ads for Shyam Greens. Auto-linked to SG-CUST-00001.',
      nextFollowUpAt: new Date(Date.now() + 2 * 3600000),
    });

    await FollowUpModel.create({
      leadId: leadRajesh2._id,
      customerId: rajesh._id,
      projectId: projects[1]._id,
      assignedToId: sales2._id,
      scheduledAt: new Date(Date.now() + 2 * 3600000),
      status: 'PENDING',
      channel: 'CALL',
      notes: 'Confirm Shyam Greens weekend site visit.',
    });

    const meera = await CustomerModel.create({
      customerCode: 'SG-CUST-00002',
      fullName: 'Meera Desai',
      primaryPhone: normalizePhone('9898012345'),
      email: 'meera.desai@example.com',
      city: 'Surat',
      preferredBudgetMin: 4500000,
      preferredBudgetMax: 5500000,
      preferredConfig: '2BHK',
      customerType: 'FIRST_TIME_BUYER',
    });

    const leadMeera = await LeadModel.create({
      leadCode: 'SG-LD-00003',
      customerId: meera._id,
      projectId: projects[0]._id,
      sourceId: websiteSource._id,
      assignedToId: sales1._id,
      stage: PipelineStage.CONTACTED,
      status: 'ACTIVE',
      priority: LeadPriority.CALL_LATER,
      budgetMin: 4500000,
      budgetMax: 5500000,
      preferredUnitType: '2BHK',
      notesSummary: 'Interested in 2BHK near Vesu school belt.',
      nextFollowUpAt: new Date(Date.now() - 3600000),
    });

    await FollowUpModel.create({
      leadId: leadMeera._id,
      customerId: meera._id,
      projectId: projects[0]._id,
      assignedToId: sales1._id,
      scheduledAt: new Date(Date.now() - 3600000),
      status: 'MISSED',
      channel: 'CALL',
      notes: 'Share 2BHK brochure and schedule Sunday site visit.',
    });

    await DailyTaskModel.create({
      userId: sales1._id,
      leadId: leadMeera._id,
      projectId: projects[0]._id,
      title: 'Call Meera Desai for Sunday 2BHK Site Visit',
      dueDate: new Date(),
      status: 'PENDING',
      priority: 'HIGH',
    });

    const todayStr = new Date().toISOString().slice(0, 10);
    for (const emp of [sales1, sales2, tl, sm]) {
      if (!emp) continue;
      await AttendanceModel.findOneAndUpdate(
        { userId: emp._id, date: todayStr },
        {
          $setOnInsert: {
            userId: emp._id,
            projectId: projects[0]._id,
            date: todayStr,
            checkInAt: new Date(Date.now() - 4 * 3600000),
            status: 'PRESENT',
            locationTag: 'Vesu Site Office',
          },
        },
        { upsert: true },
      );
    }

    if (sales2 && sm) {
      await LeaveRequestModel.create({
        userId: sales2._id,
        startDate: todayStr,
        endDate: todayStr,
        leaveType: 'CASUAL',
        reason: 'Family function in Ahmedabad',
        status: 'PENDING',
      });
    }

    // Seed sample Booking, Ticket & Construction Update
    const kavita = await CustomerModel.create({
      customerCode: 'SG-CUST-00003',
      fullName: 'Kavita Nair',
      primaryPhone: normalizePhone('9879044556'),
      email: 'kavita.nair@example.com',
      city: 'Ahmedabad',
      preferredBudgetMin: 6800000,
      preferredBudgetMax: 8200000,
      preferredConfig: '3BHK',
      customerType: 'UPGRADER',
    });

    const leadKavita = await LeadModel.create({
      leadCode: 'SG-LD-00004',
      customerId: kavita._id,
      projectId: projects[7]._id,
      sourceId: websiteSource._id,
      assignedToId: tl?._id || sales1._id,
      stage: PipelineStage.BOOKING,
      status: 'WON',
      priority: LeadPriority.INTERESTED,
      preferredUnitType: '3BHK',
      notesSummary: 'Booked 3BHK in Shyam Crest Gota.',
    });

    await PipelineStageHistoryModel.create({
      leadId: leadKavita._id,
      fromStage: PipelineStage.NEW_LEAD,
      toStage: PipelineStage.BOOKING,
      changedById: tl?._id || sales1._id,
      note: 'Unit booked',
    });

    const unitGota = await UnitModel.findOne({ projectId: projects[7]._id });
    if (unitGota) {
      await BookingModel.create({
        bookingCode: 'SG-BK-00001',
        customerId: kavita._id,
        leadId: leadKavita._id,
        projectId: projects[7]._id,
        unitId: unitGota._id,
        executiveId: tl?._id || sales1._id,
        totalDealAmount: 0,
        bookingAmount: 0,
        paidAmount: 0,
        status: 'CONFIRMED',
        agreementStatus: 'SENT',
        kycPanVerified: true,
        kycAadhaarDone: true,
        allotmentIssued: true,
      });
      await UnitModel.updateOne(
        { _id: unitGota._id },
        { $set: { status: UnitStatus.BOOKED, buyerCustomerId: kavita._id } },
      );
    }

    await SupportTicketModel.create({
      ticketCode: 'SG-TKT-0001',
      customerId: kavita._id,
      projectId: projects[7]._id,
      assignedToId: userByEmail.get('support@shyamgroup.com')?._id || sm?._id,
      category: 'DOCUMENT',
      subject: 'Need Bank NOC & RERA Registration Copy',
      description: 'Customer requested stamped NOC copy for home loan.',
      priority: 'HIGH',
      status: 'IN_PROGRESS',
      slaDueAt: new Date(Date.now() + 8 * 3600000),
    });

    await ConstructionUpdateModel.create({
      projectId: projects[0]._id,
      milestoneTitle: '5th Floor RCC Slab Completed',
      floorRange: 'Floors 1-5',
      progressPercent: 68,
      expectedCompletion: '2027-09',
      summary: 'Tower A & B 5th slab casting completed.',
      updatedByName: 'Aarav Mehta (Senior PM)',
    });
  }

  // 6b. Idempotently enrich Customers, Leads (across all stages & sources), Overdue Follow-ups & Support Tickets
  const igSource = await LeadSourceModel.findOne({ code: 'INSTAGRAM' });
  const cpSource = await LeadSourceModel.findOne({ code: 'CHANNEL_PARTNER' });
  const refSource = await LeadSourceModel.findOne({ code: 'REFERRAL' });
  const hoardSource = await LeadSourceModel.findOne({ code: 'HOARDING' });
  const callSource = await LeadSourceModel.findOne({ code: 'COLD_CALL' });
  const supportUser = userByEmail.get('support@shyamgroup.com');

  const extraCustomersData = [
    { customerCode: 'SG-CUST-00004', fullName: 'Hiteshbhai Desai', phone: '9825144104', email: 'hitesh.desai@example.com', city: 'Surat', preferredConfig: '3BHK', min: 7000000, max: 9000000, customerType: 'UPGRADER' },
    { customerCode: 'SG-CUST-00005', fullName: 'Nisha Shah', phone: '9898244105', email: 'nisha.shah@example.com', city: 'Ahmedabad', preferredConfig: '2BHK', min: 4800000, max: 6000000, customerType: 'FIRST_TIME_BUYER' },
    { customerCode: 'SG-CUST-00006', fullName: 'Pravinbhai Gajjar', phone: '9824044106', email: 'pravin.gajjar@example.com', city: 'Surat', preferredConfig: 'COMMERCIAL', min: 9500000, max: 13500000, customerType: 'INVESTOR' },
    { customerCode: 'SG-CUST-00007', fullName: 'Anjali Mehta', phone: '9879144107', email: 'anjali.mehta@example.com', city: 'Vadodara', preferredConfig: '3BHK', min: 6200000, max: 7800000, customerType: 'FIRST_TIME_BUYER' },
    { customerCode: 'SG-CUST-00008', fullName: 'Kiranbhai Chaudhary', phone: '9825244108', email: 'kiran.c@example.com', city: 'Surat', preferredConfig: 'PLOT', min: 4000000, max: 5500000, customerType: 'INVESTOR' },
    { customerCode: 'SG-CUST-00009', fullName: 'Sneha Trivedi', phone: '9898344109', email: 'sneha.trivedi@example.com', city: 'Ahmedabad', preferredConfig: '4BHK', min: 11000000, max: 15000000, customerType: 'UPGRADER' },
    { customerCode: 'SG-CUST-00010', fullName: 'Maheshbhai Parmar', phone: '9824144110', email: 'mahesh.parmar@example.com', city: 'Surat', preferredConfig: 'INDUSTRIAL', min: 12000000, max: 18000000, customerType: 'INVESTOR' },
    { customerCode: 'SG-CUST-00011', fullName: 'Divya Joshi', phone: '9879244111', email: 'divya.joshi@example.com', city: 'Surat', preferredConfig: '2BHK', min: 4500000, max: 5400000, customerType: 'FIRST_TIME_BUYER' },
    { customerCode: 'SG-CUST-00012', fullName: 'Sandeep Agarwal', phone: '9825344112', email: 'sandeep.ag@example.com', city: 'Ahmedabad', preferredConfig: '3BHK', min: 7200000, max: 8800000, customerType: 'NRI' },
  ];

  const custByCode = new Map<string, any>();
  const existingCusts = await CustomerModel.find().lean();
  for (const c of existingCusts) custByCode.set(c.customerCode, c);

  for (const ec of extraCustomersData) {
    if (custByCode.has(ec.customerCode)) continue;
    const created = await CustomerModel.findOneAndUpdate(
      { customerCode: ec.customerCode },
      {
        $setOnInsert: {
          customerCode: ec.customerCode,
          fullName: ec.fullName,
          primaryPhone: normalizePhone(ec.phone),
          email: ec.email,
          city: ec.city,
          preferredConfig: ec.preferredConfig,
          preferredBudgetMin: ec.min,
          preferredBudgetMax: ec.max,
          customerType: ec.customerType,
        },
      },
      { upsert: true, new: true },
    ).lean();
    custByCode.set(ec.customerCode, created);
  }

  const extraLeadsData = [
    { code: 'SG-LD-00005', cust: 'SG-CUST-00004', projIdx: 0, src: igSource || fbSource, assign: sales1, stage: PipelineStage.NEW_LEAD, status: 'ACTIVE', prio: LeadPriority.INTERESTED, cfg: '3BHK', bMin: 7000000, bMax: 8800000, notes: 'Requested brochure & floor plan for Shyam Residency.' },
    { code: 'SG-LD-00006', cust: 'SG-CUST-00005', projIdx: 7, src: cpSource || websiteSource, assign: tl || sales1, stage: PipelineStage.INTERESTED, status: 'ACTIVE', prio: LeadPriority.INTERESTED, cfg: '2BHK', bMin: 4800000, bMax: 6000000, notes: 'Looking for Vastu-compliant 2BHK in Gota.' },
    { code: 'SG-LD-00007', cust: 'SG-CUST-00006', projIdx: 6, src: hoardSource || walkInSource, assign: sales1, stage: PipelineStage.NEGOTIATION, status: 'ACTIVE', prio: LeadPriority.INTERESTED, cfg: 'COMMERCIAL', bMin: 9500000, bMax: 13000000, notes: 'Main road facing showroom unit shortlisted at Shyam Avenue.' },
    { code: 'SG-LD-00008', cust: 'SG-CUST-00007', projIdx: 11, src: refSource || websiteSource, assign: tl || sales2, stage: PipelineStage.AGREEMENT, status: 'WON', prio: LeadPriority.INTERESTED, cfg: '3BHK', bMin: 6200000, bMax: 7800000, notes: 'Referred by existing buyer; agreement drafting initiated.' },
    { code: 'SG-LD-00009', cust: 'SG-CUST-00008', projIdx: 13, src: walkInSource, assign: sales2, stage: PipelineStage.PAYMENT, status: 'WON', prio: LeadPriority.INTERESTED, cfg: 'PLOT', bMin: 4200000, bMax: 5200000, notes: 'Corner plot finalized at Shyam Heritage.' },
    { code: 'SG-LD-00010', cust: 'SG-CUST-00009', projIdx: 2, src: fbSource || websiteSource, assign: sales1, stage: PipelineStage.CLOSED, status: 'WON', prio: LeadPriority.INTERESTED, cfg: '4BHK', bMin: 11500000, bMax: 14500000, notes: 'Shyam Heights 4BHK allotment and possession paperwork done.' },
    { code: 'SG-LD-00011', cust: 'SG-CUST-00010', projIdx: 14, src: callSource || walkInSource, assign: sales2, stage: PipelineStage.SITE_VISIT, status: 'ACTIVE', prio: LeadPriority.CALL_LATER, cfg: '3BHK', bMin: 8000000, bMax: 10500000, notes: 'Visited Shyam Emerald sample flat; asked to call next Tuesday.' },
    { code: 'SG-LD-00012', cust: 'SG-CUST-00011', projIdx: 1, src: igSource || websiteSource, assign: sales2, stage: PipelineStage.LOST, status: 'LOST', prio: LeadPriority.NOT_INTERESTED, cfg: '2BHK', bMin: 4500000, bMax: 5200000, notes: 'Opted for resale apartment near workplace.', lostReason: 'Budget and commute distance mismatch' },
    { code: 'SG-LD-00013', cust: 'SG-CUST-00012', projIdx: 0, src: refSource || websiteSource, assign: sales1, stage: PipelineStage.BOOKING, status: 'WON', prio: LeadPriority.INTERESTED, cfg: '3BHK', bMin: 7200000, bMax: 8600000, notes: 'NRI family finalized 3BHK unit at Shyam Residency Tower B.' },
    { code: 'SG-LD-00014', cust: 'SG-CUST-00004', projIdx: 3, src: websiteSource, assign: tl || sales1, stage: PipelineStage.FOLLOW_UP, status: 'ACTIVE', prio: LeadPriority.CALL_LATER, cfg: '3BHK', bMin: 7500000, bMax: 9200000, notes: 'Cross-site inquiry comparing Shyam Skyline with Shyam Residency.', crossSite: true },
  ];

  for (const el of extraLeadsData) {
    const cust = custByCode.get(el.cust);
    const proj = projects[el.projIdx];
    const src = el.src || websiteSource || fbSource || walkInSource;
    if (!cust || !proj || !src) continue;
    await LeadModel.findOneAndUpdate(
      { leadCode: el.code },
      {
        $setOnInsert: {
          leadCode: el.code,
          customerId: cust._id,
          projectId: proj._id,
          sourceId: src._id,
          assignedToId: el.assign?._id || sales1?._id || null,
          createdById: sm?._id || sales1?._id || null,
          stage: el.stage,
          status: el.status,
          priority: el.prio,
          budgetMin: el.bMin,
          budgetMax: el.bMax,
          preferredUnitType: el.cfg,
          isCrossSiteRevisit: Boolean(el.crossSite),
          notesSummary: el.notes,
          lostReason: el.lostReason,
        },
      },
      { upsert: true },
    );
  }

  // Ensure sales1 always has at least one active MISSED / overdue follow-up for desk reminder demo & E2E
  if (sales1 && custByCode.get('SG-CUST-00002') && projects[0]) {
    const sales1MissedCount = await FollowUpModel.countDocuments({
      assignedToId: sales1._id,
      status: { $in: ['MISSED', 'PENDING'] },
      scheduledAt: { $lt: new Date() },
    });
    if (sales1MissedCount === 0) {
      const targetLead =
        (await LeadModel.findOne({ assignedToId: sales1._id }).lean()) ||
        (await LeadModel.findOne().lean());
      if (targetLead) {
        await FollowUpModel.create({
          leadId: targetLead._id,
          customerId: targetLead.customerId,
          projectId: targetLead.projectId,
          assignedToId: sales1._id,
          scheduledAt: new Date(Date.now() - 2 * 3600000),
          status: 'MISSED',
          channel: 'CALL',
          notes: 'Follow up with buyer on site visit confirmation & brochure review.',
        });
      }
    }
  }

  // Ensure at least 3 realistic Support Tickets exist
  const extraTickets = [
    {
      ticketCode: 'SG-TKT-0002',
      cust: 'SG-CUST-00001',
      projIdx: 0,
      category: 'SERVICE_REQUEST',
      subject: 'Covered Car Parking Slot Allotment Confirmation',
      description: 'Requested basement stilt parking slot confirmation letter for Tower A.',
      priority: 'MEDIUM',
      status: 'OPEN',
    },
    {
      ticketCode: 'SG-TKT-0003',
      cust: 'SG-CUST-00008',
      projIdx: 13,
      category: 'DOCUMENT',
      subject: '7/12 Extract & NA Order Copy Request',
      description: 'Requested attested copy of NA & layout sanction plan for legal verification.',
      priority: 'URGENT',
      status: 'IN_PROGRESS',
    },
    {
      ticketCode: 'SG-TKT-0004',
      cust: 'SG-CUST-00009',
      projIdx: 2,
      category: 'SITE_DEFECT',
      subject: 'Main Door Frame Polish Touch-up Before Possession',
      description: 'Minor teak polish touch-up requested prior to final key handover.',
      priority: 'LOW',
      status: 'RESOLVED',
      resolutionNote: 'Site engineer completed polish work and buyer signed inspection slip.',
    },
  ];
  for (const tk of extraTickets) {
    const c = custByCode.get(tk.cust);
    const p = projects[tk.projIdx];
    if (!c || !p) continue;
    await SupportTicketModel.findOneAndUpdate(
      { ticketCode: tk.ticketCode },
      {
        $setOnInsert: {
          ticketCode: tk.ticketCode,
          customerId: c._id,
          projectId: p._id,
          assignedToId: supportUser?._id || sm?._id || null,
          category: tk.category,
          subject: tk.subject,
          description: tk.description,
          priority: tk.priority,
          status: tk.status,
          resolutionNote: tk.resolutionNote,
          slaDueAt: new Date(Date.now() + 24 * 3600000),
          resolvedAt: tk.status === 'RESOLVED' ? new Date() : null,
        },
      },
      { upsert: true },
    );
  }

  // Normalize legacy PLOTTED / RESERVED and legacy LeadPriority values if present
  await LeadModel.updateMany(
    { priority: { $in: ['HOT', 'URGENT'] } },
    { $set: { priority: LeadPriority.INTERESTED } },
  );
  await LeadModel.updateMany(
    { priority: 'WARM' },
    { $set: { priority: LeadPriority.CALL_LATER } },
  );
  await LeadModel.updateMany(
    { priority: 'COLD' },
    { $set: { priority: LeadPriority.NOT_INTERESTED } },
  );
  await ProjectModel.updateMany({ propertyType: 'PLOTTED' }, { $set: { propertyType: PropertyType.PLOT } });
  await UnitModel.updateMany(
    { status: 'RESERVED' },
    { $set: { status: UnitStatus.AVAILABLE, reservedForLeadId: null, reservedUntil: null } },
  );

  // Ensure Booked / Sold units carry buyer details for Unit Inspector
  const activeBookings = await BookingModel.find({ status: { $ne: 'CANCELLED' } })
    .select('unitId customerId')
    .lean();
  for (const bk of activeBookings) {
    await UnitModel.updateOne(
      { _id: bk.unitId, buyerCustomerId: null },
      { $set: { buyerCustomerId: bk.customerId } },
    );
  }
  const allCustomers = await CustomerModel.find().sort({ customerCode: 1 }).select('_id').lean();
  if (allCustomers.length > 0) {
    const unlinkedUnits = await UnitModel.find({
      status: { $in: [UnitStatus.BOOKED, UnitStatus.SOLD] },
      $or: [{ buyerCustomerId: null }, { buyerCustomerId: { $exists: false } }],
    })
      .select('_id')
      .lean();
    for (let i = 0; i < unlinkedUnits.length; i++) {
      const cust = allCustomers[i % allCustomers.length];
      await UnitModel.updateOne(
        { _id: unlinkedUnits[i]._id },
        { $set: { buyerCustomerId: cust._id } },
      );
    }
  }

  // Create Booking records for any BOOKED / SOLD units missing an active Booking
  const existingUnitBookings = await BookingModel.find({ status: { $ne: 'CANCELLED' } })
    .select('unitId')
    .lean();
  const bookedUnitIdSet = new Set(existingUnitBookings.map((b) => String(b.unitId)));
  const lastBooking = await BookingModel.findOne()
    .sort({ bookingCode: -1 })
    .select('bookingCode')
    .lean();
  let nextBkNum = lastBooking ? Number(lastBooking.bookingCode.split('-').pop() || '0') + 1 : 1;
  if (!Number.isFinite(nextBkNum) || nextBkNum < 1) nextBkNum = 1;

  const unitsNeedingBooking = await UnitModel.find({
    status: { $in: [UnitStatus.BOOKED, UnitStatus.SOLD] },
    buyerCustomerId: { $ne: null },
  })
    .sort({ projectId: 1, floorNumber: 1, unitNumber: 1 })
    .lean();

  const execPool = [tl?._id, sales1?._id, sales2?._id].filter(Boolean);
  let createdBookingsCount = 0;
  for (let i = 0; i < unitsNeedingBooking.length; i++) {
    const u = unitsNeedingBooking[i];
    if (bookedUnitIdSet.has(String(u._id))) continue;
    const bookingCode = `SG-BK-${String(nextBkNum++).padStart(5, '0')}`;
    const isSold = u.status === UnitStatus.SOLD;
    await BookingModel.create({
      bookingCode,
      customerId: u.buyerCustomerId,
      projectId: u.projectId,
      unitId: u._id,
      executiveId: execPool.length > 0 ? execPool[i % execPool.length] : null,
      totalDealAmount: 0,
      bookingAmount: 0,
      paidAmount: 0,
      status: isSold ? 'COMPLETED' : 'CONFIRMED',
      agreementStatus: isSold ? 'REGISTERED' : 'SENT',
      kycPanVerified: true,
      kycAadhaarDone: isSold,
      allotmentIssued: true,
      notes: isSold
        ? 'Handover & registration completed.'
        : 'Unit allocated and booking confirmed.',
    });
    bookedUnitIdSet.add(String(u._id));
    createdBookingsCount++;
  }
  if (createdBookingsCount > 0) {
    console.log(`Synced ${createdBookingsCount} Booked/Sold units into Booking records.`);
  }

  // Seed realistic weighted ConstructionMilestone stages for SG-SITE-01 if not seeded yet
  const site1 = projects[0];
  const contractorUser = userByEmail.get('contractor@shyamgroup.com');
  if (site1) {
    const existingMs = await ConstructionMilestoneModel.countDocuments({ projectId: site1._id });
    if (existingMs === 0) {
      await ConstructionMilestoneModel.insertMany([
        { projectId: site1._id, order: 1, stageName: 'Site Clearing & Excavation', category: 'CIVIL', weightPercent: 8, totalUnitsWork: 100, completedUnitsWork: 100, unitLabel: '%', completionPercent: 100, status: 'COMPLETED', assignedContractorId: contractorUser?._id || null, lastUpdatedByName: contractorUser?.fullName || 'Ramesh Patel (Contractor)', lastNote: 'Excavation and leveling completed' },
        { projectId: site1._id, order: 2, stageName: 'Foundation & Plinth Work', category: 'STRUCTURE', weightPercent: 14, totalUnitsWork: 100, completedUnitsWork: 100, unitLabel: '%', completionPercent: 100, status: 'COMPLETED', assignedContractorId: contractorUser?._id || null, lastUpdatedByName: contractorUser?.fullName || 'Ramesh Patel (Contractor)', lastNote: 'Plinth beam & waterproofing completed' },
        { projectId: site1._id, order: 3, stageName: 'RCC Structure & Floor Slabs', category: 'STRUCTURE', weightPercent: 25, totalUnitsWork: 5, completedUnitsWork: 5, unitLabel: 'Floors', completionPercent: 100, status: 'COMPLETED', assignedContractorId: contractorUser?._id || null, lastUpdatedByName: contractorUser?.fullName || 'Ramesh Patel (Contractor)', lastNote: 'All 5 RCC slabs completed' },
        { projectId: site1._id, order: 4, stageName: 'Brickwork & Masonry', category: 'CIVIL', weightPercent: 15, totalUnitsWork: 5, completedUnitsWork: 4, unitLabel: 'Floors', completionPercent: 80, status: 'IN_PROGRESS', assignedContractorId: contractorUser?._id || null, lastUpdatedByName: contractorUser?.fullName || 'Ramesh Patel (Contractor)', lastNote: 'Floors 1-4 brickwork completed, 5th floor ongoing' },
        { projectId: site1._id, order: 5, stageName: 'Plumbing, Electrical & Fire MEP', category: 'MEP', weightPercent: 12, totalUnitsWork: 100, completedUnitsWork: 55, unitLabel: '%', completionPercent: 55, status: 'IN_PROGRESS', assignedContractorId: contractorUser?._id || null, lastUpdatedByName: contractorUser?.fullName || 'Ramesh Patel (Contractor)', lastNote: 'Concealed piping & conduits installed up to 3rd floor' },
        { projectId: site1._id, order: 6, stageName: 'Plastering & Waterproofing', category: 'FINISHING', weightPercent: 10, totalUnitsWork: 100, completedUnitsWork: 20, unitLabel: '%', completionPercent: 20, status: 'IN_PROGRESS', assignedContractorId: contractorUser?._id || null, lastUpdatedByName: contractorUser?.fullName || 'Ramesh Patel (Contractor)', lastNote: 'Internal plaster started on 1st floor' },
        { projectId: site1._id, order: 7, stageName: 'Flooring, Doors & Windows', category: 'FINISHING', weightPercent: 10, totalUnitsWork: 100, completedUnitsWork: 0, unitLabel: '%', completionPercent: 0, status: 'PENDING', assignedContractorId: contractorUser?._id || null },
        { projectId: site1._id, order: 8, stageName: 'Painting, Lift & Final Handover', category: 'HANDOVER', weightPercent: 6, totalUnitsWork: 100, completedUnitsWork: 0, unitLabel: '%', completionPercent: 0, status: 'PENDING', assignedContractorId: contractorUser?._id || null },
      ]);
    }
  }

  console.log('MongoDB seed completed successfully! Default login password: Password@123');
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
