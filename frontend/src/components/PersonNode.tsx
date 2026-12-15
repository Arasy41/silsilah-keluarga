import { memo } from 'react';
import { Handle, Node, NodeProps, Position } from '@xyflow/react';
import { ShieldCheck } from 'lucide-react';
import { CollaboratorPresence, Person } from '../types/family';

export interface PersonNodeData extends Record<string, unknown> {
  person: Person;
  isSelected: boolean;
  isHighlighted: boolean;
  isRootFocus: boolean;
  collaborator?: CollaboratorPresence | null;
}

export type PersonFlowNode = Node<PersonNodeData, 'person'>;

function getInitials(name: string): string {
  const parts = name
    .replace(/^(H\.|Hj\.|Dr\.|Ir\.|Prof\.)\s+/i, '')
    .trim()
    .split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

function getLifespan(person: Person): string {
  const birthYear = person.birth_date ? person.birth_date.slice(0, 4) : null;
  const deathYear = person.death_date ? person.death_date.slice(0, 4) : null;

  if (!person.is_alive) {
    if (birthYear && deathYear) return `${birthYear} – ${deathYear}`;
    if (birthYear) return `${birthYear} – Wafat`;
    if (deathYear) return `? – ${deathYear}`;
    return 'Almarhum/ah';
  }

  if (birthYear) return `Lahir ${birthYear}`;
  return 'Tahun lahir belum diisi';
}

function PersonNodeComponent({ data }: NodeProps<PersonFlowNode>) {
  const { person, isSelected, isHighlighted, isRootFocus, collaborator } = data;
  const isMale = person.gender === 'MALE';
  const isDeceased = !person.is_alive;

  const borderColor = isMale ? 'border-blue-500' : 'border-rose-500';
  const avatarBg = isMale
    ? 'bg-blue-100 text-blue-700 border-blue-200'
    : 'bg-rose-100 text-rose-700 border-rose-200';

  const ringClass = isSelected
    ? 'ring-2 ring-indigo-500 ring-offset-2 shadow-lg'
    : isHighlighted
      ? 'ring-2 ring-amber-400 ring-offset-2 shadow-md'
      : 'shadow-sm hover:shadow-md';

  const deceasedPrefix = isDeceased ? (isMale ? 'Alm.' : 'Almh.') : null;

  return (
    <div
      data-testid={`person-node-${person.id}`}
      className={[
        'relative flex h-[80px] w-[180px] cursor-pointer items-center gap-2.5 rounded-xl border-2 px-2.5 py-2 transition-all duration-150',
        borderColor,
        ringClass,
        isDeceased ? 'bg-slate-100 text-slate-600 grayscale' : 'bg-white text-slate-900',
      ].join(' ')}
    >
      {/* Connection handles */}
      <Handle
        type="target"
        id="top"
        position={Position.Top}
        className="!h-2 !w-2 !border-none !bg-slate-300 opacity-0"
      />
      <Handle
        type="source"
        id="bottom"
        position={Position.Bottom}
        className="!h-2 !w-2 !border-none !bg-slate-300 opacity-0"
      />
      <Handle
        type="target"
        id="left"
        position={Position.Left}
        className="!h-2 !w-2 !border-none !bg-slate-300 opacity-0"
      />
      <Handle
        type="source"
        id="right"
        position={Position.Right}
        className="!h-2 !w-2 !border-none !bg-slate-300 opacity-0"
      />

      {/* Top badges */}
      {isDeceased && (
        <span className="absolute -top-2.5 right-2 rounded-full bg-slate-700 px-1.5 py-0.5 text-[9px] font-semibold tracking-wide text-white shadow-sm">
          {deceasedPrefix}
        </span>
      )}
      {isRootFocus && (
        <span className="absolute -top-2.5 left-2 rounded-full bg-indigo-600 px-1.5 py-0.5 text-[9px] font-semibold tracking-wide text-white shadow-sm">
          Pusat
        </span>
      )}
      {collaborator && (
        <span
          className="absolute -bottom-2.5 right-2 max-w-[120px] truncate rounded-full px-1.5 py-0.5 text-[9px] font-semibold text-white shadow-sm"
          style={{ backgroundColor: collaborator.color }}
          title={`${collaborator.name} sedang melihat node ini`}
        >
          {collaborator.name}
        </span>
      )}

      {/* Avatar / Initials */}
      {person.photo_url ? (
        <img
          src={person.photo_url}
          alt={person.full_name}
          className="h-11 w-11 shrink-0 rounded-full border border-slate-200 object-cover"
        />
      ) : (
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border text-sm font-bold ${avatarBg}`}
        >
          {getInitials(person.full_name)}
        </div>
      )}

      {/* Identity Details */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1">
          <p
            className="truncate text-xs font-bold leading-tight text-slate-900"
            title={person.full_name}
          >
            {person.full_name}
          </p>
          {person.has_nik && (
            <ShieldCheck
              className="h-3 w-3 shrink-0 text-emerald-600"
              aria-label="NIK terverifikasi"
            />
          )}
        </div>
        {person.nickname && (
          <p
            className="truncate text-[11px] font-medium italic leading-tight text-slate-600"
            title={person.nickname}
          >
            &ldquo;{person.nickname}&rdquo;
          </p>
        )}
        <p className="mt-0.5 truncate text-[10px] font-medium text-slate-500">
          {getLifespan(person)}
        </p>
      </div>
    </div>
  );
}

export const PersonNode = memo(PersonNodeComponent);
