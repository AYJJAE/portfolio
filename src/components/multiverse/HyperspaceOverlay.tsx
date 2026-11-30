import React, { useEffect, useRef } from 'react';
import { StandaloneHyperspaceEngine } from '../../three/StandaloneHyperspaceEngine';
import { isWebGLAvailable } from '../../three/UniverseEngine';

export interface HyperspaceRequest {
  label: string;
  primaryColor: string;
  secondaryColor: string;
  onMidpoint: () => void;
  onComplete: () => void;
}

interface HyperspaceOverlayProps {
  request: HyperspaceRequest | null;
  reducedMotion?: boolean;
}

/**
 * Reusable real-time 3D WebGL Hyperspace Transition Overlay for cross-page
 * navigation (e.g. Portfolio -> Informal, Portfolio -> Multiverse, Informal -> Multiverse).
 * Automatically falls back to a clean soft crossfade when WebGL is unavailable
 * or prefers-reduced-motion is enabled.
 */
export const HyperspaceOverlay: React.FC<HyperspaceOverlayProps> = ({
  request,
  reducedMotion = false,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!request) return;

    // Gentle fallback if reduced motion or no WebGL
    if (reducedMotion || !isWebGLAvailable()) {
      const midTimer = window.setTimeout(() => {
        request.onMidpoint();
      }, 240);
      const endTimer = window.setTimeout(() => {
        request.onComplete();
      }, 520);
      return () => {
        window.clearTimeout(midTimer);
        window.clearTimeout(endTimer);
      };
    }

    const host = hostRef.current;
    if (!host) return;

    const engine = new StandaloneHyperspaceEngine(
      host,
      request.primaryColor,
      request.secondaryColor
    );
    engine.play(request.onMidpoint, request.onComplete);

    return () => {
      engine.dispose();
    };
  }, [request, reducedMotion]);

  if (!request) return null;

  return (
    <div className="mv-hyperspace-overlay" role="status" aria-live="polite">
      <div ref={hostRef} style={{ width: '100%', height: '100%' }} />
      <div className="mv-hyperspace-label">
        <div className="mv-hyperspace-kicker">Traversing Hyperspace</div>
        <div className="mv-hyperspace-dest">{request.label}</div>
      </div>
    </div>
  );
};
