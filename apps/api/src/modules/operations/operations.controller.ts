import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/auth.decorators';
import { OperationsService } from './operations.service';

@ApiTags('Dashboards, Reports, Segments, Support & Construction')
@ApiBearerAuth()
@Controller('operations')
export class OperationsController {
  constructor(private readonly service: OperationsService) {}

  @Get('dashboards')
  getDashboards(@CurrentUser() user: AuthenticatedUser) {
    return this.service.getDashboards(user);
  }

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

  @Get('reports')
  getReports(@CurrentUser() user: AuthenticatedUser, @Query('projectId') projectId?: string) {
    return this.service.getReports(user, projectId);
  }

  @Get('tickets')
  listTickets(
    @CurrentUser() user: AuthenticatedUser,
    @Query('projectId') projectId?: string,
    @Query('status') status?: string,
  ) {
    return this.service.listTickets(user, projectId, status);
  }

  @Post('tickets')
  createTicket(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      customerId: string;
      projectId: string;
      category: string;
      subject: string;
      description: string;
      priority?: string;
      assignedToId?: string;
    },
  ) {
    return this.service.createTicket(user, body);
  }

  @Patch('tickets/:id')
  updateTicket(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body()
    body: { status?: string; resolutionNote?: string; csatRating?: number; assignedToId?: string },
  ) {
    return this.service.updateTicket(user, id, body);
  }

  @Get('construction')
  listConstruction(@CurrentUser() user: AuthenticatedUser, @Query('projectId') projectId?: string) {
    return this.service.listConstructionUpdates(user, projectId);
  }

  @Post('construction')
  createConstruction(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      projectId: string;
      towerId?: string;
      milestoneTitle: string;
      floorRange?: string;
      progressPercent: number;
      expectedCompletion?: string;
      summary: string;
    },
  ) {
    return this.service.createConstructionUpdate(user, body);
  }
}
