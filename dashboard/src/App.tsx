import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useState, createContext, useContext } from 'react';
import { Landing } from './pages/Landing';
import { Dashboard } from './pages/Dashboard';
import { WebhookDetail } from './pages/WebhookDetail';
import { Billing } from './pages/Billing';
import { Install } from './pages/Install';
import { Privacy } from './pages/Privacy';
import { Terms } from './pages/Terms';
import { Support } from './pages/Support';

// API configuration
const API_URL = import.meta.env.VITE_API_URL || 'https://api.slackpipes.com';

// Auth context
interface AuthContextType {
  token: string | null;
  setToken: (token: string | null) => void;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType>({
  token: null,
  setToken: () => {},
  isAuthenticated: false,
});

export const useAuth = () => useContext(AuthContext);

// API client
export const api = {
  baseUrl: API_URL,
  
  async fetch<T>(path: string, options: RequestInit = {}): Promise<T> {
    const token = localStorage.getItem('slackpipe_token');
    
    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });

    const data = await response.json();
    
    if (!response.ok) {
      throw new Error(data.error || 'Request failed');
    }

    return data;
  },

  get<T>(path: string) {
    return this.fetch<T>(path, { method: 'GET' });
  },

  post<T>(path: string, body?: object) {
    return this.fetch<T>(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined });
  },

  patch<T>(path: string, body: object) {
    return this.fetch<T>(path, { method: 'PATCH', body: JSON.stringify(body) });
  },

  delete<T>(path: string) {
    return this.fetch<T>(path, { method: 'DELETE' });
  },
};

// Protected route wrapper
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  
  if (!isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}

// Check for token in URL or localStorage (runs before first render)
function getInitialToken(): string | null {
  const params = new URLSearchParams(window.location.search);
  const urlToken = params.get('token');

  if (urlToken) {
    localStorage.setItem('slackpipe_token', urlToken);
    window.history.replaceState({}, '', window.location.pathname);
    return urlToken;
  }

  return localStorage.getItem('slackpipe_token');
}

export default function App() {
  const [token, setToken] = useState<string | null>(getInitialToken);

  const handleSetToken = (newToken: string | null) => {
    if (newToken) {
      localStorage.setItem('slackpipe_token', newToken);
    } else {
      localStorage.removeItem('slackpipe_token');
    }
    setToken(newToken);
  };

  return (
    <AuthContext.Provider value={{ token, setToken: handleSetToken, isAuthenticated: !!token }}>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/install" element={<Install />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/support" element={<Support />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/webhooks/:id"
            element={
              <ProtectedRoute>
                <WebhookDetail />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing"
            element={
              <ProtectedRoute>
                <Billing />
              </ProtectedRoute>
            }
          />
        </Routes>
      </BrowserRouter>
    </AuthContext.Provider>
  );
}
