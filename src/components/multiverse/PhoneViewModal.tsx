import React, { useState } from 'react';
import { Check, Copy, QrCode, RotateCw, Smartphone, Tablet, X } from 'lucide-react';

type DevicePreset = 'iphone-portrait' | 'iphone-landscape' | 'ipad-portrait';

const PRESETS: Record<DevicePreset, { label: string; width: number; height: number; scale: number }> = {
  'iphone-portrait': { label: 'iPhone (393×852)', width: 393, height: 852, scale: 0.78 },
  'iphone-landscape': { label: 'Phone Landscape (852×393)', width: 852, height: 393, scale: 0.85 },
  'ipad-portrait': { label: 'iPad (820×1180)', width: 820, height: 1180, scale: 0.56 },
};

const DEFAULT_LAN_URL = 'http://192.168.10.11:5173/';

/**
 * Temporary development-only Phone View & Scannable LAN QR modal.
 * Automatically hidden inside iframes and omitted from production Vercel builds.
 */
export const PhoneViewModal: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [preset, setPreset] = useState<DevicePreset>('iphone-portrait');
  const [lanUrl, setLanUrl] = useState(DEFAULT_LAN_URL);
  const [copied, setCopied] = useState(false);

  // Never render in production builds or inside the preview iframe itself
  if (!import.meta.env.DEV) return null;
  if (typeof window !== 'undefined' && window.self !== window.top) return null;

  const active = PRESETS[preset];
  const currentLocalUrl =
    typeof window !== 'undefined' ? window.location.href : 'http://localhost:5173/';
  const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=10&bgcolor=0b0f1c&color=fde68a&data=${encodeURIComponent(
    lanUrl.trim() || DEFAULT_LAN_URL
  )}`;

  const handleCopy = () => {
    navigator.clipboard?.writeText(lanUrl).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <>
      {/* Floating Dev-Only Phone View Pill (Desktop Bottom-Right) */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mv-phoneview-trigger"
        title="Open Phone View emulator & scannable QR code for real phone testing"
        style={{
          position: 'fixed',
          bottom: '1.35rem',
          right: 'clamp(0.85rem, 2.5vw, 2.2rem)',
          zIndex: 92,
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.5rem',
          minHeight: '42px',
          padding: '0.45rem 0.95rem',
          borderRadius: '999px',
          border: '1px solid rgba(56, 189, 248, 0.45)',
          background: 'rgba(6, 10, 22, 0.84)',
          backdropFilter: 'blur(14px)',
          color: '#e0f2fe',
          fontFamily: "'JetBrains Mono', monospace",
          fontSize: '0.64rem',
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
          cursor: 'pointer',
          boxShadow: '0 10px 30px rgba(0,0,0,0.55)',
        }}
      >
        <Smartphone size={14} color="#38bdf8" />
        <span>Phone View + QR</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Phone View Preview and Mobile QR Code"
          onClick={() => setOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 150,
            background: 'rgba(3, 5, 12, 0.9)',
            backdropFilter: 'blur(18px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1.25rem',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: 'min(1220px, 96vw)',
              maxHeight: '94vh',
              borderRadius: '24px',
              background: 'linear-gradient(155deg, #0d1220 0%, #060912 100%)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              boxShadow: '0 32px 96px rgba(0, 0, 0, 0.85)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            {/* Header Bar */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.75rem',
                padding: '0.85rem 1.25rem',
                borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <Smartphone size={16} color="#38bdf8" />
                <span
                  style={{
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: '0.7rem',
                    letterSpacing: '0.18em',
                    textTransform: 'uppercase',
                    color: '#f8fafc',
                  }}
                >
                  Dev Mobile Preview &amp; Real Phone QR
                </span>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                {(Object.keys(PRESETS) as DevicePreset[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPreset(key)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      padding: '0.35rem 0.72rem',
                      borderRadius: '999px',
                      border:
                        preset === key
                          ? '1px solid rgba(56, 189, 248, 0.8)'
                          : '1px solid rgba(255, 255, 255, 0.14)',
                      background:
                        preset === key ? 'rgba(56, 189, 248, 0.18)' : 'rgba(255, 255, 255, 0.03)',
                      color: preset === key ? '#ffffff' : '#94a3b8',
                      fontFamily: "'JetBrains Mono', monospace",
                      fontSize: '0.62rem',
                      cursor: 'pointer',
                    }}
                  >
                    {key === 'ipad-portrait' ? (
                      <Tablet size={12} />
                    ) : key === 'iphone-landscape' ? (
                      <RotateCw size={12} />
                    ) : (
                      <Smartphone size={12} />
                    )}
                    <span>{PRESETS[key].label}</span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close Phone View"
                style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '50%',
                  border: '1px solid rgba(255, 255, 255, 0.16)',
                  background: 'rgba(255, 255, 255, 0.04)',
                  color: '#f8fafc',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={16} />
              </button>
            </div>

            {/* Body: Left Live Device Emulator + Right Scannable Phone QR */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 1fr) 300px',
                gap: '1.25rem',
                padding: '1.25rem',
                alignItems: 'center',
                overflowY: 'auto',
              }}
            >
              {/* Live Scaled Device Frame */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  minHeight: '520px',
                }}
              >
                <div
                  style={{
                    width: `${active.width * active.scale}px`,
                    height: `${active.height * active.scale}px`,
                    borderRadius: '34px',
                    border: '6px solid #1e293b',
                    boxShadow: '0 24px 70px rgba(0,0,0,0.85), 0 0 0 1px rgba(255,255,255,0.12)',
                    overflow: 'hidden',
                    background: '#03050c',
                    position: 'relative',
                  }}
                >
                  <iframe
                    src={currentLocalUrl}
                    title="Mobile Device Live Preview"
                    allow="autoplay; encrypted-media"
                    style={{
                      width: `${active.width}px`,
                      height: `${active.height}px`,
                      border: 'none',
                      transform: `scale(${active.scale})`,
                      transformOrigin: 'top left',
                    }}
                  />
                </div>
              </div>

              {/* Right Column: Scannable Wi-Fi QR Code for Real Phone */}
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '0.9rem',
                  padding: '1.25rem',
                  borderRadius: '20px',
                  background: 'rgba(255, 255, 255, 0.03)',
                  border: '1px solid rgba(251, 191, 36, 0.22)',
                  textAlign: 'center',
                }}
              >
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: '0.66rem',
                    letterSpacing: '0.18em',
                    textTransform: 'uppercase',
                    color: '#fde68a',
                  }}
                >
                  <QrCode size={14} />
                  <span>Scan on Your Phone</span>
                </div>

                <div
                  style={{
                    padding: '10px',
                    borderRadius: '16px',
                    background: '#0b0f1c',
                    border: '1px solid rgba(251, 191, 36, 0.35)',
                  }}
                >
                  <img
                    src={qrSrc}
                    alt="QR code to open local dev server on your phone"
                    width={200}
                    height={200}
                    style={{ display: 'block', borderRadius: '8px' }}
                  />
                </div>

                <p
                  style={{
                    fontSize: '0.76rem',
                    lineHeight: 1.5,
                    color: '#94a3b8',
                    margin: 0,
                    textAlign: 'center',
                  }}
                >
                  Connect your phone or iPad to the same Wi-Fi as this PC and scan the QR code to
                  test real touch &amp; 3D performance.
                </p>

                <div style={{ width: '100%', display: 'flex', gap: '0.4rem' }}>
                  <input
                    type="text"
                    value={lanUrl}
                    onChange={(e) => setLanUrl(e.target.value)}
                    aria-label="Local network URL"
                    style={{
                      flex: 1,
                      fontSize: '0.72rem',
                      fontFamily: "'JetBrains Mono', monospace",
                      padding: '0.45rem 0.6rem',
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleCopy}
                    aria-label="Copy LAN URL"
                    style={{
                      padding: '0.45rem 0.65rem',
                      borderRadius: '8px',
                      border: '1px solid rgba(255,255,255,0.16)',
                      background: 'rgba(255,255,255,0.06)',
                      color: '#fde68a',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                    }}
                  >
                    {copied ? <Check size={14} /> : <Copy size={14} />}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
