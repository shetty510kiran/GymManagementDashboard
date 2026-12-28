import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { signInWithGoogle } from '@/src/lib/firebase';
import { useGymStore } from '@/src/store/useGymStore';
import { Button } from '@/src/components/ui/button';

export default function LoginPage() {
  const navigate = useNavigate();
  const hydrateFromServer = useGymStore((s) => s.hydrateFromServer);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      await signInWithGoogle();
      await hydrateFromServer();
      navigate('/dashboard', { replace: true });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Sign-in failed. Please try again.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#121316] text-white flex flex-col justify-between p-6 md:p-12">
      <div className="flex items-center justify-between max-w-5xl w-full mx-auto">
        <div className="flex items-center gap-3">
          <img
            src="/assets/aistudio/bodylanguage_6b6c51f0.png"
            alt="Body language Gym logo"
            className="h-11 w-11 rounded-full object-cover bg-black ring-1 ring-white/15 shrink-0"
          />
          <div>
            <p className="text-base font-bold tracking-tight">Body language Gym</p>
            <p className="text-xs text-neutral-400">Owner Management Console</p>
          </div>
        </div>
        <a
          href="https://www.google.co.in/maps/place/Body+language+Gym/@19.1961912,73.0944218,18.5z/data=!4m6!3m5!1s0x3be7954059e62ba3:0x4896c44ae9019ae3!8m2!3d19.1961501!4d73.0933809!16s%2Fg%2F11xs_kjbd_"
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs text-neutral-400 hover:text-white transition-colors hidden sm:inline"
        >
          Dombivli East · Thane
        </a>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="max-w-md w-full mx-auto my-12 rounded-3xl border border-white/10 bg-[#181A20] p-7 sm:p-9 shadow-2xl"
      >
        <p className="text-xs font-semibold text-[#F26A1B]">Owner Sign-In</p>
        <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-balance">
          Run your entire gym from one screen.
        </h1>
        <p className="mt-3 text-sm text-neutral-400 leading-relaxed">
          Manage members, subscriptions, fee dues, expenses, group classes, and walk-in trial bookings backed by live cloud storage.
        </p>

        <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-neutral-400">Workspace Access</p>
            <p className="text-sm font-semibold text-white mt-0.5">Private owner account</p>
          </div>
          <ShieldCheck className="h-5 w-5 text-[#1F9D6B]" />
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-xl border border-[#D6403A]/40 bg-[#D6403A]/15 px-3.5 py-2.5 text-xs text-[#F8B4B1]">
            {errorMsg}
          </div>
        )}

        <Button
          type="button"
          size="lg"
          disabled={loading}
          className="mt-6 w-full h-12 text-base"
          onClick={handleGoogleSignIn}
        >
          {loading ? 'Signing in...' : 'Sign in with Google'}
        </Button>

        <p className="mt-4 text-center text-xs text-neutral-500">
          Your gym records, classes, and bookings sync securely to your account
        </p>
      </motion.div>

      <div className="max-w-5xl w-full mx-auto flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-500">
        <span>Body language Gym</span>
        <span>Members · Subscriptions · Classes · Trial Bookings</span>
      </div>
    </div>
  );
}
