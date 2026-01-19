import { useEffect, useRef } from 'react';
import { animate, stagger } from 'animejs';

export function PredictorIllustration() {
  const crosshairRef = useRef<SVGGElement>(null);
  const arcsRef = useRef<SVGGElement>(null);
  const centerRef = useRef<SVGCircleElement>(null);
  const animationsRef = useRef<ReturnType<typeof animate>[]>([]);

  useEffect(() => {
    if (crosshairRef.current) {
      const lines = crosshairRef.current.querySelectorAll('line');
      lines.forEach(line => {
        line.style.strokeDasharray = '20';
        line.style.strokeDashoffset = '20';
      });
      const lineAnim = animate(lines, {
        strokeDashoffset: [20, 0],
        opacity: [0, 1],
        ease: 'outQuart',
        duration: 600,
        delay: stagger(80),
      });
      animationsRef.current.push(lineAnim);
    }

    if (arcsRef.current) {
      const arcs = arcsRef.current.querySelectorAll('path');
      arcs.forEach(arc => {
        const length = arc.getTotalLength();
        arc.style.strokeDasharray = `${length}`;
        arc.style.strokeDashoffset = `${length}`;
      });
      const arcAnim = animate(arcs, {
        strokeDashoffset: 0,
        opacity: [0, 1],
        ease: 'outQuart',
        duration: 800,
        delay: stagger(150, { start: 400 }),
      });
      animationsRef.current.push(arcAnim);
    }

    if (centerRef.current) {
      const centerAnim = animate(centerRef.current, {
        scale: [0, 1.2, 1],
        opacity: [0, 1],
        ease: 'outElastic(1, .6)',
        duration: 600,
        delay: 800,
      });
      animationsRef.current.push(centerAnim);
    }

    return () => {
      animationsRef.current.forEach(anim => {
        try { anim.pause(); } catch (e) {}
      });
      animationsRef.current = [];
    };
  }, []);

  return (
    <svg viewBox="0 0 100 80" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
      <defs>
        <linearGradient id="predictorArc1" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#22d3ee" />
        </linearGradient>
        <linearGradient id="predictorArc2" x1="100%" y1="0%" x2="0%" y2="0%">
          <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.2" />
          <stop offset="100%" stopColor="#0891b2" />
        </linearGradient>
      </defs>
      
      {/* Crosshair lines */}
      <g ref={crosshairRef}>
        <line x1="50" y1="25" x2="50" y2="35" stroke="#22d3ee" strokeWidth="2" strokeLinecap="round" opacity="0" />
        <line x1="50" y1="45" x2="50" y2="55" stroke="#22d3ee" strokeWidth="2" strokeLinecap="round" opacity="0" />
        <line x1="35" y1="40" x2="45" y2="40" stroke="#22d3ee" strokeWidth="2" strokeLinecap="round" opacity="0" />
        <line x1="55" y1="40" x2="65" y2="40" stroke="#22d3ee" strokeWidth="2" strokeLinecap="round" opacity="0" />
      </g>
      
      {/* Probability arcs - representing win prediction confidence */}
      <g ref={arcsRef}>
        {/* Outer ring - 70% arc (representing prediction) */}
        <path 
          d="M 50 15 A 25 25 0 1 1 28.35 56.65" 
          fill="none" 
          stroke="url(#predictorArc1)" 
          strokeWidth="3" 
          strokeLinecap="round"
          opacity="0"
        />
        {/* Inner accent arc */}
        <path 
          d="M 50 22 A 18 18 0 0 1 68 40" 
          fill="none" 
          stroke="url(#predictorArc2)" 
          strokeWidth="2" 
          strokeLinecap="round"
          opacity="0"
        />
      </g>
      
      {/* Center dot */}
      <circle ref={centerRef} cx="50" cy="40" r="3" fill="#22d3ee" opacity="0" />
      
      {/* Corner tick marks - CS2 HUD style */}
      <g opacity="0.4">
        <line x1="20" y1="15" x2="25" y2="15" stroke="#06b6d4" strokeWidth="1" />
        <line x1="20" y1="15" x2="20" y2="20" stroke="#06b6d4" strokeWidth="1" />
        <line x1="80" y1="15" x2="75" y2="15" stroke="#06b6d4" strokeWidth="1" />
        <line x1="80" y1="15" x2="80" y2="20" stroke="#06b6d4" strokeWidth="1" />
        <line x1="20" y1="65" x2="25" y2="65" stroke="#06b6d4" strokeWidth="1" />
        <line x1="20" y1="65" x2="20" y2="60" stroke="#06b6d4" strokeWidth="1" />
        <line x1="80" y1="65" x2="75" y2="65" stroke="#06b6d4" strokeWidth="1" />
        <line x1="80" y1="65" x2="80" y2="60" stroke="#06b6d4" strokeWidth="1" />
      </g>
    </svg>
  );
}

