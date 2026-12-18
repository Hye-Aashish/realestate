import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PermissionCode } from '../../shared';
import {
  AuthenticatedUser,
  CurrentUser,
  RequireAnyPermission,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import {
  CompleteFollowUpDto,
  CompleteSiteVisitDto,
  CreateFollowUpDto,
  CreatePipelineStageDto,
  CreateSiteVisitDto,
  CreateTaskDto,
  ReorderStagesDto,
  UpdatePipelineStageDto,
  UpdateTaskStatusDto,
} from './dto/pipeline.dto';
import { PipelineService } from './pipeline.service';

@ApiTags('Pipeline, Follow-ups, Site Visits & Employee Panel')
@ApiBearerAuth()
@RequireAnyPermission(
  PermissionCode.LEADS_VIEW_ASSIGNED_SITES,
  PermissionCode.LEADS_VIEW_ALL_SITES,
  PermissionCode.CROSS_SITE_VIEW,
  PermissionCode.LEADS_CREATE,
)
@Controller('pipeline')
export class PipelineController {
  constructor(private readonly service: PipelineService) {}

  @Get('stages')
  listStages() {
    return this.service.listStages();
  }

  @RequirePermissions(PermissionCode.LEADS_ASSIGN)
  @Post('stages')
  createStage(@Body() dto: CreatePipelineStageDto) {
    return this.service.createStage(dto);
  }

  @RequirePermissions(PermissionCode.LEADS_ASSIGN)
  @Put('stages/reorder')
  reorderStages(@Body() dto: ReorderStagesDto) {
    return this.service.reorderStages(dto.stageIds);
  }

  @RequirePermissions(PermissionCode.LEADS_ASSIGN)
  @Patch('stages/:id')
  updateStage(@Param('id') id: string, @Body() dto: UpdatePipelineStageDto) {
    return this.service.updateStage(id, dto);
  }

  @RequirePermissions(PermissionCode.LEADS_ASSIGN)
  @Delete('stages/:id')
  deleteStage(@Param('id') id: string, @Query('moveTo') moveTo?: string) {
    return this.service.deleteStage(id, moveTo);
  }

  @Get('employee-panel')
  getEmployeePanel(@CurrentUser() user: AuthenticatedUser) {
    return this.service.getEmployeePanelSummary(user);
  }

  @Post('follow-ups')
  createFollowUp(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateFollowUpDto) {
    return this.service.createFollowUp(user, dto);
  }

  @Get('follow-ups')
  listFollowUps(
    @CurrentUser() user: AuthenticatedUser,
    @Query('overdueOnly') overdueOnly?: string,
  ) {
    return this.service.listFollowUps(user, overdueOnly === 'true');
  }

  @Patch('follow-ups/:id/complete')
  completeFollowUp(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: CompleteFollowUpDto,
  ) {
    return this.service.completeFollowUp(user, id, dto);
  }

  @Post('site-visits')
  createSiteVisit(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateSiteVisitDto) {
    return this.service.createSiteVisit(user, dto);
  }

  @Get('site-visits')
  listSiteVisits(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listSiteVisits(user);
  }

  @Patch('site-visits/:id/complete')
  completeSiteVisit(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: CompleteSiteVisitDto,
  ) {
    return this.service.completeSiteVisit(user, id, dto);
  }

  @Post('tasks')
  createTask(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateTaskDto) {
    return this.service.createTask(user, dto);
  }

  @Get('tasks')
  listTasks(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listTasks(user);
  }

  @Patch('tasks/:id/status')
  updateTaskStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: UpdateTaskStatusDto,
  ) {
    return this.service.updateTaskStatus(user.userId, id, body.status);
  }
}
