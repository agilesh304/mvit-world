import React from 'react';
import type { SnackId } from '../../core/canteen/snacks';

const ART: Record<SnackId, React.ReactNode> = {
  'plum-cake': (
    <>
      <path d="M4 12.5l10-5 10 5v8.5l-10 5-10-5z" fill="#5a2a1c" />
      <path d="M4 12.5l10 5 10-5-10-5z" fill="#7a3d26" />
      <path d="M14 17.5v8.5" stroke="#3f1c12" strokeWidth="1" />
      <circle cx="8" cy="17" r="1" fill="#2a120c" />
      <circle cx="10.5" cy="20.5" r="0.9" fill="#c22349" />
      <circle cx="19" cy="18" r="1" fill="#2a120c" />
      <circle cx="17" cy="21.5" r="0.9" fill="#3f8f3b" />
      <path d="M11 11.2l3-1.4 3 1.4-3 1.4z" fill="#f0c51c" />
    </>
  ),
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
  'fresh-lime': (
    <>
      <path d="M8 8h12l-1.4 15a1.6 1.6 0 0 1-1.6 1.4h-6A1.6 1.6 0 0 1 9.4 23z" fill="#dfe8c0" />
      <path d="M8.3 11.500h11.400l-1.1 11.500a1.6 1.6 0 0 1-1.6 1.400h-6A1.6 1.6 0 0 1 9.4 23z" fill="#c4d873" />
      <circle cx="20" cy="8" r="4.6" fill="#5f9a3c" />
      <circle cx="20" cy="8" r="3.5" fill="#d9e78f" />
      <path d="M20 4.800v6.400M16.8 8h6.4" stroke="#5f9a3c" strokeWidth="0.9" />
      <path d="M12 14v7" stroke="#f4f8e4" strokeWidth="1.5" strokeLinecap="round" />
    </>
  ),
  'rose-milk': (
    <>
      <path d="M15 12l3-9.5" stroke="#eef1f0" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M8 7h12l-1.5 16a1.6 1.6 0 0 1-1.6 1.400h-5.800A1.6 1.6 0 0 1 9.5 23z" fill="#e88aa6" />
      <path d="M8 7h12l-.3 3.200H8.300z" fill="#f9d9e2" />
      <path d="M11.5 13.500v7" stroke="#f9d9e2" strokeWidth="1.5" strokeLinecap="round" />
    </>
  ),
  sugarcane: (
    <>
      <path d="M21 3.500l-3 20" stroke="#7a9a3f" strokeWidth="3.6" strokeLinecap="round" />
      <path d="M18.8 8.500l3.4.5M18 14l3.4.5" stroke="#4f6b25" strokeWidth="1.1" />
      <path d="M4.5 9h12l-1.4 14a1.6 1.6 0 0 1-1.6 1.400h-6A1.6 1.6 0 0 1 5.9 23z" fill="#c9c46a" />
      <path d="M4.5 9h12l-.3 3H4.800z" fill="#f0edc4" />
    </>
  ),
};

/** Snacks that read best as the phone's own picture: a cup of tea is ☕ and a puff is 🥐 on every keyboard */
const EMOJI: Partial<Record<SnackId, string>> = { tea: '☕', 'egg-puff': '🥐' };

export const SnackIcon: React.FC<{ id: SnackId; size?: number }> = ({ id, size = 28 }) => {
  const emoji = EMOJI[id];
  if (emoji)
    return (
      <span
        aria-hidden="true"
        className="inline-grid shrink-0 place-items-center leading-none"
        style={{ width: size, height: size, fontSize: Math.round(size * 0.82), fontFamily: '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif' }}
      >
        {emoji}
      </span>
    );
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" className="shrink-0" aria-hidden="true">
      {ART[id]}
    </svg>
  );
};
