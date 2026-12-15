import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { PermissionCode, RoleCode, UnitStatus } from '@realestate/shared';
import {
  Booking,
  BookingDocument,
  ConstructionUpdate,
  ConstructionUpdateDocument,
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
} from '../../database/schemas/all.schemas';
import { isValidObjectId, normalizeDoc, strId, toObjectId } from '../../database/mongo.helpers';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import {
  CreateOfferDto,
  CreateProjectDto,
  CreateTowerDto,
  CreateUnitDto,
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
    @InjectModel(SupportTicket.name) private readonly ticketModel: Model<SupportTicketDocument>,
    @InjectModel(ConstructionUpdate.name)
    private readonly constructionModel: Model<ConstructionUpdateDocument>,
  ) {}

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
        offers: normalizeDoc(pOffers),
        _count: {
          towers: towerCountMap.get(pid) || 0,
          units: pUnits.length,
          leads: leadCountMap.get(pid) || 0,
        },
        unitStats: {
          total: pUnits.length,
          available: pUnits.filter((u) => u.status === UnitStatus.AVAILABLE).length,
          reserved: pUnits.filter((u) => u.status === UnitStatus.RESERVED).length,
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

    return {
      ...normalizeDoc(project),
      towers: towers.map((t) => ({
        ...normalizeDoc(t),
        units: normalizeDoc(units.filter((u) => strId(u.towerId) === strId(t._id))),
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
    const created = await this.projectModel.create({ ...dto, code, isActive: true });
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
    const tower = await this.towerModel.findById(dto.towerId).lean();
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
    const gstPercent = dto.gstPercent ?? 5;
    const totalPrice = (dto.basePrice + floorRise + plc) * (1 + gstPercent / 100);

    const created = await this.unitModel.create({
      projectId: toObjectId(projectId),
      towerId: tower._id,
      unitNumber,
      floorNumber: dto.floorNumber,
      unitType: dto.unitType,
      carpetAreaSqFt: dto.carpetAreaSqFt,
      superBuiltUpSqFt: dto.superBuiltUpSqFt,
      facing: dto.facing,
      basePrice: dto.basePrice,
      floorRiseAmount: floorRise,
      plcAmount: plc,
      gstPercent,
      totalPrice,
      status: UnitStatus.AVAILABLE,
    });
    return normalizeDoc(created);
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
    const projMap = new Map(projects.map((p) => [strId(p._id), normalizeDoc(p)]));
    const towerMap = new Map(towers.map((t) => [strId(t._id), normalizeDoc(t)]));

    return units.map((u) => ({
      ...normalizeDoc(u),
      project: projMap.get(strId(u.projectId)) || null,
      tower: towerMap.get(strId(u.towerId)) || null,
    }));
  }

  async updateUnitStatus(user: AuthenticatedUser, unitId: string, dto: UpdateUnitStatusDto) {
    if (!isValidObjectId(unitId)) throw new NotFoundException('Unit not found');
    const unit = await this.unitModel.findById(unitId).lean();
    if (!unit) throw new NotFoundException('Unit not found');

    if (!this.canViewAllProjects(user) && !user.siteIds.includes(strId(unit.projectId))) {
      throw new ForbiddenException('Unit belongs to an unassigned project');
    }

    if (!Object.values(UnitStatus).includes(dto.status as UnitStatus)) {
      throw new BadRequestException('Invalid unit status');
    }

    const updated = await this.unitModel
      .findByIdAndUpdate(
        unitId,
        {
          $set: {
            status: dto.status,
            reservedForLeadId: dto.status === UnitStatus.RESERVED ? dto.reservedForLeadId || null : null,
            reservedUntil:
              dto.status === UnitStatus.RESERVED ? new Date(Date.now() + 48 * 3600000) : null,
          },
        },
        { new: true },
      )
      .lean();
    return normalizeDoc(updated);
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
