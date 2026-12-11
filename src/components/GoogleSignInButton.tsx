import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { AuthUser } from '../types';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (options: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'large' | 'medium' | 'small';
              shape?: 'rectangular' | 'pill' | 'circle' | 'square';
              text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
              width?: number;
            }
          ) => void;
        };
      };
    };
  }
}

interface GoogleSignInButtonProps {
  googleClientId: string | null;
  onSuccess: (user: AuthUser) => void;
  width?: number;
}

function loadGoogleGsiScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.google?.accounts?.id) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src^="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      let tries = 0;
      const timer = window.setInterval(() => {
        tries += 1;
        if (window.google?.accounts?.id) {
          window.clearInterval(timer);
          resolve();
        } else if (tries > 50) {
          window.clearInterval(timer);
          reject(new Error('Google Sign-In script took too long to load.'));
        }
      }, 100);
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Could not load Google Sign-In script.'));
    document.head.appendChild(script);
  });
}

export function GoogleSignInButton({
  googleClientId,
  onSuccess,
  width = 290,
}: GoogleSignInButtonProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onSuccessRef = useRef(onSuccess);
  onSuccessRef.current = onSuccess;

  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState('');
  const [showSetupHint, setShowSetupHint] = useState(false);

  useEffect(() => {
    if (!googleClientId || !containerRef.current) return;
    let cancelled = false;

    loadGoogleGsiScript()
      .then(() => {
        if (cancelled || !containerRef.current || !window.google?.accounts?.id) return;
        containerRef.current.innerHTML = '';
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: async (response) => {
            if (!response.credential) {
              setError('Google did not return a sign-in credential.');
              return;
            }
            setError('');
            setSigningIn(true);
            try {
              const res = await api.googleLogin(response.credential);
              onSuccessRef.current(res.user);
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
            } finally {
              setSigningIn(false);
            }
          },
        });
        window.google.accounts.id.renderButton(containerRef.current, {
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          text: 'continue_with',
          width,
        });
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not load Google Sign-In.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [googleClientId, width]);

  if (!googleClientId) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <button
          type="button"
          onClick={() => setShowSetupHint((s) => !s)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '10px',
            padding: '10px 18px',
            borderRadius: '999px',
            border: '1px solid rgba(19, 17, 17, 0.18)',
            background: '#ffffff',
            color: '#1f1f1f',
            fontSize: '14px',
            fontWeight: 650,
            cursor: 'pointer',
            width: '100%',
            boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
          }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#EA4335"
              d="M12 5c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.09 14.97 0 12 0 7.39 0 3.41 2.66 1.49 6.53l3.66 2.84C6.02 6.81 8.77 5 12 5z"
            />
            <path
              fill="#4285F4"
              d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.86 3c2.26-2.09 3.56-5.17 3.56-8.82z"
            />
            <path
              fill="#FBBC05"
              d="M5.15 14.63A7.01 7.01 0 0 1 4.78 12c0-.91.16-1.79.44-2.63L1.56 6.53A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.28 5.4l3.87-2.77z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96l-3.87 2.77C3.41 21.34 7.39 24 12 24z"
            />
          </svg>
          <span>Continue with Google</span>
        </button>
        {showSetupHint && (
          <div
            style={{
              fontSize: '12.5px',
              lineHeight: 1.5,
              padding: '10px 12px',
              borderRadius: '12px',
              background: 'rgba(19, 17, 17, 0.05)',
              color: 'var(--ink-2)',
            }}
          >
            <strong>Google Sign-In needs one key (`GOOGLE_CLIENT_ID`):</strong>
            <br />
            1. Open Google Cloud Console → Credentials → Create OAuth Client ID (Web app).
            <br />
            2. Add your website URL under <em>Authorized JavaScript origins</em>.
            <br />
            3. Paste the Client ID as <code>GOOGLE_CLIENT_ID</code> in Render / <code>.env</code>.
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
      <div ref={containerRef} style={{ minHeight: '42px', opacity: signingIn ? 0.65 : 1 }} />
      {signingIn && (
        <span style={{ fontSize: '12.5px', color: 'var(--ink-soft)' }}>Signing in with Google...</span>
      )}
      {error && (
        <span className="error-text" style={{ margin: 0, fontSize: '12.5px' }}>
          {error}
        </span>
      )}
    </div>
  );
}
