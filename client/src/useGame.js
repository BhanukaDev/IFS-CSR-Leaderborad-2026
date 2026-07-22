import { useEffect, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client';

// A single shared socket for the tab.
let socket;
function getSocket() {
  if (!socket) {
    socket = io('/', { transports: ['websocket', 'polling'] });
  }
  return socket;
}

/**
 * Subscribes to the live game state broadcast by the server and exposes
 * action helpers. Both the Control and Monitor pages use this so they stay
 * perfectly in sync across browser windows.
 */
export function useGame() {
  const [state, setState] = useState(null);
  const [connected, setConnected] = useState(false);
  const sock = useRef(getSocket());

  useEffect(() => {
    const s = sock.current;
    const onState = (payload) => setState(payload);
    const onConnect = () => {
      setConnected(true);
      s.emit('state:get');
    };
    const onDisconnect = () => setConnected(false);

    s.on('state', onState);
    s.on('connect', onConnect);
    s.on('disconnect', onDisconnect);
    if (s.connected) onConnect();

    return () => {
      s.off('state', onState);
      s.off('connect', onConnect);
      s.off('disconnect', onDisconnect);
    };
  }, []);

  const emit = useCallback((event, payload) => {
    sock.current.emit(event, payload);
  }, []);

  const actions = {
    updateConfig: (patch) => emit('config:update', patch),
    startSession: () => emit('session:start'),
    addPlayer: (name) => emit('player:add', { name }),
    updatePlayer: (id, patch) => emit('player:update', { id, ...patch }),
    deletePlayer: (id) => emit('player:delete', { id }),
    endGame: (winnerId) => emit('game:end', { winnerId }),
    clearWinner: () => emit('winner:clear'),
    resetPlayers: () => emit('players:reset'),
    resetGame: () => emit('game:reset'),
  };

  return { state, connected, actions };
}
