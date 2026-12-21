/* The connection of the hosted backend: a WebSocket to the service. */
import type { Socket } from '../common/wire/socket';

export function webSocket(url: string): Socket {
  const connection = new WebSocket(url);
  const socket: Socket = {
    send: data => {
      if (connection.readyState === WebSocket.OPEN) {
        connection.send(data as Uint8Array<ArrayBuffer>);
      }
    },
    close: () => {
      connection.close();
    },
    onopen: null,
    onmessage: null,
    onclose: null,
  };
  connection.binaryType = 'arraybuffer';
  connection.onopen = () => socket.onopen?.();
  connection.onmessage = event => {
    if (event.data instanceof ArrayBuffer) {
      socket.onmessage?.(new Uint8Array(event.data));
    }
  };
  connection.onclose = () => socket.onclose?.();
  return socket;
}
