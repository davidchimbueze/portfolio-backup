'use client';

import { startAuthentication, startRegistration } from '@simplewebauthn/browser';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { apiProxyFetch } from '@/lib/api';

export default function AdminLoginPage() {
  const router = useRouter();
  const [initialized, setInitialized] = useState<boolean | null>(null);
  const [setupToken, setSetupToken] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiProxyFetch<{ initialized: boolean }>('auth/status')
      .then((data) => setInitialized(data.initialized))
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to reach backend auth status');
        setInitialized(false);
      });
  }, []);

  const handleLogin = async () => {
    setBusy(true);
    setError(null);
    try {
      const options = await apiProxyFetch<Parameters<typeof startAuthentication>[0]['optionsJSON']>(
        'auth/passkey/login/options',
        { method: 'POST' }
      );
      const assertion = await startAuthentication({ optionsJSON: options });
      await apiProxyFetch('auth/passkey/login/verify', {
        method: 'POST',
        body: JSON.stringify({ response: assertion }),
      });
      router.push('/admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Passkey login failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const options = await apiProxyFetch<Parameters<typeof startRegistration>[0]['optionsJSON']>(
        'auth/passkey/register/options',
        {
          method: 'POST',
          body: JSON.stringify({ setupToken }),
        }
      );
      const attestation = await startRegistration({ optionsJSON: options });
      await apiProxyFetch('auth/passkey/register/verify', {
        method: 'POST',
        body: JSON.stringify({ setupToken, response: attestation }),
      });
      router.push('/admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Passkey registration failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main id="main-content" className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12">
      <div className="rounded-lg border border-[#232834] bg-[#11141a] p-6">
        <p className="font-mono text-xs text-emerald-400">~/admin/login</p>
        <h1 className="mt-1 text-xl font-bold text-gray-50">Owner Management Sign-In</h1>
        <p className="mt-1 text-sm text-gray-400">
          Authenticate with your registered Device Passkey.
        </p>

        {error && (
          <div role="alert" className="mt-4 rounded border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
            {error}
          </div>
        )}

        {initialized === null ? (
          <p className="mt-6 font-mono text-xs text-gray-500">Checking passkey status…</p>
        ) : initialized ? (
          <button
            type="button"
            disabled={busy}
            onClick={handleLogin}
            className="mt-6 min-h-[44px] w-full rounded-md bg-emerald-500 px-4 py-2 text-sm font-semibold text-black hover:bg-emerald-400 disabled:opacity-50"
          >
            {busy ? 'Authenticating…' : 'Sign in with Passkey'}
          </button>
        ) : (
          <form onSubmit={handleRegister} className="mt-6 space-y-4">
            <div>
              <label htmlFor="setup-token" className="block font-mono text-xs text-gray-300">
                Bootstrap Setup Token
              </label>
              <input
                id="setup-token"
                type="password"
                required
                value={setupToken}
                onChange={(e) => setSetupToken(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#232834] bg-[#090b0e] px-3 py-2 text-sm text-gray-100"
                placeholder="Enter BOOTSTRAP_SETUP_TOKEN"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] w-full rounded-md bg-emerald-500 px-4 py-2 text-sm font-semibold text-black hover:bg-emerald-400 disabled:opacity-50"
            >
              {busy ? 'Registering…' : 'Register Device Passkey'}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
