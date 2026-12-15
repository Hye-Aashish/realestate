import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PermissionCode } from '@realestate/shared';
import {
  AuthenticatedUser,
  CurrentUser,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import {
  CreateOfferDto,
  CreateProjectDto,
  CreateTowerDto,
  CreateUnitDto,
  UpdateUnitStatusDto,
} from './dto/projects.dto';
import { ProjectsService } from './projects.service';

@ApiTags('Projects & Inventory')
@ApiBearerAuth()
@Controller('projects')
export class ProjectsController {
  constructor(private readonly service: ProjectsService) {}

  @Get()
  listProjects(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listProjects(user);
  }

  @RequirePermissions(PermissionCode.PROJECTS_MANAGE)
  @Post()
  createProject(@Body() dto: CreateProjectDto) {
    return this.service.createProject(dto);
  }

  @Get('units/inventory')
  listUnits(
    @CurrentUser() user: AuthenticatedUser,
    @Query('projectId') projectId?: string,
    @Query('unitType') unitType?: string,
    @Query('status') status?: string,
  ) {
    return this.service.listUnits(user, { projectId, unitType, status });
  }

  @RequirePermissions(PermissionCode.UNITS_MANAGE)
  @Patch('units/:unitId/status')
  updateUnitStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('unitId') unitId: string,
    @Body() dto: UpdateUnitStatusDto,
  ) {
    return this.service.updateUnitStatus(user, unitId, dto);
  }

  @Get(':projectId')
  getDetail(@CurrentUser() user: AuthenticatedUser, @Param('projectId') projectId: string) {
    return this.service.getProjectDetail(user, projectId);
  }

  @RequirePermissions(PermissionCode.PROJECTS_MANAGE)
  @Post(':projectId/towers')
  createTower(@Param('projectId') projectId: string, @Body() dto: CreateTowerDto) {
    return this.service.createTower(projectId, dto);
  }

  @RequirePermissions(PermissionCode.UNITS_MANAGE)
  @Post(':projectId/units')
  createUnit(@Param('projectId') projectId: string, @Body() dto: CreateUnitDto) {
    return this.service.createUnit(projectId, dto);
  }

  @RequirePermissions(PermissionCode.PROJECTS_MANAGE)
  @Post(':projectId/offers')
  createOffer(@Param('projectId') projectId: string, @Body() dto: CreateOfferDto) {
    return this.service.createOffer(projectId, dto);
  }
}
