import React from 'react';

interface ShazamMarkProps {
  size?: number;
  variant?: 'white-on-blue' | 'white-on-dark' | 'dark-on-white' | 'white';
}

/**
 * Clean geometric interlocking wave emblem evoking Shazam's circular mark.
 */
export const ShazamMark: React.FC<ShazamMarkProps> = ({ size = 28, variant = 'white' }) => {
  const bg =
    variant === 'white-on-blue'
      ? '#0088ff'
      : variant === 'white-on-dark'
        ? '#1c1c1e'
        : variant === 'dark-on-white'
          ? '#ffffff'
          : 'transparent';
  const stroke = variant === 'dark-on-white' ? '#1c1c1e' : '#ffffff';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {bg !== 'transparent' && <circle cx="32" cy="32" r="32" fill={bg} />}
      <g transform="translate(32 32) scale(0.82) translate(-32 -32)">
        <path
          d="M36 17C42 11 51.5 11.5 55.5 18C59.5 24.5 57.5 33 50.5 37.5L40 44.5C34.5 48 27.5 46.5 24 41"
          stroke={stroke}
          strokeWidth="6.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M28 47C22 53 12.5 52.5 8.5 46C4.5 39.5 6.5 31 13.5 26.5L24 19.5C29.5 16 36.5 17.5 40 23"
          stroke={stroke}
          strokeWidth="6.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
};
