import type { QuestionType, Tech } from '@/db/types';

/**
 * Starter question bank. Reference answers are written to be checked against, not memorised.
 * Add your own in Quiz Lab → Question bank, or convert a note into a question.
 */
export interface SeedQuestion {
  id: string;
  tech: Tech;
  concept: string;
  type: QuestionType;
  prompt: string;
  reference: string;
  options?: string[];
  correctIndex?: number;
  explanation?: string;
}

export const QUESTIONS: SeedQuestion[] = [
  // ───────── Linux ─────────
  {
    id: 'q-linux-process-service', tech: 'Linux', concept: 'Process vs service', type: 'short',
    prompt: 'What is the difference between a process and a service in Linux?',
    reference: 'A process is any running instance of a program, with a PID, memory and open files. A service is a long-running process (a daemon) that a service manager such as systemd starts, supervises, restarts and logs according to a unit file. Every running service is a process, but most processes are not services.',
  },
  {
    id: 'q-linux-systemctl-restart', tech: 'Linux', concept: 'systemctl restart', type: 'long',
    prompt: 'Explain what happens when you run `sudo systemctl restart ssh`.',
    reference: 'systemctl sends a request over D-Bus to systemd (PID 1). systemd loads the ssh unit file, runs ExecStop or sends SIGTERM to the main PID and its cgroup, waits up to TimeoutStopSec, then SIGKILLs anything left. It then runs ExecStartPre and ExecStart for sshd, tracks the new main PID in the unit\'s cgroup, and marks the unit active once the start conditions (Type=notify/forking/simple) are met. Output and errors go to the journal. Existing SSH sessions usually survive because they are separate child processes of the old sshd.',
    explanation: 'Interviewers look for: D-Bus to systemd, unit file, stop then start, signals, cgroup tracking, journal.',
  },
  {
    id: 'q-linux-high-cpu', tech: 'Linux', concept: 'High CPU investigation', type: 'scenario',
    prompt: 'A Linux server shows high CPU utilisation. Describe your investigation step by step.',
    reference: '1) Confirm and scope: uptime/load average, top or htop sorted by CPU, check whether it is user, system, iowait or steal time. 2) Identify the process: top -o %CPU, ps -eo pid,ppid,cmd,%cpu --sort=-%cpu | head. 3) Check when it started and whether it is expected (deploy, cron, backup). 4) Look inside: threads with top -H -p PID, application logs, journalctl -u service. For Java, a thread dump (jstack). 5) Check iowait separately with iostat/vmstat — high iowait is a disk problem, not CPU. 6) Mitigate safely (scale, throttle, restart only with evidence captured), then find root cause and prevention (limits, alerts).',
  },
  {
    id: 'q-linux-port-8080', tech: 'Linux', concept: 'Find the process on a port', type: 'command',
    prompt: 'Write the command to find which process is listening on port 8080.',
    reference: 'sudo ss -ltnp \'sport = :8080\'   (or: sudo ss -ltnp | grep :8080, or sudo lsof -i :8080)',
    explanation: 'sudo is needed to see process names for sockets owned by other users. -l listening, -t TCP, -n numeric, -p process.',
  },
  {
    id: 'q-linux-chmod-750', tech: 'Linux', concept: 'Octal permissions', type: 'mcq',
    prompt: 'A file has permissions 750. What can a user in the file\'s group do?',
    options: ['Read, write and execute', 'Read and execute', 'Read only', 'Nothing'],
    correctIndex: 1,
    reference: '7 = owner rwx, 5 = group r-x, 0 = others nothing. The group can read and execute.',
  },
  {
    id: 'q-linux-disk-full', tech: 'Linux', concept: 'Disk full investigation', type: 'troubleshooting',
    prompt: '`df -h` shows / at 100%, but `du -sh /*` adds up to much less. What is the likely cause and how do you confirm and fix it?',
    reference: 'A process still holds a deleted file open, so the space is not freed. Confirm with `sudo lsof +L1` (or lsof | grep deleted). Fix by restarting or signalling the process that holds it (for log files, the app or logrotate copytruncate), or truncate via /proc/PID/fd/N. Prevent with proper log rotation. Also check for inode exhaustion with df -i.',
  },
  {
    id: 'q-linux-signals', tech: 'Linux', concept: 'Signals', type: 'mcq',
    prompt: 'Which signal cannot be caught or ignored by a process?',
    options: ['SIGTERM', 'SIGHUP', 'SIGKILL', 'SIGINT'],
    correctIndex: 2,
    reference: 'SIGKILL (9) and SIGSTOP cannot be caught, blocked or ignored. That is why you send SIGTERM first: it lets the process clean up.',
  },
  {
    id: 'q-linux-journal', tech: 'Linux', concept: 'journalctl filtering', type: 'command',
    prompt: 'Show the logs of the nginx service from the last 30 minutes, errors only.',
    reference: 'journalctl -u nginx --since "30 min ago" -p err',
  },
  {
    id: 'q-linux-ssh-perms', tech: 'Linux', concept: 'SSH key permissions', type: 'troubleshooting',
    prompt: 'SSH key login fails and the server log says "Authentication refused: bad ownership or modes". What do you check?',
    reference: 'sshd refuses keys when the home directory, ~/.ssh or authorized_keys are writable by others. Fix: chmod 700 ~/.ssh, chmod 600 ~/.ssh/authorized_keys, home not group/world writable, and the files owned by the user. Check with ls -ld ~ ~/.ssh and the server log (journalctl -u ssh).',
  },
  {
    id: 'q-linux-load-average', tech: 'Linux', concept: 'Load average', type: 'interview',
    prompt: 'What does a load average of 8.0 mean on a 4-core machine? Is it always a problem?',
    reference: 'Load average counts runnable processes plus those in uninterruptible sleep (usually waiting on disk). 8 on 4 cores means on average twice as much demand as cores. It is not always a CPU problem: high iowait or D-state processes inflate it. Check top for %wa and the process states before concluding.',
  },
  // ───────── Networking ─────────
  {
    id: 'q-net-refused-timeout', tech: 'Networking', concept: 'Refused vs timeout', type: 'short',
    prompt: 'What is the difference between "connection refused" and "connection timed out"?',
    reference: 'Refused: the host was reached and actively replied with a TCP RST — nothing is listening on that port (or a firewall rejects). Timed out: no reply at all — packets are dropped by a firewall/security group, routing is wrong, or the host is down. Refused points at the service, timeout at the path.',
  },
  {
    id: 'q-net-dns-check', tech: 'Networking', concept: 'DNS diagnosis', type: 'command',
    prompt: 'Query the A record of example.com directly against the resolver 8.8.8.8, showing only the answer.',
    reference: 'dig @8.8.8.8 example.com A +short',
  },
  {
    id: 'q-net-sg-vs-nacl', tech: 'Networking', concept: 'Security group vs host firewall', type: 'short',
    prompt: 'How does an AWS security group differ from a host firewall like iptables/ufw?',
    reference: 'A security group is a stateful, allow-only filter applied by AWS at the instance\'s network interface, outside the OS; return traffic is allowed automatically. A host firewall runs inside the OS and can also deny, log and filter per process/interface. Traffic must pass both. If the SG blocks, the OS never sees the packet.',
  },
  {
    id: 'q-net-0000', tech: 'Networking', concept: 'Bind address', type: 'mcq',
    prompt: 'An app listens on 127.0.0.1:3000 inside a container. Port 3000 is published. Why does the host get "connection reset"?',
    options: ['The image is missing EXPOSE', 'The app only accepts connections from inside the container\'s own loopback', 'Docker blocks port 3000', 'DNS is broken'],
    correctIndex: 1,
    reference: 'Published ports forward traffic to the container\'s network interface, not its loopback. The app must bind to 0.0.0.0.',
  },
  {
    id: 'q-net-tls', tech: 'Networking', concept: 'TLS handshake', type: 'long',
    prompt: 'Explain a TLS handshake at a high level and name two common reasons it fails.',
    reference: 'Client hello (versions, cipher suites, SNI) → server hello and certificate → client verifies the certificate chain against trusted CAs, the hostname and the validity dates → key exchange (ECDHE) → both derive session keys → encrypted traffic. Common failures: expired or self-signed certificate, hostname mismatch (wrong SNI / CN / SAN), missing intermediate certificate, protocol or cipher mismatch, clock skew.',
  },
  {
    id: 'q-net-curl-v', tech: 'Networking', concept: 'Reading curl -v', type: 'scenario',
    prompt: 'curl -v https://api.internal/health hangs after "Trying 10.0.3.7:443...". What does that tell you and what do you check next?',
    reference: 'DNS worked (it resolved an IP) but the TCP connection is not completing — a path problem, not the app. Check security group / NACL inbound 443 from your source, route tables, whether the target is up, and host firewall. ss -ltn on the target shows whether anything listens on 443.',
  },
  // ───────── Bash ─────────
  {
    id: 'q-bash-pipefail', tech: 'Bash', concept: 'set -euo pipefail', type: 'short',
    prompt: 'What does `set -euo pipefail` do and why use it?',
    reference: '-e exits when a command fails; -u treats unset variables as errors; -o pipefail makes a pipeline fail if any command in it fails, not just the last. Together they stop scripts silently continuing after an error.',
  },
  {
    id: 'q-bash-quote', tech: 'Bash', concept: 'Quoting variables', type: 'mcq',
    prompt: 'FILE="my report.txt". Which command removes exactly that file?',
    options: ['rm $FILE', 'rm "$FILE"', "rm '$FILE'", 'rm ${FILE}'],
    correctIndex: 1,
    reference: 'Double quotes keep the value as one word. Unquoted, it splits into "my" and "report.txt". Single quotes stop expansion entirely.',
  },
  {
    id: 'q-bash-exit-code', tech: 'Bash', concept: 'Exit codes', type: 'command',
    prompt: 'Print the exit code of the previous command.',
    reference: 'echo $?',
  },
  {
    id: 'q-bash-largest', tech: 'Bash', concept: 'Largest directories', type: 'command',
    prompt: 'List the 10 largest directories under /var, human-readable, largest first.',
    reference: 'sudo du -h --max-depth=1 /var 2>/dev/null | sort -rh | head -n 10',
  },
  // ───────── Git ─────────
  {
    id: 'q-git-revert-reset', tech: 'Git', concept: 'revert vs reset', type: 'short',
    prompt: 'A bad commit is already on the shared main branch. Do you use git revert or git reset, and why?',
    reference: 'git revert. It creates a new commit that undoes the change, so shared history is not rewritten and teammates are not broken. git reset rewrites history and would need a force push.',
  },
  {
    id: 'q-git-conflict', tech: 'Git', concept: 'Merge conflicts', type: 'scenario',
    prompt: 'You merge main into your branch and get a conflict in config.yaml. Walk through resolving it.',
    reference: 'git status to see conflicted files → open config.yaml, read both sides between <<<<<<< / ======= / >>>>>>> markers → decide the correct combined content (talk to the other author if unsure) → remove markers → run tests/lint → git add config.yaml → git commit (or git merge --continue). git merge --abort backs out if needed.',
  },
  {
    id: 'q-git-fetch-pull', tech: 'Git', concept: 'fetch vs pull', type: 'mcq',
    prompt: 'What is the difference between git fetch and git pull?',
    options: ['They are identical', 'fetch downloads remote changes without changing your branch; pull fetches then merges (or rebases)', 'pull only works on main', 'fetch uploads your commits'],
    correctIndex: 1,
    reference: 'git pull = git fetch + git merge (or rebase with --rebase).',
  },
  // ───────── Python ─────────
  {
    id: 'q-py-subprocess', tech: 'Python', concept: 'subprocess safely', type: 'short',
    prompt: 'How do you run a shell command from Python, capture its output and fail on a non-zero exit code?',
    reference: 'subprocess.run(["pg_dump", "-Fc", "mydb"], capture_output=True, text=True, check=True). check=True raises CalledProcessError on non-zero exit. Passing a list (not shell=True) avoids shell injection.',
  },
  {
    id: 'q-py-exit', tech: 'Python', concept: 'Exit codes in scripts', type: 'mcq',
    prompt: 'Your ops script catches an error and logs it. How should it signal failure to cron/systemd/CI?',
    options: ['print("failed")', 'sys.exit(1)', 'return False at module level', 'raise and catch silently'],
    correctIndex: 1,
    reference: 'A non-zero exit code is how schedulers and CI know a job failed. sys.exit(1) (or let an uncaught exception exit non-zero).',
  },
  // ───────── Docker ─────────
  {
    id: 'q-docker-communicate', tech: 'Docker', concept: 'Container networking', type: 'long',
    prompt: 'Explain how Docker containers communicate with each other.',
    reference: 'Containers on the same user-defined bridge network can reach each other by container or service name: Docker runs an embedded DNS server (127.0.0.11) that resolves names to container IPs. On the default bridge there is no name resolution. Traffic stays on a virtual bridge on the host; published ports (-p) are only needed for traffic from outside the host network. Compose creates one network per project, so services reach each other by service name and container port, not the published port.',
  },
  {
    id: 'q-docker-image-container', tech: 'Docker', concept: 'Image vs container', type: 'short',
    prompt: 'What is the difference between an image and a container?',
    reference: 'An image is a read-only stack of filesystem layers plus metadata (entrypoint, env). A container is a running (or stopped) instance of an image with its own writable layer, process namespace, network and cgroup limits. Deleting a container loses its writable layer unless data is in a volume.',
  },
  {
    id: 'q-docker-multistage', tech: 'Docker', concept: 'Multi-stage builds', type: 'short',
    prompt: 'Why use a multi-stage Dockerfile for a Java service?',
    reference: 'Build with a full JDK + Maven image in the first stage, then copy only the jar into a small JRE runtime image. The final image is smaller, has fewer packages to patch (smaller attack surface), and contains no build tools or source.',
  },
  {
    id: 'q-docker-exits', tech: 'Docker', concept: 'Container exits immediately', type: 'troubleshooting',
    prompt: 'A container starts and exits within a second. How do you find out why?',
    reference: 'docker ps -a to see the exit code; docker logs <id> for output; docker inspect <id> --format \'{{.State.ExitCode}} {{.State.Error}} {{.State.OOMKilled}}\'. Common causes: the main process finishes (no foreground process), wrong CMD/ENTRYPOINT, missing env var or config, can\'t connect to a dependency, OOM (137). Run it interactively with docker run -it --entrypoint sh to test.',
  },
  {
    id: 'q-docker-exit-137', tech: 'Docker', concept: 'Exit code 137', type: 'mcq',
    prompt: 'A container stopped with exit code 137. What most likely happened?',
    options: ['Application bug returned 137', 'The process was killed with SIGKILL, often by the OOM killer', 'Image not found', 'Port conflict'],
    correctIndex: 1,
    reference: '137 = 128 + 9 (SIGKILL). Check docker inspect for OOMKilled: true and the memory limit.',
  },
  {
    id: 'q-docker-cmd-entrypoint', tech: 'Docker', concept: 'CMD vs ENTRYPOINT', type: 'interview',
    prompt: 'What is the difference between CMD and ENTRYPOINT?',
    reference: 'ENTRYPOINT sets the executable that always runs; CMD supplies default arguments (or the default command if there is no ENTRYPOINT). Arguments to docker run replace CMD but not ENTRYPOINT. Use exec form (JSON array) so the process is PID 1 and receives signals.',
  },
  {
    id: 'q-docker-volume', tech: 'Docker', concept: 'Volumes vs bind mounts', type: 'mcq',
    prompt: 'For a Postgres container\'s data in production-like setups, which is generally preferred?',
    options: ['Container writable layer', 'Named volume', 'tmpfs mount', 'Copying data in the Dockerfile'],
    correctIndex: 1,
    reference: 'Named volumes are managed by Docker, survive container removal and avoid host path permission issues. The writable layer is lost with the container.',
  },
  // ───────── Compose ─────────
  {
    id: 'q-compose-depends', tech: 'Compose', concept: 'depends_on and readiness', type: 'scenario',
    prompt: 'Your Java service starts before Postgres is ready and crashes. depends_on: [db] is set. Why, and what is the fix?',
    reference: 'Plain depends_on only orders container start, not readiness. Add a healthcheck to db (pg_isready) and use depends_on: db: condition: service_healthy. The app should also retry its connection, because a dependency can restart later too.',
  },
  {
    id: 'q-compose-port', tech: 'Compose', concept: 'Service ports inside a network', type: 'mcq',
    prompt: 'db publishes "5433:5432". Inside the Compose network, what does the app use?',
    options: ['localhost:5433', 'db:5433', 'db:5432', 'localhost:5432'],
    correctIndex: 2,
    reference: 'Inside the network, use the service name and the container port. 5433 is only the host-side port.',
  },
  // ───────── GitHub Actions ─────────
  {
    id: 'q-gha-sha-tag', tech: 'GitHub Actions', concept: 'SHA image tags', type: 'short',
    prompt: 'Why tag images with the git commit SHA instead of only "latest"?',
    reference: 'A SHA tag is immutable and traceable: you know exactly which commit is running, rollbacks redeploy a known tag, and two deploys never silently get different images. "latest" moves and hides what is deployed.',
  },
  {
    id: 'q-gha-secrets', tech: 'GitHub Actions', concept: 'Secrets in CI', type: 'mcq',
    prompt: 'Where should a registry password used by a workflow live?',
    options: ['In the workflow YAML', 'In a repository or environment secret, referenced as ${{ secrets.NAME }}', 'In the README', 'In a committed .env file'],
    correctIndex: 1,
    reference: 'Secrets are encrypted, masked in logs and not exposed to forks. For GHCR, GITHUB_TOKEN with packages: write often removes the need for a password at all.',
  },
  // ───────── Kubernetes ─────────
  {
    id: 'q-k8s-crashloop', tech: 'Kubernetes', concept: 'CrashLoopBackOff', type: 'troubleshooting',
    prompt: 'A pod is in CrashLoopBackOff. How do you investigate?',
    reference: 'kubectl describe pod (events, last state, exit code, OOMKilled) → kubectl logs pod --previous (output of the crashed container) → check probes (a failing liveness probe restarts a healthy-but-slow app), env/config/secrets, command/args, resource limits. Fix the cause; the backoff is just Kubernetes retrying.',
  },
  {
    id: 'q-k8s-imagepull', tech: 'Kubernetes', concept: 'ImagePullBackOff', type: 'mcq',
    prompt: 'Which is NOT a likely cause of ImagePullBackOff?',
    options: ['Wrong image tag', 'Private registry without imagePullSecrets', 'Failing readiness probe', 'Registry unreachable from the node'],
    correctIndex: 2,
    reference: 'Readiness probes run after the container starts. ImagePullBackOff happens before: the node cannot pull the image.',
  },
  {
    id: 'q-k8s-probes', tech: 'Kubernetes', concept: 'Liveness vs readiness', type: 'short',
    prompt: 'What is the difference between a liveness probe and a readiness probe?',
    reference: 'Readiness failing removes the pod from Service endpoints (no traffic) but does not restart it. Liveness failing restarts the container. Use readiness for "can I serve now?" and liveness only for "am I stuck beyond recovery?".',
  },
  {
    id: 'q-k8s-pending', tech: 'Kubernetes', concept: 'Pending pods', type: 'troubleshooting',
    prompt: 'A pod stays Pending. List the likely causes and the command that shows which one it is.',
    reference: 'kubectl describe pod shows scheduler events. Causes: not enough CPU/memory on any node for the requests, node selector/affinity/taints with no match, an unbound PVC (no StorageClass/PV), or too many pods per node.',
  },
  {
    id: 'q-k8s-service', tech: 'Kubernetes', concept: 'Service selectors', type: 'scenario',
    prompt: 'A Service exists but requests to it fail; the pods are Running and Ready. What do you check first?',
    reference: 'kubectl get endpoints <svc> (or endpointslices). Empty endpoints = the Service selector does not match the pod labels. Then check targetPort matches the container port and that the app listens on 0.0.0.0.',
  },
  {
    id: 'q-k8s-rollout', tech: 'Kubernetes', concept: 'Rollback', type: 'command',
    prompt: 'Roll the deployment "api" back to its previous revision.',
    reference: 'kubectl rollout undo deployment/api',
  },
  // ───────── AWS ─────────
  {
    id: 'q-aws-iam-role', tech: 'AWS', concept: 'IAM roles vs users', type: 'short',
    prompt: 'Why should an EC2 instance use an IAM role rather than access keys stored on disk?',
    reference: 'A role gives the instance temporary, automatically rotated credentials through the instance metadata service. No long-lived keys to leak, nothing in code or git, and permissions are managed in one place.',
  },
  {
    id: 'q-aws-ec2-ssh', tech: 'AWS', concept: 'EC2 connectivity', type: 'troubleshooting',
    prompt: 'You cannot SSH to a new EC2 instance; the command times out. List what you check, in order.',
    reference: 'Timeout = network path. 1) Instance running and passed status checks. 2) It has a public IP / Elastic IP and you use it. 3) Subnet route table has 0.0.0.0/0 → internet gateway. 4) Security group allows TCP 22 from your current public IP. 5) NACL allows inbound 22 and outbound ephemeral ports. 6) Then OS-level: sshd running, host firewall. "Permission denied" would instead be key/user problems.',
  },
  {
    id: 'q-aws-budget', tech: 'AWS', concept: 'Budget alerts', type: 'mcq',
    prompt: 'What does an AWS Budgets alert do when your threshold is crossed?',
    options: ['Stops all resources', 'Notifies you; charges continue', 'Deletes the account', 'Blocks new resources'],
    correctIndex: 1,
    reference: 'Budget alerts only notify (and with delay). Teardown checks are still essential.',
  },
  {
    id: 'q-aws-public-subnet', tech: 'AWS', concept: 'Public subnet', type: 'short',
    prompt: 'What makes a subnet "public" in AWS?',
    reference: 'Its route table has a route for 0.0.0.0/0 to an internet gateway attached to the VPC. Instances also need a public IP to be reachable.',
  },
  // ───────── Terraform ─────────
  {
    id: 'q-tf-state', tech: 'Terraform', concept: 'Terraform state', type: 'long',
    prompt: 'What is Terraform state, why does it matter, and how should a team store it?',
    reference: 'State maps resources in your code to real resource IDs and stores their last known attributes, so Terraform can compute a diff (plan). Losing it means Terraform no longer knows what it manages. It can contain secrets. Teams store it remotely (e.g. S3 with encryption and versioning, plus locking — DynamoDB or S3 native locking) so it is shared, locked during applies and recoverable.',
  },
  {
    id: 'q-tf-drift', tech: 'Terraform', concept: 'Drift', type: 'scenario',
    prompt: 'Someone changed a security group rule in the console. What happens on the next terraform plan, and what should you do?',
    reference: 'plan refreshes state from AWS, detects the difference and proposes changing it back to what the code says. Decide: if the console change was right, put it in code; otherwise apply to revert. Then find out why people change things manually (access, process).',
  },
  {
    id: 'q-tf-plan', tech: 'Terraform', concept: 'plan vs apply', type: 'mcq',
    prompt: 'In a plan, which symbol means a resource will be destroyed and recreated?',
    options: ['+', '~', '-/+', '<='],
    correctIndex: 2,
    reference: '+ create, ~ update in place, - destroy, -/+ replace (destroy then create), <= read (data source).',
  },
  // ───────── Ansible ─────────
  {
    id: 'q-ansible-idempotent', tech: 'Ansible', concept: 'Idempotency', type: 'short',
    prompt: 'What does it mean that an Ansible playbook is idempotent, and how do you show it?',
    reference: 'Running it again on an already-configured host changes nothing: modules check current state first. Show it by running twice — the second run reports changed=0. Raw shell/command tasks break this unless you add creates/changed_when.',
  },
  // ───────── Troubleshooting ─────────
  {
    id: 'q-ts-incident-note', tech: 'Troubleshooting', concept: 'Incident note structure', type: 'interview',
    prompt: 'Describe how you document an incident so that others can act on it.',
    reference: 'Symptom (what users saw, when, impact) → evidence (logs, metrics, commands and output) → hypotheses tested and ruled out → root cause → fix applied → verification that it worked → prevention (alert, test, runbook, automation). Timestamps throughout, no blame.',
  },
  {
    id: 'q-ts-arch-3tier', tech: 'Troubleshooting', concept: 'Three-tier request path', type: 'architecture',
    prompt: 'Users report the web app is "down". Sketch the request path for nginx → Java API → Postgres and say where you would look first.',
    reference: 'Browser → DNS → (load balancer / SG) → nginx (static + reverse proxy) → Java API (port, health endpoint) → Postgres. Start from the outside: does DNS resolve and the port answer (curl -v)? Is nginx returning 502/504 (upstream down/slow) or nothing (nginx/network)? Then API health and logs, then DB connectivity (pg_isready, connection pool errors). Error codes tell you which hop failed.',
  },
];
