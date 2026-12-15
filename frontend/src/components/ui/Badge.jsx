import React from 'react';

const TONES = {
  neutral: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/20',
  indigo: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border-indigo-500/25',
  emerald: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/25',
  amber: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/25',
  rose: 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/25',
  violet: 'bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-500/25',
  sky: 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/25',
};

const getStatusTone = (status) => {
  switch (status) {
    case 'Completed':
    case 'Active':
    case 'Accepted':
    case 'On Track':
      return 'emerald';
    case 'In Progress':
    case 'Planning':
      return 'indigo';
    case 'In Review':
    case 'On Hold':
    case 'Pending':
    case 'Needs Attention':
      return 'amber';
    case 'Cancelled':
    case 'Rejected':
    case 'Critical':
    case 'Urgent':
    case 'At Risk':
      return 'rose';
    case 'High':
      return 'amber';
    case 'Medium':
      return 'sky';
    default:
      return 'neutral';
  }
};

const Badge = ({ children, tone, className = '' }) => {
  const resolved = tone || getStatusTone(children);
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border ${
        TONES[resolved] || TONES.neutral
      } ${className}`}
    >
      {children}
    </span>
  );
};

export default Badge;
