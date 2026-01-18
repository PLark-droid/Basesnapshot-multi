/**
 * Multi-tenant BaseSnapshot App
 */

import { useState, useEffect } from 'react';
import SnapshotForm from './components/SnapshotForm';
import './styles/index.css';

interface Tenant {
  id: string;
  name: string;
  appId: string;
}

interface AuthState {
  isAuthenticated: boolean;
  user?: { id: string; name: string };
  tenant?: { id: string; name: string };
}

type View = 'tenant-select' | 'tenant-register' | 'snapshot';

function App() {
  const [view, setView] = useState<View>('tenant-select');
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [selectedTenant, setSelectedTenant] = useState<Tenant | null>(null);
  const [authState, setAuthState] = useState<AuthState>({ isAuthenticated: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Registration form state
  const [regName, setRegName] = useState('');
  const [regAppId, setRegAppId] = useState('');
  const [regAppSecret, setRegAppSecret] = useState('');
  const [registering, setRegistering] = useState(false);
  const [regResult, setRegResult] = useState<{ success: boolean; message: string; redirectUri?: string } | null>(null);

  // Check for login result in URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const loginStatus = params.get('login');
    const message = params.get('message');

    if (loginStatus === 'success') {
      window.history.replaceState({}, '', window.location.pathname);
      checkAuthStatus();
    } else if (loginStatus === 'error') {
      setError(message || 'Login failed');
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  // Load tenants and check auth
  useEffect(() => {
    loadTenants();
    checkAuthStatus();
  }, []);

  const loadTenants = async () => {
    try {
      const res = await fetch('/api/tenant');
      const data = await res.json();
      setTenants(data.tenants || []);
    } catch (err) {
      console.error('Failed to load tenants:', err);
    }
  };

  const checkAuthStatus = async () => {
    try {
      const res = await fetch('/api/auth/status', { credentials: 'include' });
      const data = await res.json();
      setAuthState(data);

      if (data.isAuthenticated && data.tenant) {
        setSelectedTenant({ id: data.tenant.id, name: data.tenant.name, appId: '' });
        setView('snapshot');
      }
    } catch (err) {
      console.error('Failed to check auth:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = (tenantId: string) => {
    window.location.href = `/api/auth/login/${tenantId}`;
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
      setAuthState({ isAuthenticated: false });
      setSelectedTenant(null);
      setView('tenant-select');
    } catch (err) {
      console.error('Logout error:', err);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegistering(true);
    setRegResult(null);
    setError(null);

    try {
      const res = await fetch('/api/tenant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: regName,
          appId: regAppId,
          appSecret: regAppSecret,
        }),
      });

      const data = await res.json();

      if (res.ok) {
        setRegResult({
          success: true,
          message: data.message,
          redirectUri: data.tenant.redirectUri,
        });
        // Reload tenants
        loadTenants();
        // Clear form
        setRegName('');
        setRegAppId('');
        setRegAppSecret('');
      } else {
        setRegResult({
          success: false,
          message: data.error || 'Registration failed',
        });
      }
    } catch (err) {
      setRegResult({
        success: false,
        message: 'Network error',
      });
    } finally {
      setRegistering(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-gray-500">Loading...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm">
        <div className="max-w-4xl mx-auto px-4 py-4 flex justify-between items-center">
          <h1 className="text-xl font-bold text-gray-800">
            BaseSnapshot
            <span className="ml-2 text-sm font-normal text-blue-600">Multi-tenant</span>
          </h1>
          {authState.isAuthenticated && (
            <div className="flex items-center gap-4">
              <span className="text-sm text-gray-600">
                {authState.tenant?.name} / {authState.user?.name}
              </span>
              <button
                onClick={handleLogout}
                className="text-sm text-gray-500 hover:text-gray-700"
              >
                Logout
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-8">
        {error && (
          <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg text-red-600">
            {error}
            <button onClick={() => setError(null)} className="ml-2 text-red-400 hover:text-red-600">
              ×
            </button>
          </div>
        )}

        {/* Tenant Selection View */}
        {view === 'tenant-select' && !authState.isAuthenticated && (
          <div className="bg-white rounded-lg shadow-md p-6">
            <h2 className="text-lg font-semibold mb-4">Select Your Tenant</h2>

            {tenants.length === 0 ? (
              <div className="text-center py-8">
                <p className="text-gray-500 mb-4">No tenants registered yet.</p>
                <button
                  onClick={() => setView('tenant-register')}
                  className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
                >
                  Register Your Tenant
                </button>
              </div>
            ) : (
              <>
                <div className="space-y-2 mb-6">
                  {tenants.map((tenant) => (
                    <div
                      key={tenant.id}
                      className="flex items-center justify-between p-4 border rounded-lg hover:bg-gray-50"
                    >
                      <div>
                        <div className="font-medium">{tenant.name}</div>
                        <div className="text-sm text-gray-500">ID: {tenant.id}</div>
                      </div>
                      <button
                        onClick={() => handleLogin(tenant.id)}
                        className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
                      >
                        Login with Lark
                      </button>
                    </div>
                  ))}
                </div>

                <div className="border-t pt-4">
                  <button
                    onClick={() => setView('tenant-register')}
                    className="text-blue-500 hover:text-blue-600"
                  >
                    + Register New Tenant
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Tenant Registration View */}
        {view === 'tenant-register' && (
          <div className="bg-white rounded-lg shadow-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">Register New Tenant</h2>
              <button
                onClick={() => setView('tenant-select')}
                className="text-gray-500 hover:text-gray-700"
              >
                Back
              </button>
            </div>

            {regResult && (
              <div
                className={`mb-4 p-4 rounded-lg ${
                  regResult.success
                    ? 'bg-green-50 border border-green-200 text-green-700'
                    : 'bg-red-50 border border-red-200 text-red-600'
                }`}
              >
                <p>{regResult.message}</p>
                {regResult.success && regResult.redirectUri && (
                  <div className="mt-2 p-2 bg-white rounded border">
                    <p className="text-sm font-medium">Redirect URI (Lark app settings):</p>
                    <code className="text-xs break-all">{regResult.redirectUri}</code>
                  </div>
                )}
              </div>
            )}

            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Tenant Name
                </label>
                <input
                  type="text"
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="e.g., Company A"
                  className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Lark App ID
                </label>
                <input
                  type="text"
                  value={regAppId}
                  onChange={(e) => setRegAppId(e.target.value)}
                  placeholder="cli_xxxxxxxxxxxxxxxx"
                  className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Lark App Secret
                </label>
                <input
                  type="password"
                  value={regAppSecret}
                  onChange={(e) => setRegAppSecret(e.target.value)}
                  placeholder="Enter your App Secret"
                  className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
                <p className="text-xs text-gray-500 mt-1">
                  Your App Secret is encrypted and stored securely.
                </p>
              </div>

              <div className="bg-gray-50 p-4 rounded-lg text-sm">
                <p className="font-medium mb-2">Before registering:</p>
                <ol className="list-decimal list-inside space-y-1 text-gray-600">
                  <li>Create an app at <a href="https://open.larksuite.com" target="_blank" rel="noopener" className="text-blue-500 hover:underline">Lark Open Platform</a></li>
                  <li>Add scopes: <code className="bg-gray-200 px-1 rounded">bitable:app</code>, <code className="bg-gray-200 px-1 rounded">wiki:wiki:readonly</code></li>
                  <li>After registration, add the provided Redirect URI to your Lark app</li>
                </ol>
              </div>

              <button
                type="submit"
                disabled={registering}
                className="w-full py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50"
              >
                {registering ? 'Validating...' : 'Register Tenant'}
              </button>
            </form>
          </div>
        )}

        {/* Snapshot View */}
        {view === 'snapshot' && authState.isAuthenticated && (
          <SnapshotForm />
        )}
      </main>
    </div>
  );
}

export default App;
