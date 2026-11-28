import React from "react";

interface ShwaasIconProps {
  className?: string;
}

/**
 * Friendly, warm Shwaas companion icon (soft sky breeze cloud with a blue leaf sprout).
 */
export function ShwaasIcon({ className = "w-6 h-6" }: ShwaasIconProps) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Tiny Shwaas blue leaf sprout */}
      <path
        d="M19.5 7.5C21.5 4.2 25.5 3.5 27.5 4.2C27.2 7.2 24.5 9.8 20.5 9.6C19.8 9.6 19.2 8.2 19.5 7.5Z"
        fill="#45B4ED"
      />
      <path
        d="M18.2 11C18.2 9.5 19 8.2 20 7.6"
        stroke="#7DD3FC"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      {/* Friendly rounded cloud body */}
      <path
        d="M10.5 28H25.5C28.8 28 31.5 25.4 31.5 22.1C31.5 19.2 29.4 16.7 26.6 16.2C25.8 12.6 22.5 10 18.6 10C14.1 10 10.5 13.6 10.5 18.1V18.3C7.7 18.9 5.5 21.4 5.5 24.4C5.5 26.5 7.7 28 10.5 28Z"
        fill="#E0F2FE"
      />
      {/* Happy eyes */}
      <circle cx="15" cy="20" r="1.4" fill="#00153C" />
      <circle cx="22" cy="20" r="1.4" fill="#00153C" />
      {/* Warm sunrise cheeks */}
      <circle cx="12.5" cy="22.2" r="1.5" fill="#FEA32A" fillOpacity="0.65" />
      <circle cx="24.5" cy="22.2" r="1.5" fill="#FEA32A" fillOpacity="0.65" />
      {/* Sweet smile */}
      <path
        d="M16.2 22.4C17 23.6 20 23.6 20.8 22.4"
        stroke="#00153C"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
