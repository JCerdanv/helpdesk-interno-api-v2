// src/prisma/prisma.module.ts
import { Global, Module } from '@nestjs/common';
import { AppService } from '../app.service.js';
import { PrismaService } from './prisma.service.js';

@Global()
@Module({
  providers: [PrismaService, AppService],
  exports: [PrismaService, AppService],
})
export class PrismaModule {}
