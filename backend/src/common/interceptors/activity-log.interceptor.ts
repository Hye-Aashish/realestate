import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Observable, tap } from 'rxjs';
import { ActivityLog, ActivityLogDocument } from '../../database/schemas/all.schemas';
import { isValidObjectId, toObjectId } from '../../database/mongo.helpers';
import { AuthenticatedUser } from '../decorators/auth.decorators';

@Injectable()
export class ActivityLogInterceptor implements NestInterceptor {
  constructor(
    @InjectModel(ActivityLog.name)
    private readonly activityLogModel: Model<ActivityLogDocument>,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const req = context.switchToHttp().getRequest();
    const method: string = req.method;

    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      return next.handle();
    }

    const user = req.user as AuthenticatedUser | undefined;
    const path: string = req.route?.path || req.url;
    const ipAddress = req.ip || req.headers['x-forwarded-for'] || 'unknown';

    return next.handle().pipe(
      tap(async (responseBody) => {
        try {
          if (path.includes('/auth/login') || path.includes('/auth/refresh')) return;
          const entityId =
            req.params?.id ||
            (responseBody && typeof responseBody === 'object' ? responseBody.id : undefined);
          const projectId =
            req.params?.projectId ||
            req.body?.projectId ||
            (responseBody && typeof responseBody === 'object' ? responseBody.projectId : undefined);

          await this.activityLogModel.create({
            userId: isValidObjectId(user?.userId) ? toObjectId(user!.userId) : null,
            action: `${method} ${path}`,
            entityType: this.deriveEntityType(path),
            entityId: entityId ? String(entityId) : null,
            projectId: projectId ? String(projectId) : null,
            ipAddress: String(ipAddress),
            metadataJson: JSON.stringify({
              params: req.params,
              query: req.query,
            }),
          });
        } catch {
          // Never block business operation if activity logging fails
        }
      }),
    );
  }

  private deriveEntityType(path: string): string {
    const parts = path.replace(/^\/api\/v1\//, '').split('/').filter(Boolean);
    return (parts[0] || 'SYSTEM').toUpperCase();
  }
}
