// ही Backend (NestJS) मधील सहाय्यक/कॉन्फिगरेशन फाइल आहे.
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { isValidObjectId } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserDocument } from '../users/schemas/user.schema.js';
import {
  Organization,
  OrganizationDocument,
} from '../organizations/schemas/organization.schema.js';

type JwtPayload = {
  sub?: unknown;
  role?: unknown;
  organizationId?: unknown;
};

type AuthenticatedRequest = {
  headers: { authorization?: string };
  user?: {
    sub?: string;
    role?: string;
    organizationId: string | null;
  };
};

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    @InjectModel(User.name)
    private readonly userModel: Model<UserDocument>,
    @InjectModel(Organization.name)
    private readonly organizationModel: Model<OrganizationDocument>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    if (!authorization?.startsWith('Bearer ')) {
      throw new UnauthorizedException('A valid bearer access token is required');
    }

    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(authorization.slice(7));
    } catch {
      throw new UnauthorizedException('The access token is invalid or expired');
    }

    const role = typeof payload.role === 'string' ? payload.role : undefined;
    let orgId =
      typeof payload.organizationId === 'string' && isValidObjectId(payload.organizationId)
        ? payload.organizationId
        : null;

    if (
      role !== 'tenant' &&
      role !== 'superadmin' &&
      !orgId &&
      typeof payload.sub === 'string' &&
      isValidObjectId(payload.sub)
    ) {
      const user = await this.userModel.findById(payload.sub).exec();
      if (user?.organizationId) {
        orgId = user.organizationId.toString();
      } else if (user) {
        const organization = await this.organizationModel
          .findOne({ ownerId: user._id })
          .exec();
        if (organization) {
          user.organizationId = organization._id;
          await user.save();
          orgId = organization._id.toString();
        }
      }
    }

    if (role !== 'tenant' && role !== 'superadmin' && !orgId) {
      throw new ForbiddenException('The authenticated account is not associated with an organization');
    }

    request.user = {
      sub: typeof payload.sub === 'string' ? payload.sub : undefined,
      role,
      organizationId: orgId,
    };
    return true;
  }
}
