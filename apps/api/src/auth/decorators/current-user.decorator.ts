import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { CurrencyCode, UserRole } from '../../database/database.types';

export interface AuthenticatedUser {
  id: string;
  email?: string;
  emailVerified?: boolean;
  provider?: string;
  role: UserRole;
  preferredCurrency: CurrencyCode;
  displayName?: string | null;
  phone?: string | null;
}

export const CurrentUser = createParamDecorator(
  (
    data: keyof AuthenticatedUser | undefined,
    ctx: ExecutionContext,
  ): AuthenticatedUser | AuthenticatedUser[keyof AuthenticatedUser] | undefined => {
    const request = ctx.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    const user = request.user;
    if (!user) {
      return undefined;
    }
    return data ? user[data] : user;
  },
);
