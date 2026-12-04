import React from 'react';
import { ReceiptView } from '@/features/sales/components/receipt-view';

interface PageProps {
  params: Promise<{
    id: string;
  }>;
  searchParams: Promise<{
    print?: string;
    autoPrint?: string;
  }>;
}

export default async function POSReceiptPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const query = await searchParams;
  const shouldAutoPrint = query.print === '1' || query.print === 'true' || query.autoPrint === '1' || query.autoPrint === 'true';

  return <ReceiptView saleId={id} autoPrint={shouldAutoPrint} />;
}
