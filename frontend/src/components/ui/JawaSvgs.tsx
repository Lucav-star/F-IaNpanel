import React from 'react';

export function JawaCrestLogo({ className = 'w-10 h-10' }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      className={className}
      role="img"
      aria-label="F-IaNpanel Jawa Crest"
    >
      <rect x="8" y="8" width="52" height="52" rx="10" fill="#1C1917" />
      <rect x="4" y="4" width="52" height="52" rx="10" fill="#E2AE22" stroke="#1C1917" strokeWidth="3" />
      <polygon points="30,10 50,30 30,50 10,30" fill="#FFFDF7" stroke="#1C1917" strokeWidth="2.5" />
      <circle cx="30" cy="18" r="2.2" fill="#B4532A" />
      <circle cx="30" cy="42" r="2.2" fill="#B4532A" />
      <circle cx="18" cy="30" r="2.2" fill="#6B4226" />
      <circle cx="42" cy="30" r="2.2" fill="#6B4226" />
      <text
        x="30"
        y="36"
        textAnchor="middle"
        fill="#1C1917"
        fontFamily="Noto Sans Javanese, serif"
        fontSize="18"
        fontWeight="700"
      >
        ꦥ
      </text>
    </svg>
  );
}

export function GununganEmblem({ className = 'w-28 h-36' }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 180 220"
      className={className}
      role="img"
      aria-label="Gunungan Wayang Jawa"
    >
      <path
        d="M95 14 C122 58 158 98 164 148 C166 168 152 184 134 190 L56 190 C38 184 24 168 26 148 C32 98 68 58 95 14 Z"
        fill="#1C1917"
      />
      <path
        d="M90 10 C117 54 153 94 159 144 C161 164 147 180 129 186 L51 186 C33 180 19 164 21 144 C27 94 63 54 90 10 Z"
        fill="#FFFDF7"
        stroke="#1C1917"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <path
        d="M90 28 C111 64 141 99 146 140 C147 154 137 166 123 171 L57 171 C43 166 33 154 34 140 C39 99 69 64 90 28 Z"
        fill="#E2AE22"
        stroke="#1C1917"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <line x1="90" y1="42" x2="90" y2="165" stroke="#1C1917" strokeWidth="3.5" strokeLinecap="round" />
      <path
        d="M90 68 C74 68 64 78 58 92 C70 90 80 86 90 78 Z"
        fill="#6B4226"
        stroke="#1C1917"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M90 68 C106 68 116 78 122 92 C110 90 100 86 90 78 Z"
        fill="#6B4226"
        stroke="#1C1917"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M90 98 C68 98 52 110 46 128 C64 124 78 118 90 108 Z"
        fill="#B4532A"
        stroke="#1C1917"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M90 98 C112 98 128 110 134 128 C116 124 102 118 90 108 Z"
        fill="#B4532A"
        stroke="#1C1917"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <polygon points="90,124 114,142 66,142" fill="#2D6A4F" stroke="#1C1917" strokeWidth="2.5" strokeLinejoin="round" />
      <rect x="74" y="142" width="32" height="29" fill="#FFFDF7" stroke="#1C1917" strokeWidth="2.5" />
      <rect x="84" y="150" width="12" height="21" fill="#1C1917" />
      <polygon points="90,4 97,14 90,24 83,14" fill="#B4532A" stroke="#1C1917" strokeWidth="2.5" />
      <circle cx="90" cy="54" r="4" fill="#FFFDF7" stroke="#1C1917" strokeWidth="2" />
      <rect x="34" y="186" width="112" height="26" rx="4" fill="#6B4226" stroke="#1C1917" strokeWidth="3" />
      <text
        x="90"
        y="204"
        textAnchor="middle"
        fill="#F7F1E1"
        fontFamily="Noto Sans Javanese, serif"
        fontSize="13"
        fontWeight="700"
      >
        ꦥꦤꦼꦭ꧀ ꦗꦮ
      </text>
    </svg>
  );
}

export function BatikTumpalDivider({ className = 'w-full h-5' }: { className?: string }) {
  const colors = ['#6B4226', '#E2AE22', '#B4532A', '#2D6A4F'];
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 640 24"
      preserveAspectRatio="none"
      className={className}
      aria-hidden="true"
    >
      <rect x="0" y="0" width="640" height="24" fill="#F7F1E1" />
      <line x1="0" y1="2" x2="640" y2="2" stroke="#1C1917" strokeWidth="2.5" />
      <line x1="0" y1="22" x2="640" y2="22" stroke="#1C1917" strokeWidth="2.5" />
      {Array.from({ length: 20 }).map((_, i) => (
        <polygon
          key={i}
          points={`${i * 32},22 ${i * 32 + 16},4 ${i * 32 + 32},22`}
          fill={colors[i % colors.length]}
          stroke="#1C1917"
          strokeWidth="1.5"
        />
      ))}
    </svg>
  );
}

export function AksaraBanner({ title, aksara }: { title: string; aksara: string }) {
  return (
    <div className="brutal-card rounded-xl overflow-hidden bg-cream-50 flex items-center justify-between gap-4 px-5 py-4">
      <div className="min-w-0">
        <p className="font-aksara text-sm font-bold text-sogan">{aksara}</p>
        <h2 className="font-display font-bold text-xl text-tinta-900 truncate mt-0.5">{title}</h2>
      </div>
      <JawaCrestLogo className="w-11 h-11 shrink-0" />
    </div>
  );
}

export function StatusDotSvg({ active = false, className = 'w-2.5 h-2.5' }: { active?: boolean; className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12" className={className} aria-hidden="true">
      <circle
        cx="6"
        cy="6"
        r="4.5"
        fill={active ? '#2D6A4F' : '#EDE2C8'}
        stroke="#1C1917"
        strokeWidth="2"
      />
    </svg>
  );
}

export function ArrowDownJawaSvg({ className = 'w-3 h-3 inline-block' }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" className={className} aria-hidden="true">
      <path d="M8 2v9M4 8l4 4 4-4" fill="none" stroke="#2D6A4F" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ArrowUpJawaSvg({ className = 'w-3 h-3 inline-block' }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" className={className} aria-hidden="true">
      <path d="M8 14V5M4 8l4-4 4 4" fill="none" stroke="#B4532A" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
