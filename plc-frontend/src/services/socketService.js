import { io } from 'socket.io-client';
import { SOCKET_BASE_URL } from './api';

export function createPlcSocket(handlers) {
  const socket = io(SOCKET_BASE_URL, {
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    timeout: 5000,
    transports: ['websocket', 'polling'],
  });

  if (handlers.onConnect) socket.on('connect', handlers.onConnect);
  if (handlers.onDisconnect) socket.on('disconnect', handlers.onDisconnect);
  if (handlers.onConnectError) socket.on('connect_error', handlers.onConnectError);
  if (handlers.onStatus) socket.on('plc:status', handlers.onStatus);
  if (handlers.onData) socket.on('plc:data', handlers.onData);
  if (handlers.onStored) socket.on('plc:stored', handlers.onStored);
  if (handlers.onError) socket.on('plc:error', handlers.onError);
  if (handlers.onEvent) socket.on('plc:event', handlers.onEvent);
  if (handlers.onConfigUpdated) socket.on('config:updated', handlers.onConfigUpdated);
  if (handlers.onEntriesUpdated) socket.on('entries:updated', handlers.onEntriesUpdated);
  if (handlers.onQuickEntriesUpdated) {
    socket.on('quickEntries:updated', handlers.onQuickEntriesUpdated);
  }
  if (handlers.onSensorScalesUpdated) {
    socket.on('sensorScales:updated', handlers.onSensorScalesUpdated);
  }
  if (handlers.onTagsUpdated) {
    socket.on('tags:updated', handlers.onTagsUpdated);
  }

  return socket;
}
