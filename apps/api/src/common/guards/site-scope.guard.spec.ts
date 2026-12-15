import { ForbiddenException } from '@nestjs/common';
import { RoleCode } from '@realestate/shared';
import { SiteScopeGuard } from './site-scope.guard';

describe('SiteScopeGuard', () => {
  const guard = new SiteScopeGuard();

  const makeContext = (user: any, params: any = {}, query: any = {}, body: any = {}) =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ user, params, query, body }),
      }),
    }) as any;

  it('allows HEAD_OFFICE to access any projectId', () => {
    const ctx = makeContext(
      { roleCode: RoleCode.HEAD_OFFICE, siteIds: [] },
      { projectId: 'project-15' },
    );
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('allows SITE_MANAGER to access an assigned projectId', () => {
    const ctx = makeContext(
      { roleCode: RoleCode.SITE_MANAGER, siteIds: ['project-1', 'project-2'] },
      {},
      { projectId: 'project-2' },
    );
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('blocks SITE_MANAGER from accessing an unassigned projectId', () => {
    const ctx = makeContext(
      { roleCode: RoleCode.SITE_MANAGER, siteIds: ['project-1'] },
      {},
      {},
      { projectId: 'project-9' },
    );
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });
});
