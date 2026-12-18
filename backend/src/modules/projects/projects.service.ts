import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import * as ExcelJS from 'exceljs';
import { parse as parseCsv } from 'csv-parse/sync';
import {
  calculateUnitPricing,
  normalizePhone,
  PermissionCode,
  PropertyType,
  RoleCode,
  TaxMode,
  UnitStatus,
  UnitType,
} from '../../shared';
import {
  Booking,
  BookingDocument,
  ConstructionUpdate,
  ConstructionUpdateDocument,
  Customer,
  CustomerDocument,
  Lead,
  LeadDocument,
  Project,
  ProjectDocument,
  ProjectOffer,
  ProjectOfferDocument,
  SupportTicket,
  SupportTicketDocument,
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
  CreateOfferDto,
  CreateProjectDto,
  CreateTowerDto,
  CreateUnitDto,
  PlanProjectUnitsDto,
  UpdateFloorPricingDto,
  UpdateProjectTaxDto,
  UpdateUnitDetailsDto,
  UpdateUnitStatusDto,
} from './dto/projects.dto';

@Injectable()
export class ProjectsService {
  constructor(
    @InjectModel(Project.name) private readonly projectModel: Model<ProjectDocument>,
    @InjectModel(Tower.name) private readonly towerModel: Model<TowerDocument>,
    @InjectModel(Unit.name) private readonly unitModel: Model<UnitDocument>,
    @InjectModel(ProjectOffer.name) private readonly offerModel: Model<ProjectOfferDocument>,
    @InjectModel(Lead.name) private readonly leadModel: Model<LeadDocument>,
    @InjectModel(Booking.name) private readonly bookingModel: Model<BookingDocument>,
    @InjectModel(Customer.name) private readonly customerModel: Model<CustomerDocument>,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(SupportTicket.name) private readonly ticketModel: Model<SupportTicketDocument>,
    @InjectModel(ConstructionUpdate.name)
    private readonly constructionModel: Model<ConstructionUpdateDocument>,
  ) {}

  private normalizePropertyType(propertyType?: string): PropertyType {
    if (propertyType === 'PLOTTED') return PropertyType.PLOT;
    if (propertyType && Object.values(PropertyType).includes(propertyType as PropertyType)) {
      return propertyType as PropertyType;
    }
    return PropertyType.RESIDENTIAL;
  }

  private async enrichUnitsWithBuyers(units: any[]) {
    if (units.length === 0) return [];
    const unitIds = units.map((u) => u._id);
    const activeBookings = await this.bookingModel
      .find({ unitId: { $in: unitIds }, status: { $ne: 'CANCELLED' } })
      .sort({ createdAt: -1 })
      .lean();

    const bookingByUnit = new Map<string, any>();
    const customerIds = new Set<string>();
    const executiveIds = new Set<string>();

    for (const b of activeBookings) {
      const uid = strId(b.unitId);
      if (!bookingByUnit.has(uid)) {
        bookingByUnit.set(uid, b);
        if (b.customerId) customerIds.add(strId(b.customerId));
        if (b.executiveId) executiveIds.add(strId(b.executiveId));
      }
    }
    for (const u of units) {
      if (u.buyerCustomerId) customerIds.add(strId(u.buyerCustomerId));
    }

    const custObjectIds = Array.from(customerIds).filter(isValidObjectId).map(toObjectId);
    const execObjectIds = Array.from(executiveIds).filter(isValidObjectId).map(toObjectId);

    const [customers, executives] = await Promise.all([
      custObjectIds.length > 0
        ? this.customerModel
            .find({ _id: { $in: custObjectIds } })
            .select('customerCode fullName primaryPhone secondaryPhone email city customerType')
            .lean()
        : Promise.resolve([] as any[]),
      execObjectIds.length > 0
        ? this.userModel.find({ _id: { $in: execObjectIds } }).select('fullName').lean()
        : Promise.resolve([] as any[]),
    ]);

    const custMap = new Map<string, any>(
      customers.map((c): [string, any] => [strId(c._id), normalizeDoc(c)]),
    );
    const execMap = new Map<string, string>(
      executives.map((e): [string, string] => [strId(e._id), e.fullName]),
    );

    return units.map((u) => {
      const uid = strId(u._id);
      const booking = bookingByUnit.get(uid) || null;
      const buyerId = booking?.customerId ? strId(booking.customerId) : strId(u.buyerCustomerId);
      const buyer = buyerId ? custMap.get(buyerId) || null : null;
      const pricing = calculateUnitPricing({
        basePrice: u.basePrice,
        floorRiseAmount: u.floorRiseAmount,
        plcAmount: u.plcAmount,
        gstPercent: u.gstPercent,
        taxMode: u.taxMode,
      });

      return {
        ...normalizeDoc(u),
        taxMode: pricing.taxMode,
        gstPercent: pricing.gstPercent,
        gstAmount: pricing.gstAmount,
        subtotal: pricing.subtotal,
        totalPrice: pricing.totalPrice,
        clientAgreementDone: Boolean(u.clientAgreementDone),
        withoutPossessionAgreementDone: Boolean(u.withoutPossessionAgreementDone),
        buyer,
        booking: booking
          ? {
              id: strId(booking._id),
              bookingCode: booking.bookingCode,
              bookingDate: booking.bookingDate,
              status: booking.status,
              agreementStatus: booking.agreementStatus,
              kycPanVerified: booking.kycPanVerified,
              kycAadhaarDone: booking.kycAadhaarDone,
              allotmentIssued: booking.allotmentIssued,
              executiveName: booking.executiveId
                ? execMap.get(strId(booking.executiveId)) || null
                : null,
            }
          : null,
      };
    });
  }

  private canViewAllProjects(user: AuthenticatedUser) {
    return (
      user.roleCode === RoleCode.HEAD_OFFICE ||
      user.permissions?.includes(PermissionCode.PROJECTS_VIEW_ALL)
    );
  }

