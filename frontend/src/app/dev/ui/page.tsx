import type { Metadata } from 'next';
import dynamic from 'next/dynamic';
import { notFound } from 'next/navigation';

const Catalog = dynamic(() => import('./_catalog/catalog').then((module) => module.Catalog));

export const metadata: Metadata = {
  title: 'UI catalog',
  robots: { index: false },
};

/** The component catalog. A development tool: production answers 404. */
export default function UiCatalogPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <Catalog />;
}
