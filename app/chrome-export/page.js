import { send } from './send.js'

const $ = (id) => document.getElementById(id)
$('send').addEventListener('click', async () => {
  $('send').disabled = true
  $('out').textContent = 'Sende …'
  try {
    // Gusearch writes the one-time key next to these files, so nobody has to type it.
    const target = await (await fetch(chrome.runtime.getURL('ziel.json'))).json().catch(() => null)
    if (!target) throw new Error('Klick zuerst in Gusearch auf „Aus Chrome, Edge, Brave“.')
    const count = await send(target.code, await chrome.cookies.getAll({}))
    $('head').textContent = 'Fertig'
    $('out').textContent = `${count} Cookies sind in Gusearch. Du bist dort jetzt angemeldet.`
    $('send').hidden = true
    $('remove').hidden = false
  } catch (e) {
    $('out').textContent = e.message
    $('send').disabled = false
  }
})
$('remove').addEventListener('click', () => chrome.management.uninstallSelf())
