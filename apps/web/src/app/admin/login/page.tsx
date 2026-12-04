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
      <div className="rounded-lg border border-gray-200 bg-white p-6">
        <h1 className="text-xl font-bold text-gray-900">Owner Management Sign-In</h1>
        <p className="mt-1 text-sm text-gray-600">
          Authenticate with your registered Device Passkey.
        </p>

        {error && (
          <div role="alert" className="mt-4 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {error}
          </div>
        )}

        {initialized === null ? (
          <p className="mt-6 text-sm text-gray-500">Checking passkey status…</p>
        ) : initialized ? (
          <button
            type="button"
            disabled={busy}
            onClick={handleLogin}
            className="mt-6 min-h-[44px] w-full rounded-md bg-gray-900 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800 disabled:opacity-50"
          >
            {busy ? 'Authenticating…' : 'Sign in with Passkey'}
          </button>
        ) : (
          <form onSubmit={handleRegister} className="mt-6 space-y-4">
            <div>
              <label htmlFor="setup-token" className="block text-sm font-medium text-gray-800">
                Bootstrap Setup Token
              </label>
              <input
                id="setup-token"
                type="password"
                required
                value={setupToken}
                onChange={(e) => setSetupToken(e.target.value)}
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                placeholder="Enter BOOTSTRAP_SETUP_TOKEN"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] w-full rounded-md bg-gray-900 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800 disabled:opacity-50"
            >
              {busy ? 'Registering…' : 'Register Device Passkey'}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
