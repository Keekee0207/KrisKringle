import { FormEvent, useState } from 'react';
import { ArrowRight, KeyRound, UserPlus } from 'lucide-react';
import { api } from '../api';
import { AuthUser } from '../types';
import { GoogleSignInButton } from './GoogleSignInButton';

interface EmailPasswordAuthFormProps {
  onSuccess: (user: AuthUser) => void;
  googleClientId?: string | null;
  googleConfigured?: boolean;
  defaultMode?: 'register' | 'signin';
  title?: string;
}

export function EmailPasswordAuthForm({
  onSuccess,
  googleClientId = null,
  googleConfigured = false,
  defaultMode = 'register',
  title,
}: EmailPasswordAuthFormProps) {
  const [authMode, setAuthMode] = useState<'register' | 'signin'>(defaultMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res =
        authMode === 'register'
          ? await api.registerAccount({ name, email, password })
          : await api.signInAccount({ email, password });
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ position: 'relative', zIndex: 2 }}>
      {title && (
        <h3 className="display" style={{ margin: '0 0 8px', fontSize: '28px' }}>
          {title}
        </h3>
      )}

      <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
        <button
          type="button"
          onClick={() => {
            setAuthMode('register');
            setError('');
          }}
          style={{
            flex: 1,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            padding: '8px 12px',
            borderRadius: '999px',
            border: authMode === 'register' ? '1.5px solid var(--red)' : '1px solid rgba(19,17,17,0.16)',
            background: authMode === 'register' ? 'rgba(201, 4, 25, 0.08)' : 'transparent',
            color: authMode === 'register' ? 'var(--red)' : 'var(--ink-soft)',
            fontSize: '13px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <UserPlus size={14} />
          <span>Register</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setAuthMode('signin');
            setError('');
          }}
          style={{
            flex: 1,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            padding: '8px 12px',
            borderRadius: '999px',
            border: authMode === 'signin' ? '1.5px solid var(--red)' : '1px solid rgba(19,17,17,0.16)',
            background: authMode === 'signin' ? 'rgba(201, 4, 25, 0.08)' : 'transparent',
            color: authMode === 'signin' ? 'var(--red)' : 'var(--ink-soft)',
            fontSize: '13px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <KeyRound size={14} />
          <span>Sign in</span>
        </button>
      </div>

      <form onSubmit={handleSubmit}>
        {authMode === 'register' && (
          <div className="ruled-row">
            <span className="ruled-label">Name</span>
            <input
              className="ruled-input is-hand"
              placeholder="Your name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
        )}

        <div className="ruled-row">
          <span className="ruled-label">Mail</span>
          <input
            type="email"
            className="ruled-input"
            placeholder="you@gmail.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>

        <div className="ruled-row">
          <span className="ruled-label">Pass</span>
          <input
            type="password"
            className="ruled-input"
            placeholder={authMode === 'register' ? 'Create password (6+ chars)' : 'Your password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={authMode === 'register' ? 6 : undefined}
            required
          />
        </div>

        {error && <p className="error-text">{error}</p>}

        <div style={{ marginTop: '14px' }}>
          <button
            type="submit"
            className="btn btn--red"
            disabled={busy}
            style={{ width: '100%', justifyContent: 'space-between' }}
          >
            <span>
              {busy
                ? authMode === 'register'
                  ? 'Creating account...'
                  : 'Signing in...'
                : authMode === 'register'
                  ? 'Register & Continue'
                  : 'Sign in & Continue'}
            </span>
            <span className="btn-icon">
              <ArrowRight size={16} />
            </span>
          </button>
        </div>
      </form>

      {googleConfigured && googleClientId && (
        <div
          style={{
            marginTop: '14px',
            paddingTop: '12px',
            borderTop: '1px dashed rgba(19, 17, 17, 0.16)',
            textAlign: 'center',
          }}
        >
          <div style={{ fontSize: '12px', color: 'var(--ink-soft)', marginBottom: '8px' }}>
            or continue with Google
          </div>
          <GoogleSignInButton googleClientId={googleClientId} onSuccess={onSuccess} width={285} />
        </div>
      )}
    </div>
  );
}
