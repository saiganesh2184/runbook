import { useLocation } from 'react-router';
import { PageHeader, Panel } from '@/components/ui';

/**
 * Honest placeholder for phase-3 modules. No fake data, no dead buttons: it says what the
 * module will do and when, so nobody mistakes it for a finished feature.
 */
const MODULES: Record<string, { title: string; summary: string; items: string[] }> = {
  '/projects': {
    title: 'Projects',
    summary: 'Track LORP and the backup-and-restore project by deliverables, not percentages.',
    items: [
      'Problem statement, architecture, technologies and a GitHub URL per project',
      'Milestones linked to roadmap tasks, so progress comes from completed work',
      'Documentation checklist, known issues, evidence (screenshots, links) and deployment status',
      'Activity log, and AWS cost and teardown records',
    ],
  },
  '/arena': {
    title: 'Troubleshooting arena',
    summary: 'Realistic incidents to investigate in writing, in the incident-note format your plan uses.',
    items: [
      'Scenarios for Linux, Docker, Kubernetes, AWS, Terraform and CI with symptoms and evidence',
      'Investigation workspace: the commands you would run and why',
      'Root cause, fix, verification and prevention, compared against a reference',
      'Success rate by technology and difficulty; failed scenarios go to revision',
    ],
  },
  '/interview': {
    title: 'Interview preparation',
    summary: 'Spoken-style practice built on the same question bank and evidence.',
    items: [
      'Question of the day, random practice and timed mock interviews',
      'Readiness view: which skills you can back with evidence today',
      'Resume claim checker: every bullet must link to something you can demo',
      'Job application tracker from week 9',
    ],
  },
};

export default function Planned() {
  const { pathname } = useLocation();
  const m = MODULES[pathname];
  if (!m) return null;
  return (
    <div className="max-w-2xl">
      <PageHeader title={m.title} subtitle="Coming in the next milestone (phase 3). Not built yet." />
      <Panel className="p-5">
        <p className="mb-3 text-[13.5px]">{m.summary}</p>
        <ul className="list-disc space-y-1.5 pl-5 text-[13.5px] text-muted">{m.items.map((i) => <li key={i}>{i}</li>)}</ul>
      </Panel>
    </div>
  );
}
