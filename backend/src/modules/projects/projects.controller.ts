import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { PermissionCode } from '../../shared';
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
  PlanProjectUnitsDto,
  UpdateFloorPricingDto,
  UpdateProjectTaxDto,
  UpdateUnitDetailsDto,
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

  @Get('units/sample-excel')
  async downloadSampleExcel(
    @Res() res: Response,
    @Query('propertyType') propertyType?: string,
  ) {
    const buffer = await this.service.generateSampleExcel(propertyType);
    const label = (propertyType || 'RESIDENTIAL').toLowerCase();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="shyam-sample-${label}-units.xlsx"`,
    );
    res.send(buffer);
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

  @RequirePermissions(PermissionCode.UNITS_MANAGE)
  @Patch('units/:unitId/details')
  updateUnitDetails(
    @CurrentUser() user: AuthenticatedUser,
    @Param('unitId') unitId: string,
    @Body() dto: UpdateUnitDetailsDto,
  ) {
    return this.service.updateUnitDetails(user, unitId, dto);
  }

  @RequirePermissions(PermissionCode.UNITS_MANAGE)
  @Patch(':projectId/tax')
  updateProjectTax(
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId') projectId: string,
    @Body() dto: UpdateProjectTaxDto,
  ) {
    return this.service.updateProjectTax(user, projectId, dto);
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

  @RequirePermissions(PermissionCode.UNITS_MANAGE)
  @Post(':projectId/units/plan')
  planUnits(
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId') projectId: string,
    @Body() dto: PlanProjectUnitsDto,
  ) {
    return this.service.planProjectUnits(user, projectId, dto);
  }

  @RequirePermissions(PermissionCode.UNITS_MANAGE)
  @Patch(':projectId/floor-pricing')
  updateFloorPricing(
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId') projectId: string,
    @Body() dto: UpdateFloorPricingDto,
  ) {
    return this.service.updateFloorPricing(user, projectId, dto);
  }

  @RequirePermissions(PermissionCode.UNITS_MANAGE)
  @Post(':projectId/units/import-excel')
  @UseInterceptors(FileInterceptor('file'))
  importExcel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId') projectId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('Please attach an Excel (.xlsx) or CSV file');
    }
    return this.service.importUnitsFromExcel(user, projectId, file.buffer, file.originalname);
  }

  @RequirePermissions(PermissionCode.PROJECTS_MANAGE)
  @Post(':projectId/offers')
  createOffer(@Param('projectId') projectId: string, @Body() dto: CreateOfferDto) {
    return this.service.createOffer(projectId, dto);
  }
}
