import type { Metadata } from 'next';
import React from 'react';
import { JobTrackerView } from '@/features/job-tracker';

export const metadata: Metadata = {
  title: 'Job Application Tracker — Kanban & Pipeline',
  description: 'Track job applications across Saved, Applied, Interviewing, Offer, and Rejected stages.',
};

export default function ApplicationsPage() {
  return <JobTrackerView />;
}