  async listProjects(user: AuthenticatedUser) {
    const where: any = { isActive: true };
    if (!this.canViewAllProjects(user)) {
      where._id = { $in: user.siteIds.filter(isValidObjectId).map(toObjectId) };
    }

    const projects = await this.projectModel.find(where).sort({ code: 1 }).lean();
    const projectIds = projects.map((p) => p._id);

    const [units, offers, towerCounts, leadCounts] = await Promise.all([
      this.unitModel.find({ projectId: { $in: projectIds } }).select('projectId status unitType').lean(),
      this.offerModel.find({ projectId: { $in: projectIds }, isActive: true }).lean(),
      this.towerModel.aggregate([
        { $match: { projectId: { $in: projectIds } } },
        { $group: { _id: '$projectId', count: { $sum: 1 } } },
      ]),
      this.leadModel.aggregate([
        { $match: { projectId: { $in: projectIds } } },
        { $group: { _id: '$projectId', count: { $sum: 1 } } },
      ]),
    ]);

    const towerCountMap = new Map(towerCounts.map((c) => [strId(c._id), c.count]));
    const leadCountMap = new Map(leadCounts.map((c) => [strId(c._id), c.count]));

    return projects.map((p) => {
      const pid = strId(p._id);
      const pUnits = units.filter((u) => strId(u.projectId) === pid);
      const pOffers = offers.filter((o) => strId(o.projectId) === pid);

      return {
        ...normalizeDoc(p),
        propertyType: this.normalizePropertyType(p.propertyType),
        defaultGstPercent: (p as any).defaultGstPercent ?? 5,
        taxMode: (p as any).taxMode === TaxMode.INCLUDED ? TaxMode.INCLUDED : TaxMode.EXCLUDED,
        offers: normalizeDoc(pOffers),
        _count: {
          towers: towerCountMap.get(pid) || 0,
          units: pUnits.length,
          leads: leadCountMap.get(pid) || 0,
        },
        unitStats: {
          total: pUnits.length,
          available: pUnits.filter((u) => u.status === UnitStatus.AVAILABLE).length,
          booked: pUnits.filter((u) => u.status === UnitStatus.BOOKED).length,
          sold: pUnits.filter((u) => u.status === UnitStatus.SOLD).length,
        },
      };
    });
  }

  async getProjectDetail(user: AuthenticatedUser, projectId: string) {
    if (!this.canViewAllProjects(user) && !user.siteIds.includes(projectId)) {
      throw new ForbiddenException('Project not assigned to your account');
    }
    if (!isValidObjectId(projectId)) throw new NotFoundException('Project not found');

    const projObjId = toObjectId(projectId);
    const project = await this.projectModel.findById(projObjId).lean();
    if (!project) throw new NotFoundException('Project not found');

    const [towers, units, offers, constructionUpdates, leadsCount, bookingsCount, ticketsCount] =
      await Promise.all([
        this.towerModel.find({ projectId: projObjId }).sort({ code: 1 }).lean(),
        this.unitModel
          .find({ projectId: projObjId })
          .sort({ floorNumber: -1, unitNumber: 1 })
          .lean(),
        this.offerModel.find({ projectId: projObjId }).sort({ createdAt: -1 }).lean(),
        this.constructionModel
          .find({ projectId: projObjId })
          .sort({ createdAt: -1 })
          .limit(5)
          .lean(),
        this.leadModel.countDocuments({ projectId: projObjId }),
        this.bookingModel.countDocuments({ projectId: projObjId }),
        this.ticketModel.countDocuments({ projectId: projObjId }),
      ]);

    const enrichedUnits = await this.enrichUnitsWithBuyers(units);

    return {
      ...normalizeDoc(project),
      propertyType: this.normalizePropertyType(project.propertyType),
      defaultGstPercent: (project as any).defaultGstPercent ?? 5,
      taxMode: (project as any).taxMode === TaxMode.INCLUDED ? TaxMode.INCLUDED : TaxMode.EXCLUDED,
      towers: towers.map((t) => ({
        ...normalizeDoc(t),
        units: enrichedUnits.filter((u) => strId(u.towerId) === strId(t._id)),
      })),
      offers: normalizeDoc(offers),
      constructionUpdates: normalizeDoc(constructionUpdates),
      _count: {
        leads: leadsCount,
        bookings: bookingsCount,
        supportTickets: ticketsCount,
      },
    };
  }

  async createProject(dto: CreateProjectDto) {
    const last = await this.projectModel.findOne().sort({ code: -1 }).select('code').lean();
    const num = last ? Number(last.code.split('-').pop() || '0') : 0;
    const code = `SG-SITE-${String((Number.isFinite(num) ? num : 0) + 1).padStart(2, '0')}`;
    const created = await this.projectModel.create({
      ...dto,
      propertyType: this.normalizePropertyType(dto.propertyType),
      defaultGstPercent: dto.defaultGstPercent ?? 5,
      taxMode: dto.taxMode || TaxMode.EXCLUDED,
      code,
      isActive: true,
    });
    return normalizeDoc(created);
  }

  async createTower(projectId: string, dto: CreateTowerDto) {
    if (!isValidObjectId(projectId)) throw new NotFoundException('Project not found');
    const projObjId = toObjectId(projectId);
    const project = await this.projectModel.findById(projObjId).lean();
    if (!project) throw new NotFoundException('Project not found');

    const towerCode = dto.code.trim().toUpperCase();
    const existing = await this.towerModel
      .findOne({ projectId: projObjId, code: towerCode })
      .lean();
    if (existing) {
      throw new ConflictException(`Tower code "${towerCode}" already exists in ${project.name}`);
    }

    const created = await this.towerModel.create({
      projectId: projObjId,
      name: dto.name.trim(),
      code: towerCode,
      totalFloors: dto.totalFloors,
      unitsPerFloor: dto.unitsPerFloor ?? 4,
    });
    return normalizeDoc(created);
  }

  async createUnit(projectId: string, dto: CreateUnitDto) {
    if (!isValidObjectId(projectId) || !isValidObjectId(dto.towerId)) {
      throw new NotFoundException('Project or tower not found');
    }
    const [tower, project] = await Promise.all([
      this.towerModel.findById(dto.towerId).lean(),
      this.projectModel.findById(projectId).lean(),
    ]);
    if (!project) throw new NotFoundException('Project not found');
    if (!tower || strId(tower.projectId) !== projectId) {
      throw new NotFoundException('Tower not found in this project');
    }

    const unitNumber = dto.unitNumber.trim().toUpperCase();
    const existing = await this.unitModel
      .findOne({ towerId: tower._id, unitNumber })
      .lean();
    if (existing) {
      throw new ConflictException(`Unit ${unitNumber} already exists in ${tower.name}`);
    }

    const floorRise = dto.floorRiseAmount ?? 0;
    const plc = dto.plcAmount ?? 0;
    const resolved = this.resolveDimensionsAndPricing(
      {
        dimensions: dto.dimensions,
        widthFt: dto.widthFt,
        lengthFt: dto.lengthFt,
        carpetAreaSqFt: dto.carpetAreaSqFt,
        superBuiltUpSqFt: dto.superBuiltUpSqFt,
        ratePerSqFt: dto.ratePerSqFt,
        basePrice: dto.basePrice,
        floorRiseAmount: floorRise,
        plcAmount: plc,
        gstPercent: dto.gstPercent,
        taxMode: dto.taxMode,
      },
      project,
    );

    const created = await this.unitModel.create({
      projectId: toObjectId(projectId),
      towerId: tower._id,
      unitNumber,
      unitName: dto.unitName?.trim() || undefined,
      floorNumber: dto.floorNumber,
      unitType: dto.unitType,
      dimensions: resolved.dimensions,
      widthFt: resolved.widthFt,
      lengthFt: resolved.lengthFt,
      ratePerSqFt: resolved.ratePerSqFt,
      carpetAreaSqFt: resolved.carpetAreaSqFt,
      superBuiltUpSqFt: resolved.superBuiltUpSqFt,
      facing: dto.facing,
      basePrice: resolved.basePrice,
      floorRiseAmount: resolved.floorRiseAmount,
      plcAmount: resolved.plcAmount,
      gstPercent: resolved.pricing.gstPercent,
      taxMode: resolved.pricing.taxMode,
      totalPrice: resolved.pricing.totalPrice,
      clientAgreementDone: dto.clientAgreementDone ?? false,
      withoutPossessionAgreementDone: dto.withoutPossessionAgreementDone ?? false,
      status: UnitStatus.AVAILABLE,
    });
    return normalizeDoc(created);
  }

