// Compact phase tracker: dots for every phase, current one highlighted, time of each phase reached.
import { PHASES, phaseIndex } from '../../utils/expressPhases';

const timeOf = (order, key) => {
  const t = (order.timeline || []).filter(x => x.status === key).at(-1)?.at;
  return t ? new Date(t).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : null;
};

export default function OrderPhaseStepper({ order }) {
  if (order.orderStatus === 'cancelled') return null;
  const cur = phaseIndex(order.orderStatus);
  return (
    <div className="flex items-start mb-3">
      {PHASES.map((p, i) => {
        const done = i <= cur;
        return (
          <div key={p.key} className="flex-1 min-w-0 text-center relative">
            {i > 0 && <span className={`absolute top-[7px] right-1/2 w-full h-0.5 ${i <= cur ? 'bg-indigo-500' : 'bg-gray-200'}`} />}
            <span className={`relative z-[1] inline-block w-4 h-4 rounded-full border-2 ${done ? 'bg-indigo-600 border-indigo-600' : 'bg-white border-gray-300'} ${i === cur ? 'ring-2 ring-indigo-200' : ''}`} />
            <p className={`text-[9px] leading-tight mt-1 ${i === cur ? 'font-bold text-indigo-700' : done ? 'text-gray-600' : 'text-gray-400'}`}>{p.label}</p>
            {done && timeOf(order, p.key) && <p className="text-[8px] text-gray-400">{timeOf(order, p.key)}</p>}
          </div>
        );
      })}
    </div>
  );
}
