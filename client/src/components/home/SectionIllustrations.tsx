import { useEffect, useRef } from 'react';
import { animate, stagger } from 'animejs';

export function PredictorIllustration() {
  const pathRef = useRef<SVGPathElement>(null);
  const dotsRef = useRef<SVGGElement>(null);

  useEffect(() => {
    if (pathRef.current) {
      const pathLength = pathRef.current.getTotalLength();
      pathRef.current.style.strokeDasharray = `${pathLength}`;
      pathRef.current.style.strokeDashoffset = `${pathLength}`;
      
      animate(pathRef.current, {
        strokeDashoffset: [pathLength, 0],
        ease: 'inOutQuad',
        duration: 2000,
        delay: 300,
      });
    }

    if (dotsRef.current) {
      const dots = dotsRef.current.querySelectorAll('circle');
      animate(dots, {
        scale: [0, 1],
        opacity: [0, 1],
        ease: 'outElastic(1, .5)',
        duration: 800,
        delay: stagger(200, { start: 1500 }),
      });
    }
  }, []);

  return (
    <svg viewBox="0 0 120 80" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
      <defs>
        <linearGradient id="predictorGradient" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#06b6d4" />
          <stop offset="100%" stopColor="#22d3ee" />
        </linearGradient>
      </defs>
      <path
        ref={pathRef}
        d="M 10 60 Q 30 65, 40 45 T 70 35 T 100 15"
        fill="none"
        stroke="url(#predictorGradient)"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <g ref={dotsRef}>
        <circle cx="40" cy="45" r="4" fill="#06b6d4" opacity="0" />
        <circle cx="70" cy="35" r="4" fill="#22d3ee" opacity="0" />
        <circle cx="100" cy="15" r="5" fill="#67e8f9" opacity="0" />
      </g>
    </svg>
  );
}

export function TeamManagementIllustration() {
  const nodesRef = useRef<SVGGElement>(null);
  const linesRef = useRef<SVGGElement>(null);
  const animationsRef = useRef<ReturnType<typeof animate>[]>([]);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (nodesRef.current) {
      const nodes = nodesRef.current.querySelectorAll('circle');
      const initialAnim = animate(nodes, {
        scale: [0, 1],
        opacity: [0, 1],
        ease: 'outElastic(1, .6)',
        duration: 800,
        delay: stagger(100, { start: 200 }),
      });
      animationsRef.current.push(initialAnim);

      timeoutRef.current = setTimeout(() => {
        const loopAnim = animate(nodes, {
          scale: [1, 1.15, 1],
          ease: 'inOutSine',
          duration: 2000,
          delay: stagger(200),
          loop: true,
        });
        animationsRef.current.push(loopAnim);
      }, 1500);
    }

    if (linesRef.current) {
      const lines = linesRef.current.querySelectorAll('line');
      lines.forEach((line) => {
        const length = Math.sqrt(
          Math.pow(parseFloat(line.getAttribute('x2') || '0') - parseFloat(line.getAttribute('x1') || '0'), 2) +
          Math.pow(parseFloat(line.getAttribute('y2') || '0') - parseFloat(line.getAttribute('y1') || '0'), 2)
        );
        line.style.strokeDasharray = `${length}`;
        line.style.strokeDashoffset = `${length}`;
      });
      
      const lineAnim = animate(lines, {
        strokeDashoffset: 0,
        ease: 'inOutQuad',
        duration: 600,
        delay: stagger(80, { start: 600 }),
      });
      animationsRef.current.push(lineAnim);
    }

    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
      animationsRef.current.forEach(anim => {
        try {
          anim.pause();
        } catch (e) {}
      });
      animationsRef.current = [];
    };
  }, []);

  return (
    <svg viewBox="0 0 120 80" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
      <defs>
        <linearGradient id="teamGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#a855f7" />
          <stop offset="100%" stopColor="#c084fc" />
        </linearGradient>
      </defs>
      <g ref={linesRef}>
        <line x1="60" y1="20" x2="25" y2="40" stroke="#a855f7" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
        <line x1="60" y1="20" x2="95" y2="40" stroke="#a855f7" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
        <line x1="25" y1="40" x2="35" y2="65" stroke="#a855f7" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
        <line x1="95" y1="40" x2="85" y2="65" stroke="#a855f7" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
        <line x1="25" y1="40" x2="95" y2="40" stroke="#a855f7" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
        <line x1="35" y1="65" x2="85" y2="65" stroke="#a855f7" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
      </g>
      <g ref={nodesRef}>
        <circle cx="60" cy="20" r="6" fill="url(#teamGradient)" opacity="0" />
        <circle cx="25" cy="40" r="5" fill="url(#teamGradient)" opacity="0" />
        <circle cx="95" cy="40" r="5" fill="url(#teamGradient)" opacity="0" />
        <circle cx="35" cy="65" r="5" fill="url(#teamGradient)" opacity="0" />
        <circle cx="85" cy="65" r="5" fill="url(#teamGradient)" opacity="0" />
      </g>
    </svg>
  );
}

export function StatsIllustration() {
  const barsRef = useRef<SVGGElement>(null);

  useEffect(() => {
    if (barsRef.current) {
      const bars = barsRef.current.querySelectorAll('rect');
      bars.forEach((bar) => {
        const targetHeight = bar.getAttribute('data-height') || '0';
        const targetY = bar.getAttribute('data-y') || '75';
        bar.setAttribute('height', '0');
        bar.setAttribute('y', '75');
        
        animate(bar, {
          height: parseFloat(targetHeight),
          y: parseFloat(targetY),
          opacity: [0, 1],
          ease: 'outElastic(1, .8)',
          duration: 1200,
          delay: parseInt(bar.getAttribute('data-delay') || '0'),
        });
      });
    }
  }, []);

  return (
    <svg viewBox="0 0 120 80" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
      <defs>
        <linearGradient id="statsGradient" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#bef264" />
          <stop offset="100%" stopColor="#84cc16" />
        </linearGradient>
      </defs>
      <g ref={barsRef}>
        <rect x="15" y="75" data-y="50" width="12" height="0" data-height="25" data-delay="300" rx="2" fill="url(#statsGradient)" opacity="0" />
        <rect x="35" y="75" data-y="35" width="12" height="0" data-height="40" data-delay="450" rx="2" fill="url(#statsGradient)" opacity="0" />
        <rect x="55" y="75" data-y="45" width="12" height="0" data-height="30" data-delay="600" rx="2" fill="url(#statsGradient)" opacity="0" />
        <rect x="75" y="75" data-y="20" width="12" height="0" data-height="55" data-delay="750" rx="2" fill="url(#statsGradient)" opacity="0" />
        <rect x="95" y="75" data-y="30" width="12" height="0" data-height="45" data-delay="900" rx="2" fill="url(#statsGradient)" opacity="0" />
      </g>
    </svg>
  );
}
