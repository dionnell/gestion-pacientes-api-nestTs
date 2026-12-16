import { UnauthorizedException } from '@nestjs/common';
import { PasswordHasher } from '../../../common/security/password-hasher';
import type { Account } from '../domain/account';
import { AccountRepository } from '../domain/account.repository';
import type { Session } from '../domain/session';
import { IssueSessionService } from './issue-session.service';
import { LoginUseCase } from './login.use-case';

const account: Account = {
  id: 'u1',
  organizationId: 'o1',
  organizationName: 'Consulta',
  email: 'ana@correo.cl',
  passwordHash: 'hash-correcto',
  firstName: 'Ana',
  lastName: 'Pérez',
  role: 'ADMIN',
  profession: null,
  isActive: true,
};

class FakeHasher extends PasswordHasher {
  hash(plain: string): Promise<string> {
    return Promise.resolve(`hash:${plain}`);
  }
  verify(plain: string, hash: string): Promise<boolean> {
    return Promise.resolve(hash === 'hash-correcto' && plain === 'clave-ok');
  }
}

function createUseCase(found: Account | null) {
  const accounts = {
    findByEmail: jest.fn().mockResolvedValue(found),
  } as unknown as AccountRepository;
  const session = { user: { id: 'u1' } } as Session;
  const issue = jest.fn().mockResolvedValue(session);
  const issueSession = { execute: issue } as unknown as IssueSessionService;
  return {
    useCase: new LoginUseCase(accounts, new FakeHasher(), issueSession),
    session,
    issue,
  };
}

describe('LoginUseCase', () => {
  it('inicia sesión con credenciales correctas', async () => {
    const { useCase, session } = createUseCase(account);

    await expect(
      useCase.execute({ email: ' ANA@correo.cl ', password: 'clave-ok' }),
    ).resolves.toBe(session);
  });

  it('rechaza una contraseña incorrecta', async () => {
    const { useCase, issue } = createUseCase(account);

    await expect(
      useCase.execute({ email: account.email, password: 'mala' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(issue).not.toHaveBeenCalled();
  });

  it('rechaza un correo inexistente con el mismo error', async () => {
    const { useCase } = createUseCase(null);

    await expect(
      useCase.execute({ email: 'nadie@correo.cl', password: 'clave-ok' }),
    ).rejects.toThrow('Credenciales inválidas');
  });

  it('rechaza a un usuario desactivado aunque la contraseña sea correcta', async () => {
    const { useCase } = createUseCase({ ...account, isActive: false });

    await expect(
      useCase.execute({ email: account.email, password: 'clave-ok' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