  private parseDimensionString(raw?: string): { widthFt?: number; lengthFt?: number } {
    if (!raw) return {};
    const m = raw.match(/(\d+(?:\.\d+)?)\s*[xX×*]\s*(\d+(?:\.\d+)?)/);
    if (!m) return {};
    const w = Number(m[1]);
    const l = Number(m[2]);
    if (!Number.isFinite(w) || !Number.isFinite(l) || w <= 0 || l <= 0) return {};
    return { widthFt: w, lengthFt: l };
  }

  private resolveDimensionsAndPricing(
    input: {
      dimensions?: string;
      widthFt?: number;
      lengthFt?: number;
      carpetAreaSqFt?: number;
      superBuiltUpSqFt?: number;
      ratePerSqFt?: number;
      basePrice?: number;
      floorRiseAmount?: number;
      plcAmount?: number;
      gstPercent?: number;
      taxMode?: string;
    },
    projectDefaults?: any,
  ) {
    const parsedDim = this.parseDimensionString(input.dimensions);
    const widthFt = input.widthFt && input.widthFt > 0 ? Number(input.widthFt) : parsedDim.widthFt;
    const lengthFt =
      input.lengthFt && input.lengthFt > 0 ? Number(input.lengthFt) : parsedDim.lengthFt;
    const dimensions =
      input.dimensions?.trim() ||
      (widthFt && lengthFt ? `${widthFt}x${lengthFt} ft` : undefined);
    const dimArea = widthFt && lengthFt ? Math.round(widthFt * lengthFt) : 0;

    const carpetAreaSqFt =
      input.carpetAreaSqFt && input.carpetAreaSqFt > 0
        ? Number(input.carpetAreaSqFt)
        : dimArea || 850;
    const superBuiltUpSqFt =
      input.superBuiltUpSqFt && input.superBuiltUpSqFt > 0
        ? Number(input.superBuiltUpSqFt)
        : input.carpetAreaSqFt && input.carpetAreaSqFt > 0
        ? Number(input.carpetAreaSqFt)
        : dimArea || 850;

    const ratePerSqFt = input.ratePerSqFt && input.ratePerSqFt > 0 ? Number(input.ratePerSqFt) : 0;
    let basePrice = input.basePrice !== undefined ? Number(input.basePrice) : 0;
    if ((!basePrice || basePrice <= 0) && ratePerSqFt > 0) {
      basePrice = Math.round(superBuiltUpSqFt * ratePerSqFt);
    }

    const floorRiseAmount = Number(input.floorRiseAmount ?? 0);
    const plcAmount = Number(input.plcAmount ?? 0);
    const gstPercent =
      input.gstPercent !== undefined
        ? Number(input.gstPercent)
        : Number(projectDefaults?.defaultGstPercent ?? 5);
    const taxMode =
      input.taxMode || projectDefaults?.taxMode || TaxMode.EXCLUDED;

    const pricing = calculateUnitPricing({
      basePrice,
      floorRiseAmount,
      plcAmount,
      gstPercent,
      taxMode,
    });

    return {
      dimensions,
      widthFt,
      lengthFt,
      carpetAreaSqFt,
      superBuiltUpSqFt,
      ratePerSqFt: ratePerSqFt || undefined,
      basePrice,
      floorRiseAmount,
      plcAmount,
      pricing,
    };
  }

  async listUnits(
    user: AuthenticatedUser,
    filters: { projectId?: string; unitType?: string; status?: string },
  ) {
    const where: any = {};
    if (filters.projectId) {
      if (!this.canViewAllProjects(user) && !user.siteIds.includes(filters.projectId)) {
        throw new ForbiddenException('Project not assigned to your account');
      }
      if (!isValidObjectId(filters.projectId)) return [];
      where.projectId = toObjectId(filters.projectId);
    } else if (!this.canViewAllProjects(user)) {
      where.projectId = { $in: user.siteIds.filter(isValidObjectId).map(toObjectId) };
    }
    if (filters.unitType) where.unitType = filters.unitType;
    if (filters.status) where.status = filters.status;

    const units = await this.unitModel
      .find(where)
      .sort({ projectId: 1, floorNumber: -1, unitNumber: 1 })
      .lean();

    const [projects, towers] = await Promise.all([
      this.projectModel.find().select('code name').lean(),
      this.towerModel.find().select('name code').lean(),
    ]);
    const enrichedUnits = await this.enrichUnitsWithBuyers(units);
    const projMap = new Map(projects.map((p) => [strId(p._id), normalizeDoc(p)]));
    const towerMap = new Map(towers.map((t) => [strId(t._id), normalizeDoc(t)]));

    return enrichedUnits.map((u) => ({
      ...u,
      project: projMap.get(strId(u.projectId)) || null,
      tower: towerMap.get(strId(u.towerId)) || null,
    }));
  }

  private async nextBookingCode() {
    const last = await this.bookingModel
      .findOne()
      .sort({ bookingCode: -1 })
      .select('bookingCode')
      .lean();
    const lastNum = last ? Number(last.bookingCode.split('-').pop() || '0') : 0;
    return `SG-BK-${String((Number.isFinite(lastNum) ? lastNum : 0) + 1).padStart(5, '0')}`;
  }

  private async nextCustomerCode() {
    const last = await this.customerModel
      .findOne()
      .sort({ customerCode: -1 })
      .select('customerCode')
      .lean();
    const lastNum = last ? Number(last.customerCode.split('-').pop() || '0') : 0;
    return `SG-CUST-${String((Number.isFinite(lastNum) ? lastNum : 0) + 1).padStart(5, '0')}`;
  }

