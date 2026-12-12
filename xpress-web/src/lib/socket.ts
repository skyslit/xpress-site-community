import { io, type Socket } from 'socket.io-client'
import { env } from '@/config/env'

function getSocketUrl() {
  return env.VITE_SOCKET_URL || `https://socket.${env.VITE_BASE_DOMAIN}`
}

let socket: Socket | null = null
let lastConnectedSocketUrl = ''

export function getSocket(): Socket {
  const url = getSocketUrl()
  if (!socket || lastConnectedSocketUrl !== url) {
    lastConnectedSocketUrl = url
    if (socket) {
      socket.disconnect()
    }
    socket = io(url, {
      transports: ['websocket', 'polling'],
      reconnectionDelayMax: 10_000,
      auth: {},
    })
  }
  return socket
}
