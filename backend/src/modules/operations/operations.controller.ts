import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PermissionCode } from '../../shared';
import {
  AuthenticatedUser,
  CurrentUser,
  RequireAnyPermission,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import {
  CreateConstructionMilestoneDto,
  CreateConstructionUpdateDto,
  CreateTicketDto,
  UpdateConstructionMilestoneDto,
  UpdateTicketDto,
} from './dto/operations.dto';
import { OperationsService } from './operations.service';

@ApiTags('Dashboards, Reports, Segments, Support & Construction')
@ApiBearerAuth()
@Controller('operations')
export class OperationsController {
  constructor(private readonly service: OperationsService) {}

  @RequireAnyPermission(
    PermissionCode.LEADS_VIEW_ASSIGNED_SITES,
    PermissionCode.LEADS_VIEW_ALL_SITES,
    PermissionCode.PROJECTS_VIEW_ALL,
    PermissionCode.PROJECTS_MANAGE,
    PermissionCode.UNITS_MANAGE,
    PermissionCode.CROSS_SITE_VIEW,
  )
  @Get('dashboards')
  getDashboards(@CurrentUser() user: AuthenticatedUser) {
    return this.service.getDashboards(user);
  }

  @RequireAnyPermission(
    PermissionCode.LEADS_VIEW_ASSIGNED_SITES,
    PermissionCode.LEADS_VIEW_ALL_SITES,
    PermissionCode.PROJECTS_VIEW_ALL,
    PermissionCode.CROSS_SITE_VIEW,
  )
  @Get('segments')
  getSegment(
    @CurrentUser() user: AuthenticatedUser,
    @Query('projectId') projectId?: string,
    @Query('city') city?: string,
    @Query('unitType') unitType?: string,
    @Query('stage') stage?: string,
    @Query('priority') priority?: string,
    @Query('sourceCode') sourceCode?: string,
    @Query('customerType') customerType?: string,
    @Query('budgetMin') budgetMin?: string,
    @Query('budgetMax') budgetMax?: string,
    @Query('crossSiteOnly') crossSiteOnly?: string,
  ) {
    return this.service.getSegment(user, {
      projectId,
      city,
      unitType,
      stage,
      priority,
      sourceCode,
      customerType,
      budgetMin: budgetMin ? Number(budgetMin) : undefined,
      budgetMax: budgetMax ? Number(budgetMax) : undefined,
      crossSiteOnly: crossSiteOnly === 'true',
    });
  }

  @RequireAnyPermission(
    PermissionCode.LEADS_VIEW_ASSIGNED_SITES,
    PermissionCode.LEADS_VIEW_ALL_SITES,
    PermissionCode.PROJECTS_VIEW_ALL,
    PermissionCode.PROJECTS_MANAGE,
    PermissionCode.UNITS_MANAGE,
    PermissionCode.CROSS_SITE_VIEW,
  )
  @Get('reports')
  getReports(@CurrentUser() user: AuthenticatedUser, @Query('projectId') projectId?: string) {
    return this.service.getReports(user, projectId);
  }

  @RequireAnyPermission(
    PermissionCode.LEADS_VIEW_ASSIGNED_SITES,
    PermissionCode.LEADS_VIEW_ALL_SITES,
    PermissionCode.PROJECTS_VIEW_ALL,
    PermissionCode.PROJECTS_MANAGE,
    PermissionCode.UNITS_MANAGE,
    PermissionCode.CROSS_SITE_VIEW,
  )
  @Get('tickets')
  listTickets(
    @CurrentUser() user: AuthenticatedUser,
    @Query('projectId') projectId?: string,
    @Query('status') status?: string,
  ) {
    return this.service.listTickets(user, projectId, status);
  }

  @RequireAnyPermission(
    PermissionCode.LEADS_VIEW_ASSIGNED_SITES,
    PermissionCode.LEADS_VIEW_ALL_SITES,
    PermissionCode.PROJECTS_VIEW_ALL,
    PermissionCode.PROJECTS_MANAGE,
    PermissionCode.UNITS_MANAGE,
    PermissionCode.CROSS_SITE_VIEW,
  )
  @Post('tickets')
  createTicket(@CurrentUser() user: AuthenticatedUser, @Body() body: CreateTicketDto) {
    return this.service.createTicket(user, body);
  }

  @RequireAnyPermission(
    PermissionCode.LEADS_VIEW_ASSIGNED_SITES,
    PermissionCode.LEADS_VIEW_ALL_SITES,
    PermissionCode.PROJECTS_VIEW_ALL,
    PermissionCode.PROJECTS_MANAGE,
    PermissionCode.UNITS_MANAGE,
    PermissionCode.CROSS_SITE_VIEW,
  )
  @Patch('tickets/:id')
  updateTicket(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: UpdateTicketDto,
  ) {
    return this.service.updateTicket(user, id, body);
  }

  @Get('construction')
  listConstruction(@CurrentUser() user: AuthenticatedUser, @Query('projectId') projectId?: string) {
    return this.service.listConstructionUpdates(user, projectId);
  }

  @Post('construction')
  @RequirePermissions(PermissionCode.CONSTRUCTION_UPDATE)
  createConstruction(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateConstructionUpdateDto,
  ) {
    return this.service.createConstructionUpdate(user, body);
  }

  @Post('construction/milestones')
  @RequirePermissions(PermissionCode.CONSTRUCTION_MANAGE)
  createConstructionMilestone(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateConstructionMilestoneDto,
  ) {
    return this.service.createConstructionMilestone(user, body);
  }

  @Patch('construction/milestones/:id')
  @RequirePermissions(PermissionCode.CONSTRUCTION_UPDATE)
  updateConstructionMilestone(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: UpdateConstructionMilestoneDto,
  ) {
    return this.service.updateConstructionMilestone(user, id, body);
  }

  @Delete('construction/milestones/:id')
  @RequirePermissions(PermissionCode.CONSTRUCTION_MANAGE)
  deleteConstructionMilestone(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.service.deleteConstructionMilestone(user, id);
  }
}
