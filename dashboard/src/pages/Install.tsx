import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft } from 'lucide-react';

const errorMessages: Record<string, string> = {
  access_denied: 'You denied access to your Slack workspace. Click below to try again.',
  invalid_state: 'The authorization request expired. Please try again.',
  missing_params: 'Missing authorization parameters. Please try again.',
  default: 'Something went wrong during installation. Please try again.',
};

export function Install() {
  const [searchParams] = useSearchParams();
  const error = searchParams.get('error');

  const message = error ? (errorMessages[error] || errorMessages.default) : null;

  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center p-6">
      <div className="max-w-md w-full text-center">
        {error ? (
          <>
            <div className="w-16 h-16 bg-red-500/20 rounded-2xl flex items-center justify-center mx-auto mb-6">
              <AlertCircle className="w-8 h-8 text-red-400" />
            </div>
            <h1 className="text-2xl font-bold text-white mb-3">Installation Failed</h1>
            <p className="text-slate-400 mb-8">{message}</p>
          </>
        ) : (
          <>
            <div className="w-16 h-16 bg-purple-500/20 rounded-2xl flex items-center justify-center mx-auto mb-6">
              <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
            </div>
            <h1 className="text-2xl font-bold text-white mb-3">Installing...</h1>
            <p className="text-slate-400 mb-8">Please wait while we complete the installation.</p>
          </>
        )}

        <Link
          to="/"
          className="inline-flex items-center gap-2 text-purple-400 hover:text-purple-300 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to home
        </Link>
      </div>
    </div>
  );
}
