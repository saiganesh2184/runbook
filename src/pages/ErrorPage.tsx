import { Link, useRouteError } from 'react-router';
import { Button } from '@/components/ui';
import { downloadBackup } from '@/db/backup';

export function ErrorPage({ notFound }: { notFound?: boolean }) {
  const err = useRouteError() as Error | undefined;
  if (notFound) {
    return (
      <div className="py-10">
        <h1 className="text-[20px] font-semibold">Page not found</h1>
        <Link to="/" className="mt-3 inline-block"><Button>Go to overview</Button></Link>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-lg px-6 py-16">
      <h1 className="text-[20px] font-semibold">Something broke on this screen</h1>
      <p className="mt-2 text-[13.5px] text-muted">Your data is stored separately and is safe. Reloading usually fixes this. If it keeps happening, download a backup first.</p>
      {err?.message && <pre className="mt-4 overflow-x-auto rounded-md border border-line bg-subtle p-3 font-mono text-[12px] text-muted">{err.message}</pre>}
      <div className="mt-5 flex gap-2">
        <Button variant="primary" onClick={() => location.reload()}>Reload</Button>
        <Button onClick={() => void downloadBackup()}>Download backup</Button>
        <a href="#/"><Button variant="ghost">Overview</Button></a>
      </div>
    </div>
  );
}
