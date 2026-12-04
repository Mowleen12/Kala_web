import { ApplicationStatus } from '../types';

export const isActiveApplication = (status: ApplicationStatus): boolean =>
  status !== 'withdrawn';

export const canWithdrawApplication = (status: ApplicationStatus): boolean =>
  status === 'under_review' || status === 'interview' || status === 'shortlisted';
