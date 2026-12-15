import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PermissionCode, RoleCode, UnitStatus } from '@realestate/shared';
import { PrismaService } from '../../prisma/prisma.service';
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
  constructor(private readonly prisma: PrismaService) {}

  private canViewAllProjects(user: AuthenticatedUser) {
    return (
      user.roleCode === RoleCode.HEAD_OFFICE ||
      user.permissions?.includes(PermissionCode.PROJECTS_VIEW_ALL)
    );
  }

  async listProjects(user: AuthenticatedUser) {
    const where: any = { isActive: true };
    if (!this.canViewAllProjects(user)) {
      where.id = { in: user.siteIds };
    }

    const projects = await this.prisma.project.findMany({
      where,
      include: {
        _count: { select: { towers: true, units: true, leads: true } },
        units: { select: { status: true, unitType: true } },
        offers: { where: { isActive: true } },
      },
      orderBy: { code: 'asc' },
    });

    return projects.map((p) => {
      const unitStats = {
        total: p.units.length,
        available: p.units.filter((u) => u.status === UnitStatus.AVAILABLE).length,
        reserved: p.units.filter((u) => u.status === UnitStatus.RESERVED).length,
        booked: p.units.filter((u) => u.status === UnitStatus.BOOKED).length,
        sold: p.units.filter((u) => u.status === UnitStatus.SOLD).length,
      };
      const { units: _units, ...rest } = p;
      return { ...rest, unitStats };
    });
  }

  async getProjectDetail(user: AuthenticatedUser, projectId: string) {
    if (!this.canViewAllProjects(user) && !user.siteIds.includes(projectId)) {
      throw new ForbiddenException('Project not assigned to your account');
    }

    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: {
        towers: {
          include: {
            units: {
              orderBy: [{ floorNumber: 'desc' }, { unitNumber: 'asc' }],
            },
          },
          orderBy: { code: 'asc' },
        },
        offers: { orderBy: { createdAt: 'desc' } },
        constructionUpdates: {
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
        _count: { select: { leads: true, bookings: true, supportTickets: true } },
      },
    });
    if (!project) throw new NotFoundException('Project not found');
    return project;
  }

  async createProject(dto: CreateProjectDto) {
    const last = await this.prisma.project.findFirst({
      orderBy: { code: 'desc' },
      select: { code: true },
    });
    const num = last ? Number(last.code.split('-').pop() || '0') : 0;
    const code = `SG-SITE-${String((Number.isFinite(num) ? num : 0) + 1).padStart(2, '0')}`;
    return this.prisma.project.create({
      data: { ...dto, code },
    });
  }

  async createTower(projectId: string, dto: CreateTowerDto) {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } });
    if (!project) throw new NotFoundException('Project not found');

    const towerCode = dto.code.trim().toUpperCase();
    const existing = await this.prisma.tower.findUnique({
      where: { projectId_code: { projectId, code: towerCode } },
    });
    if (existing) {
      throw new ConflictException(`Tower code "${towerCode}" already exists in ${project.name}`);
    }

    return this.prisma.tower.create({
      data: {
        projectId,
        name: dto.name.trim(),
        code: towerCode,
        totalFloors: dto.totalFloors,
        unitsPerFloor: dto.unitsPerFloor ?? 4,
      },
    });
  }

  async createUnit(projectId: string, dto: CreateUnitDto) {
    const tower = await this.prisma.tower.findUnique({ where: { id: dto.towerId } });
    if (!tower || tower.projectId !== projectId) {
      throw new NotFoundException('Tower not found in this project');
    }

    const unitNumber = dto.unitNumber.trim().toUpperCase();
    const existing = await this.prisma.unit.findUnique({
      where: { towerId_unitNumber: { towerId: dto.towerId, unitNumber } },
    });
    if (existing) {
      throw new ConflictException(`Unit ${unitNumber} already exists in ${tower.name}`);
    }

    const floorRise = dto.floorRiseAmount ?? 0;
    const plc = dto.plcAmount ?? 0;
    const gstPercent = dto.gstPercent ?? 5;
    const totalPrice = (dto.basePrice + floorRise + plc) * (1 + gstPercent / 100);

    return this.prisma.unit.create({
      data: {
        projectId,
        towerId: dto.towerId,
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
      },
    });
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
      where.projectId = filters.projectId;
    } else if (!this.canViewAllProjects(user)) {
      where.projectId = { in: user.siteIds };
    }
    if (filters.unitType) where.unitType = filters.unitType;
    if (filters.status) where.status = filters.status;

    return this.prisma.unit.findMany({
      where,
      include: {
        project: { select: { id: true, code: true, name: true } },
        tower: { select: { id: true, name: true, code: true } },
      },
      orderBy: [{ projectId: 'asc' }, { floorNumber: 'desc' }, { unitNumber: 'asc' }],
    });
  }

  async updateUnitStatus(user: AuthenticatedUser, unitId: string, dto: UpdateUnitStatusDto) {
    const unit = await this.prisma.unit.findUnique({ where: { id: unitId } });
    if (!unit) throw new NotFoundException('Unit not found');

    if (user.roleCode !== RoleCode.HEAD_OFFICE && !user.siteIds.includes(unit.projectId)) {
      throw new ForbiddenException('Unit belongs to an unassigned project');
    }

    if (!Object.values(UnitStatus).includes(dto.status as UnitStatus)) {
      throw new BadRequestException('Invalid unit status');
    }

    return this.prisma.unit.update({
      where: { id: unitId },
      data: {
        status: dto.status,
        reservedForLeadId: dto.status === UnitStatus.RESERVED ? dto.reservedForLeadId || null : null,
        reservedUntil:
          dto.status === UnitStatus.RESERVED
            ? new Date(Date.now() + 48 * 3600000)
            : null,
      },
    });
  }

  async createOffer(projectId: string, dto: CreateOfferDto) {
    return this.prisma.projectOffer.create({
      data: {
        projectId,
        title: dto.title,
        description: dto.description,
        discountType: dto.discountType,
        discountValue: dto.discountValue,
        validFrom: new Date(dto.validFrom),
        validTo: new Date(dto.validTo),
        isActive: dto.isActive ?? true,
      },
    });
  }
}
