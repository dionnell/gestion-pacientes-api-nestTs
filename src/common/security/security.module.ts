import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { AccessTokenService } from '../auth/access-token.service';
import { JwtAccessTokenService } from '../auth/jwt-access-token.service';
import { Env } from '../../config/env.validation';
import { BcryptPasswordHasher } from './bcrypt-password-hasher';
import { PasswordHasher } from './password-hasher';

@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        secret: config.get('JWT_ACCESS_SECRET', { infer: true }),
        signOptions: {
          algorithm: 'HS256',
          expiresIn:
            config.get('ACCESS_TOKEN_TTL_MINUTES', { infer: true }) * 60,
        },
      }),
    }),
  ],
  providers: [
    { provide: PasswordHasher, useClass: BcryptPasswordHasher },
    { provide: AccessTokenService, useClass: JwtAccessTokenService },
  ],
  exports: [PasswordHasher, AccessTokenService],
})
export class SecurityModule {}
