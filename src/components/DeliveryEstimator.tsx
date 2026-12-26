import { useEffect, useState } from 'react';
import { CheckCircle2, MapPin, Truck } from 'lucide-react';
import { isValidIndianPincode, normalizeIndianPincode } from '../data/indiaRegions';
import {
  buildDeliveryEstimate,
  checkPincodeDelivery,
  readSavedDeliveryLocation,
  type DeliveryEstimate,
} from '../data/deliveryEstimator';

export default function DeliveryEstimator() {
  const [pinInput, setPinInput] = useState('');
  const [estimate, setEstimate] = useState<DeliveryEstimate | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');

  // Auto-load shopper's previously checked pincode
  useEffect(() => {
    const saved = readSavedDeliveryLocation();
    if (saved) {
      setPinInput(saved.pincode);
      setEstimate(buildDeliveryEstimate(saved.pincode, saved.city, saved.state));
    }
  }, []);

  const handleCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeIndianPincode(pinInput);
    if (!isValidIndianPincode(clean)) {
      setError('Enter a valid 6-digit Indian pincode (e.g. 400001).');
      setEstimate(null);
      return;
    }
    setError('');
    setChecking(true);
    try {
      const result = await checkPincodeDelivery(clean);
      setEstimate(result);
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="mt-5 rounded-xl border border-[#e4ddd3] bg-[#faf8f5] p-4">
      <div className="flex items-center gap-2 text-xs font-semibold text-[#1f1a17]">
        <MapPin className="h-3.5 w-3.5 text-[#9c722c] shrink-0" />
        <span>Check Delivery Date</span>
      </div>

      <form onSubmit={handleCheck} noValidate className="mt-2.5 flex gap-2">
        <input
          type="text"
          inputMode="numeric"
          maxLength={6}
          value={pinInput}
          onChange={(e) => {
            setPinInput(normalizeIndianPincode(e.target.value));
            if (error) setError('');
          }}
          placeholder="Enter 6-digit pincode"
          aria-label="Enter 6-digit delivery pincode"
          className="flex-1 min-w-0 rounded-lg border border-[#e4ddd3] bg-white px-3 py-2 text-xs tabular-nums text-[#1f1a17] focus:border-[#b6893a] focus:outline-none"
        />
        <button
          type="submit"
          disabled={checking}
          className="shrink-0 rounded-lg bg-[#1f1a17] px-3.5 py-2 text-xs font-semibold text-[#faf8f5] hover:bg-[#352d27] disabled:opacity-60 transition-colors"
        >
          {checking ? 'Checking...' : 'Check'}
        </button>
      </form>

      {error && <p className="mt-1.5 text-[11px] text-red-600">{error}</p>}

      {estimate && !error && (
        <div className="mt-3 space-y-1 border-t border-[#e4ddd3] pt-2.5 text-xs">
          <div className="flex items-start gap-2 text-[#1f1a17]">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2e6b3e]" />
            <div>
              <p className="font-semibold leading-snug">
                Delivery to {estimate.locationLabel} ({estimate.pincode})
              </p>
              <p className="mt-0.5 text-[#2e6b3e] font-semibold tabular-nums">
                Estimated by {estimate.minDateText} – {estimate.maxDateText} ({estimate.minDays}–{estimate.maxDays} days)
              </p>
            </div>
          </div>
          <p className="flex items-center gap-1.5 pl-5 text-[11px] text-[#6b6058]">
            <Truck className="h-3 w-3 shrink-0 text-[#9c722c]" />
            <span>{estimate.dispatchWindowText} · Free shipping</span>
          </p>
        </div>
      )}

      {!estimate && !error && (
        <p className="mt-2 text-[11px] text-[#6b6058]">
          Dispatched from 811101 within 1–2 days via Delhivery One · Free delivery on all orders.
        </p>
      )}
    </div>
  );
}
