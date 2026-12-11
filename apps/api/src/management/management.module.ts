import { Module } from '@nestjs/common';
import { LotsModule } from '../lots/lots.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { OwnerController } from './owner.controller';
import { OwnerService } from './owner.service';

@Module({
  imports: [LotsModule],
  controllers: [OwnerController, AdminController],
  providers: [OwnerService, AdminService],
  exports: [OwnerService, AdminService],
})
export class ManagementModule {}
