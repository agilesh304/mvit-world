import React from 'react';
import type { SnackId } from '../../core/canteen/snacks';

const ART: Record<SnackId, React.ReactNode> = {
  tea: (
    <>
      <path d="M8 9h12l-1.6 14a1.6 1.6 0 0 1-1.6 1.4h-5.6A1.6 1.6 0 0 1 9.6 23z" fill="#b5672a" />
      <path d="M8 9h12l-.4 3.4H8.4z" fill="#e9d3a8" />
      <path d="M11.5 6.5c-1-1.4 1-2.2 0-3.6M16 6.5c-1-1.4 1-2.2 0-3.6" fill="none" stroke="#eef1f0" strokeWidth="1.5" strokeLinecap="round" />
    </>
  ),
  samosa: (
    <>
      <path d="M14 4.5L25 21a2 2 0 0 1-1.6 3H4.6A2 2 0 0 1 3 21z" fill="#d69a48" />
      <path d="M14 4.5L17.5 24H4.6A2 2 0 0 1 3 21z" fill="#c07f31" />
    </>
  ),
  'medu-vada': (
    <>
      <circle cx="14" cy="14" r="10.5" fill="#b87a35" />
      <circle cx="14" cy="13.4" r="8.4" fill="#cf9447" />
      <circle cx="14" cy="14" r="3.3" fill="#242d33" />
    </>
  ),
  'egg-puff': (
    <>
      <path d="M3.5 18L14 23.5 24.5 18 14 12.5z" fill="#b87a35" />
      <path d="M3.5 14.2L14 19.7l10.5-5.5L14 8.7z" fill="#cf9447" />
      <path d="M3.5 10.6L14 16.1l10.5-5.5L14 5.1z" fill="#e3b66c" />
      <ellipse cx="14" cy="10.6" rx="3.4" ry="1.9" fill="#f0c51c" />
    </>
  ),
  bajji: (
    <>
      <path d="M4 20C4 11 12 4.5 22 5.5c3 .4 3 3.6.6 4.6C16 12.8 13 17 10 22.5 8.2 25.4 4 24 4 20z" fill="#dd9a3c" />
      <path d="M22 5.5c1-1.8 2.5-2.2 3.5-2" fill="none" stroke="#5f9a3c" strokeWidth="2" strokeLinecap="round" />
      <path d="M8 18c1.5-3.5 4-6 7.5-8" fill="none" stroke="#f3c777" strokeWidth="1.6" strokeLinecap="round" />
    </>
  ),
};

export const SnackIcon: React.FC<{ id: SnackId; size?: number }> = ({ id, size = 28 }) => (
  <svg width={size} height={size} viewBox="0 0 28 28" className="shrink-0" aria-hidden="true">
    {ART[id]}
  </svg>
);
