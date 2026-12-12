import { Database, ExternalLink, Lock, Puzzle, ShieldCheck, Terminal } from 'lucide-react';
import { SurfaceCard } from '../../components/ui/SurfaceCard';

export function PrivacyTermsPage() {
  return (
    <div className="fc-page-enter mx-auto flex w-full max-w-[960px] flex-col gap-4 px-4 pt-6 pb-12 sm:px-6">
      <div>
        <span
          className="font-mono text-[10px] tracking-[2px] uppercase"
          style={{ color: 'var(--fc-accent-light)' }}
        >
          TRANSPARENCY &amp; PLATFORM RULES
        </span>
        <h1 className="font-display mt-1 text-[26px] font-bold tracking-[-0.04em]">
          Privacy Policy &amp; Terms of Use
        </h1>
        <p className="mt-1 text-[12.5px]" style={{ color: 'var(--fc-text-secondary)' }}>
          Plain-language explanation of how ForceCode handles authentication, Codeforces API
          telemetry, remote execution sandboxes, and browser extension permissions.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <SurfaceCard as="section" className="p-5">
          <div className="flex items-center gap-2">
            <ShieldCheck size={16} style={{ color: '#3ecf8e' }} />
            <h2 className="font-display text-[15px] font-semibold">Codeforces OIDC Authentication</h2>
          </div>
          <p className="mt-2 text-[12.5px] leading-relaxed" style={{ color: 'var(--fc-text-secondary)' }}>
            ForceCode uses official Codeforces OpenID Connect (<code>scope: openid</code>) to verify your
            Codeforces handle and subject identifier. Your Codeforces password and Codeforces session
            cookies are never collected, stored, or transmitted to ForceCode. Local sessions use random
            <code>HttpOnly</code>, <code>SameSite=Lax</code> cookies (<code>Secure</code> on HTTPS) with
            CSRF protection on state-changing requests.
          </p>
        </SurfaceCard>

        <SurfaceCard as="section" className="p-5">
          <div className="flex items-center gap-2">
            <Terminal size={16} style={{ color: 'var(--fc-accent)' }} />
            <h2 className="font-display text-[15px] font-semibold">Remote Code Execution</h2>
          </div>
          <p className="mt-2 text-[12.5px] leading-relaxed" style={{ color: 'var(--fc-text-secondary)' }}>
            When you click <strong>Run</strong>, only your selected source code, language choice, and
            test inputs are forwarded to remote isolated execution services (Judge0 CE / Wandbox). Personal
            notes, authentication cookies, and unrelated workspace files are never sent. Sample execution
            results are local checks only and never represent official Codeforces judging verdicts.
          </p>
        </SurfaceCard>

        <SurfaceCard as="section" className="p-5">
          <div className="flex items-center gap-2">
            <Database size={16} style={{ color: 'var(--fc-accent-light)' }} />
            <h2 className="font-display text-[15px] font-semibold">Private User Data &amp; Deletion</h2>
          </div>
          <p className="mt-2 text-[12.5px] leading-relaxed" style={{ color: 'var(--fc-text-secondary)' }}>
            Personal notes, bookmarks, custom study lists, revision schedules, XP milestones, sandbox run
            history, submission intents, and user-imported historical sources are isolated strictly per
            verified account (<code>owner_id</code>). Public handle lookup never exposes private account data.
            Notes, imported sources, bookmarks, custom lists, revision entries, and run history each expose
            direct deletion controls inside ForceCode.
          </p>
        </SurfaceCard>

        <SurfaceCard as="section" className="p-5">
          <div className="flex items-center gap-2">
            <Puzzle size={16} style={{ color: '#61b9d1' }} />
            <h2 className="font-display text-[15px] font-semibold">ForceCode Companion Extension</h2>
          </div>
          <p className="mt-2 text-[12.5px] leading-relaxed" style={{ color: 'var(--fc-text-secondary)' }}>
            The optional Manifest V3 companion extension acts solely upon your explicit click to read public
            problem statements you open, pre-fill official submission forms matching your verified handle,
            or import your own rendered submission source code. You always confirm submission manually on
            Codeforces, and Cloudflare/CAPTCHA checks remain respected.
          </p>
        </SurfaceCard>
      </div>

      <SurfaceCard as="section" interactive={false} className="p-5">
        <div className="flex items-center gap-2">
          <Lock size={15} style={{ color: 'var(--fc-text-secondary)' }} />
          <h2 className="font-display text-[14px] font-semibold">Codeforces Attribution &amp; Fair Use</h2>
        </div>
        <p className="mt-2 text-[12px] leading-relaxed" style={{ color: 'var(--fc-text-secondary)' }}>
          ForceCode is an independent competitive programming study workspace and is not affiliated with or
          endorsed by Codeforces. Problem metadata and user statistics originate from the official{' '}
          <a
            href="https://codeforces.com/apiHelp"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 underline hover:text-[var(--fc-accent)]"
            style={{ color: 'var(--fc-accent-light)' }}
          >
            Codeforces API <ExternalLink size={11} />
          </a>
          . Imported problem statements remain attributed to their original Codeforces source and are cached
          for individual study convenience rather than public redistribution.
        </p>
      </SurfaceCard>
    </div>
  );
}
