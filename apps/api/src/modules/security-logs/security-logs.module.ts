import { Module } from '@nestjs/common';
import { SecurityLogsController } from './security-logs.controller';
import { SecurityLogsService } from './security-logs.service';

@Module({
  controllers: [SecurityLogsController],
  providers: [SecurityLogsService],
})
export class SecurityLogsModule {}
