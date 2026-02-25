import { useState, useRef, useEffect } from "react";
import { Mic, Phone, PhoneOff, Activity, Loader2 } from "lucide-react";
import { motion } from "motion/react";
import { GeminiLiveSession } from "./lib/gemini";
import { systemInstruction } from "./prompt";

export default function App() {
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sessionRef = useRef<GeminiLiveSession | null>(null);

  const handleConnect = async () => {
    if (isConnected || isConnecting) return;

    setError(null);
    setIsConnecting(true);

    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        throw new Error("GEMINI_API_KEY is missing.");
      }

      const session = new GeminiLiveSession(apiKey, systemInstruction);

      session.onConnect = () => {
        setIsConnected(true);
        setIsConnecting(false);
      };

      session.onDisconnect = () => {
        setIsConnected(false);
        setIsConnecting(false);
        sessionRef.current = null;
      };

      session.onError = (err) => {
        console.error("Session error:", err);
        setError(err.message || "حدث خطأ أثناء الاتصال.");
        setIsConnected(false);
        setIsConnecting(false);
        sessionRef.current = null;
      };

      await session.connect();
      sessionRef.current = session;
    } catch (err: any) {
      console.error("Connection error:", err);
      setError(err.message || "فشل الاتصال بالميكروفون أو الخادم.");
      setIsConnecting(false);
    }
  };

  const handleDisconnect = () => {
    if (sessionRef.current) {
      sessionRef.current.disconnect();
    }
  };

  useEffect(() => {
    return () => {
      if (sessionRef.current) {
        sessionRef.current.disconnect();
      }
    };
  }, []);

  return (
    <div
      className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 font-sans"
      dir="rtl"
    >
      <div className="max-w-md w-full bg-white rounded-3xl shadow-xl overflow-hidden border border-slate-100">
        {/* Header */}
        <div className="bg-teal-600 p-8 text-center text-white relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-full opacity-10 pointer-events-none">
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="w-full h-full"
            >
              <path d="M0,0 L100,0 L100,100 L0,100 Z" fill="url(#grad)" />
              <defs>
                <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#ffffff" />
                  <stop offset="100%" stopColor="#000000" />
                </linearGradient>
              </defs>
            </svg>
          </div>

          <div className="relative z-10">
            <h1 className="text-2xl font-bold mb-2">عيادة الابتسامة المشرقة</h1>
            <p className="text-teal-100 text-sm">المساعد الصوتي الذكي (نورة)</p>
          </div>
        </div>

        {/* Main Content */}
        <div className="p-8 flex flex-col items-center">
          {/* Status Indicator */}
          <div className="mb-10 text-center h-8">
            {isConnecting ? (
              <div className="flex items-center justify-center text-teal-600 gap-2">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span className="font-medium">جاري الاتصال...</span>
              </div>
            ) : isConnected ? (
              <div className="flex items-center justify-center text-emerald-600 gap-2">
                <Activity className="w-5 h-5 animate-pulse" />
                <span className="font-medium">متصل - نورة تستمع إليك</span>
              </div>
            ) : (
              <div className="text-slate-400 font-medium">
                اضغط على الزر لبدء المحادثة
              </div>
            )}
          </div>

          {/* Central Button */}
          <div className="relative mb-8">
            {isConnected && (
              <motion.div
                className="absolute inset-0 bg-emerald-100 rounded-full"
                animate={{ scale: [1, 1.5, 1], opacity: [0.5, 0, 0.5] }}
                transition={{
                  duration: 2,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
              />
            )}

            <button
              onClick={isConnected ? handleDisconnect : handleConnect}
              disabled={isConnecting}
              className={`relative z-10 w-32 h-32 rounded-full flex items-center justify-center transition-all duration-300 shadow-lg ${
                isConnected
                  ? "bg-rose-500 hover:bg-rose-600 text-white shadow-rose-200"
                  : isConnecting
                    ? "bg-slate-200 text-slate-400 cursor-not-allowed"
                    : "bg-teal-500 hover:bg-teal-600 text-white shadow-teal-200 hover:scale-105"
              }`}
            >
              {isConnected ? (
                <PhoneOff className="w-12 h-12" />
              ) : isConnecting ? (
                <Loader2 className="w-12 h-12 animate-spin" />
              ) : (
                <Mic className="w-12 h-12" />
              )}
            </button>
          </div>

          {/* Error Message */}
          {error && (
            <div className="mt-4 p-4 bg-red-50 text-red-600 rounded-xl text-sm text-center w-full border border-red-100">
              {error}
            </div>
          )}

          {/* Instructions */}
          {!isConnected && !isConnecting && !error && (
            <div className="mt-4 text-center text-slate-500 text-sm">
              <p>تحدث مع نورة لحجز موعد، الاستفسار عن الأسعار،</p>
              <p>أو معرفة المزيد عن خدمات العيادة.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
