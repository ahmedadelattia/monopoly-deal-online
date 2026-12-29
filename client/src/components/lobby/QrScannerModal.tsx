import { useCallback } from "react";
import { Scanner } from "@yudiel/react-qr-scanner";
import { useI18n } from "../../i18n";
import { Sheet } from "../common/Sheet";

interface QrScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCodeScanned: (code: string) => void;
}

/**
 * Extract a 6-digit room code from a scanned QR value.
 * Accepts:
 *   - Full URLs like https://coopoly.deal/join/123456
 *   - Bare 6-digit codes like "123456"
 */
function extractRoomCode(value: string): string | null {
  // Try URL path first: /join/123456
  try {
    const url = new URL(value);
    const match = url.pathname.match(/\/join\/(\d{6})$/);
    if (match) return match[1];
  } catch {
    // not a URL — fall through
  }

  // Try bare 6-digit code
  const bare = value.trim();
  if (/^\d{6}$/.test(bare)) return bare;

  return null;
}

export function QrScannerModal({
  isOpen,
  onClose,
  onCodeScanned,
}: QrScannerModalProps) {
  const { t } = useI18n();

  const handleScan = useCallback(
    (result: { rawValue: string }[]) => {
      if (!result.length) return;
      const code = extractRoomCode(result[0].rawValue);
      if (code) {
        onCodeScanned(code);
        onClose();
      }
    },
    [onCodeScanned, onClose],
  );

  if (!isOpen) return null;

  return (
    <Sheet title={t.lobby.scanQrTitle} onClose={onClose}>
      <p className="sheet-p">{t.lobby.scanQrHint}</p>
      <div style={{ aspectRatio: "1", maxHeight: "60dvh", marginInline: "auto", background: "#000", overflow: "hidden", borderRadius: 6 }}>
        <Scanner
          onScan={handleScan} formats={["qr_code"]} sound={false} components={{ torch: false }}
          styles={{ container: { width: "100%", height: "100%" }, video: { objectFit: "cover" } }}
        />
      </div>
    </Sheet>
  );
}
