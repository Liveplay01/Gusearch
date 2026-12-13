import { send } from './send.js'

const $ = (id) => document.getElementById(id)
$('send').addEventListener('click', async () => {
  $('send').disabled = true
  $('out').textContent = 'Sende …'
  try {
    const count = await send($('code').value, await chrome.cookies.getAll({}))
    $('out').textContent = `${count} Cookies sind in Gusearch. Du kannst die Erweiterung jetzt entfernen.`
  } catch (e) {
    $('out').textContent = e.message
    $('send').disabled = false
  }
})
