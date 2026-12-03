import React, { useState } from 'react';
import { Check, Copy, Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface AndroidAPKModalProps {
  onClose: () => void;
}

export const AndroidAPKModal: React.FC<AndroidAPKModalProps> = ({ onClose }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [copied, setCopied] = useState(false);

  const currentUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleCopyUrl = async () => {
    if (!currentUrl) return;
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <div className="w-full max-w-md bg-[#0f1922] border border-white/15 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-emerald-400" />
            <h2 className="font-display font-bold text-lg text-white">Android APK &amp; Install</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] -mr-2 rounded-xl hover:bg-white/10 text-stone-300 flex items-center justify-center"
            aria-label="Close Android APK Guide"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs text-stone-300 max-h-[72vh] overflow-y-auto leading-relaxed">
          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={install}
              className="w-full h-11 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-2 shadow-lg transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>Install App Now (1-Tap Android App)</span>
            </button>
          )}

          {isInstalled && (
            <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 font-medium">
              App is already installed on your device in standalone mode!
            </div>
          )}

          <div className="p-3.5 rounded-xl bg-[#15222d] border border-white/10 space-y-2">
            <div className="font-semibold text-white text-sm">
              ১. মোবাইল থেকেই আসল .APK ফাইল বানান (PWABuilder দিয়ে)
            </div>
            <p className="text-stone-300">
              পিসি ছাড়াই সরাসরি আপনার ফোনের Chrome ব্রাউজার থেকে গেমটির আসল <strong>.apk</strong>{' '}
              ফাইল তৈরি করতে পারবেন:
            </p>
            <ol className="list-decimal list-inside space-y-1.5 text-stone-300">
              <li>
                AI Studio-তে উপরের <strong>Share</strong> বাটনে চাপ দিয়ে{' '}
                <strong className="text-amber-300">Shared App URL</strong> কপি করুন (অথবা নিচের
                URL কপি করুন যদি সরাসরি ব্রাউজারে খুলে থাকেন)।
              </li>
              <li>
                ফোনের Chrome-এ{' '}
                <a
                  href="https://www.pwabuilder.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-teal-300 underline font-semibold"
                >
                  pwabuilder.com
                </a>{' '}
                ওপেন করুন।
              </li>
              <li>
                কপি করা Shared App URL পেস্ট করে <strong>Start</strong> দিন।
              </li>
              <li>
                <strong>Package for Stores &rarr; Android &rarr; Generate Package</strong> চাপলে
                সরাসরি <strong>.apk</strong> ফাইল ডাউনলোড হবে — সেটি ফোনে ইনস্টল করুন!
              </li>
            </ol>

            {currentUrl && (
              <div className="pt-1 flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={currentUrl}
                  aria-label="Current app URL"
                  className="flex-1 h-9 px-2.5 rounded-lg bg-[#091016] border border-white/15 text-[11px] font-mono-num text-stone-200 select-all"
                />
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="h-9 px-3 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold text-xs inline-flex items-center gap-1 shrink-0 transition-colors"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            )}
          </div>

          <div className="p-3.5 rounded-xl bg-[#15222d] border border-white/10 space-y-1.5">
            <div className="font-semibold text-white text-sm">
              ২. সবচেয়ে সহজ: Chrome থেকে সরাসরি App ইনস্টল (WebAPK)
            </div>
            {isIOS ? (
              <p>
                iPhone Safari-তে নিচের <strong>Share</strong> আইকনে ট্যাপ করে{' '}
                <strong>Add to Home Screen</strong> দিন।
              </p>
            ) : (
              <p>
                Shared App URL-টি ফোনের Chrome-এ খুলে ডান পাশের <strong>⋮ (Menu)</strong> &rarr;{' '}
                <strong>Install App / Add to Home Screen</strong> চাপুন। Android নিজে থেকেই এটিকে
                ফুলস্ক্রিন App (WebAPK) হিসেবে ইনস্টল করে দেবে এবং অফলাইন সেভও কাজ করবে!
              </p>
            )}
          </div>
        </div>

        <div className="p-4 border-t border-white/10 bg-[#091016]">
          <button
            type="button"
            onClick={onClose}
            className="w-full h-11 rounded-xl bg-white text-slate-950 font-semibold text-sm hover:bg-stone-200 transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