export function TeamManagementIllustration() {
  const mapRef = useRef<SVGGElement>(null);
  const playersRef = useRef<SVGGElement>(null);
  const sightlinesRef = useRef<SVGGElement>(null);
  const animationsRef = useRef<ReturnType<typeof animate>[]>([]);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (mapRef.current) {
      const mapAnim = animate(mapRef.current, {
        opacity: [0, 1],
        ease: 'outQuart',
        duration: 400,
      });
      animationsRef.current.push(mapAnim);
    }

    if (sightlinesRef.current) {
      const lines = sightlinesRef.current.querySelectorAll('line');
      lines.forEach(line => {
        const length = Math.hypot(
          parseFloat(line.getAttribute('x2') || '0') - parseFloat(line.getAttribute('x1') || '0'),
          parseFloat(line.getAttribute('y2') || '0') - parseFloat(line.getAttribute('y1') || '0')
        );
        line.style.strokeDasharray = `${length}`;
        line.style.strokeDashoffset = `${length}`;
      });
      const lineAnim = animate(lines, {
        strokeDashoffset: 0,
        opacity: [0, 0.5],
        ease: 'outQuart',
        duration: 500,
        delay: stagger(100, { start: 300 }),
      });
      animationsRef.current.push(lineAnim);
    }

    if (playersRef.current) {
      const players = playersRef.current.querySelectorAll('g');
      const playerAnim = animate(players, {
        scale: [0, 1],
        opacity: [0, 1],
        ease: 'outBack(1.5)',
        duration: 500,
        delay: stagger(80, { start: 200 }),
      });
      animationsRef.current.push(playerAnim);

      timeoutRef.current = setTimeout(() => {
        const pulseAnim = animate(players, {
          scale: [1, 1.1, 1],
          ease: 'inOutSine',
          duration: 2500,
          delay: stagger(150),
          loop: true,
        });
        animationsRef.current.push(pulseAnim);
      }, 1200);
    }

    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      animationsRef.current.forEach(anim => {
        try { anim.pause(); } catch (e) {}
      });
      animationsRef.current = [];
    };
  }, []);

  return (
    <svg viewBox="0 0 100 80" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
      <defs>
        <linearGradient id="teamPlayerGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#a855f7" />
          <stop offset="100%" stopColor="#c084fc" />
        </linearGradient>
        <filter id="playerGlow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="1.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      
      {/* Simplified minimap outline */}
      <g ref={mapRef} opacity="0">
        {/* Map boundary */}
        <rect x="15" y="10" width="70" height="60" fill="none" stroke="#a855f7" strokeWidth="1" opacity="0.3" rx="2" />
        {/* Site markers */}
        <rect x="20" y="15" width="12" height="12" fill="#a855f7" opacity="0.15" rx="1" />
        <text x="26" y="24" fill="#a855f7" fontSize="6" textAnchor="middle" opacity="0.5">A</text>
        <rect x="68" y="53" width="12" height="12" fill="#a855f7" opacity="0.15" rx="1" />
        <text x="74" y="62" fill="#a855f7" fontSize="6" textAnchor="middle" opacity="0.5">B</text>
        {/* Mid corridor hint */}
        <line x1="40" y1="40" x2="60" y2="40" stroke="#a855f7" strokeWidth="1" opacity="0.2" />
      </g>
      
      {/* Tactical sightlines */}
      <g ref={sightlinesRef}>
        <line x1="35" y1="55" x2="26" y2="21" stroke="#c084fc" strokeWidth="1" strokeDasharray="3,2" opacity="0" />
        <line x1="50" y1="60" x2="50" y2="40" stroke="#c084fc" strokeWidth="1" strokeDasharray="3,2" opacity="0" />
        <line x1="65" y1="55" x2="74" y2="59" stroke="#c084fc" strokeWidth="1" strokeDasharray="3,2" opacity="0" />
      </g>
      
      {/* 5 Players in tactical formation */}
      <g ref={playersRef}>
        {/* Entry - pushing A */}
        <g filter="url(#playerGlow)" style={{ transformOrigin: '35px 30px' }}>
          <circle cx="35" cy="30" r="5" fill="url(#teamPlayerGrad)" />
          <path d="M 35 27 L 37 30 L 35 33 L 33 30 Z" fill="white" opacity="0.8" />
        </g>
        {/* AWP - holding angle */}
        <g filter="url(#playerGlow)" style={{ transformOrigin: '25px 50px' }}>
          <circle cx="25" cy="50" r="5" fill="url(#teamPlayerGrad)" />
          <line x1="22" y1="50" x2="28" y2="50" stroke="white" strokeWidth="1.5" opacity="0.8" />
        </g>
        {/* IGL - mid control */}
        <g filter="url(#playerGlow)" style={{ transformOrigin: '50px 45px' }}>
          <circle cx="50" cy="45" r="6" fill="url(#teamPlayerGrad)" />
          <circle cx="50" cy="45" r="2" fill="white" opacity="0.8" />
        </g>
        {/* Support */}
        <g filter="url(#playerGlow)" style={{ transformOrigin: '65px 35px' }}>
          <circle cx="65" cy="35" r="5" fill="url(#teamPlayerGrad)" />
          <text x="65" y="37" fill="white" fontSize="6" textAnchor="middle" opacity="0.8">+</text>
        </g>
        {/* Lurk - B side */}
        <g filter="url(#playerGlow)" style={{ transformOrigin: '75px 55px' }}>
          <circle cx="75" cy="55" r="5" fill="url(#teamPlayerGrad)" opacity="0.7" />
        </g>
      </g>
    </svg>
  );
}

