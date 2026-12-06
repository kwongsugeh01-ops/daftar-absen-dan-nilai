import React, { useEffect, useState } from 'react';
import { Download, WifiOff } from 'lucide-react';
import { AnimatedModal } from './MotionPrimitives';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    install,
  };
}

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="flex items-center gap-2 rounded-full border border-[#D5C6D3] bg-[#ECE4EB] px-3.5 py-1.5 text-xs font-medium text-[#423243] hover:bg-[#E4DAE2] transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5 text-[#6D546E]" />
        Pasang Aplikasi
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="flex items-center gap-2 rounded-full border border-[#D5C6D3] bg-[#ECE4EB] px-3.5 py-1.5 text-xs font-medium text-[#423243] hover:bg-[#E4DAE2] whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5 text-[#6D546E]" />
          Pasang di iOS
        </button>
        <AnimatedModal
          isOpen={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          maxWidthClass="max-w-sm"
        >
          <div className="rounded-[22px] border border-[#D5C6D3] bg-[#FAF8F5] p-6 shadow-xl">
            <h3 className="text-base font-semibold text-[#423243]">
              Pasang SIAS di iPhone / iPad
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#756276]">
              1. Ketuk tombol <strong>Bagikan (Share)</strong> di bilah Safari.<br />
              2. Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama</strong>.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full rounded-xl bg-[#6D546E] py-2 text-sm font-medium text-white hover:bg-[#574158]"
            >
              Tutup
            </button>
          </div>
        </AnimatedModal>
      </>
    );
  }

  return null;
};

export const OfflineBanner: React.FC = () => {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div className="flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 whitespace-nowrap shrink-0">
      <WifiOff className="h-3.5 w-3.5 text-amber-600" />
      Mode Offline
    </div>
  );
};
