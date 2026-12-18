import { Body, Controller, Get, Header, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PermissionCode } from '../../shared';
import {
  AuthenticatedUser,
  CurrentUser,
  RequireAnyPermission,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { CrmService } from './crm.service';
import {
  AssignLeadDto,
  CreateInteractionDto,
  CreateLeadDto,
  ImportLeadsCsvDto,
  UpdateLeadPriorityDto,
  UpdateLeadStageDto,
} from './dto/crm.dto';

@ApiTags('CRM & Cross-Site Customer Tracking')
@ApiBearerAuth()
@RequireAnyPermission(
  PermissionCode.LEADS_VIEW_ASSIGNED_SITES,
  PermissionCode.LEADS_VIEW_ALL_SITES,
  PermissionCode.CROSS_SITE_VIEW,
  PermissionCode.LEADS_CREATE,
)
@Controller('crm')
export class CrmController {
  constructor(private readonly service: CrmService) {}

  @Get('sources')
  getSources() {
    return this.service.getLeadSources();
  }

  @Get('customers')
  listCustomers(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listCustomers(user);
  }

  @Get('customers/lookup')
  lookupCrossSite(@Query('phone') phone?: string, @Query('email') email?: string) {
    return this.service.lookupCustomerCrossSite(phone, email);
  }

  @Get('customers/:id/360')
  getCustomer360(@Param('id') id: string) {
    return this.service.getCustomer360(id);
  }

  @Get('leads')
  listLeads(
    @CurrentUser() user: AuthenticatedUser,
    @Query('projectId') projectId?: string,
    @Query('stage') stage?: string,
    @Query('priority') priority?: string,
    @Query('status') status?: string,
    @Query('assignedToId') assignedToId?: string,
    @Query('search') search?: string,
    @Query('crossSiteOnly') crossSiteOnly?: string,
  ) {
    return this.service.listLeads(user, {
      projectId,
      stage,
      priority,
      status,
      assignedToId,
      search,
      crossSiteOnly: crossSiteOnly === 'true',
    });
  }

  @RequirePermissions(PermissionCode.LEADS_IMPORT_EXPORT)
  @Post('leads/import')
  importCsv(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: ImportLeadsCsvDto,
  ) {
    return this.service.importLeadsCsv(user, body.projectId, body.csvText);
  }

  @RequirePermissions(PermissionCode.LEADS_IMPORT_EXPORT)
  @Get('leads/export')
  @Header('Content-Type', 'text/csv')
  exportCsv(@CurrentUser() user: AuthenticatedUser, @Query('projectId') projectId?: string) {
    return this.service.exportLeadsCsv(user, projectId);
  }

  @Get('leads/:id')
  getLeadDetail(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.service.getLeadDetail(user, id);
  }

  @RequirePermissions(PermissionCode.LEADS_CREATE)
  @Post('leads')
  createLead(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateLeadDto) {
    return this.service.createLead(user, dto);
  }

  @RequirePermissions(PermissionCode.LEADS_ASSIGN)
  @Patch('leads/:id/assign')
  assignLead(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: AssignLeadDto,
  ) {
    return this.service.assignLead(user, id, dto);
  }

  @Patch('leads/:id/stage')
  updateStage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateLeadStageDto,
  ) {
    return this.service.updateLeadStage(user, id, dto);
  }

  @Patch('leads/:id/priority')
  updatePriority(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: UpdateLeadPriorityDto,
  ) {
    return this.service.updatePriority(user, id, body.priority);
  }

  @Post('leads/:id/interactions')
  logInteraction(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: CreateInteractionDto,
  ) {
    return this.service.logInteraction(user, id, dto);
  }
}