  async updateUnitStatus(user: AuthenticatedUser, unitId: string, dto: UpdateUnitStatusDto) {
    if (!isValidObjectId(unitId)) throw new NotFoundException('Unit not found');
    const unit = await this.unitModel.findById(unitId).lean();
    if (!unit) throw new NotFoundException('Unit not found');

    if (!this.canViewAllProjects(user) && !user.siteIds.includes(strId(unit.projectId))) {
      throw new ForbiddenException('Unit belongs to an unassigned project');
    }

    if (!Object.values(UnitStatus).includes(dto.status as UnitStatus)) {
      throw new BadRequestException('Invalid unit status. Allowed: AVAILABLE, BOOKED, SOLD');
    }

    const activeBooking = await this.bookingModel
      .findOne({ unitId: unit._id, status: { $ne: 'CANCELLED' } })
      .sort({ createdAt: -1 })
      .lean();

    let resolvedCustomerId: Types.ObjectId | null = null;

    if (dto.status === UnitStatus.AVAILABLE) {
      if (activeBooking) {
        await this.bookingModel.updateOne(
          { _id: activeBooking._id },
          {
            $set: {
              status: 'CANCELLED',
              notes: activeBooking.notes
                ? `${activeBooking.notes} | Released to Available`
                : 'Released to Available by Admin',
            },
          },
        );
      }
    } else {
      if (dto.customerId) {
        if (!isValidObjectId(dto.customerId)) {
          throw new BadRequestException('Invalid customerId');
        }
        const customer = await this.customerModel.findById(dto.customerId).lean();
        if (!customer) throw new NotFoundException('Selected customer not found');
        resolvedCustomerId = customer._id;
      } else if (dto.buyerPhone?.trim() && dto.buyerName?.trim()) {
        const normalized = normalizePhone(dto.buyerPhone.trim());
        let customer: any = await this.customerModel.findOne({ primaryPhone: normalized }).lean();
        if (!customer) {
          const customerCode = await this.nextCustomerCode();
          customer = await this.customerModel.create({
            customerCode,
            fullName: dto.buyerName.trim(),
            primaryPhone: normalized,
            email: dto.buyerEmail?.trim() || null,
            customerType: 'FIRST_TIME_BUYER',
          });
        }
        resolvedCustomerId = customer._id;
      } else {
        resolvedCustomerId = activeBooking?.customerId || (unit as any).buyerCustomerId || null;
      }

      const targetBookingStatus = dto.status === UnitStatus.SOLD ? 'COMPLETED' : 'CONFIRMED';

      if (activeBooking) {
        await this.bookingModel.updateOne(
          { _id: activeBooking._id },
          {
            $set: {
              status: targetBookingStatus,
              ...(resolvedCustomerId ? { customerId: resolvedCustomerId } : {}),
              ...(dto.status === UnitStatus.SOLD ? { agreementStatus: 'REGISTERED' } : {}),
            },
          },
        );
      } else if (resolvedCustomerId) {
        const bookingCode = await this.nextBookingCode();
        await this.bookingModel.create({
          bookingCode,
          customerId: resolvedCustomerId,
          projectId: unit.projectId,
          unitId: unit._id,
          executiveId: toObjectId(user.userId),
          totalDealAmount: 0,
          bookingAmount: 0,
          paidAmount: 0,
          status: targetBookingStatus,
          agreementStatus: dto.status === UnitStatus.SOLD ? 'REGISTERED' : 'DRAFT',
          notes: `Allocated via Unit Inventory (${dto.status})`,
        });
      }
    }

    const updated = await this.unitModel
      .findByIdAndUpdate(
        unitId,
        {
          $set: {
            status: dto.status,
            buyerCustomerId: resolvedCustomerId,
            reservedForLeadId: null,
            reservedUntil: null,
          },
        },
        { new: true },
      )
      .lean();

    const [enriched] = await this.enrichUnitsWithBuyers([updated]);
    return enriched;
  }

  async updateProjectTax(
    user: AuthenticatedUser,
    projectId: string,
    dto: UpdateProjectTaxDto,
  ) {
    if (!isValidObjectId(projectId)) throw new NotFoundException('Project not found');
    if (!this.canViewAllProjects(user) && !user.siteIds.includes(projectId)) {
      throw new ForbiddenException('Project not assigned to your account');
    }

    const project = await this.projectModel
      .findByIdAndUpdate(
        projectId,
        {
          $set: {
            defaultGstPercent: dto.defaultGstPercent,
            taxMode: dto.taxMode,
          },
        },
        { new: true },
      )
      .lean();
    if (!project) throw new NotFoundException('Project not found');

    if (dto.applyToExistingUnits !== false) {
      const units = await this.unitModel.find({ projectId: toObjectId(projectId) }).lean();
      if (units.length > 0) {
        await Promise.all(
          units.map((u) => {
            const pricing = calculateUnitPricing({
              basePrice: u.basePrice,
              floorRiseAmount: u.floorRiseAmount,
              plcAmount: u.plcAmount,
              gstPercent: dto.defaultGstPercent,
              taxMode: dto.taxMode,
            });
            return this.unitModel.updateOne(
              { _id: u._id },
              {
                $set: {
                  gstPercent: pricing.gstPercent,
                  taxMode: pricing.taxMode,
                  totalPrice: pricing.totalPrice,
                },
              },
            );
          }),
        );
      }
    }

    return this.getProjectDetail(user, projectId);
  }

