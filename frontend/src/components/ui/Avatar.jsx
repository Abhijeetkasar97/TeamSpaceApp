import React from 'react';

const COLORS = [
  'bg-indigo-600',
  'bg-violet-600',
  'bg-emerald-600',
  'bg-amber-600',
  'bg-rose-600',
  'bg-cyan-600',
];

const getInitials = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('') || '?';

const pickColor = (name = '') => {
  let sum = 0;
  for (let i = 0; i < name.length; i += 1) sum += name.charCodeAt(i);
  return COLORS[sum % COLORS.length];
};

const SIZES = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
};

const Avatar = ({ user, size = 'sm', showStatus = false, className = '' }) => {
  const name = user?.name || user?.email || 'User';
  const url = user?.avatar?.url;
  const sizeClass = SIZES[size] || SIZES.sm;

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      {url ? (
        <img
          src={url}
          alt={name}
          className={`${sizeClass} rounded-full object-cover ring-2 ring-white/10`}
        />
      ) : (
        <div
          className={`${sizeClass} ${pickColor(
            name
          )} rounded-full flex items-center justify-center font-semibold text-white ring-2 ring-white/10`}
          title={name}
        >
          {getInitials(name)}
        </div>
      )}
      {showStatus && (
        <span
          className={`absolute bottom-0 right-0 block w-2.5 h-2.5 rounded-full ring-2 ring-slate-900 ${
            user?.isOnline ? 'bg-emerald-500' : 'bg-slate-400'
          }`}
        />
      )}
    </div>
  );
};

export default Avatar;
