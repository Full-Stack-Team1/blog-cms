// 연결하지 않는 대체(블로그는 Durable Object 웹소켓을 쓴다)
// socket.io stand-in (#128): the operator screens never connect to a server yet.
export type Socket = {
  connected: boolean;
  disconnect: () => Socket;
  emit: (...args: unknown[]) => Socket;
  off: (...args: unknown[]) => Socket;
  on: (...args: unknown[]) => Socket;
};

export const io = (..._args: unknown[]): Socket => {
  const socket: Socket = {
    connected: false,
    disconnect: () => socket,
    emit: () => socket,
    off: () => socket,
    on: () => socket,
  };
  return socket;
};