  async updateUnitDetails(
    user: AuthenticatedUser,
    unitId: string,
    dto: UpdateUnitDetailsDto,
  ) {
    if (!isValidObjectId(unitId)) throw new NotFoundException('Unit not found');
    const unit = await this.unitModel.findById(unitId).lean();
    if (!unit) throw new NotFoundException('Unit not found');

    if (!this.canViewAllProjects(user) && !user.siteIds.includes(strId(unit.projectId))) {
      throw new ForbiddenException('Unit belongs to an unassigned project');
    }

    const basePrice = dto.basePrice ?? unit.basePrice;
    const floorRiseAmount = dto.floorRiseAmount ?? unit.floorRiseAmount;
    const plcAmount = dto.plcAmount ?? unit.plcAmount;
    const gstPercent = dto.gstPercent ?? unit.gstPercent;
    const taxMode = dto.taxMode ?? (unit as any).taxMode ?? TaxMode.EXCLUDED;

    const pricing = calculateUnitPricing({
      basePrice,
      floorRiseAmount,
      plcAmount,
      gstPercent,
      taxMode,
    });

    const unitNumber = dto.unitNumber ? dto.unitNumber.trim().toUpperCase() : unit.unitNumber;
    const unitName = dto.unitName !== undefined ? dto.unitName.trim() : (unit as any).unitName;
    const unitType = dto.unitType || unit.unitType;

    const resolved = this.resolveDimensionsAndPricing({
      dimensions: dto.dimensions !== undefined ? dto.dimensions : (unit as any).dimensions,
      widthFt: dto.widthFt !== undefined ? dto.widthFt : (unit as any).widthFt,
      lengthFt: dto.lengthFt !== undefined ? dto.lengthFt : (unit as any).lengthFt,
      carpetAreaSqFt: dto.carpetAreaSqFt ?? unit.carpetAreaSqFt,
      superBuiltUpSqFt: dto.superBuiltUpSqFt ?? unit.superBuiltUpSqFt,
      ratePerSqFt: dto.ratePerSqFt !== undefined ? dto.ratePerSqFt : (unit as any).ratePerSqFt,
      basePrice: dto.basePrice ?? unit.basePrice,
      floorRiseAmount: dto.floorRiseAmount ?? unit.floorRiseAmount,
      plcAmount: dto.plcAmount ?? unit.plcAmount,
      gstPercent: dto.gstPercent ?? unit.gstPercent,
      taxMode: dto.taxMode ?? (unit as any).taxMode ?? TaxMode.EXCLUDED,
    });

    const updated = await this.unitModel
      .findByIdAndUpdate(
        unitId,
        {
          $set: {
            unitNumber,
            unitName: unitName || null,
            unitType,
            dimensions: resolved.dimensions || null,
            widthFt: resolved.widthFt ?? null,
            lengthFt: resolved.lengthFt ?? null,
            ratePerSqFt: resolved.ratePerSqFt ?? null,
            carpetAreaSqFt: resolved.carpetAreaSqFt,
            superBuiltUpSqFt: resolved.superBuiltUpSqFt,
            basePrice: resolved.basePrice,
            floorRiseAmount: resolved.floorRiseAmount,
            plcAmount: resolved.plcAmount,
            gstPercent: resolved.pricing.gstPercent,
            taxMode: resolved.pricing.taxMode,
            totalPrice: resolved.pricing.totalPrice,
            ...(dto.clientAgreementDone !== undefined
              ? { clientAgreementDone: dto.clientAgreementDone }
              : {}),
            ...(dto.withoutPossessionAgreementDone !== undefined
              ? { withoutPossessionAgreementDone: dto.withoutPossessionAgreementDone }
              : {}),
          },
        },
        { new: true },
      )
      .lean();

    const [enriched] = await this.enrichUnitsWithBuyers([updated]);
    return enriched;
  }

  async planProjectUnits(user: AuthenticatedUser, projectId: string, dto: PlanProjectUnitsDto) {
    if (!isValidObjectId(projectId)) throw new NotFoundException('Project not found');
    if (!this.canViewAllProjects(user) && !user.siteIds.includes(projectId)) {
      throw new ForbiddenException('Project not assigned to your account');
    }
    const project = await this.projectModel.findById(projectId).lean();
    if (!project) throw new NotFoundException('Project not found');
    if (dto.endFloor < dto.startFloor) {
      throw new BadRequestException('End floor must be greater than or equal to start floor');
    }

    let tower: any = null;
    if (dto.towerId && isValidObjectId(dto.towerId)) {
      tower = await this.towerModel.findOne({ _id: dto.towerId, projectId: project._id }).lean();
    }
    if (!tower) {
      const code = (dto.towerCode || dto.towerName || 'A').trim().toUpperCase().replace(/\s+/g, '-');
      tower = await this.towerModel.findOne({ projectId: project._id, code }).lean();
      if (!tower) {
        tower = await this.towerModel.create({
          projectId: project._id,
          name: dto.towerName?.trim() || `Tower ${code}`,
          code,
          totalFloors: Math.max(1, dto.endFloor - dto.startFloor + 1),
          unitsPerFloor: dto.unitsPerFloor,
        });
      }
    }

    const overrideMap = new Map(
      (dto.floorOverrides || []).map((f) => [f.floorNumber, f]),
    );
    const unitPrefix = dto.unitPrefix !== undefined ? dto.unitPrefix.trim().toUpperCase() : `${tower.code}-`;
    const isZeroOnly = dto.startFloor === 0 && dto.endFloor === 0;

    let created = 0;
    let updated = 0;

    for (let floor = dto.startFloor; floor <= dto.endFloor; floor++) {
      const override = overrideMap.get(floor);
      const autoRise = (floor - dto.startFloor) * Number(dto.floorRiseIncrement ?? 0);
      const floorBasePrice = override?.basePrice ?? dto.basePrice;
      const floorRiseAmount = override?.floorRiseAmount ?? autoRise;

      for (let pos = 1; pos <= dto.unitsPerFloor; pos++) {
        const suffix = isZeroOnly
          ? String(pos).padStart(2, '0')
          : `${floor}${String(pos).padStart(2, '0')}`;
        const unitNumber = `${unitPrefix}${suffix}`;
        const unitName = dto.unitNamePrefix
          ? `${dto.unitNamePrefix.trim()} ${unitNumber}`
          : undefined;

        const resolved = this.resolveDimensionsAndPricing(
          {
            dimensions: dto.dimensions,
            widthFt: dto.widthFt,
            lengthFt: dto.lengthFt,
            carpetAreaSqFt: dto.carpetAreaSqFt,
            superBuiltUpSqFt: dto.superBuiltUpSqFt,
            ratePerSqFt: dto.ratePerSqFt,
            basePrice: floorBasePrice,
            floorRiseAmount,
            plcAmount: dto.plcAmount ?? 0,
            gstPercent: override?.gstPercent ?? dto.gstPercent,
            taxMode: override?.taxMode ?? dto.taxMode,
          },
          project,
        );

        const existing = await this.unitModel.findOne({ towerId: tower._id, unitNumber }).lean();
        if (existing) {
          if (dto.overwriteExisting) {
            await this.unitModel.updateOne(
              { _id: existing._id },
              {
                $set: {
                  floorNumber: floor,
                  unitType: dto.unitType,
                  ...(unitName ? { unitName } : {}),
                  dimensions: resolved.dimensions || null,
                  widthFt: resolved.widthFt ?? null,
                  lengthFt: resolved.lengthFt ?? null,
                  ratePerSqFt: resolved.ratePerSqFt ?? null,
                  carpetAreaSqFt: resolved.carpetAreaSqFt,
                  superBuiltUpSqFt: resolved.superBuiltUpSqFt,
                  facing: dto.facing || existing.facing,
                  basePrice: resolved.basePrice,
                  floorRiseAmount: resolved.floorRiseAmount,
                  plcAmount: resolved.plcAmount,
                  gstPercent: resolved.pricing.gstPercent,
                  taxMode: resolved.pricing.taxMode,
                  totalPrice: resolved.pricing.totalPrice,
                },
              },
            );
            updated++;
          }
          continue;
        }

        await this.unitModel.create({
          projectId: project._id,
          towerId: tower._id,
          unitNumber,
          unitName,
          floorNumber: floor,
          unitType: dto.unitType,
          dimensions: resolved.dimensions,
          widthFt: resolved.widthFt,
          lengthFt: resolved.lengthFt,
          ratePerSqFt: resolved.ratePerSqFt,
          carpetAreaSqFt: resolved.carpetAreaSqFt,
          superBuiltUpSqFt: resolved.superBuiltUpSqFt,
          facing: dto.facing || 'EAST',
          basePrice: resolved.basePrice,
          floorRiseAmount: resolved.floorRiseAmount,
          plcAmount: resolved.plcAmount,
          gstPercent: resolved.pricing.gstPercent,
          taxMode: resolved.pricing.taxMode,
          totalPrice: resolved.pricing.totalPrice,
          status: UnitStatus.AVAILABLE,
        });
        created++;
      }
    }

    const detail = await this.getProjectDetail(user, projectId);
    return { created, updated, project: detail };
  }

