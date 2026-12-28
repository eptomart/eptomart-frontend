import MarketsAdmin from '../../components/admin/MarketsAdmin';

export default function MarketsPage() {
  return (
    <div className="max-w-3xl mx-auto">
      <h1 className="text-xl font-black text-gray-900 mb-1">Wholesale Markets</h1>
      <p className="text-xs text-gray-500 mb-4">All cities at a glance. Open a market to manage it in Koyambedu Daily.</p>
      <MarketsAdmin />
    </div>
  );
}
