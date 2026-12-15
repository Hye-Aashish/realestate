import 'dotenv/config';
import mongoose from 'mongoose';
import * as bcrypt from 'bcryptjs';
import {
  PermissionCode,
  PipelineStage,
  RoleCode,
  ROLE_LABELS,
  UnitStatus,
  UnitType,
  normalizePhone,
} from '@realestate/shared';
import {
  Attendance,
  AttendanceSchema,
  Booking,
  BookingPayment,
  BookingPaymentSchema,
  BookingSchema,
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
    { code: 'SG-SITE-14', name: 'Shyam Heritage', location: 'Jahangirpura', city: 'Surat', zone: 'North West', propertyType: 'PLOTTED', status: 'ONGOING' },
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
          UnitStatus.RESERVED,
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
      revenueTarget: 28000000,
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
      priority: 'HOT',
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
      priority: 'URGENT',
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
      priority: 'WARM',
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
      priority: 'HOT',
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
      const bk = await BookingModel.create({
        bookingCode: 'SG-BK-00001',
        customerId: kavita._id,
        leadId: leadKavita._id,
        projectId: projects[7]._id,
        unitId: unitGota._id,
        executiveId: tl?._id || sales1._id,
        totalDealAmount: 7600000,
        bookingAmount: 500000,
        paidAmount: 1500000,
        status: 'CONFIRMED',
        agreementStatus: 'SENT',
        kycPanVerified: true,
        kycAadhaarDone: true,
        allotmentIssued: true,
      });
      await BookingPaymentModel.create({
        bookingId: bk._id,
        receiptCode: 'SG-RCPT-00001',
        milestone: 'Booking Token',
        amount: 500000,
        paymentMode: 'NEFT',
        referenceNo: 'NEFT-SG-BK-00001',
      });
      await UnitModel.updateOne({ _id: unitGota._id }, { $set: { status: UnitStatus.BOOKED } });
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