  async updateFloorPricing(
    user: AuthenticatedUser,
    projectId: string,
    dto: UpdateFloorPricingDto,
  ) {
    if (!isValidObjectId(projectId)) throw new NotFoundException('Project not found');
    if (!this.canViewAllProjects(user) && !user.siteIds.includes(projectId)) {
      throw new ForbiddenException('Project not assigned to your account');
    }

    let updatedCount = 0;
    for (const f of dto.floors) {
      const where: any = {
        projectId: toObjectId(projectId),
        floorNumber: f.floorNumber,
      };
      if (dto.towerId && isValidObjectId(dto.towerId)) {
        where.towerId = toObjectId(dto.towerId);
      }
      const units = await this.unitModel.find(where).lean();
      for (const u of units) {
        const basePrice = f.basePrice !== undefined ? f.basePrice : u.basePrice;
        const floorRiseAmount =
          f.floorRiseAmount !== undefined ? f.floorRiseAmount : u.floorRiseAmount;
        const gstPercent = f.gstPercent !== undefined ? f.gstPercent : u.gstPercent;
        const taxMode = f.taxMode || (u as any).taxMode || TaxMode.EXCLUDED;
        const pricing = calculateUnitPricing({
          basePrice,
          floorRiseAmount,
          plcAmount: u.plcAmount,
          gstPercent,
          taxMode,
        });
        await this.unitModel.updateOne(
          { _id: u._id },
          {
            $set: {
              basePrice,
              floorRiseAmount,
              gstPercent: pricing.gstPercent,
              taxMode: pricing.taxMode,
              totalPrice: pricing.totalPrice,
            },
          },
        );
        updatedCount++;
      }
    }

    const project = await this.getProjectDetail(user, projectId);
    return { updatedCount, project };
  }

  async generateSampleExcel(propertyType?: string): Promise<Buffer> {
    const pt = (propertyType === 'PLOTTED' ? PropertyType.PLOT : propertyType || PropertyType.RESIDENTIAL).toUpperCase();
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(`${pt}_Inventory`);

    const columns = [
      { header: 'Tower / Block', key: 'tower', width: 16 },
      { header: 'Unit Number', key: 'unitNumber', width: 15 },
      { header: 'Unit Name', key: 'unitName', width: 24 },
      { header: 'Floor', key: 'floorNumber', width: 8 },
      { header: 'Type', key: 'unitType', width: 14 },
      { header: 'Dimensions (WxL ft)', key: 'dimensions', width: 20 },
      { header: 'Width (ft)', key: 'widthFt', width: 11 },
      { header: 'Length (ft)', key: 'lengthFt', width: 11 },
      { header: 'Carpet Area (sq.ft)', key: 'carpetAreaSqFt', width: 18 },
      { header: 'Super Built-up (sq.ft)', key: 'superBuiltUpSqFt', width: 20 },
      { header: 'Facing', key: 'facing', width: 10 },
      { header: 'Rate / Sq.Ft', key: 'ratePerSqFt', width: 14 },
      { header: 'Base Cost (INR)', key: 'basePrice', width: 16 },
      { header: 'Floor Rise (INR)', key: 'floorRiseAmount', width: 16 },
      { header: 'PLC (INR)', key: 'plcAmount', width: 12 },
      { header: 'GST (%)', key: 'gstPercent', width: 10 },
      { header: 'Tax Mode (EXCLUDED/INCLUDED)', key: 'taxMode', width: 26 },
      { header: 'Status', key: 'status', width: 13 },
    ];
    sheet.columns = columns;
    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFA02B2D' },
    };