export function StatsIllustration() {
  const ratingRef = useRef<SVGGElement>(null);
  const barsRef = useRef<SVGGElement>(null);
  const decorRef = useRef<SVGGElement>(null);
  const animationsRef = useRef<ReturnType<typeof animate>[]>([]);

  useEffect(() => {
    if (decorRef.current) {
      const decorAnim = animate(decorRef.current, {
        opacity: [0, 1],
        ease: 'outQuart',
        duration: 300,
      });
      animationsRef.current.push(decorAnim);
    }

    if (ratingRef.current) {
      const ratingAnim = animate(ratingRef.current, {
        opacity: [0, 1],
        translateY: [10, 0],
        ease: 'outQuart',
        duration: 500,
        delay: 200,
      });
      animationsRef.current.push(ratingAnim);
    }

    if (barsRef.current) {
      const bars = barsRef.current.querySelectorAll('rect');
      bars.forEach((bar, i) => {
        const targetWidth = parseFloat(bar.getAttribute('data-width') || '0');
        bar.setAttribute('width', '0');
        const barAnim = animate(bar, {
          width: targetWidth,
          opacity: [0, 1],
          ease: 'outQuart',
          duration: 600,
          delay: 400 + i * 100,
        });
        animationsRef.current.push(barAnim);
      });
    }

    return () => {
      animationsRef.current.forEach(anim => {
        try { anim.pause(); } catch (e) {}
      });
      animationsRef.current = [];
    };
  }, []);

  return (
    <svg viewBox="0 0 100 80" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
      <defs>
        <linearGradient id="statsBarGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#84cc16" />
          <stop offset="100%" stopColor="#bef264" />
        </linearGradient>
        <linearGradient id="statsAccent" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#bef264" />
          <stop offset="100%" stopColor="#65a30d" />
        </linearGradient>
      </defs>
      
      {/* Scoreboard-style frame */}
      <g ref={decorRef} opacity="0">
        <line x1="10" y1="12" x2="90" y2="12" stroke="#84cc16" strokeWidth="1" opacity="0.3" />
        <line x1="10" y1="68" x2="90" y2="68" stroke="#84cc16" strokeWidth="1" opacity="0.3" />
        {/* Corner accents */}
        <path d="M 10 12 L 10 20" stroke="#bef264" strokeWidth="2" />
        <path d="M 90 12 L 90 20" stroke="#bef264" strokeWidth="2" />
      </g>
      
      {/* HLTV-style rating display */}
      <g ref={ratingRef} opacity="0">
        <text x="25" y="45" fill="#bef264" fontSize="22" fontWeight="bold" fontFamily="monospace">1.24</text>
        <text x="12" y="22" fill="#84cc16" fontSize="7" opacity="0.7">RATING</text>
      </g>
      
      {/* Stat bars - ADR, K/D, Impact style */}
      <g ref={barsRef}>
        {/* ADR bar */}
        <rect x="55" y="24" width="0" data-width="32" height="6" rx="1" fill="url(#statsBarGrad)" opacity="0" />
        <text x="55" y="22" fill="#84cc16" fontSize="5" opacity="0.6">ADR</text>
        
        {/* K/D bar */}
        <rect x="55" y="38" width="0" data-width="28" height="6" rx="1" fill="url(#statsBarGrad)" opacity="0" />
        <text x="55" y="36" fill="#84cc16" fontSize="5" opacity="0.6">K/D</text>
        
        {/* Impact bar */}
        <rect x="55" y="52" width="0" data-width="35" height="6" rx="1" fill="url(#statsBarGrad)" opacity="0" />
        <text x="55" y="50" fill="#84cc16" fontSize="5" opacity="0.6">IMPACT</text>
      </g>
      
      {/* Performance indicator triangle */}
      <polygon points="45,55 48,60 42,60" fill="#bef264" opacity="0.8" />
    </svg>
  );
}
