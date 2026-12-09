import Echo from 'laravel-echo'
import Pusher from 'pusher-js'

const key = import.meta.env.VITE_REVERB_APP_KEY

let echo

if (key) {
  window.Pusher = Pusher

  const isTLS = window.location.protocol === 'https:'
  const port  = Number(window.location.port) || (isTLS ? 443 : 80)

  echo = new Echo({
    broadcaster:       'reverb',
    key,
    wsHost:            window.location.hostname,
    wsPort:            port,
    wssPort:           port,
    forceTLS:          isTLS,
    enabledTransports: ['ws', 'wss'],
    disableStats:      true,
  })
} else {
  echo = { channel: () => ({ listen: () => {} }), leave: () => {} }
}

export default echo