    const rowsByType: Record<string, any[]> = {
      [PropertyType.RESIDENTIAL]: [
        { tower: 'Tower A', unitNumber: 'A-101', unitName: '2BHK Classic', floorNumber: 1, unitType: UnitType.TWO_BHK, dimensions: '30x40', widthFt: 30, lengthFt: 40, carpetAreaSqFt: 850, superBuiltUpSqFt: 1200, facing: 'EAST', ratePerSqFt: 4500, basePrice: 5400000, floorRiseAmount: 0, plcAmount: 100000, gstPercent: 5, taxMode: 'EXCLUDED', status: 'AVAILABLE' },
        { tower: 'Tower A', unitNumber: 'A-201', unitName: '3BHK Premier', floorNumber: 2, unitType: UnitType.THREE_BHK, dimensions: '35x45', widthFt: 35, lengthFt: 45, carpetAreaSqFt: 1180, superBuiltUpSqFt: 1575, facing: 'NORTH', ratePerSqFt: 4600, basePrice: 7245000, floorRiseAmount: 100000, plcAmount: 150000, gstPercent: 5, taxMode: 'EXCLUDED', status: 'AVAILABLE' },
      ],
      [PropertyType.COMMERCIAL]: [
        { tower: 'Block C', unitNumber: 'SH-01', unitName: 'Ground Corner Shop', floorNumber: 0, unitType: UnitType.COMMERCIAL, dimensions: '15x30', widthFt: 15, lengthFt: 30, carpetAreaSqFt: 450, superBuiltUpSqFt: 600, facing: 'NORTH', ratePerSqFt: 9500, basePrice: 5700000, floorRiseAmount: 0, plcAmount: 200000, gstPercent: 18, taxMode: 'EXCLUDED', status: 'AVAILABLE' },
        { tower: 'Block C', unitNumber: 'OF-101', unitName: '1st Floor Office Suite', floorNumber: 1, unitType: UnitType.COMMERCIAL, dimensions: '20x35', widthFt: 20, lengthFt: 35, carpetAreaSqFt: 700, superBuiltUpSqFt: 920, facing: 'EAST', ratePerSqFt: 7200, basePrice: 6624000, floorRiseAmount: 75000, plcAmount: 0, gstPercent: 18, taxMode: 'EXCLUDED', status: 'AVAILABLE' },
      ],
      [PropertyType.PLOT]: [
        { tower: 'Sector A', unitNumber: 'PLOT-01', unitName: 'East Corner Plot', floorNumber: 0, unitType: UnitType.PLOT, dimensions: '40x60', widthFt: 40, lengthFt: 60, carpetAreaSqFt: 2400, superBuiltUpSqFt: 2400, facing: 'EAST', ratePerSqFt: 2500, basePrice: 6000000, floorRiseAmount: 0, plcAmount: 150000, gstPercent: 0, taxMode: 'EXCLUDED', status: 'AVAILABLE' },
        { tower: 'Sector A', unitNumber: 'PLOT-02', unitName: 'Standard Residential Plot', floorNumber: 0, unitType: UnitType.PLOT, dimensions: '30x50', widthFt: 30, lengthFt: 50, carpetAreaSqFt: 1500, superBuiltUpSqFt: 1500, facing: 'NORTH', ratePerSqFt: 2400, basePrice: 3600000, floorRiseAmount: 0, plcAmount: 0, gstPercent: 0, taxMode: 'EXCLUDED', status: 'AVAILABLE' },
      ],
      [PropertyType.INDUSTRIAL]: [
        { tower: 'Phase 1', unitNumber: 'IND-01', unitName: 'Heavy Industrial Shed', floorNumber: 0, unitType: UnitType.INDUSTRIAL, dimensions: '50x100', widthFt: 50, lengthFt: 100, carpetAreaSqFt: 5000, superBuiltUpSqFt: 5000, facing: 'EAST', ratePerSqFt: 3200, basePrice: 16000000, floorRiseAmount: 0, plcAmount: 0, gstPercent: 18, taxMode: 'EXCLUDED', status: 'AVAILABLE' },
        { tower: 'Phase 1', unitNumber: 'IND-02', unitName: 'Warehouse Plot 40x80', floorNumber: 0, unitType: UnitType.INDUSTRIAL, dimensions: '40x80', widthFt: 40, lengthFt: 80, carpetAreaSqFt: 3200, superBuiltUpSqFt: 3200, facing: 'NORTH', ratePerSqFt: 3000, basePrice: 9600000, floorRiseAmount: 0, plcAmount: 100000, gstPercent: 18, taxMode: 'INCLUDED', status: 'AVAILABLE' },
      ],
      [PropertyType.MIXED]: [
        { tower: 'Tower M', unitNumber: 'SH-01', unitName: 'Showroom Ground', floorNumber: 0, unitType: UnitType.COMMERCIAL, dimensions: '20x40', widthFt: 20, lengthFt: 40, carpetAreaSqFt: 800, superBuiltUpSqFt: 1050, facing: 'NORTH', ratePerSqFt: 8500, basePrice: 8925000, floorRiseAmount: 0, plcAmount: 150000, gstPercent: 18, taxMode: 'EXCLUDED', status: 'AVAILABLE' },
        { tower: 'Tower M', unitNumber: 'M-101', unitName: '2BHK Residence', floorNumber: 1, unitType: UnitType.TWO_BHK, dimensions: '30x40', widthFt: 30, lengthFt: 40, carpetAreaSqFt: 860, superBuiltUpSqFt: 1200, facing: 'EAST', ratePerSqFt: 4500, basePrice: 5400000, floorRiseAmount: 50000, plcAmount: 0, gstPercent: 5, taxMode: 'EXCLUDED', status: 'AVAILABLE' },
      ],
    };

    const sampleRows = rowsByType[pt] || rowsByType[PropertyType.RESIDENTIAL];
    for (const r of sampleRows) {
      sheet.addRow(r);
    }

