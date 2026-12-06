import type { Priority, TaskType, Tech } from '@/db/types';

/**
 * Initial roadmap, transcribed from the mentor's "90-day DevOps transition plan (provisional)".
 * Weeks, focus, deliverables, hours and the reduced-scope gates come from that plan.
 * Day-level tasks for weeks 2–12 are a first breakdown of each week's focus; everything is
 * editable in the app, and a JSON import can replace it entirely.
 *
 * Each day: [title, tech, type, minutes, objective, priority?]. Days run Mon..Sat; Sunday is rest.
 */
export type SeedTask = [string, Tech, TaskType, number, string, Priority?];

export interface SeedWeek {
  title: string;
  objectives: string[];
  techs: Tech[];
  deliverable: string;
  plannedHours: number;
  gate?: string;
  days: SeedTask[][]; // 6 entries, Mon..Sat
}

export const ROADMAP: SeedWeek[] = [
  {
    title: 'Assessment, environment check, Linux basics, LORP inventory',
    objectives: [
      'Measure where you really are, with evidence, not guesses',
      'Confirm the laptop can carry the plan (read-only checks, no AWS spend)',
      'Inventory LORP: what works, what you wrote, what you followed',
    ],
    techs: ['Linux', 'Networking', 'Bash', 'Git', 'Projects'],
    deliverable: 'Environment report, LORP inventory, self-ratings with evidence',
    plannedHours: 17.5,
    days: [
      [
        ['Check Windows, WSL, RAM, disk and tool versions', 'Linux', 'hands-on', 60, 'Record exact versions of the WSL distro, Docker, kubectl, kind, Java, Maven and Git, plus RAM and free disk.', 'high'],
        ['Find how Docker is installed; list kind clusters (read-only)', 'Docker', 'hands-on', 45, 'Know whether Docker runs through Docker Desktop or inside WSL, and what existing clusters hold, without changing anything.'],
        ['Concept: what WSL2 is and how it differs from a VM', 'Linux', 'concept', 45, 'Explain the WSL2 kernel, file system boundary and networking in two minutes.'],
      ],
      [
        ['Filesystem layout: /etc, /var, /home, /usr, /proc', 'Linux', 'concept', 40, 'Say where configs, logs, binaries and runtime data live, and why.'],
        ['Users, groups and permissions (chmod, chown, umask)', 'Linux', 'hands-on', 50, 'Read and change permission bits in both symbolic and octal form.', 'high'],
        ['Processes and packages: ps, top, kill, apt', 'Linux', 'hands-on', 40, 'Find a process, read its state, stop it with the right signal, install a package.'],
        ['Check whether systemd runs in your WSL', 'Linux', 'hands-on', 20, 'Know if systemctl works in your distro and how to enable it.'],
      ],
      [
        ['LORP inventory: repo tree, what you wrote vs followed', 'Projects', 'assignment', 75, 'Fill the inventory table: component, works or not, built by you or followed, level R/E/G/I.', 'high'],
        ['Build one LORP service with Maven from a clean clone', 'Projects', 'hands-on', 75, 'Prove at least one service builds from scratch, and capture the output.'],
      ],
      [
        ['Ports, sockets and listening services (ss -tulpn)', 'Networking', 'concept', 40, 'Explain what "listening on 0.0.0.0:8080" means and how to see who owns a port.'],
        ['curl -v and dig: read an HTTP exchange and a DNS answer', 'Networking', 'hands-on', 60, 'Point to DNS, TCP connect, TLS and HTTP stages in curl -v output.'],
        ['WSL localhost vs Windows localhost', 'Networking', 'concept', 50, 'Explain why a port open in WSL may or may not be reachable from Windows.'],
      ],
      [
        ['Bash basics: variables, quoting, exit codes, set -euo pipefail', 'Bash', 'concept', 50, 'Explain why unquoted variables and ignored exit codes cause bugs.'],
        ['Script: collect your environment report into a file', 'Bash', 'assignment', 100, 'A script that gathers versions, RAM and disk into a dated report and exits non-zero on failure.', 'high'],
      ],
      [
        ['Git workflow on a new repo: branch, commit, PR', 'Git', 'hands-on', 90, 'Create a repo, work on a branch and merge through a pull request.', 'high'],
        ['Independent challenge: resolve a merge conflict, revert a commit', 'Git', 'assignment', 60, 'Do it without a tutorial; write down each command and why.'],
        ['Controlled failure: break something, write an incident note', 'Troubleshooting', 'troubleshooting', 90, 'Symptom, evidence, hypotheses, fix, verification, prevention.'],
        ['Weekly learning log and self-ratings with evidence', 'Career', 'revision', 60, 'Rate each skill R/E/G/I, each rating backed by a check you did this week.'],
      ],
    ],
  },
  {
    title: 'Linux services, permissions, disk; practical networking; Git workflow',
    objectives: [
      'Find why a service will not start using systemctl and journalctl',
      'Tell connection refused, timeout and DNS failure apart from evidence',
      'Set up the LORP-delivery repository properly',
    ],
    techs: ['Linux', 'Networking', 'Bash', 'Git', 'Python'],
    deliverable: 'Two written troubleshooting drills; new LORP-delivery repo',
    plannedHours: 17.5,
    days: [
      [
        ['systemd units: start, stop, enable, status', 'Linux', 'concept', 50, 'Explain unit files, targets and the difference between enable and start.'],
        ['journalctl: filter logs by unit and time', 'Linux', 'hands-on', 50, 'Use -u, --since and -p to find the line that matters.'],
        ['Write your own systemd service for a small script', 'Linux', 'hands-on', 50, 'Create, start, enable and debug a custom unit.'],
      ],
      [
        ['Disk usage: df, du and finding what fills a disk', 'Linux', 'hands-on', 60, 'Find the largest directories fast and explain deleted-but-open files.'],
        ['Drill: disk full — find and fix', 'Troubleshooting', 'troubleshooting', 90, 'Fill a disk on purpose, then diagnose and write the incident note.', 'high'],
      ],
      [
        ['SSH keys, ssh config, and ~/.ssh permissions', 'Linux', 'hands-on', 70, 'Generate a key, use an ssh config entry, and explain why permissions break SSH.'],
        ['Drill: service will not start', 'Troubleshooting', 'troubleshooting', 80, 'Break a unit, diagnose with systemctl and journalctl, write it up.', 'high'],
      ],
      [
        ['Connection refused vs timeout vs DNS failure', 'Networking', 'concept', 60, 'Explain what each tells you about where the failure is.', 'high'],
        ['Reproduce each failure and diagnose with ss, curl -v, dig', 'Networking', 'hands-on', 90, 'Produce each error deliberately and record the evidence.'],
      ],
      [
        ['TLS basics: certificates and handshake errors', 'Networking', 'concept', 60, 'Explain the handshake and read a certificate error.'],
        ['Security groups vs host firewalls', 'Networking', 'concept', 40, 'Explain stateful filtering and where each control sits.'],
        ['Bash: loops, functions and error handling', 'Bash', 'hands-on', 50, 'Write a 50-line script with traps and clear exit codes.'],
      ],
      [
        ['Create the LORP-delivery repo with README and branch rules', 'Git', 'project', 90, 'A clean repo you will build the delivery pipeline in.', 'high'],
        ['Write up the two troubleshooting drills as incident notes', 'Troubleshooting', 'assignment', 90, 'Two notes in the standard format, committed to the repo.', 'high'],
        ['Python for ops: files, JSON, subprocess', 'Python', 'hands-on', 60, 'A short script that reads JSON and runs a command, with an exit code.'],
        ['Weekly review and self-assessment', 'Career', 'revision', 60, 'Update ratings with evidence; list gaps for next week.'],
      ],
    ],
  },
  {
    title: 'Docker: one Java service, multi-stage build, health check',
    objectives: [
      'Explain images, layers and containers without notes',
      'Containerise one LORP service with a multi-stage build',
      'Debug a container that exits',
    ],
    techs: ['Docker', 'Projects', 'Python'],
    deliverable: 'One service runs in a container from a clean clone',
    plannedHours: 14,
    gate: 'Lighter holiday week: holds part of the plan buffer.',
    days: [
      [
        ['Images, containers, layers: what happens on docker run', 'Docker', 'concept', 60, 'Explain pull, create, start and the writable layer.'],
        ['Run, inspect, exec and logs on existing images', 'Docker', 'hands-on', 60, 'Comfortable with the everyday docker CLI.'],
      ],
      [['Write a Dockerfile for one LORP service', 'Docker', 'hands-on', 120, 'A working image you understand line by line.', 'high']],
      [['Multi-stage build: shrink the image, compare sizes', 'Docker', 'hands-on', 120, 'Build and runtime stages separated; size difference recorded.', 'high']],
      [
        ['Container health checks and Spring Boot actuator', 'Docker', 'hands-on', 60, 'A HEALTHCHECK that reflects real readiness.'],
        ['Drill: container exits immediately', 'Troubleshooting', 'troubleshooting', 60, 'Diagnose from docker logs, exit code and inspect.'],
      ],
      [
        ['Docker networking and volumes basics', 'Docker', 'concept', 60, 'Bridge networks, DNS by container name, named volumes vs bind mounts.'],
        ['Python: script that checks a health endpoint', 'Python', 'assignment', 60, 'Calls an HTTP endpoint, logs JSON, exits non-zero on failure.'],
      ],
      [
        ['Run the service from a clean clone; document the steps', 'Projects', 'project', 120, 'Anyone can reproduce it from the README.', 'high'],
        ['Revision and weekly review', 'Career', 'revision', 60, 'Due revision items plus the weekly reflection.'],
        ['Buffer: catch up on anything slipped', 'General', 'revision', 60, 'Use only if behind; otherwise rest.', 'low'],
      ],
    ],
  },
  {
    title: 'Compose for the subset; config and secrets via environment',
    objectives: [
      'Run nginx, the Java service and Postgres with one command',
      'Keep secrets out of git',
      'Debug an app that cannot reach its database',
    ],
    techs: ['Compose', 'Docker', 'Security', 'Projects'],
    deliverable: 'docker compose up works from a clean clone, documented',
    plannedHours: 14,
    gate: 'Lighter holiday week: holds part of the plan buffer.',
    days: [
      [
        ['Compose anatomy: services, networks, volumes, depends_on', 'Compose', 'concept', 60, 'Explain each top-level key and service-name DNS.'],
        ['Postgres in Compose with a named volume', 'Compose', 'hands-on', 60, 'Data survives docker compose down (without -v).'],
      ],
      [['Wire the Java service to Postgres with health checks', 'Compose', 'hands-on', 120, 'depends_on with condition: service_healthy, working end to end.', 'high']],
      [['Add nginx serving the frontend as a reverse proxy', 'Compose', 'hands-on', 120, 'One port in, routed to frontend and API.']],
      [
        ['Config and secrets via environment and .env (kept out of git)', 'Security', 'hands-on', 60, 'A committed .env.example and an ignored .env.', 'high'],
        ['Drill: app cannot reach its database', 'Troubleshooting', 'troubleshooting', 60, 'Wrong host, wrong port, not ready yet — tell them apart.'],
      ],
      [
        ['Git: tags and releases', 'Git', 'hands-on', 60, 'Tag a version and write release notes.', 'low'],
        ['Revision session', 'General', 'revision', 60, 'Clear due revision items.'],
      ],
      [
        ['docker compose up from a clean clone — documented', 'Projects', 'project', 150, 'Fresh clone, one command, working app.', 'high'],
        ['Weekly review', 'Career', 'revision', 45, 'Reflection and ratings.'],
        ['Buffer: catch up on anything slipped', 'General', 'revision', 45, 'Use only if behind.', 'low'],
      ],
    ],
  },
  {
    title: 'GitHub Actions: test, build, scan, push SHA-tagged image to GHCR',
    objectives: [
      'Build a pipeline from an empty file',
      'Tag every image with its commit SHA',
      'Fix a failed run from its logs',
    ],
    techs: ['GitHub Actions', 'Security', 'Jenkins', 'Python'],
    deliverable: 'Green pipeline; one fixed broken run written up',
    plannedHours: 17.5,
    days: [
      [
        ['CI concepts: triggers, jobs, steps, runners, artifacts', 'GitHub Actions', 'concept', 60, 'Explain how a push becomes a run.'],
        ['First workflow: run Maven tests on push', 'GitHub Actions', 'hands-on', 90, 'A workflow that fails when a test fails.', 'high'],
      ],
      [
        ['Build the Docker image in CI', 'GitHub Actions', 'hands-on', 90, 'Image builds on every push to main.'],
        ['Secrets in GitHub Actions', 'Security', 'concept', 60, 'Repository secrets, GITHUB_TOKEN permissions, why logs mask secrets.'],
      ],
      [['Push SHA-tagged images to GHCR', 'GitHub Actions', 'hands-on', 150, 'Every running version traces back to a commit.', 'high']],
      [
        ['Scan images with Trivy and read the report', 'Security', 'hands-on', 90, 'Decide which findings matter and why.'],
        ['Map your Actions stages to a Jenkinsfile', 'Jenkins', 'concept', 60, 'Explain agents, stages and credentials in Jenkins terms.'],
      ],
      [
        ['Break the pipeline on purpose, fix it from the logs', 'Troubleshooting', 'troubleshooting', 90, 'Practise reading a failed run.', 'high'],
        ['Python: parse a JSON report and summarise it', 'Python', 'assignment', 60, 'Read Trivy JSON and print counts by severity.'],
      ],
      [
        ['Write up the fixed broken run', 'Troubleshooting', 'assignment', 60, 'Incident note format.'],
        ['Polish pipeline: caching, badges, path filters', 'GitHub Actions', 'hands-on', 120, 'Faster, clearer pipeline.'],
        ['Revision session', 'General', 'revision', 60, 'Clear due revision items.'],
        ['Weekly review', 'Career', 'revision', 60, 'Reflection and ratings.'],
      ],
    ],
  },
  {
    title: 'Kubernetes on kind: Deployments, Services, probes, PVC, rollout undo',
    objectives: [
      'Deploy LORP to kind with probes and a PVC',
      'Diagnose ImagePullBackOff, CrashLoopBackOff and Pending',
      'Demonstrate a rollback',
    ],
    techs: ['Kubernetes', 'Troubleshooting', 'Projects'],
    deliverable: 'LORP on kind with a recorded rollback and two failure drills',
    plannedHours: 17.5,
    gate: 'More than one week behind here: Kubernetes becomes one deployment with probes and a rollback; PVC drills move to stretch.',
    days: [
      [
        ['Kubernetes architecture: control plane, nodes, pods', 'Kubernetes', 'concept', 60, 'Explain what happens after kubectl apply.'],
        ['Create a kind cluster and deploy a pod', 'Kubernetes', 'hands-on', 90, 'A running pod you can exec into.'],
      ],
      [
        ['Deployments, ReplicaSets and Services', 'Kubernetes', 'concept', 60, 'Explain selectors and how a Service finds pods.'],
        ['Deploy the LORP service with a Service', 'Kubernetes', 'hands-on', 90, 'Reachable through port-forward.', 'high'],
      ],
      [
        ['ConfigMaps and Secrets', 'Kubernetes', 'hands-on', 60, 'Config injected by env and by volume.'],
        ['Liveness and readiness probes', 'Kubernetes', 'hands-on', 90, 'Explain what each probe failing does.', 'high'],
      ],
      [
        ['Postgres with a PVC', 'Kubernetes', 'hands-on', 90, 'Data survives pod deletion.'],
        ['Drill: ImagePullBackOff and CrashLoopBackOff', 'Troubleshooting', 'troubleshooting', 60, 'Diagnose both with describe, logs and events.', 'high'],
      ],
      [
        ['Rolling updates and kubectl rollout undo', 'Kubernetes', 'hands-on', 90, 'Roll forward a bad image, then back.', 'high'],
        ['Drill: Pending pod', 'Troubleshooting', 'troubleshooting', 60, 'Resources, node selectors, PVC binding.'],
      ],
      [
        ['Record a rollback demo on kind', 'Projects', 'project', 120, 'Short screen recording with narration.', 'high'],
        ['Write up the two failure drills', 'Troubleshooting', 'assignment', 90, 'Incident note format.'],
        ['Weekly review and week-6 gate check', 'Career', 'revision', 90, 'Decide honestly whether to apply the reduced scope.'],
      ],
    ],
  },
  {
    title: 'AWS fundamentals, IAM, budget alert; Terraform VPC, SG, EC2; destroy',
    objectives: [
      'Secure the AWS account and set a budget alert before spending',
      'Build VPC, security group and EC2 with Terraform',
      'Destroy cleanly and prove nothing billable is left',
    ],
    techs: ['AWS', 'Terraform'],
    deliverable: 'Apply and destroy with teardown evidence (first AWS spend)',
    plannedHours: 17.5,
    days: [
      [
        ['AWS account safety: root MFA, admin IAM user, budget alert', 'AWS', 'hands-on', 90, 'Never use root for daily work; alert before money is spent.', 'high'],
        ['IAM users, roles and policies; least privilege', 'AWS', 'concept', 60, 'Read a policy and say what it allows.'],
      ],
      [
        ['VPC, subnets, route tables, internet gateway', 'AWS', 'concept', 60, 'Draw a public subnet and explain the route to the internet.'],
        ['Terraform basics: providers, resources, plan, apply, state', 'Terraform', 'concept', 90, 'Explain what state is for and why it must not be lost.'],
      ],
      [['Terraform: VPC and public subnet', 'Terraform', 'hands-on', 150, 'Plan reviewed before apply.', 'high']],
      [['Terraform: security group and EC2 instance', 'Terraform', 'hands-on', 150, 'SSH limited to your IP; instance reachable.', 'high']],
      [
        ['Read a plan, detect drift, destroy cleanly', 'Terraform', 'hands-on', 90, 'Change something in the console, see the drift in plan.'],
        ['Teardown check: nothing billable left', 'AWS', 'assignment', 60, 'Written checklist with screenshots.', 'high'],
      ],
      [
        ['Apply and destroy with teardown evidence', 'Projects', 'project', 150, 'Evidence committed to the repo.', 'high'],
        ['CloudWatch basics and EC2 metrics', 'AWS', 'concept', 60, 'Know what basic monitoring gives you for free.'],
        ['Weekly review', 'Career', 'revision', 90, 'Reflection, ratings and spend so far.'],
      ],
    ],
  },
  {
    title: 'Ansible host setup; deploy job; smoke test; rollback on AWS; CloudWatch alarm',
    objectives: [
      'Configure the EC2 host with an idempotent playbook',
      'Deploy from CI, verify with a smoke test, roll back by SHA',
      'Finish the LORP minimum scope',
    ],
    techs: ['Ansible', 'GitHub Actions', 'AWS', 'Projects', 'Career'],
    deliverable: 'LORP minimum scope complete; demo video; resume draft 1',
    plannedHours: 17.5,
    gate: 'Behind here: replace Ansible with cloud-init, keep CloudWatch to one alarm, reduce image scanning to a single report.',
    days: [
      [
        ['Ansible concepts: inventory, playbooks, idempotency', 'Ansible', 'concept', 60, 'Explain why a second run changes nothing.'],
        ['Playbook: install Docker and create users on EC2', 'Ansible', 'hands-on', 90, 'Runs twice, second run reports no changes.', 'high'],
      ],
      [['Playbook: ship the Compose file and start the stack', 'Ansible', 'hands-on', 150, 'App reachable on the EC2 host.', 'high']],
      [['Deploy job in GitHub Actions calling Ansible', 'GitHub Actions', 'hands-on', 150, 'Push to main deploys a SHA-tagged image.', 'high']],
      [['Smoke test after deploy; roll back to the previous SHA', 'Projects', 'hands-on', 150, 'A failing smoke test triggers a redeploy of the last good SHA.', 'high']],
      [
        ['CloudWatch alarm on the EC2 host', 'AWS', 'hands-on', 60, 'One alarm that would actually help you.'],
        ['Teardown and cost evidence', 'AWS', 'assignment', 30, 'Nothing billable left running.', 'high'],
        ['Week-8 gate check', 'Career', 'revision', 60, 'Apply the reduced scope if behind.'],
      ],
      [
        ['Record the LORP demo video', 'Projects', 'project', 120, 'Build, deploy, verify, break, roll back, tear down.', 'high'],
        ['Resume draft 1 — verified work only', 'Career', 'interview', 90, 'Every bullet backed by something you can demo.', 'high'],
        ['Weekly review', 'Career', 'revision', 90, 'Reflection and ratings.'],
      ],
    ],
  },
  {
    title: 'Backup project: dump, checksum, S3 upload, least-privilege IAM',
    objectives: [
      'Automate scheduled Postgres backups to S3',
      'Use a least-privilege identity for the uploader',
      'Start applications',
    ],
    techs: ['Python', 'AWS', 'Linux', 'Projects', 'Career'],
    deliverable: 'Scheduled backups landing in S3; LinkedIn and GitHub cleaned up; first applications',
    plannedHours: 17.5,
    days: [
      [
        ['Backup design: RPO, RTO and what to back up', 'Projects', 'concept', 60, 'Explain RPO and RTO with your own numbers.'],
        ['pg_dump and pg_restore by hand', 'Projects', 'hands-on', 90, 'Know the formats and flags before automating.'],
      ],
      [['Python backup script: dump, compress, checksum', 'Python', 'hands-on', 150, 'subprocess, files, hashlib, clear exit codes.', 'high']],
      [['S3 bucket with versioning, encryption and lifecycle (Terraform)', 'AWS', 'hands-on', 150, 'Bucket defined in code.', 'high']],
      [
        ['Least-privilege IAM for the backup uploader', 'AWS', 'hands-on', 90, 'Can put objects in one prefix, nothing else.', 'high'],
        ['JSON logging and exit codes', 'Python', 'hands-on', 60, 'Logs another tool could parse.'],
      ],
      [
        ['Schedule backups with a systemd timer', 'Linux', 'hands-on', 90, 'Timer runs, logs go to the journal.'],
        ['LinkedIn and GitHub profile cleanup', 'Career', 'interview', 60, 'Pinned repos, clear README, honest headline.'],
      ],
      [
        ['Verify scheduled backups landing in S3', 'Projects', 'project', 90, 'Evidence of at least two scheduled runs.', 'high'],
        ['First job applications', 'Career', 'interview', 120, 'Targeted applications with a tailored resume.', 'high'],
        ['Weekly review', 'Career', 'revision', 90, 'Reflection and ratings.'],
      ],
    ],
  },
  {
    title: 'Backup project: restore script, failure drills, measured restore time, runbook',
    objectives: [
      'Restore data and prove it with checks',
      'Measure restore time honestly',
      'Practise explaining both projects in mock interviews',
    ],
    techs: ['Python', 'Troubleshooting', 'Projects', 'Career'],
    deliverable: 'Project 2 complete; two mock interviews; outreach ramps up',
    plannedHours: 17.5,
    gate: 'Behind here: keep scheduled dumps, S3 upload and one restore drill; point-in-time recovery stays out.',
    days: [
      [['Restore script: latest or chosen backup into a fresh DB', 'Python', 'hands-on', 150, 'One command restores a chosen backup.', 'high']],
      [
        ['Row-count checks after restore', 'Python', 'hands-on', 90, 'Restore is verified, not assumed.'],
        ['Drill: corrupted backup caught by checksum', 'Troubleshooting', 'troubleshooting', 60, 'The script refuses to restore a bad file.'],
      ],
      [
        ['Drill: wrong credentials and full disk during dump', 'Troubleshooting', 'troubleshooting', 90, 'Clear errors, non-zero exit codes.'],
        ['Drill: deleted table restored from backup', 'Troubleshooting', 'troubleshooting', 60, 'Recover a table and record the time it took.', 'high'],
      ],
      [
        ['Measure restore time and record data size', 'Projects', 'assignment', 90, 'Real numbers, no invented ones.', 'high'],
        ['Write the backup runbook', 'Projects', 'assignment', 60, 'Someone else could restore using it.', 'high'],
      ],
      [
        ['Mock interview 1: Linux, networking, Docker', 'Career', 'interview', 90, 'Spoken answers, recorded or with a partner.', 'high'],
        ['Recruiter outreach', 'Career', 'interview', 60, 'Short, specific messages.'],
      ],
      [
        ['Mock interview 2: CI/CD, AWS, Terraform', 'Career', 'interview', 120, 'Explain both projects end to end.', 'high'],
        ['Project 2 README and demo', 'Projects', 'project', 120, 'Architecture, decisions, measured results.'],
        ['Weekly review and week-10 gate', 'Career', 'revision', 60, 'Reflection and ratings.'],
      ],
    ],
  },
  {
    title: 'Mixed troubleshooting drills across both projects; assessment practice',
    objectives: ['Troubleshoot across layers without notes', 'Practise timed assessments', 'Catch up anything that slipped'],
    techs: ['Troubleshooting', 'Career'],
    deliverable: 'Drill log; mock interview 3; catch-up on anything slipped',
    plannedHours: 17.5,
    gate: 'Buffer week: holds most of the remaining slack.',
    days: [
      [
        ['Mixed drill: Linux and networking', 'Troubleshooting', 'troubleshooting', 90, 'Unseen failure, timed.'],
        ['Revision session', 'General', 'revision', 60, 'Clear due revision items.'],
      ],
      [
        ['Mixed drill: Docker and Compose', 'Troubleshooting', 'troubleshooting', 90, 'Unseen failure, timed.'],
        ['Catch-up buffer', 'General', 'revision', 60, 'Anything that slipped.', 'low'],
      ],
      [
        ['Mixed drill: Kubernetes on kind', 'Troubleshooting', 'troubleshooting', 90, 'Unseen failure, timed.'],
        ['Scenario interview questions', 'Career', 'interview', 60, 'Answer out loud.'],
      ],
      [
        ['Mixed drill: AWS and Terraform', 'Troubleshooting', 'troubleshooting', 90, 'Unseen failure, timed.'],
        ['Catch-up buffer', 'General', 'revision', 60, 'Anything that slipped.', 'low'],
      ],
      [
        ['Online assessment practice', 'Career', 'interview', 90, 'Timed MCQ and scripting tasks.'],
        ['Applications', 'Career', 'interview', 60, 'Keep the pipeline moving.'],
      ],
      [
        ['Mock interview 3', 'Career', 'interview', 120, 'Full mock, scored honestly.', 'high'],
        ['Write up the drill log', 'Troubleshooting', 'assignment', 90, 'One page per drill.'],
        ['Weekly review', 'Career', 'revision', 90, 'Reflection and ratings.'],
      ],
    ],
  },
  {
    title: 'Polish docs, final mock, applications, retrospective',
    objectives: ['Portfolio that explains itself', 'Final mock interview', 'Plan for the next 90 days'],
    techs: ['Projects', 'Career'],
    deliverable: 'Final portfolio review; plan for the next 90 days',
    plannedHours: 17.5,
    days: [
      [['Polish the LORP README and architecture diagram', 'Projects', 'project', 150, 'A recruiter understands it in two minutes.', 'high']],
      [
        ['Polish the backup project docs', 'Projects', 'project', 90, 'Decisions and measured results visible.'],
        ['Applications', 'Career', 'interview', 60, 'Keep the pipeline moving.'],
      ],
      [
        ['Explain both projects aloud; record yourself', 'Career', 'interview', 90, 'Under five minutes each, no notes.', 'high'],
        ['Revision session', 'General', 'revision', 60, 'Clear due revision items.'],
      ],
      [
        ['Final mock interview', 'Career', 'interview', 120, 'Full mock, scored honestly.', 'high'],
        ['Note the questions you could not answer', 'Career', 'revision', 30, 'Each becomes a revision item.'],
      ],
      [
        ['Applications and follow-ups', 'Career', 'interview', 90, 'Follow up on open applications.'],
        ['Revision session', 'General', 'revision', 60, 'Clear due revision items.'],
      ],
      [
        ['Final portfolio review', 'Projects', 'project', 120, 'Everything public is accurate.', 'high'],
        ['Retrospective and the next 90 days', 'Career', 'revision', 120, 'What worked, what did not, what next.', 'high'],
        ['Weekly review', 'Career', 'revision', 60, 'Final reflection.'],
      ],
    ],
  },
];
