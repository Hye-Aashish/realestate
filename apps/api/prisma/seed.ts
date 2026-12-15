import { PrismaClient } from '@prisma/client';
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

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding Shyam Group Real Estate Platform (Phase 1)...');

  // 1. Seed Permissions
  const permissionEntries = Object.values(PermissionCode).map((code) => ({
    code,
    name: code.replace('.', ' ').replace(/_/g, ' ').toUpperCase(),
    module: code.split('.')[0].toUpperCase(),
  }));

  for (const perm of permissionEntries) {
    await prisma.permission.upsert({
      where: { code: perm.code },
      update: perm,
      create: perm,
    });
  }
  const allPermissions = await prisma.permission.findMany();
  const permByCode = new Map(allPermissions.map((p) => [p.code, p.id]));

  // 2. Seed Roles & RolePermissions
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

  const roleRecords: Record<string, string> = {};
  for (const code of Object.values(RoleCode)) {
    const role = await prisma.role.upsert({
      where: { code },
      update: { name: ROLE_LABELS[code] },
      create: {
        code,
        name: ROLE_LABELS[code],
        description: `${ROLE_LABELS[code]} system role`,
        isSystem: true,
      },
    });
    roleRecords[code] = role.id;

    for (const pCode of rolePermissionsMap[code]) {
      const permId = permByCode.get(pCode);
      if (permId) {
        await prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: role.id, permissionId: permId } },
          update: {},
          create: { roleId: role.id, permissionId: permId },
        });
      }
    }
  }

  // 2B. Additional Realistic Custom Roles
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
      perms: [
        PermissionCode.LEADS_VIEW_ASSIGNED_SITES,
        PermissionCode.CROSS_SITE_VIEW,
      ],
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
    const role = await prisma.role.upsert({
      where: { code: cr.code },
      update: { name: cr.name, description: cr.description },
      create: { code: cr.code, name: cr.name, description: cr.description, isSystem: false },
    });
    roleRecords[cr.code] = role.id;
    for (const pCode of cr.perms) {
      const permId = permByCode.get(pCode);
      if (permId) {
        await prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: role.id, permissionId: permId } },
          update: {},
          create: { roleId: role.id, permissionId: permId },
        });
      }
    }
  }

  // 3. Seed 15 Real Estate Projects / Sites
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
    const project = await prisma.project.upsert({
      where: { code: s.code },
      update: s,
      create: {
        ...s,
        reraNumber: `PR/GJ/SURAT/${2025 + (idx % 2)}/00${idx + 10}`,
        expectedCompletion: '2027-12',
        description: `${s.name} — Premium ${s.propertyType.toLowerCase()} development at ${s.location}, ${s.city}.`,
        amenitiesJson: JSON.stringify(['Clubhouse', '24x7 Security', 'Landscaped Garden', 'Gym', 'EV Charging']),
      },
    });
    projects.push(project);

    // Create 2 Towers & Sample Units for each project if none exist
    const existingTowers = await prisma.tower.count({ where: { projectId: project.id } });
    if (existingTowers === 0) {
      const towerCodes = ['A', 'B'];
      for (const tc of towerCodes) {
        const tower = await prisma.tower.create({
          data: {
            projectId: project.id,
            name: `Tower ${tc}`,
            code: tc,
            totalFloors: 5,
            unitsPerFloor: 4,
          },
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

            await prisma.unit.create({
              data: {
                projectId: project.id,
                towerId: tower.id,
                unitNumber: `${tc}-${floor}0${pos}`,
                floorNumber: floor,
                unitType,
                carpetAreaSqFt: unitType === UnitType.ONE_BHK ? 580 : unitType === UnitType.TWO_BHK ? 850 : unitType === UnitType.THREE_BHK ? 1220 : 1650,
                superBuiltUpSqFt: unitType === UnitType.ONE_BHK ? 820 : unitType === UnitType.TWO_BHK ? 1180 : unitType === UnitType.THREE_BHK ? 1680 : 2250,
                facing: pos % 2 === 0 ? 'EAST' : 'NORTH',
                basePrice,
                floorRiseAmount: floorRise,
                plcAmount: plc,
                gstPercent,
                totalPrice,
                status,
              },
            });
          }
        }
      }

      await prisma.projectOffer.create({
        data: {
          projectId: project.id,
          title: 'Early Bird Zero Floor-Rise Offer',
          description: 'Special booking discount valid on select 2BHK and 3BHK residences.',
          discountType: 'FLAT',
          discountValue: 150000,
          validFrom: new Date('2026-12-01'),
          validTo: new Date('2027-03-31'),
          isActive: true,
        },
      });
    }
  }

  // 4. Seed Employees / Users across all roles
  const passwordHash = await bcrypt.hash('Password@123', 10);

  const usersSeed = [
    {
      employeeCode: 'SG-EMP-0001',
      fullName: 'Vikram Shyam (Director)',
      email: 'headoffice@shyamgroup.com',
      phone: '+919800000001',
      designation: 'Managing Director',
      roleCode: RoleCode.HEAD_OFFICE,
      siteIndices: projects.map((_, i) => i),
    },
    {
      employeeCode: 'SG-EMP-0002',
      fullName: 'Aarav Mehta',
      email: 'pm@shyamgroup.com',
      phone: '+919800000002',
      designation: 'Senior Project Manager',
      roleCode: RoleCode.PROJECT_MANAGER,
      siteIndices: [0, 1, 2, 3],
    },
    {
      employeeCode: 'SG-EMP-0003',
      fullName: 'Neha Desai',
      email: 'sitemanager@shyamgroup.com',
      phone: '+919800000003',
      designation: 'Site Manager - Vesu & Adajan',
      roleCode: RoleCode.SITE_MANAGER,
      siteIndices: [0, 1],
    },
    {
      employeeCode: 'SG-EMP-0004',
      fullName: 'Rohan Joshi',
      email: 'tl@shyamgroup.com',
      phone: '+919800000004',
      designation: 'Sales Team Leader',
      roleCode: RoleCode.TEAM_LEADER,
      siteIndices: [0, 1, 2],
    },
    {
      employeeCode: 'SG-EMP-0005',
      fullName: 'Priya Shah',
      email: 'sales1@shyamgroup.com',
      phone: '+919800000005',
      designation: 'Senior Sales Executive',
      roleCode: RoleCode.SALES_EXECUTIVE,
      siteIndices: [0],
    },
    {
      employeeCode: 'SG-EMP-0006',
      fullName: 'Karan Patel',
      email: 'sales2@shyamgroup.com',
      phone: '+919800000006',
      designation: 'Sales Executive',
      roleCode: RoleCode.SALES_EXECUTIVE,
      siteIndices: [1, 2],
    },
    {
      employeeCode: 'SG-EMP-0007',
      fullName: 'Sneha Kulkarni',
      email: 'marketing@shyamgroup.com',
      phone: '+919800000007',
      designation: 'Marketing & Lead Manager',
      roleCode: 'MARKETING_MANAGER',
      siteIndices: projects.map((_, i) => i),
    },
    {
      employeeCode: 'SG-EMP-0008',
      fullName: 'Devendra Rana',
      email: 'support@shyamgroup.com',
      phone: '+919800000008',
      designation: 'Customer Support Desk',
      roleCode: 'SUPPORT_EXECUTIVE',
      siteIndices: [0, 1, 2, 3, 4],
    },
    {
      employeeCode: 'SG-EMP-0009',
      fullName: 'Anjali Verma',
      email: 'coordinator@shyamgroup.com',
      phone: '+919800000009',
      designation: 'Sales & Inventory Coordinator',
      roleCode: 'SALES_COORDINATOR',
      siteIndices: [0, 1, 2, 3],
    },
  ];

  const userByEmail = new Map<string, any>();
  for (const u of usersSeed) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: {
        fullName: u.fullName,
        roleId: roleRecords[u.roleCode],
      },
      create: {
        employeeCode: u.employeeCode,
        fullName: u.fullName,
        email: u.email,
        phone: u.phone,
        designation: u.designation,
        passwordHash,
        roleId: roleRecords[u.roleCode],
      },
    });
    userByEmail.set(u.email, user);

    for (const sIdx of u.siteIndices) {
      await prisma.userSiteAccess.upsert({
        where: { userId_projectId: { userId: user.id, projectId: projects[sIdx].id } },
        update: {},
        create: { userId: user.id, projectId: projects[sIdx].id },
      });
    }
  }

  // Link manager hierarchy
  const tl = userByEmail.get('tl@shyamgroup.com');
  const sm = userByEmail.get('sitemanager@shyamgroup.com');
  const sales1 = userByEmail.get('sales1@shyamgroup.com');
  const sales2 = userByEmail.get('sales2@shyamgroup.com');
  if (tl && sales1 && sales2) {
    await prisma.user.update({ where: { id: sales1.id }, data: { managerId: tl.id } });
    await prisma.user.update({ where: { id: sales2.id }, data: { managerId: tl.id } });
  }
  if (sm && tl) {
    await prisma.user.update({ where: { id: tl.id }, data: { managerId: sm.id } });
  }

  // Seed sample monthly targets
  const currentMonth = new Date().toISOString().slice(0, 7);
  if (sales1 && sales2) {
    const existingTarget = await prisma.salesTarget.findFirst({
      where: { userId: sales1.id, projectId: projects[0].id, month: currentMonth },
    });
    if (!existingTarget) {
      await prisma.salesTarget.create({
        data: {
          userId: sales1.id,
          projectId: projects[0].id,
          month: currentMonth,
          leadsTarget: 40,
          visitsTarget: 15,
          bookingsTarget: 4,
          revenueTarget: 28000000,
        },
      });
    }
  }

  // 5. Seed Lead Sources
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
    await prisma.leadSource.upsert({
      where: { code: src.code },
      update: { name: src.name },
      create: src,
    });
  }
  const websiteSource = await prisma.leadSource.findUnique({ where: { code: 'WEBSITE' } });
  const fbSource = await prisma.leadSource.findUnique({ where: { code: 'FACEBOOK' } });
  const walkInSource = await prisma.leadSource.findUnique({ where: { code: 'WALK_IN' } });

  // 5B. Seed Dynamic Pipeline Stages (1..10 + Lost) if none exist
  const stageCount = await prisma.pipelineStageConfig.count();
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
    for (const st of defaultStages) {
      await prisma.pipelineStageConfig.create({ data: st });
    }
  }

  // 6. Seed Sample Customers & Cross-Site Lead History
  const existingCustomers = await prisma.customer.count();
  if (existingCustomers === 0 && websiteSource && fbSource && walkInSource && sales1 && sales2) {
    // Customer 1: Cross-Site Repeat Visitor across Site 1 (Shyam Residency) & Site 2 (Shyam Greens)
    const rajesh = await prisma.customer.create({
      data: {
        customerCode: 'SG-CUST-00001',
        fullName: 'Rajeshbhai Patel',
        primaryPhone: normalizePhone('9825011223'),
        email: 'rajesh.patel@example.com',
        city: 'Surat',
        preferredBudgetMin: 6500000,
        preferredBudgetMax: 8500000,
        preferredConfig: '3BHK',
        customerType: 'UPGRADER',
      },
    });

    const leadRajeshSite1 = await prisma.lead.create({
      data: {
        leadCode: 'SG-LD-00001',
        customerId: rajesh.id,
        projectId: projects[0].id, // Shyam Residency
        sourceId: walkInSource.id,
        assignedToId: sales1.id,
        createdById: sales1.id,
        stage: PipelineStage.SITE_VISIT,
        status: 'ACTIVE',
        priority: 'HOT',
        budgetMin: 6500000,
        budgetMax: 8000000,
        preferredUnitType: '3BHK',
        notesSummary: 'Visited Shyam Residency Tower A sample flat. Liked 3BHK layout, wants East facing.',
        lastContactedAt: new Date(Date.now() - 3 * 86400000),
      },
    });

    await prisma.siteVisit.create({
      data: {
        leadId: leadRajeshSite1.id,
        customerId: rajesh.id,
        projectId: projects[0].id,
        attendedById: sales1.id,
        scheduledAt: new Date(Date.now() - 3 * 86400000),
        visitedAt: new Date(Date.now() - 3 * 86400000),
        status: 'COMPLETED',
        budgetDiscussed: 7400000,
        discussionSummary: 'Tour of 3BHK sample flat at Shyam Residency. Customer comparing possession timeline with Adajan.',
        feedback: 'Very positive on floor plan; requested price sheet.',
      },
    });

    await prisma.interactionLog.create({
      data: {
        customerId: rajesh.id,
        leadId: leadRajeshSite1.id,
        projectId: projects[0].id,
        employeeId: sales1.id,
        channel: 'CALL',
        direction: 'OUTBOUND',
        outcome: 'CONNECTED',
        summary: 'Discussed East-facing 3BHK on 3rd floor and early bird offer.',
        durationSeconds: 320,
      },
    });

    // Now Rajesh also inquired at Site 2 (Shyam Greens) -> Cross-site revisit!
    const leadRajeshSite2 = await prisma.lead.create({
      data: {
        leadCode: 'SG-LD-00002',
        customerId: rajesh.id,
        projectId: projects[1].id, // Shyam Greens
        sourceId: fbSource.id,
        assignedToId: sales2.id,
        createdById: sm?.id ?? sales2.id,
        stage: PipelineStage.FOLLOW_UP,
        status: 'ACTIVE',
        priority: 'URGENT',
        budgetMin: 7000000,
        budgetMax: 8500000,
        preferredUnitType: '3BHK',
        isCrossSiteRevisit: true,
        notesSummary: 'Inquired via Facebook Ads for Shyam Greens. Auto-linked to existing customer SG-CUST-00001.',
        nextFollowUpAt: new Date(Date.now() + 2 * 3600000),
      },
    });

    await prisma.followUp.create({
      data: {
        leadId: leadRajeshSite2.id,
        customerId: rajesh.id,
        projectId: projects[1].id,
        assignedToId: sales2.id,
        scheduledAt: new Date(Date.now() + 2 * 3600000),
        status: 'PENDING',
        channel: 'CALL',
        notes: 'Confirm Shyam Greens weekend site visit; review prior Shyam Residency quote.',
      },
    });

    // Customer 2: Fresh Website Lead
    const meera = await prisma.customer.create({
      data: {
        customerCode: 'SG-CUST-00002',
        fullName: 'Meera Desai',
        primaryPhone: normalizePhone('9898012345'),
        email: 'meera.desai@example.com',
        city: 'Surat',
        preferredBudgetMin: 4500000,
        preferredBudgetMax: 5500000,
        preferredConfig: '2BHK',
        customerType: 'FIRST_TIME_BUYER',
      },
    });

    const leadMeera = await prisma.lead.create({
      data: {
        leadCode: 'SG-LD-00003',
        customerId: meera.id,
        projectId: projects[0].id,
        sourceId: websiteSource.id,
        assignedToId: sales1.id,
        stage: PipelineStage.CONTACTED,
        status: 'ACTIVE',
        priority: 'WARM',
        budgetMin: 4500000,
        budgetMax: 5500000,
        preferredUnitType: '2BHK',
        notesSummary: 'Interested in 2BHK near Vesu school belt.',
        nextFollowUpAt: new Date(Date.now() - 3600000), // 1 hr overdue to demo Missed Follow-up Alert
      },
    });

    await prisma.followUp.create({
      data: {
        leadId: leadMeera.id,
        customerId: meera.id,
        projectId: projects[0].id,
        assignedToId: sales1.id,
        scheduledAt: new Date(Date.now() - 3600000),
        status: 'MISSED',
        channel: 'CALL',
        notes: 'Share 2BHK brochure and schedule Sunday site visit.',
      },
    });

    await prisma.dailyTask.create({
      data: {
        userId: sales1.id,
        leadId: leadMeera.id,
        projectId: projects[0].id,
        title: 'Call Meera Desai for Sunday 2BHK Site Visit',
        description: 'Follow up on brochure sent yesterday.',
        dueDate: new Date(),
        status: 'PENDING',
        priority: 'HIGH',
      },
    });
  }

  // 7. Rich Extended Dummy Dataset across ALL 11 Pipeline Stages, Visits, Interactions & HR
  const totalCusts = await prisma.customer.count();
  if (totalCusts < 5 && websiteSource && fbSource && walkInSource && sales1 && sales2) {
    const igSource = await prisma.leadSource.findUnique({ where: { code: 'INSTAGRAM' } });
    const cpSource = await prisma.leadSource.findUnique({ where: { code: 'CHANNEL_PARTNER' } });
    const refSource = await prisma.leadSource.findUnique({ where: { code: 'REFERRAL' } });
    const hoardSource = await prisma.leadSource.findUnique({ where: { code: 'HOARDING' } });

    const extraLeadsData = [
      {
        custCode: 'SG-CUST-00003',
        name: 'Siddharthbhai Shah',
        phone: '9825122334',
        email: 'siddharth.shah@example.com',
        city: 'Surat',
        config: '4BHK',
        budgetMin: 9500000,
        budgetMax: 12000000,
        type: 'INVESTOR',
        inquiries: [
          {
            leadCode: 'SG-LD-00004',
            projectIdx: 0,
            sourceId: cpSource?.id || walkInSource.id,
            execId: sales1.id,
            stage: PipelineStage.NEGOTIATION,
            priority: 'HOT',
            notes: 'Evaluating 4BHK penthouse corner unit; requested club membership waiver.',
            interactions: [
              { ch: 'CALL', out: 'CONNECTED', sum: 'Initial inquiry for 4BHK East-facing penthouse in Tower A.' },
              { ch: 'SITE_VISIT', out: 'VISITED', sum: 'Walked through 4BHK mock flat with family; loved terrace balcony.' },
              { ch: 'WHATSAPP', out: 'SENT', sum: 'Shared revised cost sheet with 20:80 builder subvention plan.' },
            ],
            visit: { done: true, summary: 'Family loved 4BHK layout; negotiating final floor-rise discount.', budget: 10800000 },
          },
          {
            leadCode: 'SG-LD-00005',
            projectIdx: 3,
            sourceId: igSource?.id || fbSource.id,
            execId: tl?.id || sales2.id,
            stage: PipelineStage.INTERESTED,
            priority: 'WARM',
            isCrossSite: true,
            notes: 'Also evaluating Shyam Skyline VIP Road 4BHK for investment.',
            interactions: [
              { ch: 'CALL', out: 'CONNECTED', sum: 'Cross-site inquiry: compared Shyam Residency vs Shyam Skyline appreciation.' },
            ],
          },
        ],
      },
      {
        custCode: 'SG-CUST-00004',
        name: 'Kavita Nair',
        phone: '9879044556',
        email: 'kavita.nair@example.com',
        city: 'Ahmedabad',
        config: '3BHK',
        budgetMin: 6800000,
        budgetMax: 8200000,
        type: 'UPGRADER',
        inquiries: [
          {
            leadCode: 'SG-LD-00006',
            projectIdx: 7,
            sourceId: websiteSource.id,
            execId: tl?.id || sales1.id,
            stage: PipelineStage.BOOKING,
            priority: 'HOT',
            notes: 'Token amount cheque ₹2,00,000 received for Gota 3BHK Unit A-202.',
            interactions: [
              { ch: 'CALL', out: 'CONNECTED', sum: 'Confirmed 3BHK availability on 2nd floor.' },
              { ch: 'EMAIL', out: 'SENT', sum: 'Sent allotment letter draft & KYC checklist.' },
            ],
            visit: { done: true, summary: 'Booked unit A-202 after Vastu check.', budget: 7600000 },
          },
          {
            leadCode: 'SG-LD-00007',
            projectIdx: 8,
            sourceId: fbSource.id,
            execId: sales2.id,
            stage: PipelineStage.NEW_LEAD,
            priority: 'WARM',
            isCrossSite: true,
            notes: 'Clicked Sindhu Bhavan Road brochure ad for relative.',
            interactions: [
              { ch: 'NOTE', out: 'INTERNAL', sum: 'Cross-site alert: already booked in Shyam Crest Gota.' },
            ],
          },
        ],
      },
      {
        custCode: 'SG-CUST-00005',
        name: 'Harshadbhai Modi',
        phone: '9909955667',
        email: 'harshad.modi@example.com',
        city: 'Surat',
        config: '2BHK',
        budgetMin: 4600000,
        budgetMax: 5400000,
        type: 'FIRST_TIME_BUYER',
        inquiries: [
          {
            leadCode: 'SG-LD-00008',
            projectIdx: 2,
            sourceId: hoardSource?.id || walkInSource.id,
            execId: sales2.id,
            stage: PipelineStage.AGREEMENT,
            priority: 'HOT',
            notes: 'Sale Agreement drafted and shared with customer bank (SBI).',
            interactions: [
              { ch: 'CALL', out: 'CONNECTED', sum: 'Collected PAN, Aadhaar, and 6 months bank statement for loan.' },
              { ch: 'WHATSAPP', out: 'RECEIVED', sum: 'Customer confirmed appointment at Sub-Registrar office on Friday.' },
            ],
          },
        ],
      },
      {
        custCode: 'SG-CUST-00006',
        name: 'Nidhi Choksi',
        phone: '9825577889',
        email: 'nidhi.choksi@example.com',
        city: 'Surat',
        config: '3BHK',
        budgetMin: 7000000,
        budgetMax: 8500000,
        type: 'NRI',
        inquiries: [
          {
            leadCode: 'SG-LD-00009',
            projectIdx: 5,
            sourceId: refSource?.id || websiteSource.id,
            execId: sales1.id,
            stage: PipelineStage.PAYMENT,
            priority: 'HOT',
            notes: 'First 20% installment cleared via NRE wire transfer; receipt issued.',
            interactions: [
              { ch: 'EMAIL', out: 'SENT', sum: 'Shared Swift copy confirmation and payment receipt.' },
              { ch: 'WHATSAPP', out: 'CONNECTED', sum: 'Video walkthrough of Piplod Tower B 5th floor slab work.' },
            ],
          },
        ],
      },
      {
        custCode: 'SG-CUST-00007',
        name: 'Manishbhai Trivedi',
        phone: '9898133445',
        email: 'manish.trivedi@example.com',
        city: 'Vadodara',
        config: '3BHK',
        budgetMin: 6200000,
        budgetMax: 7200000,
        type: 'UPGRADER',
        inquiries: [
          {
            leadCode: 'SG-LD-00010',
            projectIdx: 11,
            sourceId: walkInSource.id,
            execId: tl?.id || sales1.id,
            stage: PipelineStage.CLOSED,
            priority: 'HOT',
            notes: 'Full payment & possession handover completed for Shyam Courtyard.',
            interactions: [
              { ch: 'SITE_VISIT', out: 'VISITED', sum: 'Final flat inspection & key handover completed.' },
            ],
          },
        ],
      },
      {
        custCode: 'SG-CUST-00008',
        name: 'Pankaj Solanki',
        phone: '9724088990',
        email: 'pankaj.solanki@example.com',
        city: 'Surat',
        config: '1BHK',
        budgetMin: 3000000,
        budgetMax: 3500000,
        type: 'FIRST_TIME_BUYER',
        inquiries: [
          {
            leadCode: 'SG-LD-00011',
            projectIdx: 14,
            sourceId: igSource?.id || fbSource.id,
            execId: sales1.id,
            stage: PipelineStage.NEW_LEAD,
            priority: 'WARM',
            notes: 'Asked for 1BHK EMI calculation with PMAY eligibility.',
            interactions: [
              { ch: 'WHATSAPP', out: 'SENT', sum: 'Auto-welcome brochure sent for Shyam Emerald.' },
            ],
          },
        ],
      },
      {
        custCode: 'SG-CUST-00009',
        name: 'Rituja Deshmukh',
        phone: '9824166778',
        email: 'rituja.d@example.com',
        city: 'Surat',
        config: '2BHK',
        budgetMin: 4800000,
        budgetMax: 5600000,
        type: 'FIRST_TIME_BUYER',
        inquiries: [
          {
            leadCode: 'SG-LD-00012',
            projectIdx: 1,
            sourceId: fbSource.id,
            execId: sales2.id,
            stage: PipelineStage.INTERESTED,
            priority: 'HOT',
            notes: 'Wants garden-facing 2BHK in Shyam Greens; bringing parents this Saturday.',
            interactions: [
              { ch: 'CALL', out: 'CONNECTED', sum: 'Spoke for 6 mins; explained Adajan connectivity & sample flat timings.' },
            ],
          },
        ],
      },
      {
        custCode: 'SG-CUST-00010',
        name: 'Sureshbhai Gajjar',
        phone: '9978911002',
        email: 'suresh.gajjar@example.com',
        city: 'Surat',
        config: 'COMMERCIAL',
        budgetMin: 5000000,
        budgetMax: 6500000,
        type: 'INVESTOR',
        inquiries: [
          {
            leadCode: 'SG-LD-00013',
            projectIdx: 6,
            sourceId: cpSource?.id || walkInSource.id,
            execId: sales1.id,
            stage: PipelineStage.LOST,
            priority: 'COLD',
            lostReason: 'Purchased roadside retail shop closer to ring road',
            notes: 'Was looking for ground floor showroom in Shyam Avenue.',
            interactions: [
              { ch: 'CALL', out: 'CONNECTED', sum: 'Customer informed they finalized another commercial unit.' },
            ],
          },
        ],
      },
      {
        custCode: 'SG-CUST-00011',
        name: 'Bhavesh Kothari',
        phone: '9825300112',
        email: 'bhavesh.k@example.com',
        city: 'Surat',
        config: '3BHK',
        budgetMin: 7200000,
        budgetMax: 8400000,
        type: 'UPGRADER',
        inquiries: [
          {
            leadCode: 'SG-LD-00014',
            projectIdx: 0,
            sourceId: websiteSource.id,
            execId: sales1.id,
            stage: PipelineStage.SITE_VISIT,
            priority: 'HOT',
            notes: 'Site visit booked for tomorrow 11:00 AM with spouse.',
            interactions: [
              { ch: 'CALL', out: 'CONNECTED', sum: 'Confirmed 11 AM slot at Vesu site office.' },
            ],
            visit: { done: false, summary: '', budget: 7800000 },
          },
        ],
      },
      {
        custCode: 'SG-CUST-00012',
        name: 'Dr. Fenil Sanghvi',
        phone: '9825944331',
        email: 'fenil.sanghvi@example.com',
        city: 'Ahmedabad',
        config: '4BHK',
        budgetMin: 10500000,
        budgetMax: 13000000,
        type: 'UPGRADER',
        inquiries: [
          {
            leadCode: 'SG-LD-00015',
            projectIdx: 9,
            sourceId: refSource?.id || websiteSource.id,
            execId: tl?.id || sales2.id,
            stage: PipelineStage.NEGOTIATION,
            priority: 'URGENT',
            notes: 'Evaluating two adjacent office/residence suites at Prahlad Nagar.',
            interactions: [
              { ch: 'CALL', out: 'CONNECTED', sum: 'Requested consolidated GST invoice & 10% corporate discount.' },
              { ch: 'EMAIL', out: 'SENT', sum: 'Sent floor plan & corporate payment schedule.' },
            ],
          },
        ],
      },
    ];

    for (const item of extraLeadsData) {
      const cust = await prisma.customer.upsert({
        where: { primaryPhone: normalizePhone(item.phone) },
        update: {},
        create: {
          customerCode: item.custCode,
          fullName: item.name,
          primaryPhone: normalizePhone(item.phone),
          email: item.email,
          city: item.city,
          preferredBudgetMin: item.budgetMin,
          preferredBudgetMax: item.budgetMax,
          preferredConfig: item.config,
          customerType: item.type,
        },
      });

      for (const inq of item.inquiries) {
        const existingLead = await prisma.lead.findUnique({ where: { leadCode: inq.leadCode } });
        if (existingLead) continue;

        const targetProj = projects[inq.projectIdx] || projects[0];
        const statusVal =
          inq.stage === PipelineStage.LOST
            ? 'LOST'
            : inq.stage === PipelineStage.CLOSED
            ? 'WON'
            : 'ACTIVE';

        const createdLead = await prisma.lead.create({
          data: {
            leadCode: inq.leadCode,
            customerId: cust.id,
            projectId: targetProj.id,
            sourceId: inq.sourceId,
            assignedToId: inq.execId,
            createdById: sm?.id || inq.execId,
            stage: inq.stage,
            status: statusVal,
            priority: inq.priority,
            budgetMin: item.budgetMin,
            budgetMax: item.budgetMax,
            preferredUnitType: item.config,
            lostReason: (inq as any).lostReason || null,
            notesSummary: inq.notes,
            isCrossSiteRevisit: Boolean((inq as any).isCrossSite),
            lastContactedAt: new Date(Date.now() - 86400000),
            nextFollowUpAt: statusVal === 'ACTIVE' ? new Date(Date.now() + 5 * 3600000) : null,
          },
        });

        await prisma.pipelineStageHistory.create({
          data: {
            leadId: createdLead.id,
            fromStage: PipelineStage.NEW_LEAD,
            toStage: inq.stage,
            changedById: inq.execId,
            note: inq.notes,
          },
        });

        for (const inter of inq.interactions) {
          await prisma.interactionLog.create({
            data: {
              customerId: cust.id,
              leadId: createdLead.id,
              projectId: targetProj.id,
              employeeId: inq.execId,
              channel: inter.ch,
              direction: 'OUTBOUND',
              outcome: inter.out,
              summary: inter.sum,
              durationSeconds: inter.ch === 'CALL' ? 245 : null,
            },
          });
        }

        if ((inq as any).visit) {
          const v = (inq as any).visit;
          await prisma.siteVisit.create({
            data: {
              leadId: createdLead.id,
              customerId: cust.id,
              projectId: targetProj.id,
              attendedById: inq.execId,
              scheduledAt: v.done ? new Date(Date.now() - 2 * 86400000) : new Date(Date.now() + 24 * 3600000),
              visitedAt: v.done ? new Date(Date.now() - 2 * 86400000) : null,
              status: v.done ? 'COMPLETED' : 'SCHEDULED',
              discussionSummary: v.summary || null,
              budgetDiscussed: v.budget || null,
            },
          });
        }

        if (statusVal === 'ACTIVE') {
          await prisma.followUp.create({
            data: {
              leadId: createdLead.id,
              customerId: cust.id,
              projectId: targetProj.id,
              assignedToId: inq.execId,
              scheduledAt: new Date(Date.now() + 4 * 3600000),
              status: 'PENDING',
              channel: 'CALL',
              notes: `Follow up with ${item.name} regarding ${targetProj.name}`,
            },
          });
        }
      }
    }

    // Seed Attendance, Leave Requests & Daily Tasks
    const todayStr = new Date().toISOString().slice(0, 10);
    for (const emp of [sales1, sales2, tl, sm]) {
      if (!emp) continue;
      const att = await prisma.attendance.findUnique({
        where: { userId_date: { userId: emp.id, date: todayStr } },
      });
      if (!att) {
        await prisma.attendance.create({
          data: {
            userId: emp.id,
            projectId: projects[0].id,
            date: todayStr,
            checkInAt: new Date(Date.now() - 4 * 3600000),
            status: 'PRESENT',
            locationTag: 'Vesu Site Office',
          },
        });
      }
    }

    const leavesCount = await prisma.leaveRequest.count();
    if (leavesCount === 0 && sales2 && sm) {
      await prisma.leaveRequest.create({
        data: {
          userId: sales2.id,
          startDate: todayStr,
          endDate: todayStr,
          leaveType: 'CASUAL',
          reason: 'Family function in Ahmedabad',
          status: 'PENDING',
        },
      });
      await prisma.leaveRequest.create({
        data: {
          userId: sales1.id,
          startDate: '2026-12-02',
          endDate: '2026-12-02',
          leaveType: 'SICK',
          reason: 'Seasonal fever',
          status: 'APPROVED',
          reviewedById: sm.id,
          reviewedAt: new Date(Date.now() - 4 * 86400000),
        },
      });
    }

    if (sales2) {
      await prisma.dailyTask.create({
        data: {
          userId: sales2.id,
          projectId: projects[1].id,
          title: 'Send Shyam Greens 3BHK Floor Plan to Rajeshbhai Patel',
          description: 'Compare against Shyam Residency quote.',
          dueDate: new Date(),
          status: 'PENDING',
          priority: 'HIGH',
        },
      });
    }
  }

  // 8. Seed Bookings, Payment Receipts, Support Tickets & Construction Updates
  const bookingCount = await prisma.booking.count();
  if (bookingCount === 0 && projects.length >= 6) {
    const kavita = await prisma.customer.findUnique({ where: { customerCode: 'SG-CUST-00004' } });
    const harshad = await prisma.customer.findUnique({ where: { customerCode: 'SG-CUST-00005' } });
    const nidhi = await prisma.customer.findUnique({ where: { customerCode: 'SG-CUST-00006' } });
    const manish = await prisma.customer.findUnique({ where: { customerCode: 'SG-CUST-00007' } });

    const unitGota = await prisma.unit.findFirst({ where: { projectId: projects[7].id } });
    const unitPal = await prisma.unit.findFirst({ where: { projectId: projects[2].id } });
    const unitPiplod = await prisma.unit.findFirst({ where: { projectId: projects[5].id } });
    const unitVad = await prisma.unit.findFirst({ where: { projectId: projects[11].id } });

    const leadKavita = await prisma.lead.findUnique({ where: { leadCode: 'SG-LD-00006' } });
    const leadHarshad = await prisma.lead.findUnique({ where: { leadCode: 'SG-LD-00008' } });
    const leadNidhi = await prisma.lead.findUnique({ where: { leadCode: 'SG-LD-00009' } });
    const leadManish = await prisma.lead.findUnique({ where: { leadCode: 'SG-LD-00010' } });

    const bookingSeeds = [
      {
        code: 'SG-BK-00001',
        cust: kavita,
        leadId: leadKavita?.id || null,
        proj: projects[7],
        unit: unitGota,
        exec: tl || sales1,
        deal: 7600000,
        token: 500000,
        paid: 1500000,
        status: 'CONFIRMED',
        agreement: 'SENT',
        pan: true,
        aadhaar: true,
        allotment: true,
      },
      {
        code: 'SG-BK-00002',
        cust: harshad,
        leadId: leadHarshad?.id || null,
        proj: projects[2],
        unit: unitPal,
        exec: sales2,
        deal: 5100000,
        token: 300000,
        paid: 2100000,
        status: 'CONFIRMED',
        agreement: 'SIGNED',
        pan: true,
        aadhaar: true,
        allotment: true,
      },
      {
        code: 'SG-BK-00003',
        cust: nidhi,
        leadId: leadNidhi?.id || null,
        proj: projects[5],
        unit: unitPiplod,
        exec: sales1,
        deal: 8200000,
        token: 500000,
        paid: 4100000,
        status: 'CONFIRMED',
        agreement: 'REGISTERED',
        pan: true,
        aadhaar: true,
        allotment: true,
      },
      {
        code: 'SG-BK-00004',
        cust: manish,
        leadId: leadManish?.id || null,
        proj: projects[11],
        unit: unitVad,
        exec: tl || sales1,
        deal: 6800000,
        token: 400000,
        paid: 6800000,
        status: 'COMPLETED',
        agreement: 'REGISTERED',
        pan: true,
        aadhaar: true,
        allotment: true,
      },
    ];

    let rcptIdx = 1;
    for (const bs of bookingSeeds) {
      if (!bs.cust || !bs.unit) continue;
      await prisma.booking.create({
        data: {
          bookingCode: bs.code,
          customerId: bs.cust.id,
          leadId: bs.leadId,
          projectId: bs.proj.id,
          unitId: bs.unit.id,
          executiveId: bs.exec?.id,
          totalDealAmount: bs.deal,
          bookingAmount: bs.token,
          paidAmount: bs.paid,
          status: bs.status,
          agreementStatus: bs.agreement,
          kycPanVerified: bs.pan,
          kycAadhaarDone: bs.aadhaar,
          allotmentIssued: bs.allotment,
          payments: {
            create: [
              {
                receiptCode: `SG-RCPT-${String(rcptIdx++).padStart(5, '0')}`,
                milestone: 'Booking Token',
                amount: bs.token,
                paymentMode: 'NEFT',
                referenceNo: `NEFT-${bs.code}-01`,
              },
              ...(bs.paid > bs.token
                ? [
                    {
                      receiptCode: `SG-RCPT-${String(rcptIdx++).padStart(5, '0')}`,
                      milestone: 'Plinth & Slab Installment',
                      amount: bs.paid - bs.token,
                      paymentMode: 'RTGS',
                      referenceNo: `RTGS-${bs.code}-02`,
                    },
                  ]
                : []),
            ],
          },
        },
      });
      await prisma.unit.update({
        where: { id: bs.unit.id },
        data: { status: bs.status === 'COMPLETED' ? UnitStatus.SOLD : UnitStatus.BOOKED },
      });
    }
  }

  const ticketCount = await prisma.supportTicket.count();
  if (ticketCount === 0) {
    const rajesh = await prisma.customer.findUnique({ where: { customerCode: 'SG-CUST-00001' } });
    const harshad = await prisma.customer.findUnique({ where: { customerCode: 'SG-CUST-00005' } });
    const nidhi = await prisma.customer.findUnique({ where: { customerCode: 'SG-CUST-00006' } });
    const supportUser = userByEmail.get('support@shyamgroup.com') || sm;

    if (rajesh && harshad && nidhi) {
      await prisma.supportTicket.createMany({
        data: [
          {
            ticketCode: 'SG-TKT-0001',
            customerId: harshad.id,
            projectId: projects[2].id,
            assignedToId: supportUser?.id,
            category: 'DOCUMENT',
            subject: 'Need Bank NOC & RERA Registration Copy for SBI Loan',
            description: 'Customer requested stamped NOC copy for SBI home loan disbursement.',
            priority: 'HIGH',
            status: 'IN_PROGRESS',
            slaDueAt: new Date(Date.now() + 8 * 3600000),
          },
          {
            ticketCode: 'SG-TKT-0002',
            customerId: nidhi.id,
            projectId: projects[5].id,
            assignedToId: supportUser?.id,
            category: 'PAYMENT_QUERY',
            subject: 'Confirm NRE Wire Receipt for 2nd Slab Milestone',
            description: 'Customer shared SWIFT reference from Dubai bank; needs PDF receipt.',
            priority: 'URGENT',
            status: 'OPEN',
            slaDueAt: new Date(Date.now() - 2 * 3600000), // overdue SLA example
          },
          {
            ticketCode: 'SG-TKT-0003',
            customerId: rajesh.id,
            projectId: projects[0].id,
            assignedToId: supportUser?.id,
            category: 'SERVICE_REQUEST',
            subject: 'Vastu Consultant Visit Slot Request',
            description: 'Requested site access on Sunday morning with family Vastu advisor.',
            priority: 'LOW',
            status: 'RESOLVED',
            slaDueAt: new Date(Date.now() - 24 * 3600000),
            resolvedAt: new Date(Date.now() - 20 * 3600000),
            resolutionNote: 'Confirmed Sunday 10 AM access with Site Manager Neha Desai.',
            csatRating: 5,
          },
        ],
      });
    }
  }

  const constructionCount = await prisma.constructionUpdate.count();
  if (constructionCount === 0) {
    const sampleUpdates = [
      { idx: 0, title: '5th Floor RCC Slab Completed', range: 'Floors 1-5', pct: 68, exp: '2027-09', sum: 'Tower A & B 5th slab casting completed with curing underway.' },
      { idx: 1, title: 'Plinth & Basement Waterproofing Done', range: 'Basement + Ground', pct: 35, exp: '2028-02', sum: 'Podium slab reinforcement started across Tower A.' },
      { idx: 2, title: 'Interior Plaster, Tiles & Painting', range: 'Floors 1-10', pct: 94, exp: '2027-02', sum: 'Final lift installation & external texture painting in progress.' },
      { idx: 3, title: 'Excavation & Foundation Piling', range: 'Foundation', pct: 22, exp: '2028-06', sum: 'Soil testing and 70% foundation piling completed.' },
      { idx: 5, title: 'Brickwork & Electrical Conduiting', range: 'Floors 1-6', pct: 58, exp: '2027-11', sum: 'AAC block masonry completed up to 6th floor.' },
      { idx: 7, title: 'Sample Flat Ready & Club House Structure', range: 'Tower A', pct: 76, exp: '2027-06', sum: 'Sample 3BHK flat open for customer visits.' },
      { idx: 11, title: 'Possession Handover Ready (OC Received)', range: 'All Floors', pct: 100, exp: '2026-12', sum: 'BU / OC permission received; handover started.' },
    ];
    for (const cu of sampleUpdates) {
      const p = projects[cu.idx];
      if (!p) continue;
      await prisma.constructionUpdate.create({
        data: {
          projectId: p.id,
          milestoneTitle: cu.title,
          floorRange: cu.range,
          progressPercent: cu.pct,
          expectedCompletion: cu.exp,
          summary: cu.sum,
          updatedByName: 'Aarav Mehta (Senior PM)',
        },
      });
    }
  }

  console.log('Seed completed successfully! Default login password: Password@123');
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
