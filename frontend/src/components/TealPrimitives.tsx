import React, { useEffect, useRef } from "react";

const IconMic: React.FC<{ className?: string }> = ({ className = "h-3.5 w-3.5" }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="9" y="2" width="6" height="12" rx="3" />
    <path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8" />
  </svg>
);

const IconShieldCheck: React.FC<{ className?: string }> = ({ className = "h-3.5 w-3.5" }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3l7 3v5c0 4.9-3 8.9-7 10-4-1.1-7-5.1-7-10V6l7-3Z" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);

const IconFileText: React.FC<{ className?: string }> = ({ className = "h-3.5 w-3.5" }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" />
    <path d="M14 3v5h5M9 13h6M9 17h4" />
  </svg>
);

const IconBookOpen: React.FC<{ className?: string }> = ({ className = "h-3.5 w-3.5" }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H11v17H4.5A2.5 2.5 0 0 1 2 17.5v-12Z" />
    <path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H13v17h6.5a2.5 2.5 0 0 0 2.5-2.5v-12Z" />
  </svg>
);

/**
 * Teal Treasury Brand Badge — rounded teal badge with light glyph and gold accent dot.
 */
export const KnowledgeVaultMark: React.FC<{ size?: number; inverted?: boolean }> = ({
  size = 28,
  inverted = false,
}) => (
  <span
    aria-hidden="true"
    className={`relative inline-flex shrink-0 items-center justify-center rounded-[8px] ${
      inverted
        ? "bg-[#f5f4ee] text-[#0f3238]"
        : "bg-[#0f3238] text-[#f5f4ee]"
    }`}
    style={{ width: size, height: size }}
  >
    <svg
      width={Math.round(size * 0.62)}
      height={Math.round(size * 0.62)}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 6.5A2.5 2.5 0 0 1 7.5 4H19v16H7.5A2.5 2.5 0 0 1 5 17.5v-11Z" />
      <path d="M9.5 9h5.5M9.5 13h4" />
    </svg>
    <span
      className="absolute right-[4px] top-[4px] h-[5px] w-[5px] rounded-full bg-[#a8963f]"
      aria-hidden="true"
    />
  </span>
);

/**
 * Pulsing olive-gold dot eyebrow label directly matching Teal Treasury `.ttl-label`.
 */
export const TealLabel: React.FC<{
  children: React.ReactNode;
  dark?: boolean;
  className?: string;
}> = ({ children, dark = false, className = "" }) => (
  <span
    className={`kr-label ${
      dark ? "text-[#93aaa6]" : "text-[#66726f]"
    } ${className}`}
  >
    <span className="kr-label-dot" aria-hidden="true" />
    <span>{children}</span>
  </span>
);

/**
 * Renders text where substrings wrapped in *asterisks* render in olive-gold (#8c7b33),
 * matching Teal Treasury's `Mark` / `.ttl-gold` treatment without hand-coded HTML.
 */
export const MarkedHeadline: React.FC<{ text: string; lightOnDark?: boolean }> = ({
  text,
  lightOnDark = false,
}) => {
  const parts = text.split(/(\*[^*]+\*)/g);
  return (
    <>
      {parts.map((part, idx) =>
        part.startsWith("*") && part.endsWith("*") ? (
          <em
            key={idx}
            className={`not-italic ${
              lightOnDark ? "text-[#cfc070]" : "text-[#8c7b33]"
            }`}
          >
            {part.slice(1, -1)}
          </em>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        )
      )}
    </>
  );
};

/**
 * Architectural geometric dial inspired by Teal Treasury's rotating `Dial` SVG artwork
 * in deep #0c2f35 sections.
 */
export const KnowledgeDialSvg: React.FC<{ className?: string }> = ({
  className = "",
}) => (
  <svg
    viewBox="0 0 180 180"
    fill="none"
    aria-hidden="true"
    className={className}
  >
    <circle
      cx="90"
      cy="90"
      r="82"
      stroke="rgba(238,242,236,0.12)"
      strokeWidth="1"
    />
    <circle
      cx="90"
      cy="90"
      r="64"
      stroke="rgba(238,242,236,0.18)"
      strokeDasharray="3 7"
      strokeWidth="1.25"
    />
    <circle
      cx="90"
      cy="90"
      r="44"
      fill="rgba(205,200,246,0.14)"
      stroke="#cdc8f6"
      strokeOpacity="0.4"
      strokeWidth="1"
    />
    <path
      d="M90 12v14M90 154v14M12 90h14M154 90h14"
      stroke="#a8963f"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <path
      d="M90 48v42l26 16"
      stroke="#eef2ec"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="90" cy="90" r="6" fill="#a8963f" />
    <circle cx="146" cy="48" r="5" fill="#cdc8f6" />
  </svg>
);

export type ResourceArtVariant = "voice" | "safety" | "library" | "pdf";

/**
 * Hand-crafted mini SVG artwork covers mirroring Teal Treasury `.ttl-res-art` cards,
 * tailored strictly to skilled trades knowledge workflows.
 */
export const ResourceCoverArt: React.FC<{ variant: ResourceArtVariant }> = ({
  variant,
}) => {
  if (variant === "voice") {
    return (
      <div className="flex h-full flex-col justify-between bg-[#faf9f6] p-4">
        <div className="flex items-center justify-between text-[11px] font-medium text-[#66726f]">
          <span className="inline-flex items-center gap-1.5">
            <IconMic className="h-3.5 w-3.5 text-[#0f3238]" />
            Adaptive Interview
          </span>
          <span className="rounded-full bg-[#cdc8f6] px-2 py-0.5 text-[10px] font-semibold text-[#1e1a44]">
            Voice + Text
          </span>
        </div>
        <div className="my-2 flex items-end gap-1.5 px-2">
          {[32, 58, 44, 72, 38, 66, 52, 40, 62, 34].map((h, i) => (
            <span
              key={i}
              className="flex-1 rounded-full"
              style={{
                height: `${h * 0.6}px`,
                backgroundColor:
                  i === 3 || i === 5
                    ? "#0f3238"
                    : i === 6
                    ? "#a8963f"
                    : "#cdc8f6",
              }}
            />
          ))}
        </div>
        <div className="flex items-center justify-between border-t border-[#e2e0d6] pt-2 text-[11px] text-[#66726f]">
          <span>EN · TE · HI · TA · ML</span>
          <span className="font-mono text-[#10292d]">5 trades</span>
        </div>
      </div>
    );
  }

  if (variant === "safety") {
    return (
      <div className="flex h-full flex-col justify-between bg-[#faf9f6] p-4">
        <div className="flex items-center justify-between text-[11px] font-medium text-[#66726f]">
          <span className="inline-flex items-center gap-1.5">
            <IconShieldCheck className="h-3.5 w-3.5 text-[#2f7d57]" />
            Peer Verification Gate
          </span>
          <span className="rounded-full border border-[#e2e0d6] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#10292d]">
            Approved Only
          </span>
        </div>
        <div className="my-2 space-y-1.5">
          <div className="flex items-center justify-between rounded-lg border border-[#e2e0d6] bg-white px-2.5 py-1.5 text-[11px]">
            <span className="text-[#10292d]">Electrical Isolation Check</span>
            <span className="font-semibold text-[#2f7d57]">Verified</span>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-[#e2e0d6] bg-white px-2.5 py-1.5 text-[11px]">
            <span className="text-[#10292d]">Lockout / Tagout Warning</span>
            <span className="font-semibold text-[#8c7b33]">Required</span>
          </div>
        </div>
        <div className="flex items-center justify-between border-t border-[#e2e0d6] pt-2 text-[11px] text-[#66726f]">
          <span>Zero fabricated steps</span>
          <span className="font-mono text-[#10292d]">Grounded</span>
        </div>
      </div>
    );
  }

  if (variant === "pdf") {
    return (
      <div className="flex h-full flex-col justify-between bg-[#faf9f6] p-4">
        <div className="flex items-center justify-between text-[11px] font-medium text-[#66726f]">
          <span className="inline-flex items-center gap-1.5">
            <IconFileText className="h-3.5 w-3.5 text-[#0f3238]" />
            Workshop A4 Manual
          </span>
          <span className="rounded-full bg-[#e2e0d6]/70 px-2 py-0.5 text-[10px] font-semibold text-[#10292d]">
            WeasyPrint
          </span>
        </div>
        <div className="mx-auto my-2 w-[82%] rounded-lg border border-[#e2e0d6] bg-white p-2.5 shadow-sm">
          <div className="h-2 w-1/2 rounded bg-[#0f3238]" />
          <div className="mt-2 h-1.5 w-full rounded bg-[#e2e0d6]" />
          <div className="mt-1.5 h-1.5 w-4/5 rounded bg-[#e2e0d6]" />
          <div className="mt-2 flex gap-1.5">
            <span className="h-2 w-8 rounded bg-[#a8963f]" />
            <span className="h-2 w-12 rounded bg-[#cdc8f6]" />
          </div>
        </div>
        <div className="flex items-center justify-between border-t border-[#e2e0d6] pt-2 text-[11px] text-[#66726f]">
          <span>Revision-tracked PDF</span>
          <span className="font-mono text-[#10292d]">A4 · Printable</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col justify-between bg-[#faf9f6] p-4">
      <div className="flex items-center justify-between text-[11px] font-medium text-[#66726f]">
        <span className="inline-flex items-center gap-1.5">
          <IconBookOpen className="h-3.5 w-3.5 text-[#0f3238]" />
          5 Skilled Trades
        </span>
        <span className="rounded-full bg-[#0f3238] px-2 py-0.5 text-[10px] font-semibold text-white">
          Indexed
        </span>
      </div>
      <div className="my-2 flex flex-wrap gap-1.5">
        {[
          "Motorcycle Mechanics",
          "Electrical Work",
          "Carpentry",
          "Plumbing",
          "Welding & Fabrication",
        ].map((trade) => (
          <span
            key={trade}
            className="rounded-full border border-[#e2e0d6] bg-white px-2 py-0.5 text-[10.5px] font-medium text-[#10292d]"
          >
            {trade}
          </span>
        ))}
      </div>
      <div className="flex items-center justify-between border-t border-[#e2e0d6] pt-2 text-[11px] text-[#66726f]">
        <span>Approved guide corpus</span>
        <span className="font-mono text-[#10292d]">Searchable</span>
      </div>
    </div>
  );
};

/**
 * Pointer-lit interactive glow card matching Teal Treasury's `CtaSection` pointer sheen.
 */
export const PointerGlowCard: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = "" }) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const blobRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const card = cardRef.current;
    const blob = blobRef.current;
    if (!card || !blob) return;

    const onMove = (e: PointerEvent) => {
      const r = card.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 100;
      const y = ((e.clientY - r.top) / r.height) * 100;
      blob.style.transform = `translate(${(x - 50) * 0.14}px, ${(y - 50) * 0.14}px)`;
    };

    card.addEventListener("pointermove", onMove);
    return () => card.removeEventListener("pointermove", onMove);
  }, []);

  return (
    <div ref={cardRef} className={`kr-glow-card ${className}`}>
      <div
        ref={blobRef}
        aria-hidden="true"
        className="pointer-events-none absolute -inset-4 transition-transform duration-300 ease-out"
        style={{
          background:
            "radial-gradient(circle 280px at 78% 28%, rgba(255,255,255,0.45), transparent 70%)",
        }}
      />
      <div className="kr-glow-grain" aria-hidden="true" />
      <div className="relative z-10">{children}</div>
    </div>
  );
};
