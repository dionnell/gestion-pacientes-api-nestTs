import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaClient } from '@prisma/client';
import { Env } from '../../config/env.validation';
import { applyTenantScope } from './tenant-scope';

/** Forma mínima de lo que Prisma entrega a una extensión de consultas. */
interface TenantOperation {
  model: string;
  operation: string;
  args: unknown;
  query: (args: never) => Promise<unknown>;
}

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor(config: ConfigService<Env, true>) {
    super({ datasourceUrl: config.get('DATABASE_URL', { infer: true }) });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  /**
   * Cliente acotado a una organización: toda consulta sobre modelos de negocio
   * queda filtrada por organization_id (ver tenant-scope.ts).
   * Úsalo en todos los repositorios que manejan datos de una organización.
   */
  forTenant(organizationId: string) {
    return this.$extends({
      name: 'tenant-scope',
      query: {
        $allModels: {
          $allOperations({ model, operation, args, query }: TenantOperation) {
            const scoped = applyTenantScope(
              model,
              operation,
              args,
              organizationId,
            );
            return query(scoped as never);
          },
        },
      },
    });
  }
}
