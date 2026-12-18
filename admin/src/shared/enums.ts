// AUTO-GENERATED: copied from backend/src/shared by admin/scripts/sync-shared.mjs.
// Do not edit here. Edit backend/src/shared instead.

export enum RoleCode {
  HEAD_OFFICE = 'HEAD_OFFICE',
  PROJECT_MANAGER = 'PROJECT_MANAGER',
  SITE_MANAGER = 'SITE_MANAGER',
  TEAM_LEADER = 'TEAM_LEADER',
  SALES_EXECUTIVE = 'SALES_EXECUTIVE',
  CONTRACTOR = 'CONTRACTOR',
}

export const ROLE_LABELS: Record<RoleCode, string> = {
  [RoleCode.HEAD_OFFICE]: 'Head Office',
  [RoleCode.PROJECT_MANAGER]: 'Project Manager',
  [RoleCode.SITE_MANAGER]: 'Site Manager',
  [RoleCode.TEAM_LEADER]: 'Team Leader',
  [RoleCode.SALES_EXECUTIVE]: 'Sales Executive',
  [RoleCode.CONTRACTOR]: 'Builder / Contractor',
};

export enum PermissionCode {
  PROJECTS_VIEW_ALL = 'projects.view_all',
  PROJECTS_MANAGE = 'projects.manage',
  UNITS_MANAGE = 'units.manage',
  LEADS_VIEW_ALL_SITES = 'leads.view_all_sites',
  LEADS_VIEW_ASSIGNED_SITES = 'leads.view_assigned_sites',
  LEADS_CREATE = 'leads.create',
  LEADS_ASSIGN = 'leads.assign',
  LEADS_IMPORT_EXPORT = 'leads.import_export',
  CROSS_SITE_VIEW = 'cross_site.view',
  EMPLOYEES_MANAGE = 'employees.manage',
  ATTENDANCE_APPROVE = 'attendance.approve',
  TARGETS_MANAGE = 'targets.manage',
  CONSTRUCTION_MANAGE = 'construction.manage',
  CONSTRUCTION_UPDATE = 'construction.update',
  SECURITY_LOGS_VIEW = 'security.logs_view',
  ROLES_MANAGE = 'roles.manage',
}

/**
 * Exact 10-Stage Sales Pipeline from Quotation Module 4 + Lost terminal state
 */
export enum PipelineStage {
  NEW_LEAD = 'NEW_LEAD',
  CONTACTED = 'CONTACTED',
  INTERESTED = 'INTERESTED',
  FOLLOW_UP = 'FOLLOW_UP',
  SITE_VISIT = 'SITE_VISIT',
  NEGOTIATION = 'NEGOTIATION',
  BOOKING = 'BOOKING',
  AGREEMENT = 'AGREEMENT',
  PAYMENT = 'PAYMENT',
  CLOSED = 'CLOSED',
  LOST = 'LOST',
}

export const PIPELINE_STAGES_ORDER: PipelineStage[] = [
  PipelineStage.NEW_LEAD,
  PipelineStage.CONTACTED,
  PipelineStage.INTERESTED,
  PipelineStage.FOLLOW_UP,
  PipelineStage.SITE_VISIT,
  PipelineStage.NEGOTIATION,
  PipelineStage.BOOKING,
  PipelineStage.AGREEMENT,
  PipelineStage.PAYMENT,
  PipelineStage.CLOSED,
];

export const PIPELINE_STAGE_LABELS: Record<PipelineStage, string> = {
  [PipelineStage.NEW_LEAD]: 'New Lead',
  [PipelineStage.CONTACTED]: 'Contacted',
  [PipelineStage.INTERESTED]: 'Interested',
  [PipelineStage.FOLLOW_UP]: 'Follow-up',
  [PipelineStage.SITE_VISIT]: 'Site Visit',
  [PipelineStage.NEGOTIATION]: 'Negotiation',
  [PipelineStage.BOOKING]: 'Booking',
  [PipelineStage.AGREEMENT]: 'Agreement',
  [PipelineStage.PAYMENT]: 'Payment',
  [PipelineStage.CLOSED]: 'Closed',
  [PipelineStage.LOST]: 'Lost',
};

export enum LeadPriority {
  INTERESTED = 'INTERESTED',
  CALL_LATER = 'CALL_LATER',
  NOT_INTERESTED = 'NOT_INTERESTED',
}

export const LEAD_PRIORITY_LABELS: Record<string, string> = {
  [LeadPriority.INTERESTED]: 'Interested',
  [LeadPriority.CALL_LATER]: 'Call Later',
  [LeadPriority.NOT_INTERESTED]: 'Not Interested',
};

export enum LeadStatus {
  ACTIVE = 'ACTIVE',
  WON = 'WON',
  LOST = 'LOST',
}

export enum PropertyType {
  RESIDENTIAL = 'RESIDENTIAL',
  COMMERCIAL = 'COMMERCIAL',
  MIXED = 'MIXED',
  PLOT = 'PLOT',
  INDUSTRIAL = 'INDUSTRIAL',
}

export const PROPERTY_TYPE_LABELS: Record<string, string> = {
  [PropertyType.RESIDENTIAL]: 'Residential',
  [PropertyType.COMMERCIAL]: 'Commercial',
  [PropertyType.MIXED]: 'Mixed Use',
  [PropertyType.PLOT]: 'Plot',
  [PropertyType.INDUSTRIAL]: 'Industrial',
  PLOTTED: 'Plot',
};

export enum UnitType {
  ONE_BHK = '1BHK',
  TWO_BHK = '2BHK',
  THREE_BHK = '3BHK',
  FOUR_BHK = '4BHK',
  PENTHOUSE = 'PENTHOUSE',
  COMMERCIAL = 'COMMERCIAL',
  PLOT = 'PLOT',
  INDUSTRIAL = 'INDUSTRIAL',
}

export enum UnitStatus {
  AVAILABLE = 'AVAILABLE',
  BOOKED = 'BOOKED',
  SOLD = 'SOLD',
}

export enum TaxMode {
  INCLUDED = 'INCLUDED',
  EXCLUDED = 'EXCLUDED',
}

export enum InteractionChannel {
  CALL = 'CALL',
  WHATSAPP = 'WHATSAPP',
  EMAIL = 'EMAIL',
  SITE_VISIT = 'SITE_VISIT',
  NOTE = 'NOTE',
}

export enum FollowUpStatus {
  PENDING = 'PENDING',
  COMPLETED = 'COMPLETED',
  MISSED = 'MISSED',
  CANCELLED = 'CANCELLED',
}

export enum SiteVisitStatus {
  SCHEDULED = 'SCHEDULED',
  COMPLETED = 'COMPLETED',
  NO_SHOW = 'NO_SHOW',
  CANCELLED = 'CANCELLED',
}

export enum LeaveStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}
