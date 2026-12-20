// [NEW] auth/guards/access.guard.ts
// UI mein button disable karna kaafi nahi - API bhi role check kare. Ye guard wahi karta hai.
import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UsersService } from '../../users/users.service';
import { ACCESS_KEY } from '../decorators/require-access.decorator';

@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly usersService: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<string[]>(ACCESS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;

    const email = context.switchToHttp().getRequest().user?.email;
    const { isOwner, tabAccess } = await this.usersService.getMyAccess(email);
    if (isOwner) return true;

    if (required.some((id) => tabAccess.includes(id))) return true;
    throw new ForbiddenException('Your role does not have access to this feature.');
  }
}
