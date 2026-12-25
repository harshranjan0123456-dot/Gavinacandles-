import { useRef } from 'react';
import { MessageCircle } from 'lucide-react';
import type { AppView } from '../types/store';
import { SUPPORT_EMAIL, WHATSAPP_NUMBER } from '../types/store';

interface FooterProps {
  onNavigate: (view: AppView) => void;
  onSecretAdminTrigger: () => void;
}

export default function Footer({ onNavigate, onSecretAdminTrigger }: FooterProps) {
  const tapCountRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  const handleCopyrightTap = () => {
    tapCountRef.current += 1;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    if (tapCountRef.current >= 5) {
      tapCountRef.current = 0;
      onSecretAdminTrigger();
    } else {
      timerRef.current = window.setTimeout(() => {
        tapCountRef.current = 0;
      }, 1600);
    }
  };

  return (
    <>
      <footer className="mt-20 bg-[#14110f] text-[#d8cec2]">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-3">
            <div>
              <p className="font-display text-2xl font-semibold tracking-[0.06em] text-[#faf8f5]">
                Gavina Candles
              </p>
              <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#a89d91]">
                Handcrafted soy wax, botanical gel wax, and terracotta diya candles poured in small batches in India.
              </p>
            </div>

            <div className="text-sm">
              <p className="font-semibold text-[#faf8f5]">Explore</p>
              <ul className="mt-3 space-y-2 text-[#b8ada1]">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('store')}
                    className="hover:text-[#faf8f5] transition-colors"
                  >
                    Shop Collection
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('orders')}
                    className="hover:text-[#faf8f5] transition-colors"
                  >
                    Track Order
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('checkout')}
                    className="hover:text-[#faf8f5] transition-colors"
                  >
                    Shopping Bag
                  </button>
                </li>
              </ul>
            </div>

            <div className="text-sm">
              <p className="font-semibold text-[#faf8f5]">Support</p>
              <p className="mt-3 text-[#b8ada1]">
                Email:{' '}
                <a
                  href={`mailto:${SUPPORT_EMAIL}`}
                  className="text-[#e5c27b] hover:underline"
                >
                  {SUPPORT_EMAIL}
                </a>
              </p>
              <p className="mt-1.5 text-[#b8ada1]">gavinacandles.com</p>
              <p className="mt-1.5 text-[#b8ada1]">Pan-India tracked delivery via Delhivery</p>
            </div>
          </div>

          <div className="mt-12 border-t border-white/10 pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#9c9084]">
            <p
              onClick={handleCopyrightTap}
              className="select-none cursor-default"
            >
              © 2026 Gavina Candles. All rights reserved.
            </p>
            <p>Also available on Amazon · Flipkart · Meesho · JioMart</p>
          </div>
        </div>
      </footer>

      {/* Floating WhatsApp Support */}
      <a
        href={`https://wa.me/${WHATSAPP_NUMBER}?text=Hi%20Gavina%20Candles%2C%20I%20have%20a%20question%20about%20a%20candle.`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat on WhatsApp"
        className="fixed bottom-5 right-5 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg transition-transform hover:scale-105"
      >
        <MessageCircle className="h-5 w-5" />
      </a>
    </>
  );
}
