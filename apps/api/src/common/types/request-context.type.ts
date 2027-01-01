import { Request } from 'express';

export interface TenantContext {
  tenantId: string;
  slug: string;
  domain?: string;
  status: string;
}

export interface AuthenticatedActor {
  id: string;
  actorType: 'PLATFORM_USER' | 'CUSTOMER';
  email: string;
  tenantId?: string;
  sessionId: string;
  isPlatformAdmin?: boolean;
  impersonatedById?: string;
  permissions: string[];
}

export interface PivexaRequest extends Request {
  requestId: string;
  tenantContext?: TenantContext;
  actor?: AuthenticatedActor;
}
