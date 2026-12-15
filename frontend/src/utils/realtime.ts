import { useCallback, useEffect, useRef, useState } from 'react';
import { createClient, RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { CollaboratorPresence } from '../types/family';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || '';
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '';

const PALETTE = ['#4f46e5', '#0284c7', '#059669', '#d97706', '#db2777', '#7c3aed'];

let sharedSupabaseClient: SupabaseClient | null = null;

function getSupabaseClient(): SupabaseClient | null {
  if (!SUPABASE_URL || !SUPABASE_KEY) return null;
  if (!sharedSupabaseClient) {
    sharedSupabaseClient = createClient(SUPABASE_URL, SUPABASE_KEY, {
      realtime: { params: { eventsPerSecond: 10 } },
    });
  }
  return sharedSupabaseClient;
}

function getOrCreateGuestIdentity(): { clientId: string; name: string; color: string } {
  const key = 'silsilahku_guest_identity_v1';
  try {
    const saved = sessionStorage.getItem(key);
    if (saved) {
      const parsed = JSON.parse(saved) as { clientId: string; name: string; color: string };
      if (parsed.clientId && parsed.name && parsed.color) {
        return parsed;
      }
    }
  } catch {
    // ignore sessionStorage restrictions
  }

  const randNum = Math.floor(100 + Math.random() * 899);
  const identity = {
    clientId:
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `guest-${Date.now()}-${randNum}`,
    name: `Tamu #${randNum}`,
    color: PALETTE[randNum % PALETTE.length],
  };

  try {
    sessionStorage.setItem(key, JSON.stringify(identity));
  } catch {
    // ignore
  }
  return identity;
}

interface UseRealtimeTreeOptions {
  treeId: string | null;
  selectedPersonId: string | null;
  enabled: boolean;
  onRemoteGraphUpdate: (actorName: string, action: string) => void;
}

export function useRealtimeTree({
  treeId,
  selectedPersonId,
  enabled,
  onRemoteGraphUpdate,
}: UseRealtimeTreeOptions) {
  const [identity, setIdentity] = useState(getOrCreateGuestIdentity);
  const [collaborators, setCollaborators] = useState<CollaboratorPresence[]>([]);
  const [realtimeConnected, setRealtimeConnected] = useState(false);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const onRemoteUpdateRef = useRef(onRemoteGraphUpdate);
  onRemoteUpdateRef.current = onRemoteGraphUpdate;

  const selectedRef = useRef(selectedPersonId);
  selectedRef.current = selectedPersonId;

  const identityRef = useRef(identity);
  identityRef.current = identity;

  useEffect(() => {
    const client = getSupabaseClient();
    if (!client || !treeId || !enabled) {
      setCollaborators([]);
      setRealtimeConnected(false);
      return;
    }

    const channel = client.channel(`silsilahku-tree-${treeId}`, {
      config: {
        presence: { key: identityRef.current.clientId },
      },
    });
    channelRef.current = channel;

    const syncPresence = () => {
      const state = channel.presenceState<CollaboratorPresence>();
      const others: CollaboratorPresence[] = [];
      for (const [key, presences] of Object.entries(state)) {
        if (key === identityRef.current.clientId) continue;
        const latest = presences[presences.length - 1];
        if (latest) {
          others.push({
            clientId: latest.clientId ?? key,
            name: latest.name ?? 'Tamu',
            color: latest.color ?? '#64748b',
            selectedPersonId: latest.selectedPersonId ?? null,
          });
        }
      }
      setCollaborators(others);
    };

    channel
      .on('presence', { event: 'sync' }, syncPresence)
      .on('presence', { event: 'join' }, syncPresence)
      .on('presence', { event: 'leave' }, syncPresence)
      .on('broadcast', { event: 'graph-updated' }, ({ payload }) => {
        const data = payload as { senderId?: string; actorName?: string; action?: string };
        if (data?.senderId && data.senderId === identityRef.current.clientId) {
          return;
        }
        onRemoteUpdateRef.current(data?.actorName ?? 'Kolaborator', data?.action ?? 'memperbarui bagan');
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          setRealtimeConnected(true);
          await channel.track({
            clientId: identityRef.current.clientId,
            name: identityRef.current.name,
            color: identityRef.current.color,
            selectedPersonId: selectedRef.current,
          });
        } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR') {
          setRealtimeConnected(false);
        }
      });

    return () => {
      setRealtimeConnected(false);
      setCollaborators([]);
      channelRef.current = null;
      client.removeChannel(channel);
    };
  }, [treeId, enabled]);

  // Update presence when selected person or display name changes
  useEffect(() => {
    const channel = channelRef.current;
    if (!channel || !realtimeConnected) return;
    channel.track({
      clientId: identity.clientId,
      name: identity.name,
      color: identity.color,
      selectedPersonId,
    });
  }, [identity, selectedPersonId, realtimeConnected]);

  const updateGuestName = useCallback((nextName: string) => {
    const trimmed = nextName.trim().slice(0, 32);
    if (!trimmed) return;
    setIdentity((prev) => {
      const updated = { ...prev, name: trimmed };
      try {
        sessionStorage.setItem('silsilahku_guest_identity_v1', JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
  }, []);

  const broadcastGraphUpdate = useCallback((action = 'memperbarui bagan') => {
    const channel = channelRef.current;
    if (!channel) return;
    channel.send({
      type: 'broadcast',
      event: 'graph-updated',
      payload: {
        senderId: identityRef.current.clientId,
        actorName: identityRef.current.name,
        action,
        at: Date.now(),
      },
    });
  }, []);

  return {
    identity,
    collaborators,
    realtimeConnected,
    updateGuestName,
    broadcastGraphUpdate,
  };
}