    const arrayBuffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(arrayBuffer);
  }

  async importUnitsFromExcel(
    user: AuthenticatedUser,
    projectId: string,
    fileBuffer: Buffer,
    fileName: string,
  ) {
    if (!isValidObjectId(projectId)) throw new NotFoundException('Project not found');
    if (!this.canViewAllProjects(user) && !user.siteIds.includes(projectId)) {
      throw new ForbiddenException('Project not assigned to your account');
    }
    const project = await this.projectModel.findById(projectId).lean();
    if (!project) throw new NotFoundException('Project not found');

    const rawRows: Record<string, any>[] = [];
    const lowerName = (fileName || '').toLowerCase();

    if (lowerName.endsWith('.csv')) {
      const parsed = parseCsv(fileBuffer.toString('utf8'), {
        columns: true,
        skip_empty_lines: true,
        trim: true,
      }) as Record<string, any>[];
      rawRows.push(...parsed);
    } else {
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(fileBuffer as any);
      const sheet = workbook.worksheets[0];
      if (!sheet) throw new BadRequestException('No worksheet found in Excel file');

      const headerRow = sheet.getRow(1);
      const headers: string[] = [];
      headerRow.eachCell({ includeEmpty: true }, (cell, colNum) => {
        headers[colNum] = String(cell.value ?? '').trim();
      });

      sheet.eachRow((row, rowNum) => {
        if (rowNum === 1) return;
        const obj: Record<string, any> = {};
        let hasData = false;
        row.eachCell({ includeEmpty: true }, (cell, colNum) => {
          const h = headers[colNum];
          if (!h) return;
          const val =
            cell.value && typeof cell.value === 'object' && 'result' in cell.value
              ? (cell.value as any).result
              : cell.value;
          if (val !== null && val !== undefined && String(val).trim() !== '') {
            hasData = true;
          }
          obj[h] = val;
        });
        if (hasData) rawRows.push(obj);
      });
    }

    if (rawRows.length === 0) {
      throw new BadRequestException('Uploaded file contains no unit rows');
    }

    const pickField = (normObj: Record<string, any>, keys: string[]) => {
      for (const k of keys) {
        if (normObj[k] !== undefined && normObj[k] !== null && String(normObj[k]).trim() !== '') {
          return normObj[k];
        }
      }
      return undefined;
    };

    const existingTowers = await this.towerModel.find({ projectId: project._id }).lean();
    const towerByCode = new Map<string, any>(existingTowers.map((t) => [t.code.toUpperCase(), t]));
    const towerByName = new Map<string, any>(existingTowers.map((t) => [t.name.toLowerCase(), t]));

    let created = 0;
    let updated = 0;
    let towersCreated = 0;
    const errors: string[] = [];

    for (let i = 0; i < rawRows.length; i++) {
      const row = rawRows[i];
      const norm: Record<string, any> = {};
      for (const [k, v] of Object.entries(row)) {
        const cleanKey = k.toLowerCase().replace(/[^a-z0-9]/g, '');
        norm[cleanKey] = v;
      }

      const rawUnitNum = pickField(norm, [
        'unitnumber',
        'flatnumber',
        'plotnumber',
        'shednumber',
        'unitno',
        'flatno',
        'number',
      ]);
      if (!rawUnitNum) {
        errors.push(`Row ${i + 2}: Unit Number is required`);
        continue;
      }

      const unitNumber = String(rawUnitNum).trim().toUpperCase();
      const towerRaw = String(
        pickField(norm, ['towerblock', 'tower', 'block', 'sector', 'wing', 'phase']) ||
          'Tower A',
      ).trim();
      const towerCode = towerRaw
        .replace(/^(tower|block|sector|wing|phase)\s+/i, '')
        .trim()
        .toUpperCase()
        .replace(/\s+/g, '-') || 'A';

      let tower: any = towerByName.get(towerRaw.toLowerCase()) || towerByCode.get(towerCode);
      if (!tower) {
        tower = await this.towerModel.create({
          projectId: project._id,
          name: towerRaw,
          code: towerCode,
          totalFloors: 1,
          unitsPerFloor: 4,
        });
        towerByCode.set(towerCode, tower);
        towerByName.set(towerRaw.toLowerCase(), tower);
        towersCreated++;
      }

      const unitName = pickField(norm, ['unitname', 'flatname', 'plotname', 'name']);
      const floorNumber = Math.max(
        0,
        Number(pickField(norm, ['floor', 'floornumber', 'floorno']) ?? 0) || 0,
      );
      const defaultUnitType =
        project.propertyType === PropertyType.INDUSTRIAL
          ? UnitType.INDUSTRIAL
          : project.propertyType === PropertyType.PLOT
          ? UnitType.PLOT
          : project.propertyType === PropertyType.COMMERCIAL
          ? UnitType.COMMERCIAL
          : UnitType.TWO_BHK;
      const unitType = String(
        pickField(norm, ['type', 'unittype', 'configuration', 'category']) || defaultUnitType,
      )
        .trim()
        .toUpperCase();

      const dimensions = pickField(norm, ['dimensionswxlft', 'dimensions', 'size', 'dimension']);
      const widthFt = Number(pickField(norm, ['widthft', 'width']) || 0) || undefined;
      const lengthFt = Number(pickField(norm, ['lengthft', 'length']) || 0) || undefined;
      const carpetAreaSqFt = Number(pickField(norm, ['carpetareasqft', 'carpetarea', 'carpet']) || 0) || undefined;
      const superBuiltUpSqFt =
        Number(pickField(norm, ['superbuiltupsqft', 'superbuiltup', 'area', 'areasqft']) || 0) ||
        undefined;
      const ratePerSqFt = Number(pickField(norm, ['ratesqft', 'ratepersqft', 'rate']) || 0) || undefined;
      const basePrice = Number(pickField(norm, ['basecostinr', 'baseprice', 'basecost', 'cost']) || 0);
      const floorRiseAmount = Number(pickField(norm, ['floorriseinr', 'floorrise', 'floorriseamount']) || 0);
      const plcAmount = Number(pickField(norm, ['plcinr', 'plc', 'plcamount']) || 0);
      const rawGst = pickField(norm, ['gst', 'gstpercent']);
      const gstPercent = rawGst !== undefined ? Number(rawGst) : undefined;
      const rawTaxMode = String(pickField(norm, ['taxmodeexcludedincluded', 'taxmode', 'tax']) || '').toUpperCase();
      const taxMode = rawTaxMode.includes('INC') ? TaxMode.INCLUDED : rawTaxMode.includes('EXC') ? TaxMode.EXCLUDED : undefined;
      const facing = String(pickField(norm, ['facing']) || 'EAST').trim().toUpperCase();
      const rawStatus = String(pickField(norm, ['status']) || UnitStatus.AVAILABLE).trim().toUpperCase();
      const status = Object.values(UnitStatus).includes(rawStatus as UnitStatus)
        ? (rawStatus as UnitStatus)
        : UnitStatus.AVAILABLE;

      const resolved = this.resolveDimensionsAndPricing(
        {
          dimensions: dimensions ? String(dimensions) : undefined,
          widthFt,
          lengthFt,
          carpetAreaSqFt,
          superBuiltUpSqFt,
          ratePerSqFt,
          basePrice,
          floorRiseAmount,
          plcAmount,
          gstPercent,
          taxMode,
        },
        project,
      );

      const existing = await this.unitModel.findOne({ towerId: tower._id, unitNumber }).lean();
      if (existing) {
        await this.unitModel.updateOne(
          { _id: existing._id },
          {
            $set: {
              unitName: unitName ? String(unitName).trim() : (existing as any).unitName || null,
              floorNumber,
              unitType,
              dimensions: resolved.dimensions || null,
              widthFt: resolved.widthFt ?? null,
              lengthFt: resolved.lengthFt ?? null,
              ratePerSqFt: resolved.ratePerSqFt ?? null,
              carpetAreaSqFt: resolved.carpetAreaSqFt,
              superBuiltUpSqFt: resolved.superBuiltUpSqFt,
              facing,
              basePrice: resolved.basePrice,
              floorRiseAmount: resolved.floorRiseAmount,
              plcAmount: resolved.plcAmount,
              gstPercent: resolved.pricing.gstPercent,
              taxMode: resolved.pricing.taxMode,
              totalPrice: resolved.pricing.totalPrice,
            },
          },
        );
        updated++;
      } else {
        await this.unitModel.create({
          projectId: project._id,
          towerId: tower._id,
          unitNumber,
          unitName: unitName ? String(unitName).trim() : undefined,
          floorNumber,
          unitType,
          dimensions: resolved.dimensions,
          widthFt: resolved.widthFt,
          lengthFt: resolved.lengthFt,
          ratePerSqFt: resolved.ratePerSqFt,
          carpetAreaSqFt: resolved.carpetAreaSqFt,
          superBuiltUpSqFt: resolved.superBuiltUpSqFt,
          facing,
          basePrice: resolved.basePrice,
          floorRiseAmount: resolved.floorRiseAmount,
          plcAmount: resolved.plcAmount,
          gstPercent: resolved.pricing.gstPercent,
          taxMode: resolved.pricing.taxMode,
          totalPrice: resolved.pricing.totalPrice,
          status,
        });
        created++;
      }
    }

    const detail = await this.getProjectDetail(user, projectId);
    return {
      created,
      updated,
      towersCreated,
      totalProcessed: created + updated,
      errors,
      project: detail,
    };
  }

  async createOffer(projectId: string, dto: CreateOfferDto) {
    if (!isValidObjectId(projectId)) throw new NotFoundException('Project not found');
    const created = await this.offerModel.create({
      projectId: toObjectId(projectId),
      title: dto.title,
      description: dto.description,
      discountType: dto.discountType,
      discountValue: dto.discountValue,
      validFrom: new Date(dto.validFrom),
      validTo: new Date(dto.validTo),
      isActive: dto.isActive ?? true,
    });
    return normalizeDoc(created);
  }
}
