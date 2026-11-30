'use client';

import { Printer } from 'lucide-react';
import { Button } from '@/components/primitives/Button';

/** Opens the browser's print dialog for the delivery slip. */
export function PrintButton({ label }: { label: string }) {
  return (
    <Button type="button" onClick={() => window.print()}>
      <Printer className="icon icon-inline" aria-hidden="true" />
      {label}
    </Button>
  );
}
