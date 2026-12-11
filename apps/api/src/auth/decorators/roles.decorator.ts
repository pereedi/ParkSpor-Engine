import { SetMetadata } from '@nestjs/common';
import { UserRole } from '../../database/database.types';

export const ROLES_KEY = 'parkspot_roles';
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

export const IS_PUBLIC_KEY = 'parkspot_is_public';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
