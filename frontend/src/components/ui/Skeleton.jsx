import React from 'react';

export const Skeleton = ({ className = 'h-4 w-full' }) => (
  <div
    className={`animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800 ${className}`}
  />
);

export const CardSkeleton = ({ count = 4 }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
    {Array.from({ length: count }).map((_, idx) => (
      <div key={idx} className="ts-card p-5 space-y-3">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-8 w-16" />
        <Skeleton className="h-3 w-32" />
      </div>
    ))}
  </div>
);
