import { memo } from 'react';
import { Handle, Node, NodeProps, Position } from '@xyflow/react';
import { UnionStatus } from '../types/family';

export interface UnionNodeData extends Record<string, unknown> {
  unionId: string;
  status: UnionStatus;
  marriageDate: string | null;
}

export type UnionFlowNode = Node<UnionNodeData, 'union'>;

function UnionNodeComponent({ data }: NodeProps<UnionFlowNode>) {
  const { status, marriageDate } = data;
  const isDivorced = status === 'DIVORCED';
  const isWidowed = status === 'WIDOWED';

  const dotClass = isDivorced
    ? 'border-rose-500 bg-rose-50 text-rose-600'
    : isWidowed
      ? 'border-slate-500 bg-slate-100 text-slate-600'
      : 'border-teal-600 bg-teal-50 text-teal-700';

  const label = isDivorced ? 'Cerai' : isWidowed ? 'Wafat' : null;
  const year = marriageDate ? marriageDate.slice(0, 4) : null;

  return (
    <div
      className="relative flex h-5 w-5 items-center justify-center"
      title={`Status: ${status}${year ? ` (${year})` : ''}`}
    >
      <Handle
        type="target"
        id="left"
        position={Position.Left}
        className="!h-1 !w-1 !border-none !bg-transparent"
      />
      <Handle
        type="source"
        id="right"
        position={Position.Right}
        className="!h-1 !w-1 !border-none !bg-transparent"
      />
      <Handle
        type="source"
        id="bottom"
        position={Position.Bottom}
        className="!h-1 !w-1 !border-none !bg-transparent"
      />

      <div
        className={`flex h-4 w-4 items-center justify-center rounded-full border-2 text-[9px] font-bold shadow-sm ${dotClass}`}
      >
        {isDivorced ? '×' : '♥'}
      </div>

      {label && (
        <span
          className={`pointer-events-none absolute -top-4 whitespace-nowrap rounded px-1 py-0.5 text-[8px] font-semibold uppercase tracking-wider shadow-sm ${
            isDivorced ? 'bg-rose-100 text-rose-700' : 'bg-slate-200 text-slate-700'
          }`}
        >
          {label}
        </span>
      )}
    </div>
  );
}

export const UnionNode = memo(UnionNodeComponent);
