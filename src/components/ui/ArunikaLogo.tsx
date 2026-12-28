import React from "react";
import { BRAND_CONFIG } from "@/config/brand";

interface ArunikaLogoProps {
  size?: "sm" | "md" | "lg";
  showText?: boolean;
  tone?: "light" | "dark";
  className?: string;
}

/**
 * Logo geometris simpul 5-titik merah ruby ARUNIKA.
 */
export function ArunikaLogo({
  size = "md",
  showText = true,
  tone = "dark",
  className = "",
}: ArunikaLogoProps) {
  const iconSizes = {
    sm: "w-6 h-6",
    md: "w-7 h-7",
    lg: "w-9 h-9",
  };
  const textSizes = {
    sm: "text-sm",
    md: "text-base",
    lg: "text-lg",
  };

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconSizes[size]} shrink-0`}
        aria-hidden="true"
      >
        {/* Pentagon outer frame */}
        <path
          d="M16 3.5L28 12.2L23.4 26.5H8.6L4 12.2L16 3.5Z"
          stroke={tone === "light" ? "#EF4444" : "#DC2626"}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        {/* Inner connections to center/star */}
        <path
          d="M16 3.5V16M28 12.2L16 16M23.4 26.5L16 16M8.6 26.5L16 16M4 12.2L16 16"
          stroke={tone === "light" ? "#FCA5A5" : "#DC2626"}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        {/* 5 vertex nodes + center ruby */}
        <circle cx="16" cy="3.5" r="2.1" fill="#DC2626" />
        <circle cx="28" cy="12.2" r="2" fill="#DC2626" />
        <circle cx="23.4" cy="26.5" r="2" fill="#DC2626" />
        <circle cx="8.6" cy="26.5" r="2" fill="#DC2626" />
        <circle cx="4" cy="12.2" r="2" fill="#DC2626" />
        <circle
          cx="16"
          cy="16"
          r="2.4"
          fill={tone === "light" ? "#FFFFFF" : "#991B1B"}
          stroke="#DC2626"
          strokeWidth="1.4"
        />
      </svg>
      {showText && (
        <span
          className={`font-heading font-extrabold tracking-tight ${textSizes[size]} ${
            tone === "light" ? "text-white" : "text-zinc-900"
          }`}
        >
          {BRAND_CONFIG.name}
        </span>
      )}
    </span>
  );
}
