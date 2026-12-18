import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PermissionCode } from '../../shared';
import {
  AuthenticatedUser,
  CurrentUser,
  RequireAnyPermission,
} from '../../common/decorators/auth.decorators';
import { BookingsService } from './bookings.service';
import {
  CancelBookingDto,
  CreateBookingDto,
  UpdateBookingDto,
} from './dto/bookings.dto';

@ApiTags('Bookings & Allotments')
@ApiBearerAuth()
@RequireAnyPermission(
  PermissionCode.LEADS_VIEW_ASSIGNED_SITES,
  PermissionCode.LEADS_VIEW_ALL_SITES,
  PermissionCode.UNITS_MANAGE,
)
@Controller('bookings')
export class BookingsController {
  constructor(private readonly service: BookingsService) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('projectId') projectId?: string,
    @Query('status') status?: string,
  ) {
    return this.service.listBookings(user, projectId, status);
  }

  @Post()
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateBookingDto) {
    return this.service.createBooking(user, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateBookingDto,
  ) {
    return this.service.updateBooking(user, id, dto);
  }

  @Post(':id/cancel')
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: CancelBookingDto,
  ) {
    return this.service.cancelBooking(user, id, dto);
  }
}
