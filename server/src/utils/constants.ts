export const ROLES = {
  MAIN_PRESIDENT: 'MAIN_PRESIDENT',
  WING_PRESIDENT: 'WING_PRESIDENT',
  FLAT_MEMBER: 'FLAT_MEMBER',
} as const;
export type Role = (typeof ROLES)[keyof typeof ROLES];

export const MEMBERSHIP_TYPES = {
  OWNER: 'OWNER',
  TENANT: 'TENANT',
  FAMILY_MEMBER: 'FAMILY_MEMBER',
} as const;
export type MembershipType = (typeof MEMBERSHIP_TYPES)[keyof typeof MEMBERSHIP_TYPES];

export const FLAT_TYPES = [
  '1 BHK',
  '2 BHK',
  '3 BHK',
  '4 BHK',
  'Penthouse',
  'Duplex',
  'Other',
] as const;

export const OCCUPANCY_STATUSES = [
  'Owner Occupied',
  'Tenant Occupied',
  'Vacant',
  'Under Maintenance',
] as const;

export const MAINTENANCE_STATUSES = [
  'Unpaid',
  'Partially Paid',
  'Pending Verification',
  'Paid',
  'Overdue',
  'Waived',
  'Cancelled',
] as const;

export const EXPENSE_CATEGORIES = [
  'Lift Maintenance',
  'Electricity',
  'Water Supply',
  'Cleaning',
  'Security',
  'CCTV',
  'Garden Maintenance',
  'Plumbing',
  'Generator',
  'Building Repairs',
  'Painting',
  'Staff Salary',
  'Festival Expenses',
  'Insurance',
  'Internet',
  'Other Expenses',
] as const;

export const COMPLAINT_CATEGORIES = [
  'Lift Problem',
  'Electricity Problem',
  'Water Supply Problem',
  'Plumbing Problem',
  'Cleaning Problem',
  'Parking Problem',
  'Noise Complaint',
  'Security Problem',
  'CCTV Problem',
  'Building Damage',
  'Maintenance Payment Issue',
  'Waste Management',
  'Other',
] as const;

export const COMPLAINT_STATUSES = [
  'Open',
  'Assigned',
  'In Progress',
  'Waiting for Approval',
  'Resolved',
  'Closed',
  'Reopened',
] as const;

export const WORK_ORDER_STATUSES = [
  'Requested',
  'Assigned',
  'Scheduled',
  'In Progress',
  'Completed',
  'Cancelled',
] as const;

export const WORKER_CATEGORIES = [
  'Electrician',
  'Plumber',
  'Lift Technician',
  'CCTV Technician',
  'Carpenter',
  'Painter',
  'Cleaning Worker',
  'Security Agency',
  'Water Supplier',
  'Garden Worker',
  'Generator Technician',
  'Internet Technician',
  'Building Contractor',
  'Fire Safety Technician',
  'Other',
] as const;

export const SUPPORTED_LANGUAGES = ['en', 'gu', 'hi'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];
