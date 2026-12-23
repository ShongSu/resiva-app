import * as React from 'react';
import { cn } from '../lib/utils';

// shadcn/ui Skeleton：计算中的占位。
export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('animate-pulse rounded-md bg-muted motion-reduce:animate-none', className)}
      aria-hidden="true"
      {...props}
    />
  );
}
